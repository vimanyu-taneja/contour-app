import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import { getDefaultProvider, ChatMessage, LlmProvider, Tool } from './llm';

const execAsync = promisify(exec);

const app = express();
const PORT = 3001;

// Enable CORS
app.use(cors());

// JSON body parser with 10MB limit (to handle base64 encoded images)
app.use(express.json({ limit: '10mb' }));

// Initialize LLM provider (lazy - only when first request comes in)
let llmProvider: LlmProvider | null = null;

function getLlmProvider(): LlmProvider {
  if (!llmProvider) {
    llmProvider = getDefaultProvider();
  }
  return llmProvider;
}

// POST /compile route
app.post('/compile', async (req: Request, res: Response) => {
  const { latex, files } = req.body;

  if (!latex || typeof latex !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid latex field' });
  }

  let tempDir: string | null = null;

  try {
    // Create temp directory
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'latex-compile-'));
    const texPath = path.join(tempDir, 'main.tex');
    const pdfPath = path.join(tempDir, 'main.pdf');

    // Write main.tex
    await fs.writeFile(texPath, latex, 'utf-8');

    // Write additional files (e.g., .bib, images, etc.) if provided
    if (files && Array.isArray(files)) {
      for (const file of files) {
        if (file.name && file.content) {
          const filePath = path.join(tempDir, file.name);
          
          // Check if content is a data URL (for binary files like images)
          if (file.content.startsWith('data:')) {
            // Extract base64 data from data URL
            const matches = file.content.match(/^data:([^;]+);base64,(.+)$/);
            if (matches) {
              const mimeType = matches[1];
              const base64Data = matches[2];
              console.log(`Writing binary file: ${file.name}, MIME: ${mimeType}, size: ${base64Data.length} chars`);
              const buffer = Buffer.from(base64Data, 'base64');
              console.log(`Buffer size: ${buffer.length} bytes`);
              await fs.writeFile(filePath, buffer);
              console.log(`Successfully wrote ${file.name}`);
            } else {
              console.error(`Invalid data URL format for ${file.name}`);
            }
          } else {
            // Write as text file
            console.log(`Writing text file: ${file.name}, size: ${file.content.length} chars`);
            await fs.writeFile(filePath, file.content, 'utf-8');
          }
        }
      }
    }

    const imageName = 'latex-worker:latest';

    // Check if Docker image exists, build only if needed
    try {
      await execAsync(`docker image inspect ${imageName}`);
    } catch {
      // Image doesn't exist, try to build it
      const dockerfilePath = path.resolve(__dirname, '../../latex-worker/Dockerfile');
      try {
        await execAsync(`docker build -t ${imageName} -f ${dockerfilePath} ${path.dirname(dockerfilePath)}`);
      } catch (buildError: any) {
        const errorMessage = buildError.stderr || buildError.message || 'Docker build failed';
        return res.status(500).json({ 
          error: 'Failed to build Docker image. Please run: docker build -t latex-worker:latest -f latex-worker/Dockerfile latex-worker/',
          details: errorMessage
        });
      }
    }

    // Run Docker container
    // Mount temp directory as /work in container
    const dockerRunCmd = `docker run --rm -v "${tempDir}:/work" ${imageName}`;
    
    try {
      const { stderr } = await execAsync(dockerRunCmd);
      
      // Check if PDF was created
      try {
        await fs.access(pdfPath);
      } catch {
        // PDF doesn't exist - compilation failed
        const logPath = path.join(tempDir, 'main.log');
        let logContent = '';
        try {
          logContent = await fs.readFile(logPath, 'utf-8');
        } catch {
          // Log file might not exist
        }
        
        return res.status(400).json({
          error: 'LaTeX compilation failed',
          logs: stderr || logContent || 'No error logs available'
        });
      }

      // Read PDF file
      const pdfBuffer = await fs.readFile(pdfPath);

      // Return PDF
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="main.pdf"');
      res.send(pdfBuffer);

    } catch (runError: any) {
      // Docker run failed - likely LaTeX compilation error
      const logPath = path.join(tempDir, 'main.log');
      let logContent = '';
      try {
        logContent = await fs.readFile(logPath, 'utf-8');
      } catch {
        // Log file might not exist
      }

      const errorOutput = runError.stderr || runError.stdout || runError.message || '';
      const combinedLogs = [errorOutput, logContent].filter(Boolean).join('\n---\n');

      return res.status(400).json({
        error: 'LaTeX compilation failed',
        logs: combinedLogs || 'No error logs available'
      });
    }

  } catch (error: any) {
    console.error('Compilation error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      details: error.message || 'Unknown error'
    });
  } finally {
    // Clean up temp directory
    if (tempDir) {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (cleanupError) {
        console.error('Failed to clean up temp directory:', cleanupError);
      }
    }
  }
});

