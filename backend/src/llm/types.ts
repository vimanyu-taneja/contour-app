/**
 * types.ts
 *
 * Core types for LLM provider abstraction.
 */

/**
 * A single chat message.
 */
export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

/**
 * Tool definition for the LLM.
 */
export type Tool = {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
};

/**
 * Options for chat completion.
 */
export type ChatOptions = {
  model?: string;
  maxTokens?: number;
  systemPrompt?: string;
  tools?: Tool[];
};

/**
 * Streaming event types from the LLM.
 */
export type StreamEvent =
  | { type: 'text'; content: string }
  | { type: 'tool_use_start'; id: string; name: string }
  | { type: 'tool_use_delta'; content: string }
  | { type: 'tool_use_end'; id: string; name: string; input: unknown }
  | { type: 'done' };

/**
 * Generic LLM provider interface.
 * All providers must implement this interface.
 */
export interface LlmProvider {
  /**
   * Send a chat request and receive a streaming response.
   * @param messages - The conversation history
   * @param options - Optional configuration
   * @returns An async iterable of stream events
   */
  sendChat(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<StreamEvent>;
}
