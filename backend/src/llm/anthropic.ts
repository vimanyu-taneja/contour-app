/**
 * anthropic.ts
 *
 * Anthropic LLM provider implementation.
 * Uses the Anthropic Messages API with streaming and tool use support.
 */

import Anthropic from '@anthropic-ai/sdk';
import { LlmProvider, ChatMessage, ChatOptions, StreamEvent } from './types';

/**
 * Provider name constant for registration.
 */
export const ANTHROPIC_PROVIDER_NAME = 'anthropic';

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';
const DEFAULT_MAX_TOKENS = 4096;

/**
 * Create an Anthropic LLM provider.
 * Reads API key from ANTHROPIC_API_KEY environment variable.
 */
export function createAnthropicProvider(): LlmProvider {
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is required');
  }

  const client = new Anthropic({ apiKey });

  return {
    async *sendChat(
      messages: ChatMessage[],
      options?: ChatOptions
    ): AsyncIterable<StreamEvent> {
      const model = options?.model || DEFAULT_MODEL;
      const maxTokens = options?.maxTokens || DEFAULT_MAX_TOKENS;

      // Adapt messages to Anthropic format
      const anthropicMessages: Anthropic.MessageParam[] = messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      // Build request params
      const params: Anthropic.MessageCreateParams = {
        model,
        max_tokens: maxTokens,
        messages: anthropicMessages,
      };

      // Add system prompt if provided
      if (options?.systemPrompt) {
        params.system = options.systemPrompt;
      }

      // Add tools if provided
      if (options?.tools && options.tools.length > 0) {
        params.tools = options.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.input_schema as Anthropic.Tool['input_schema'],
        }));
      }

      // Create streaming message
      const stream = await client.messages.stream(params);

      // Track current tool use state
      let currentToolId: string | null = null;
      let currentToolName: string | null = null;
      let currentToolInput = '';

      // Yield events as they arrive
      for await (const event of stream) {
        if (event.type === 'content_block_start') {
          if (event.content_block.type === 'tool_use') {
            currentToolId = event.content_block.id;
            currentToolName = event.content_block.name;
            currentToolInput = '';
            yield {
              type: 'tool_use_start',
              id: currentToolId,
              name: currentToolName,
            };
          }
        } else if (event.type === 'content_block_delta') {
          if (event.delta.type === 'text_delta') {
            yield { type: 'text', content: event.delta.text };
          } else if (event.delta.type === 'input_json_delta') {
            currentToolInput += event.delta.partial_json;
            yield { type: 'tool_use_delta', content: event.delta.partial_json };
          }
        } else if (event.type === 'content_block_stop') {
          if (currentToolId && currentToolName) {
            // Parse the accumulated JSON input
            let parsedInput: unknown = null;
            try {
              parsedInput = JSON.parse(currentToolInput);
            } catch {
              parsedInput = currentToolInput;
            }
            yield {
              type: 'tool_use_end',
              id: currentToolId,
              name: currentToolName,
              input: parsedInput,
            };
            currentToolId = null;
            currentToolName = null;
            currentToolInput = '';
          }
        }
      }

      yield { type: 'done' };
    },
  };
}
