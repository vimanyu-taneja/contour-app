/**
 * MarkdownRenderer.tsx
 *
 * Renders markdown content with syntax-highlighted code blocks.
 * Used for AI chat responses in a Cursor/Claude Code-like experience.
 */

import { useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { CheckIcon, CopyIcon } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  /** Hide LaTeX/tex code blocks (when showing diff separately) */
  hideLatexBlocks?: boolean;
}

// Code block component with copy button
function CodeBlock({
  language,
  value,
}: {
  language: string | undefined;
  value: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [value]);

  // Detect dark mode
  const isDark = document.documentElement.classList.contains('dark');

  // Map common language aliases
  const normalizedLang = language?.toLowerCase() || 'text';
  const langMap: Record<string, string> = {
    latex: 'latex',
    tex: 'latex',
    js: 'javascript',
    ts: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
  };
  const syntaxLang = langMap[normalizedLang] || normalizedLang;

  return (
    <div className="code-block relative group my-2 rounded-sharp overflow-hidden border border-border">
      {/* Language label and copy button */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-surface-muted border-b border-border">
        <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="p-1 rounded-xs text-text-subtle hover:text-text hover:bg-background transition-colors"
          title="Copy code"
        >
          {copied ? (
            <CheckIcon className="w-3.5 h-3.5 text-success" />
          ) : (
            <CopyIcon className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Code content */}
      <SyntaxHighlighter
        language={syntaxLang}
        style={isDark ? oneDark : oneLight}
        customStyle={{
          margin: 0,
          padding: '12px',
          fontSize: '12px',
          lineHeight: '1.5',
          background: 'var(--c-surface)',
          borderRadius: 0,
        }}
        codeTagProps={{
          style: {
            fontFamily: 'var(--font-family-mono)',
          },
        }}
      >
        {value}
      </SyntaxHighlighter>
    </div>
  );
}

// Preprocess content to fix common markdown issues
function preprocessMarkdown(content: string): string {
  // Convert inline bullet characters to proper markdown lists
  // Handles: "• item1 • item2" -> "\n- item1\n- item2"
  let processed = content;

  // Replace bullet characters (•, ‣, ⁃) followed by text with proper markdown
  // First, handle cases where bullets are on their own lines
  processed = processed.replace(/^[•‣⁃]\s*/gm, '- ');

  // Then handle inline bullets (• item • item) by adding newlines
  processed = processed.replace(/\s*[•‣⁃]\s+/g, '\n- ');

  // Clean up any double newlines that might have been created
  processed = processed.replace(/\n{3,}/g, '\n\n');

  // Ensure list starts on its own line
  processed = processed.replace(/([^\n])\n- /g, '$1\n\n- ');

  return processed.trim();
}

export default function MarkdownRenderer({ content, className = '', hideLatexBlocks = false }: MarkdownRendererProps) {
  // Don't render if content is empty
  if (!content || !content.trim()) {
    return null;
  }

  // Preprocess content to fix common formatting issues
  const processedContent = preprocessMarkdown(content);

  return (
    <div className={`prose-chat ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Code blocks
          code({ node, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const isInline = !match && !className;

            if (isInline) {
              // Inline code
              return (
                <code
                  className="inline-code px-1 py-0.5 rounded-xs bg-surface-muted text-accent font-mono text-[0.9em]"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            // Hide latex/tex code blocks when hideLatexBlocks is true
            const language = match?.[1]?.toLowerCase();
            if (hideLatexBlocks && (language === 'latex' || language === 'tex')) {
              return null;
            }

            // Code block
            return (
              <CodeBlock
                language={match?.[1]}
                value={String(children).replace(/\n$/, '')}
              />
            );
          },

          // Pre wrapper - filter out latex blocks here too
          pre({ children, ...props }) {
            // Check if children is a code element with latex/tex language
            if (hideLatexBlocks && children) {
              const child = Array.isArray(children) ? children[0] : children;
              if (child && typeof child === 'object' && 'props' in child) {
                const childProps = child.props as { className?: string };
                const className = childProps.className || '';
                if (/language-(latex|tex)/i.test(className)) {
                  return null;
                }
              }
            }
            return <pre {...props}>{children}</pre>;
          },

          // Paragraphs
          p({ children }) {
            return <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>;
          },

          // Headers
          h1({ children }) {
            return <h1 className="text-lg font-semibold mt-4 mb-2 text-text">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="text-base font-semibold mt-3 mb-2 text-text">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="text-sm font-semibold mt-2 mb-1 text-text">{children}</h3>;
          },

          // Lists
          ul({ children }) {
            return (
              <ul className="my-2 ml-4" style={{ display: 'block', listStyleType: 'disc', paddingLeft: '1rem' }}>
                {children}
              </ul>
            );
          },
          ol({ children }) {
            return (
              <ol className="my-2 ml-4" style={{ display: 'block', listStyleType: 'decimal', paddingLeft: '1rem' }}>
                {children}
              </ol>
            );
          },
          li({ children }) {
            return (
              <li className="text-text" style={{ display: 'list-item', marginBottom: '0.25rem' }}>
                {children}
              </li>
            );
          },

          // Links
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-strong underline underline-offset-2"
              >
                {children}
              </a>
            );
          },

          // Blockquotes
          blockquote({ children }) {
            return (
              <blockquote className="border-l-2 border-accent pl-3 my-2 text-text-muted italic">
                {children}
              </blockquote>
            );
          },

          // Horizontal rules
          hr() {
            return <hr className="my-3 border-border" />;
          },

          // Strong/Bold
          strong({ children }) {
            return <strong className="font-semibold text-text">{children}</strong>;
          },

          // Emphasis/Italic
          em({ children }) {
            return <em className="italic">{children}</em>;
          },

          // Tables
          table({ children }) {
            return (
              <div className="my-2 overflow-x-auto">
                <table className="min-w-full border border-border rounded-sharp overflow-hidden">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-surface-muted">{children}</thead>;
          },
          th({ children }) {
            return (
              <th className="px-3 py-1.5 text-left text-xs font-medium text-text border-b border-border">
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td className="px-3 py-1.5 text-sm text-text border-b border-border">
                {children}
              </td>
            );
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}

// Helper function to check if content has a latex code block
export function hasLatexCodeBlock(content: string): boolean {
  return /```(?:latex|tex)\s*\n[\s\S]*?```/i.test(content);
}
