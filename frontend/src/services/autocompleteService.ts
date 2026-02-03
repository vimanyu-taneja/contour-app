/**
 * autocompleteService.ts
 *
 * Service for managing LaTeX autocomplete suggestions.
 * Features: LRU caching, debouncing, request cancellation, and SSE streaming.
 */

const API_BASE_URL = 'http://localhost:3001';
const AUTOCOMPLETE_ENDPOINT = '/ai/autocomplete';

/** Maximum number of cached completions per document */
const MAX_CACHE_SIZE = 20;

/** Debounce delay in milliseconds */
const DEBOUNCE_DELAY = 300;

/**
 * Simple LRU Cache implementation for autocomplete results
 */
class LRUCache<K, V> {
  private cache = new Map<K, V>();
  private maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // Move to end (most recently used)
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    // Delete existing to update position
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    // Evict oldest if at capacity
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, value);
  }

  has(key: K): boolean {
    return this.cache.has(key);
  }

  clear(): void {
    this.cache.clear();
  }
}

/**
 * Autocomplete request context
 */
export interface AutocompleteContext {
  prefix: string;
  suffix: string;
  lineNumber: number;
  column: number;
}

/**
 * Autocomplete result
 */
export interface AutocompleteResult {
  completion: string;
  fromCache: boolean;
}

/**
 * AutocompleteService manages LLM-powered code completions
 */
class AutocompleteService {
  private cache = new LRUCache<string, string>(MAX_CACHE_SIZE);
  private pendingRequest: AbortController | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastRequestId = 0;

  /**
   * Generate a cache key from the context
   * Uses the last N characters of prefix for better cache hit rates
   */
  private getCacheKey(context: AutocompleteContext): string {
    // Use last 500 chars of prefix, trimmed
    const normalizedPrefix = context.prefix.trim().slice(-500);
    return normalizedPrefix;
  }

  /**
   * Cancel any pending autocomplete request
   */
  cancelPending(): void {
    if (this.pendingRequest) {
      this.pendingRequest.abort();
      this.pendingRequest = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  /**
   * Clear the completion cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get autocomplete suggestion for the given context
   * Returns null if no suggestion available
   */
  async getCompletion(
    context: AutocompleteContext
  ): Promise<AutocompleteResult | null> {
    const cacheKey = this.getCacheKey(context);

    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { completion: cached, fromCache: true };
    }

    // Cancel any pending request
    this.cancelPending();

    // Create new abort controller for this request
    const abortController = new AbortController();
    this.pendingRequest = abortController;
    const requestId = ++this.lastRequestId;

    return new Promise((resolve) => {
      // Debounce the actual API call
      this.debounceTimer = setTimeout(async () => {
        // Check if this request is still valid
        if (requestId !== this.lastRequestId) {
          resolve(null);
          return;
        }

        try {
          const completion = await this.fetchCompletion(
            context,
            abortController.signal
          );

          // Check if request was cancelled during fetch
          if (requestId !== this.lastRequestId || !completion) {
            resolve(null);
            return;
          }

          // Cache the result
          this.cache.set(cacheKey, completion);
          resolve({ completion, fromCache: false });
        } catch (error) {
          // Silently handle abort errors
          if (error instanceof Error && error.name === 'AbortError') {
            resolve(null);
            return;
          }
          console.error('Autocomplete error:', error);
          resolve(null);
        } finally {
          if (this.pendingRequest === abortController) {
            this.pendingRequest = null;
          }
        }
      }, DEBOUNCE_DELAY);
    });
  }

  /**
   * Fetch completion from the backend API via SSE
   */
  private async fetchCompletion(
    context: AutocompleteContext,
    signal: AbortSignal
  ): Promise<string | null> {
    const response = await fetch(`${API_BASE_URL}${AUTOCOMPLETE_ENDPOINT}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prefix: context.prefix,
        suffix: context.suffix,
      }),
      signal,
    });

    if (!response.ok) {
      return null;
    }

    // Read SSE stream
    const reader = response.body?.getReader();
    if (!reader) {
      return null;
    }

    const decoder = new TextDecoder();
    let completion = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'token') {
                completion += data.content;
              } else if (data.type === 'done') {
                return completion || data.completion || null;
              } else if (data.type === 'error') {
                console.error('Autocomplete API error:', data.error);
                return null;
              }
            } catch {
              // Ignore JSON parse errors for incomplete chunks
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return completion || null;
  }

  /**
   * Post-process the completion to clean up common issues
   */
  static cleanCompletion(completion: string, context: AutocompleteContext): string {
    let cleaned = completion;

    // Remove any leading whitespace if prefix doesn't end with whitespace
    if (!context.prefix.endsWith(' ') && !context.prefix.endsWith('\n')) {
      cleaned = cleaned.trimStart();
    }

    // Limit to reasonable length (stop at natural breakpoints)
    const lines = cleaned.split('\n');
    if (lines.length > 5) {
      // Find a good stopping point
      let stopIndex = 5;
      for (let i = 0; i < Math.min(lines.length, 5); i++) {
        const line = lines[i];
        // Stop at end of environment, sentence, or empty line
        if (line.includes('\\end{') || line.trim() === '' || line.endsWith('.')) {
          stopIndex = i + 1;
          break;
        }
      }
      cleaned = lines.slice(0, stopIndex).join('\n');
    }

    // Remove unbalanced braces at the end
    cleaned = AutocompleteService.removeUnbalancedBraces(cleaned);

    return cleaned;
  }

  /**
   * Remove unbalanced closing braces/brackets from the end
   */
  private static removeUnbalancedBraces(text: string): string {
    const stack: string[] = [];
    const pairs: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
    const closers = new Set(Object.values(pairs));

    for (const char of text) {
      if (char in pairs) {
        stack.push(pairs[char]);
      } else if (closers.has(char)) {
        if (stack.length > 0 && stack[stack.length - 1] === char) {
          stack.pop();
        }
      }
    }

    // If there are unclosed openers, we're fine
    // If the text ends with unmatched closers, trim them
    let result = text;
    while (result.length > 0) {
      const lastChar = result[result.length - 1];
      if (closers.has(lastChar) && !stack.includes(lastChar)) {
        // Check if this closer has a matching opener
        let hasOpener = false;
        const opener = Object.entries(pairs).find(([, v]) => v === lastChar)?.[0];
        if (opener) {
          let count = 0;
          for (const char of result) {
            if (char === opener) count++;
            if (char === lastChar) count--;
          }
          hasOpener = count >= 0;
        }
        if (!hasOpener) {
          result = result.slice(0, -1);
        } else {
          break;
        }
      } else {
        break;
      }
    }

    return result;
  }
}

// Export the class for static method access and singleton instance
export { AutocompleteService };
export const autocompleteService = new AutocompleteService();