// POST /ai/chat - Stream AI chat responses via SSE
app.post('/ai/chat', async (req: Request, res: Response) => {
  const { chatId, messages } = req.body;

  // Validate request
  if (!chatId || typeof chatId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid chatId field' });
  }

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing or invalid messages field' });
  }

  // Validate message format
  for (const msg of messages) {
    if (!msg.role || !['user', 'assistant'].includes(msg.role)) {
      return res.status(400).json({ error: 'Each message must have a valid role (user or assistant)' });
    }
    if (typeof msg.content !== 'string') {
      return res.status(400).json({ error: 'Each message must have a string content field' });
    }
  }

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  res.flushHeaders();

  try {
    const provider = getLlmProvider();

    const chatMessages: ChatMessage[] = messages.map((msg: { role: string; content: string }) => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    }));

    // Define the edit_file tool
    const tools: Tool[] = [
      {
        name: 'edit_file',
        description: 'Edit or replace the contents of a LaTeX file. Use this tool whenever you need to modify, update, or create LaTeX code. The content should be the complete, compilable LaTeX document.',
        input_schema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description: 'The path of the file to edit (e.g., "main.tex")',
            },
            content: {
              type: 'string',
              description: 'The complete new content for the file. Must be valid, compilable LaTeX.',
            },
            description: {
              type: 'string',
              description: 'A brief description of the changes made',
            },
          },
          required: ['file_path', 'content'],
        },
      },
    ];

    // Stream events via SSE
    for await (const event of provider.sendChat(chatMessages, {
      tools,
      systemPrompt: `You are Contour AI, an expert LaTeX assistant.

## Tools
You have access to the \`edit_file\` tool. Use it whenever you need to modify LaTeX code.

## Response Format
1. Brief acknowledgment (1 sentence max)
2. What you'll change (bullet points if multiple changes)
3. Use the edit_file tool to apply changes

## Guidelines
- Be concise - use the edit_file tool instead of showing code in your response
- Always use edit_file for ANY code modifications
- Preserve existing formatting and style
- For questions without edits, respond conversationally in markdown
- Use proper markdown formatting: **bold**, *italic*, \`inline code\`
- For bullet lists, ALWAYS use markdown syntax with "- " (dash space) at the start of each line, NOT bullet characters (•)

Example of correct bullet list format:
- First item
- Second item
- Third item

IMPORTANT: Always use the edit_file tool for code changes. Never include raw LaTeX code blocks in your text response.`,
    })) {
      // Forward events to the client
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    res.end();

  } catch (error: any) {
    console.error('AI chat error:', error);

    // Determine error message
    let errorMessage = 'An error occurred while processing your request';
    
    if (error.message?.includes('ANTHROPIC_API_KEY')) {
      errorMessage = 'API key not configured. Please set ANTHROPIC_API_KEY environment variable.';
    } else if (error.status === 401) {
      errorMessage = 'Invalid API key. Please check your ANTHROPIC_API_KEY.';
    } else if (error.status === 429) {
      errorMessage = 'Rate limit exceeded. Please try again in a moment.';
    } else if (error.status === 500 || error.status === 503) {
      errorMessage = 'AI service is temporarily unavailable. Please try again later.';
    } else if (error.message) {
      errorMessage = error.message;
    }

    // If headers already sent, send error via SSE
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: errorMessage })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: errorMessage });
    }
  }
});

