/**
 * Server Module Unit Tests
 *
 * Comprehensive tests for the server-side AI-powered UI generation APIs.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createUIGenerator,
  createGenerateHandler,
  createStreamHandler,
  type UIGenerator,
  type GenerateOptions,
  type UIGeneratorConfig,
} from './index';

// ============================================================================
// Mock Data
// ============================================================================

const mockUI = {
  tag: 'div',
  className: 'p-4 bg-white rounded-lg',
  children: [
    { tag: 'h1', className: 'text-2xl font-bold', children: 'Hello World' },
  ],
};

const mockStyleNamespace = {
  id: 'test-style',
  name: 'Test Style',
  tokens: {
    card: {
      name: 'Card',
      classes: 'bg-white rounded-lg shadow-md p-4',
      description: 'Card component styles',
    },
    button: {
      name: 'Button',
      classes: 'px-4 py-2 rounded bg-blue-500 text-white',
    },
  },
};

const mockUsage = {
  input_tokens: 100,
  output_tokens: 200,
};

// ============================================================================
// Mock Anthropic Client Factory
// ============================================================================

function createMockAnthropicClient(overrides: {
  createResponse?: Partial<{
    stop_reason: string;
    content: Array<{ type: string; input?: unknown }>;
    usage: { input_tokens: number; output_tokens: number };
  }>;
  streamResponse?: {
    finalMessage: () => Promise<{
      content: Array<{ type: string; input?: unknown }>;
      usage: { input_tokens: number; output_tokens: number };
    }>;
    on: (event: string, callback: (data: unknown) => void) => void;
  };
  shouldThrow?: Error;
} = {}) {
  const defaultCreateResponse = {
    stop_reason: 'end_turn',
    content: [
      {
        type: 'tool_use',
        input: { ui: mockUI },
      },
    ],
    usage: mockUsage,
  };

  const defaultStreamResponse = {
    finalMessage: vi.fn().mockResolvedValue({
      content: [{ type: 'tool_use', input: { ui: mockUI } }],
      usage: mockUsage,
    }),
    on: vi.fn(),
  };

  return {
    messages: {
      create: vi.fn().mockImplementation(async () => {
        if (overrides.shouldThrow) {
          throw overrides.shouldThrow;
        }
        return { ...defaultCreateResponse, ...overrides.createResponse };
      }),
      stream: vi.fn().mockReturnValue(overrides.streamResponse || defaultStreamResponse),
    },
  };
}

// ============================================================================
// createUIGenerator Tests
// ============================================================================

describe('createUIGenerator', () => {
  describe('factory function', () => {
    it('should create a generator with default config', () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      expect(generator).toBeDefined();
      expect(generator.generateUI).toBeInstanceOf(Function);
      expect(generator.streamUI).toBeInstanceOf(Function);
      expect(generator.streamUIWithCallback).toBeInstanceOf(Function);
      expect(generator.generateStyle).toBeInstanceOf(Function);
    });

    it('should use provided client', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({ prompt: 'Create a button' });

      expect(mockClient.messages.create).toHaveBeenCalled();
    });

    it('should use custom default model', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({
        client: mockClient as any,
        defaultModel: 'claude-sonnet-4',
      });

      await generator.generateUI({ prompt: 'Create a button' });

      expect(mockClient.messages.create).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'claude-sonnet-4',
        })
      );
    });

    it('should use custom default max tokens', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({
        client: mockClient as any,
        defaultMaxTokens: 4096,
      });

      await generator.generateUI({ prompt: 'Create a button' });

      expect(mockClient.messages.create).toHaveBeenCalledWith(
        expect.objectContaining({
          max_tokens: 4096,
        })
      );
    });
  });

  // ============================================================================
  // generateUI Tests
  // ============================================================================

  describe('generateUI', () => {
    it('should generate UI successfully', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const result = await generator.generateUI({ prompt: 'Create a login form' });

      expect(result.ui).toEqual(mockUI);
      expect(result.usage.inputTokens).toBe(100);
      expect(result.usage.outputTokens).toBe(200);
      expect(result.timing.totalMs).toBeGreaterThanOrEqual(0);
      expect(result.timing.totalSeconds).toBeGreaterThanOrEqual(0);
    });

    it('should use specified model over default', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a button',
        model: 'claude-opus-4',
      });

      expect(mockClient.messages.create).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'claude-opus-4',
        })
      );
    });

    it('should use specified maxTokens over default', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a button',
        maxTokens: 2048,
      });

      expect(mockClient.messages.create).toHaveBeenCalledWith(
        expect.objectContaining({
          max_tokens: 2048,
        })
      );
    });

    it('should throw error when response is truncated', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: { stop_reason: 'max_tokens' },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a complex UI' })).rejects.toThrow(
        'Response truncated'
      );
    });

    it('should throw error when no tool use in response', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: { content: [{ type: 'text' }] },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a button' })).rejects.toThrow(
        'No tool use in response'
      );
    });

    it('should throw error when UI data is missing', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: { content: [{ type: 'tool_use', input: {} }] },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a button' })).rejects.toThrow(
        'Tool use found but UI data is missing'
      );
    });

    it('should include userBehavior in system prompt', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a button',
        userBehavior: {
          colorScheme: 'dark',
          device: 'mobile',
          locale: 'zh-CN',
        },
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('Color Scheme: dark');
      expect(call.system).toContain('Device: mobile');
      expect(call.system).toContain('Locale: zh-CN');
    });

    it('should include styleNamespace tokens in system prompt', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a card',
        styleNamespace: mockStyleNamespace as any,
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('AVAILABLE STYLE TOKENS');
      expect(call.system).toContain('$card');
      expect(call.system).toContain('$button');
    });

    it('should include custom handlers in system prompt', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a form',
        availableHandlers: ['onCustomSubmit', 'onCustomChange'],
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('onCustomSubmit');
      expect(call.system).toContain('onCustomChange');
    });

    it('should include systemPromptAdditions', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a card',
        systemPromptAdditions: 'CUSTOM RULE: Always use rounded corners.',
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('CUSTOM RULE: Always use rounded corners.');
    });

    it('should handle UI returned as string (JSON)', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [
            {
              type: 'tool_use',
              input: { ui: JSON.stringify(mockUI) },
            },
          ],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const result = await generator.generateUI({ prompt: 'Create a button' });

      expect(result.ui).toEqual(mockUI);
    });

    it('should handle UI string with extra content after JSON', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [
            {
              type: 'tool_use',
              input: { ui: JSON.stringify(mockUI) + '\n\nHere is the UI component.' },
            },
          ],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const result = await generator.generateUI({ prompt: 'Create a button' });

      expect(result.ui).toEqual(mockUI);
    });

    it('should throw error for invalid JSON string', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [
            {
              type: 'tool_use',
              input: { ui: 'not valid json at all' },
            },
          ],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a button' })).rejects.toThrow(
        'Invalid UI JSON returned by Claude'
      );
    });

    it('should throw error for non-object, non-string UI', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [
            {
              type: 'tool_use',
              input: { ui: 12345 },
            },
          ],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a button' })).rejects.toThrow(
        'UI is neither object nor string'
      );
    });

    it('should handle API errors gracefully', async () => {
      const mockClient = createMockAnthropicClient({
        shouldThrow: new Error('API rate limit exceeded'),
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateUI({ prompt: 'Create a button' })).rejects.toThrow(
        'API rate limit exceeded'
      );
    });

    it('should handle userBehavior with only colorScheme', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateUI({
        prompt: 'Create a button',
        userBehavior: { colorScheme: 'light' },
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('Color Scheme: light');
      expect(call.system).toContain('Device: desktop');
    });

    it('should handle styleNamespace token without description', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const styleWithNoDesc = {
        id: 'test',
        name: 'Test',
        tokens: {
          card: {
            name: 'Card',
            classes: 'bg-white rounded-lg shadow-md p-4 hover:shadow-lg transition-shadow duration-200',
          },
        },
      };

      await generator.generateUI({
        prompt: 'Create a card',
        styleNamespace: styleWithNoDesc as any,
      });

      const call = mockClient.messages.create.mock.calls[0][0];
      // When no description, it uses the first 50 chars of classes + '...'
      expect(call.system).toContain('$card: bg-white rounded-lg shadow-md p-4 hover:shadow-lg ...');
    });
  });

  // ============================================================================
  // streamUI Tests
  // ============================================================================

  describe('streamUI', () => {
    it('should return a ReadableStream', () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });

      expect(stream).toBeInstanceOf(ReadableStream);
    });

    it('should stream UI via JSONL patches', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      const chunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value));
      }

      const output = chunks.join('');
      const lines = output.trim().split('\n');

      // Should have at least init and done patches
      expect(lines.length).toBeGreaterThanOrEqual(2);

      // Parse and verify patches
      const patches = lines.map((line) => JSON.parse(line));
      const initPatch = patches.find((p) => p.op === 'init');
      const donePatch = patches.find((p) => p.op === 'done');

      expect(initPatch).toBeDefined();
      expect(initPatch.value).toEqual(mockUI);
      expect(donePatch).toBeDefined();
      expect(donePatch.usage).toEqual({ inputTokens: 100, outputTokens: 200 });
    });

    it('should handle streaming errors', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockRejectedValue(new Error('Stream error')),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      const chunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value));
      }

      const output = chunks.join('');
      expect(output).toContain('"op":"error"');
      expect(output).toContain('Stream error');
    });

    it('should handle non-Error exceptions', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockRejectedValue('String error'),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      const chunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value));
      }

      const output = chunks.join('');
      expect(output).toContain('"op":"error"');
      expect(output).toContain('Unknown error');
    });

    it('should use specified model and maxTokens', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({
        prompt: 'Create a button',
        model: 'claude-opus-4',
        maxTokens: 2048,
      });

      // Consume the stream to trigger the call
      const reader = stream.getReader();
      while (!(await reader.read()).done);

      expect(mockClient.messages.stream).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'claude-opus-4',
          max_tokens: 2048,
        })
      );
    });

    it('should handle missing UI in tool use', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'tool_use', input: {} }],
          usage: mockUsage,
        }),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      const chunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value));
      }

      const output = chunks.join('');
      // Should only have done patch, no init
      expect(output).toContain('"op":"done"');
    });

    it('should handle no tool use in response', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'text', text: 'Hello' }],
          usage: mockUsage,
        }),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      const chunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value));
      }

      const output = chunks.join('');
      // Should only have done patch
      expect(output).toContain('"op":"done"');
      expect(output).not.toContain('"op":"init"');
    });

    it('should call inputJson handler for progressive streaming', async () => {
      let inputJsonHandler: ((json: string) => void) | null = null;

      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'tool_use', input: { ui: mockUI } }],
          usage: mockUsage,
        }),
        on: vi.fn().mockImplementation((event: string, callback: (data: unknown) => void) => {
          if (event === 'inputJson') {
            inputJsonHandler = callback as (json: string) => void;
          }
        }),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });

      // Start reading to trigger the stream
      const reader = stream.getReader();

      // Wait a tick for stream to set up handlers
      await new Promise((r) => setTimeout(r, 10));

      // Simulate inputJson events
      if (inputJsonHandler) {
        inputJsonHandler('{"ui":');
        inputJsonHandler('{"tag":"div"}}');
      }

      // Consume rest of stream
      while (!(await reader.read()).done);

      expect(mockStreamResponse.on).toHaveBeenCalledWith('text', expect.any(Function));
      expect(mockStreamResponse.on).toHaveBeenCalledWith('inputJson', expect.any(Function));
    });

    it('should handle inputJson with escaped characters and quotes', async () => {
      let inputJsonHandler: ((json: string) => void) | null = null;

      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'tool_use', input: { ui: mockUI } }],
          usage: mockUsage,
        }),
        on: vi.fn().mockImplementation((event: string, callback: (data: unknown) => void) => {
          if (event === 'inputJson') {
            inputJsonHandler = callback as (json: string) => void;
          }
        }),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();

      // Wait for stream to set up handlers
      await new Promise((r) => setTimeout(r, 10));

      // Simulate inputJson events with escaped characters
      if (inputJsonHandler) {
        // Send JSON with escaped quotes and backslashes
        inputJsonHandler('{"ui":{"tag":"div","props":{"data-test":"value \\"with\\" quotes"}}}');
      }

      // Consume stream
      while (!(await reader.read()).done);

      expect(mockStreamResponse.on).toHaveBeenCalledWith('inputJson', expect.any(Function));
    });

    it('should handle progressive JSON depth tracking in inputJson', async () => {
      let inputJsonHandler: ((json: string) => void) | null = null;

      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'tool_use', input: { ui: mockUI } }],
          usage: mockUsage,
        }),
        on: vi.fn().mockImplementation((event: string, callback: (data: unknown) => void) => {
          if (event === 'inputJson') {
            inputJsonHandler = callback as (json: string) => void;
          }
        }),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const stream = generator.streamUI({ prompt: 'Create a button' });
      const reader = stream.getReader();

      await new Promise((r) => setTimeout(r, 10));

      // Simulate progressive JSON chunks with nested objects and arrays
      if (inputJsonHandler) {
        inputJsonHandler('{');
        inputJsonHandler('"ui":{');
        inputJsonHandler('"tag":"div",');
        inputJsonHandler('"children":[');
        inputJsonHandler('{"tag":"span"}');
        inputJsonHandler(']}}');
      }

      // Consume stream
      while (!(await reader.read()).done);

      expect(mockStreamResponse.on).toHaveBeenCalledWith('inputJson', expect.any(Function));
    });
  });

  // ============================================================================
  // streamUIWithCallback Tests
  // ============================================================================

  describe('streamUIWithCallback', () => {
    it('should call callback with init and done patches', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      const patches: any[] = [];
      await generator.streamUIWithCallback({ prompt: 'Create a button' }, (patch) => {
        patches.push(patch);
      });

      expect(patches).toHaveLength(2);
      expect(patches[0].op).toBe('init');
      expect(patches[0].value).toEqual(mockUI);
      expect(patches[1].op).toBe('done');
      expect(patches[1].usage).toEqual({ inputTokens: 100, outputTokens: 200 });
    });

    it('should call callback with error on failure', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockRejectedValue(new Error('API error')),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const patches: any[] = [];
      await generator.streamUIWithCallback({ prompt: 'Create a button' }, (patch) => {
        patches.push(patch);
      });

      expect(patches).toHaveLength(1);
      expect(patches[0].op).toBe('error');
      expect(patches[0].message).toBe('API error');
    });

    it('should handle non-Error exceptions', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockRejectedValue('String error'),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const patches: any[] = [];
      await generator.streamUIWithCallback({ prompt: 'Create a button' }, (patch) => {
        patches.push(patch);
      });

      expect(patches).toHaveLength(1);
      expect(patches[0].op).toBe('error');
      expect(patches[0].message).toBe('Unknown error');
    });

    it('should use specified model and maxTokens', async () => {
      const mockClient = createMockAnthropicClient();
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.streamUIWithCallback(
        {
          prompt: 'Create a button',
          model: 'claude-opus-4',
          maxTokens: 2048,
        },
        () => {}
      );

      expect(mockClient.messages.stream).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'claude-opus-4',
          max_tokens: 2048,
        })
      );
    });

    it('should handle missing UI in tool use', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'tool_use', input: {} }],
          usage: mockUsage,
        }),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const patches: any[] = [];
      await generator.streamUIWithCallback({ prompt: 'Create a button' }, (patch) => {
        patches.push(patch);
      });

      // Should only have done, no init
      expect(patches).toHaveLength(1);
      expect(patches[0].op).toBe('done');
    });

    it('should handle no tool use in response', async () => {
      const mockStreamResponse = {
        finalMessage: vi.fn().mockResolvedValue({
          content: [{ type: 'text', text: 'Hello' }],
          usage: mockUsage,
        }),
        on: vi.fn(),
      };
      const mockClient = createMockAnthropicClient({
        streamResponse: mockStreamResponse,
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const patches: any[] = [];
      await generator.streamUIWithCallback({ prompt: 'Create a button' }, (patch) => {
        patches.push(patch);
      });

      // Should only have done, no init
      expect(patches).toHaveLength(1);
      expect(patches[0].op).toBe('done');
    });
  });

  // ============================================================================
  // generateStyle Tests
  // ============================================================================

  describe('generateStyle', () => {
    const mockStyleResponse = {
      id: 'modern-minimal',
      name: 'Modern Minimal',
      tokens: {
        card: { name: 'Card', classes: 'bg-white rounded-lg shadow' },
        button: { name: 'Button', classes: 'px-4 py-2 bg-blue-500' },
      },
    };

    it('should generate style tokens successfully', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [
            {
              type: 'tool_use',
              input: { namespace: mockStyleResponse },
            },
          ],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      const result = await generator.generateStyle('Modern minimal design');

      expect(result.namespace.id).toBe('modern-minimal');
      expect(result.namespace.name).toBe('Modern Minimal');
      expect(result.namespace.tokens).toBeDefined();
      expect(result.namespace.sourcePrompt).toBe('Modern minimal design');
      expect(result.namespace.metadata?.generatedAt).toBeDefined();
      expect(result.usage.inputTokens).toBe(100);
      expect(result.usage.outputTokens).toBe(200);
    });

    it('should use specified model', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [{ type: 'tool_use', input: { namespace: mockStyleResponse } }],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateStyle('Modern design', { model: 'claude-opus-4' });

      expect(mockClient.messages.create).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'claude-opus-4',
        })
      );
    });

    it('should include colorScheme in system prompt', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [{ type: 'tool_use', input: { namespace: mockStyleResponse } }],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateStyle('Design', { colorScheme: 'dark' });

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('COLOR SCHEME: dark');
    });

    it('should use default colorScheme when not specified', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: {
          content: [{ type: 'tool_use', input: { namespace: mockStyleResponse } }],
        },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await generator.generateStyle('Design');

      const call = mockClient.messages.create.mock.calls[0][0];
      expect(call.system).toContain('COLOR SCHEME: both light and dark modes');
    });

    it('should throw error when no tool use in response', async () => {
      const mockClient = createMockAnthropicClient({
        createResponse: { content: [{ type: 'text' }] },
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateStyle('Design')).rejects.toThrow('No tool use in response');
    });

    it('should handle API errors', async () => {
      const mockClient = createMockAnthropicClient({
        shouldThrow: new Error('API error'),
      });
      const generator = createUIGenerator({ client: mockClient as any });

      await expect(generator.generateStyle('Design')).rejects.toThrow('API error');
    });
  });
});

// ============================================================================
// Express Handler Tests
// ============================================================================

describe('createGenerateHandler', () => {
  it('should handle successful generation', async () => {
    const mockGenerator: UIGenerator = {
      generateUI: vi.fn().mockResolvedValue({
        ui: mockUI,
        model: 'claude-haiku',
        usage: { inputTokens: 100, outputTokens: 200 },
        timing: { totalMs: 1000, totalSeconds: 1 },
      }),
      streamUI: vi.fn(),
      streamUIWithCallback: vi.fn(),
      generateStyle: vi.fn(),
    };

    const handler = createGenerateHandler(mockGenerator);
    const mockReq = { body: { prompt: 'Create a button' } };
    const mockRes = {
      json: vi.fn(),
      status: vi.fn().mockReturnThis(),
    };

    await handler(mockReq, mockRes as any);

    expect(mockRes.json).toHaveBeenCalledWith({
      success: true,
      ui: mockUI,
      model: 'claude-haiku',
      usage: { inputTokens: 100, outputTokens: 200 },
      timing: { totalMs: 1000, totalSeconds: 1 },
    });
  });

  it('should handle errors', async () => {
    const mockGenerator: UIGenerator = {
      generateUI: vi.fn().mockRejectedValue(new Error('Generation failed')),
      streamUI: vi.fn(),
      streamUIWithCallback: vi.fn(),
      generateStyle: vi.fn(),
    };

    const handler = createGenerateHandler(mockGenerator);
    const mockReq = { body: { prompt: 'Create a button' } };
    const mockRes = {
      json: vi.fn(),
      status: vi.fn().mockReturnThis(),
    };

    await handler(mockReq, mockRes as any);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Generation failed',
        timing: expect.objectContaining({
          totalMs: expect.any(Number),
          totalSeconds: expect.any(Number),
        }),
      })
    );
  });

  it('should handle non-Error exceptions', async () => {
    const mockGenerator: UIGenerator = {
      generateUI: vi.fn().mockRejectedValue('String error'),
      streamUI: vi.fn(),
      streamUIWithCallback: vi.fn(),
      generateStyle: vi.fn(),
    };

    const handler = createGenerateHandler(mockGenerator);
    const mockReq = { body: { prompt: 'Create a button' } };
    const mockRes = {
      json: vi.fn(),
      status: vi.fn().mockReturnThis(),
    };

    await handler(mockReq, mockRes as any);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Unknown error',
      })
    );
  });
});

describe('createStreamHandler', () => {
  it('should set correct headers and stream response', async () => {
    const mockChunks = [
      new TextEncoder().encode('{"op":"init","value":{"tag":"div"}}\n'),
      new TextEncoder().encode('{"op":"done"}\n'),
    ];

    let chunkIndex = 0;
    const mockStream = new ReadableStream({
      async pull(controller) {
        if (chunkIndex < mockChunks.length) {
          controller.enqueue(mockChunks[chunkIndex++]);
        } else {
          controller.close();
        }
      },
    });

    const mockGenerator: UIGenerator = {
      generateUI: vi.fn(),
      streamUI: vi.fn().mockReturnValue(mockStream),
      streamUIWithCallback: vi.fn(),
      generateStyle: vi.fn(),
    };

    const handler = createStreamHandler(mockGenerator);
    const mockReq = { body: { prompt: 'Create a button' } };
    const writtenChunks: string[] = [];
    const mockRes = {
      setHeader: vi.fn(),
      write: vi.fn().mockImplementation((chunk: string) => writtenChunks.push(chunk)),
      end: vi.fn(),
    };

    await handler(mockReq, mockRes as any);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/plain; charset=utf-8');
    expect(mockRes.setHeader).toHaveBeenCalledWith('Transfer-Encoding', 'chunked');
    expect(mockRes.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
    expect(mockRes.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');

    expect(writtenChunks.join('')).toContain('{"op":"init"');
    expect(writtenChunks.join('')).toContain('{"op":"done"}');
    expect(mockRes.end).toHaveBeenCalled();
  });

  it('should always call res.end even on error', async () => {
    const mockStream = new ReadableStream({
      start(controller) {
        controller.error(new Error('Stream error'));
      },
    });

    const mockGenerator: UIGenerator = {
      generateUI: vi.fn(),
      streamUI: vi.fn().mockReturnValue(mockStream),
      streamUIWithCallback: vi.fn(),
      generateStyle: vi.fn(),
    };

    const handler = createStreamHandler(mockGenerator);
    const mockReq = { body: { prompt: 'Create a button' } };
    const mockRes = {
      setHeader: vi.fn(),
      write: vi.fn(),
      end: vi.fn(),
    };

    await expect(handler(mockReq, mockRes as any)).rejects.toThrow('Stream error');
    expect(mockRes.end).toHaveBeenCalled();
  });
});

// ============================================================================
// Edge Cases and Integration Tests
// ============================================================================

describe('Edge Cases', () => {
  it('should handle JSON with escaped quotes in strings', async () => {
    const uiWithEscapes = {
      tag: 'div',
      props: { 'data-test': 'value with "quotes"' },
    };

    const mockClient = createMockAnthropicClient({
      createResponse: {
        content: [
          {
            type: 'tool_use',
            input: { ui: JSON.stringify(uiWithEscapes) },
          },
        ],
      },
    });
    const generator = createUIGenerator({ client: mockClient as any });

    const result = await generator.generateUI({ prompt: 'Create a div' });

    expect(result.ui.props?.['data-test']).toBe('value with "quotes"');
  });

  it('should handle deeply nested JSON objects', async () => {
    const deepUI = {
      tag: 'div',
      children: [
        {
          tag: 'section',
          children: [
            {
              tag: 'article',
              children: [{ tag: 'p', children: 'Deep content' }],
            },
          ],
        },
      ],
    };

    const mockClient = createMockAnthropicClient({
      createResponse: {
        content: [
          {
            type: 'tool_use',
            input: { ui: deepUI },
          },
        ],
      },
    });
    const generator = createUIGenerator({ client: mockClient as any });

    const result = await generator.generateUI({ prompt: 'Create nested UI' });

    expect(result.ui).toEqual(deepUI);
  });

  it('should handle empty children array', async () => {
    const uiWithEmptyChildren = {
      tag: 'div',
      children: [],
    };

    const mockClient = createMockAnthropicClient({
      createResponse: {
        content: [
          {
            type: 'tool_use',
            input: { ui: uiWithEmptyChildren },
          },
        ],
      },
    });
    const generator = createUIGenerator({ client: mockClient as any });

    const result = await generator.generateUI({ prompt: 'Create empty div' });

    expect(result.ui.children).toEqual([]);
  });

  it('should handle multiple content blocks (text + tool_use)', async () => {
    const mockClient = createMockAnthropicClient({
      createResponse: {
        content: [
          { type: 'text', text: 'Here is your UI:' },
          { type: 'tool_use', input: { ui: mockUI } },
        ],
      },
    });
    const generator = createUIGenerator({ client: mockClient as any });

    const result = await generator.generateUI({ prompt: 'Create a div' });

    expect(result.ui).toEqual(mockUI);
  });
});
