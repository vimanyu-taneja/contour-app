/**
 * test-anthropic.ts
 *
 * Simple test script to verify Anthropic provider streaming.
 * Run with: npx ts-node src/llm/test-anthropic.ts
 *
 * Requires ANTHROPIC_API_KEY environment variable.
 */

import {
  getDefaultProvider,
  getRegisteredProviders,
  getDefaultProviderName,
  ChatMessage,
} from './index';

async function main() {
  console.log('Testing LLM Provider Registry...\n');

  // Show registered providers
  console.log('Registered providers:', getRegisteredProviders());
  console.log('Default provider:', getDefaultProviderName());
  console.log('');

  try {
    // Get the default provider (Anthropic)
    const provider = getDefaultProvider();

    const messages: ChatMessage[] = [
      { role: 'user', content: 'Say "Hello, Contour!" and nothing else.' },
    ];

    console.log('Streaming response:');
    console.log('---');

    for await (const event of provider.sendChat(messages, { maxTokens: 100 })) {
      if (event.type === 'text') {
        process.stdout.write(event.content);
      } else if (event.type === 'tool_use_start') {
        console.log(`\n[Tool: ${event.name}]`);
      } else if (event.type === 'tool_use_end') {
        console.log(`[Tool ${event.name} complete]`);
      }
    }

    console.log('\n---');
    console.log('\nTest passed: Streaming works!');
  } catch (error) {
    console.error('Test failed:', error);
    process.exit(1);
  }
}

main();