// POST /ai/autocomplete - Fast LaTeX code completion
app.post('/ai/autocomplete', async (req: Request, res: Response) => {
  const { prefix, suffix } = req.body;

  // Validate request
  if (typeof prefix !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid prefix field' });
  }

  // Set up SSE headers for streaming
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  try {
    const provider = getLlmProvider();

    // Build the completion prompt
    const userMessage = suffix
      ? `Complete the LaTeX code at the cursor position marked with <CURSOR>:\n\n${prefix}<CURSOR>${suffix}`
      : `Complete the LaTeX code:\n\n${prefix}`;

    const chatMessages: ChatMessage[] = [
      { role: 'user', content: userMessage },
    ];

    let completion = '';

    // Stream tokens via SSE
    for await (const event of provider.sendChat(chatMessages, {
      maxTokens: 150, // Keep completions short for speed
      systemPrompt: `You are a LaTeX code completion assistant. Your task is to complete LaTeX code naturally.

RULES:
- Return ONLY the completion text, nothing else
- Do NOT repeat any of the prefix text
- Do NOT include explanations or markdown
- Keep completions concise (1-3 lines typically)
- Complete the current construct logically
- If at end of line, suggest the next logical content
- Match the document's existing style
- For commands like \\begin{}, complete with the environment content and \\end{}
- For incomplete commands, complete them properly

Examples:
- If prefix ends with "\\begin{eq" → complete with "uation}\n\n\\end{equation}"
- If prefix ends with "\\frac{" → complete with appropriate numerator/denominator
- If prefix ends with a sentence → suggest continuation or next sentence`,
    })) {
      // Only handle text events
      if (event.type === 'text') {
        completion += event.content;
        res.write(`data: ${JSON.stringify({ type: 'token', content: event.content })}\n\n`);
      }
    }

    // Send done event with full completion
    res.write(`data: ${JSON.stringify({ type: 'done', completion })}\n\n`);
    res.end();

  } catch (error: any) {
    console.error('Autocomplete error:', error);

    let errorMessage = 'Autocomplete failed';
    if (error.message?.includes('ANTHROPIC_API_KEY')) {
      errorMessage = 'API key not configured';
    } else if (error.status === 429) {
      errorMessage = 'Rate limit exceeded';
    }

    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: errorMessage })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: errorMessage });
    }
  }
});

// POST /ai/generate-title - Generate a short title for a chat based on the first user message
// Uses Claude Haiku 4.5 for speed and cost-effectiveness
app.post('/ai/generate-title', async (req: Request, res: Response) => {
  const { message } = req.body;

  // Validate request
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Missing or invalid message field' });
  }

  try {
    const provider = getLlmProvider();

    const chatMessages: ChatMessage[] = [
      { role: 'user', content: message },
    ];

    let title = '';

    console.log('[Title Generation] Generating title for message:', message.substring(0, 50) + '...');

    // Use Claude Haiku 4.5 for fast, cheap title generation
    for await (const event of provider.sendChat(chatMessages, {
      model: 'claude-haiku-4-5',
      maxTokens: 20, // Keep it super short (3-6 words)
      systemPrompt: `Generate a very short title (3-6 words maximum) that summarizes the user's message.

RULES:
- Return ONLY the title text, nothing else
- NO quotes, NO punctuation at the end
- NO complete sentences, just a concise phrase
- Maximum 6 words
- Capture the main topic or intent

Examples:
User: "Can you help me format a table with borders?"
Title: Format table with borders

User: "I need to add a bibliography to my document"
Title: Add bibliography

User: "How do I create a figure with subfigures in LaTeX?"
Title: Create figure with subfigures`,
    })) {
      // Only accumulate text events
      if (event.type === 'text') {
        title += event.content;
      }
    }

    console.log('[Title Generation] Generated title:', title);

    // Clean up the title - remove quotes, extra whitespace, trailing punctuation
    title = title
      .trim()
      .replace(/^["']|["']$/g, '') // Remove surrounding quotes
      .replace(/[.!?]+$/, '') // Remove trailing punctuation
      .trim();

    // Fallback to first few words if title is too long or empty
    if (!title || title.length > 50) {
      console.log('[Title Generation] Title invalid, using fallback');
      const words = message.trim().split(/\s+/).slice(0, 5);
      title = words.join(' ');
      if (title.length > 30) {
        title = title.substring(0, 30) + '...';
      }
    }

    console.log('[Title Generation] Final title:', title);
    res.json({ title: title || 'New Chat' });

  } catch (error: any) {
    console.error('Title generation error:', error);

    // Fallback to simple title generation on error
    const words = message.trim().split(/\s+/).slice(0, 5);
    let fallbackTitle = words.join(' ');
    if (fallbackTitle.length > 30) {
      fallbackTitle = fallbackTitle.substring(0, 30) + '...';
    }

    res.json({ title: fallbackTitle || 'New Chat' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

