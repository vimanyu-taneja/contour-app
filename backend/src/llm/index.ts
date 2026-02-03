/**
 * llm/index.ts
 *
 * LLM module exports and provider initialization.
 * Sets up the provider registry with default providers.
 */

// Types
export type { LlmProvider, ChatMessage, ChatOptions, StreamEvent, Tool } from './types';
export type { ProviderFactory } from './registry';

// Registry functions
export {
  registerProvider,
  setDefaultProvider,
  getProvider,
  getDefaultProvider,
  getRegisteredProviders,
  getDefaultProviderName,
  isProviderRegistered,
} from './registry';

// Provider factories (for direct use if needed)
export { createAnthropicProvider, ANTHROPIC_PROVIDER_NAME } from './anthropic';

// ============================================================
// Provider Registration
// ============================================================
// Register all built-in providers here.
// To add a new provider:
// 1. Create a new file (e.g., openai.ts) implementing LlmProvider
// 2. Export a factory function and provider name constant
// 3. Import and register it below
// ============================================================

import { registerProvider, setDefaultProvider } from './registry';
import { createAnthropicProvider, ANTHROPIC_PROVIDER_NAME } from './anthropic';

// Register Anthropic provider
registerProvider(ANTHROPIC_PROVIDER_NAME, createAnthropicProvider);

// Set Anthropic as the default provider
setDefaultProvider(ANTHROPIC_PROVIDER_NAME);
