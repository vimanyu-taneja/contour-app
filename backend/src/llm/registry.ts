/**
 * registry.ts
 *
 * Central provider registry for LLM providers.
 * Allows registering and retrieving providers by name.
 */

import { LlmProvider } from './types';

/**
 * Factory function type for creating LLM providers.
 */
export type ProviderFactory = () => LlmProvider;

/**
 * Provider registry - maps provider names to their factory functions.
 */
const providerRegistry = new Map<string, ProviderFactory>();

/**
 * The default provider name.
 */
let defaultProviderName: string | null = null;

/**
 * Register a provider factory with a given name.
 * @param name - Unique identifier for the provider (e.g., 'anthropic', 'openai')
 * @param factory - Factory function that creates the provider instance
 */
export function registerProvider(name: string, factory: ProviderFactory): void {
  providerRegistry.set(name, factory);
}

/**
 * Set the default provider by name.
 * The provider must already be registered.
 * @param name - Name of the registered provider to use as default
 */
export function setDefaultProvider(name: string): void {
  if (!providerRegistry.has(name)) {
    throw new Error(`Provider '${name}' is not registered`);
  }
  defaultProviderName = name;
}

/**
 * Get a provider by name.
 * @param name - Name of the registered provider
 * @returns The LLM provider instance
 */
export function getProvider(name: string): LlmProvider {
  const factory = providerRegistry.get(name);
  if (!factory) {
    throw new Error(`Provider '${name}' is not registered`);
  }
  return factory();
}

/**
 * Get the default provider.
 * @returns The default LLM provider instance
 */
export function getDefaultProvider(): LlmProvider {
  if (!defaultProviderName) {
    throw new Error('No default provider has been set');
  }
  return getProvider(defaultProviderName);
}

/**
 * Get all registered provider names.
 * @returns Array of registered provider names
 */
export function getRegisteredProviders(): string[] {
  return Array.from(providerRegistry.keys());
}

/**
 * Get the default provider name.
 * @returns The default provider name, or null if not set
 */
export function getDefaultProviderName(): string | null {
  return defaultProviderName;
}

/**
 * Check if a provider is registered.
 * @param name - Name of the provider to check
 * @returns True if the provider is registered
 */
export function isProviderRegistered(name: string): boolean {
  return providerRegistry.has(name);
}
