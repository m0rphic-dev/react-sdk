/**
 * Tests for client-side streaming utilities
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  parseJSONLLine,
  parsePatch,
  createJSONLReader,
  streamUI,
  type PatchOp,
  type StreamOptions,
} from './streaming';
import type { JSXElement } from './types';

// ============================================================================
// Test Data
// ============================================================================

const mockUI: JSXElement = {
  tag: 'div',
  className: 'test-class',
  children: [{ tag: 'span', children: 'Hello' }],
};

// ============================================================================
// parseJSONLLine Tests
// ============================================================================

describe('parseJSONLLine', () => {
  it('should parse valid init patch', () => {
    const line = '{"op":"init","value":{"tag":"div"}}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'init',
      value: { tag: 'div' },
    });
  });

  it('should parse valid done patch with usage', () => {
    const line = '{"op":"done","usage":{"inputTokens":100,"outputTokens":200}}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'done',
      usage: { inputTokens: 100, outputTokens: 200 },
    });
  });

  it('should parse error patch', () => {
    const line = '{"op":"error","message":"Something went wrong"}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'error',
      message: 'Something went wrong',
    });
  });

  it('should parse set patch', () => {
    const line = '{"op":"set","path":"props.className","value":"new-class"}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'set',
      path: 'props.className',
      value: 'new-class',
    });
  });

  it('should parse append patch', () => {
    const line = '{"op":"append","path":"children","value":{"tag":"span"}}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'append',
      path: 'children',
      value: { tag: 'span' },
    });
  });

  it('should parse remove patch', () => {
    const line = '{"op":"remove","path":"children.0"}';
    const result = parseJSONLLine(line);

    expect(result).toEqual({
      op: 'remove',
      path: 'children.0',
    });
  });

  it('should return null for empty line', () => {
    expect(parseJSONLLine('')).toBeNull();
    expect(parseJSONLLine('   ')).toBeNull();
    expect(parseJSONLLine('\n')).toBeNull();
  });

  it('should return null for invalid JSON', () => {
    expect(parseJSONLLine('not json')).toBeNull();
    expect(parseJSONLLine('{invalid}')).toBeNull();
    expect(parseJSONLLine('{"op":')).toBeNull();
  });

  it('should handle whitespace around valid JSON', () => {
    const line = '  {"op":"done"}  \n';
    const result = parseJSONLLine(line);

    expect(result).toEqual({ op: 'done' });
  });
});

// ============================================================================
// parsePatch (alias) Tests
// ============================================================================

describe('parsePatch', () => {
  it('should be an alias for parseJSONLLine', () => {
    expect(parsePatch).toBe(parseJSONLLine);
  });
});

// ============================================================================
// createJSONLReader Tests
// ============================================================================

describe('createJSONLReader', () => {
  it('should parse complete JSONL lines from chunks', async () => {
    const patches: PatchOp[] = [];
    const chunks = [
      new TextEncoder().encode('{"op":"init","value":{"tag":"div"}}\n'),
      new TextEncoder().encode('{"op":"done"}\n'),
    ];

    let chunkIndex = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (chunkIndex < chunks.length) {
          return { done: false, value: chunks[chunkIndex++] };
        }
        return { done: true, value: undefined };
      }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const read = createJSONLReader(mockReader, (patch) => patches.push(patch));
    await read();

    expect(patches).toHaveLength(2);
    expect(patches[0]).toEqual({ op: 'init', value: { tag: 'div' } });
    expect(patches[1]).toEqual({ op: 'done' });
  });

  it('should handle lines split across chunks', async () => {
    const patches: PatchOp[] = [];
    const chunks = [
      new TextEncoder().encode('{"op":"init",'),
      new TextEncoder().encode('"value":{"tag":"div"}}\n'),
    ];

    let chunkIndex = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (chunkIndex < chunks.length) {
          return { done: false, value: chunks[chunkIndex++] };
        }
        return { done: true, value: undefined };
      }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const read = createJSONLReader(mockReader, (patch) => patches.push(patch));
    await read();

    expect(patches).toHaveLength(1);
    expect(patches[0]).toEqual({ op: 'init', value: { tag: 'div' } });
  });

  it('should handle multiple lines in single chunk', async () => {
    const patches: PatchOp[] = [];
    const chunks = [
      new TextEncoder().encode(
        '{"op":"init","value":{"tag":"div"}}\n{"op":"set","path":"className","value":"test"}\n{"op":"done"}\n'
      ),
    ];

    let chunkIndex = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (chunkIndex < chunks.length) {
          return { done: false, value: chunks[chunkIndex++] };
        }
        return { done: true, value: undefined };
      }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const read = createJSONLReader(mockReader, (patch) => patches.push(patch));
    await read();

    expect(patches).toHaveLength(3);
    expect(patches[0].op).toBe('init');
    expect(patches[1].op).toBe('set');
    expect(patches[2].op).toBe('done');
  });

  it('should handle remaining buffer at stream end', async () => {
    const patches: PatchOp[] = [];
    const chunks = [
      new TextEncoder().encode('{"op":"done"}'), // No trailing newline
    ];

    let chunkIndex = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (chunkIndex < chunks.length) {
          return { done: false, value: chunks[chunkIndex++] };
        }
        return { done: true, value: undefined };
      }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const read = createJSONLReader(mockReader, (patch) => patches.push(patch));
    await read();

    expect(patches).toHaveLength(1);
    expect(patches[0]).toEqual({ op: 'done' });
  });

  it('should skip invalid JSON lines', async () => {
    const patches: PatchOp[] = [];
    const chunks = [
      new TextEncoder().encode('invalid json\n{"op":"done"}\n'),
    ];

    let chunkIndex = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (chunkIndex < chunks.length) {
          return { done: false, value: chunks[chunkIndex++] };
        }
        return { done: true, value: undefined };
      }),
    } as unknown as ReadableStreamDefaultReader<Uint8Array>;

    const read = createJSONLReader(mockReader, (patch) => patches.push(patch));
    await read();

    expect(patches).toHaveLength(1);
    expect(patches[0]).toEqual({ op: 'done' });
  });
});

// ============================================================================
// streamUI Tests
// ============================================================================

describe('streamUI', () => {
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const createMockResponse = (chunks: string[]) => {
    let chunkIndex = 0;
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: vi.fn().mockImplementation(async () => {
            if (chunkIndex < chunks.length) {
              return {
                done: false,
                value: new TextEncoder().encode(chunks[chunkIndex++]),
              };
            }
            return { done: true, value: undefined };
          }),
        }),
      },
    };
  };

  it('should stream UI and call callbacks', async () => {
    const onUI = vi.fn();
    const onDone = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","className":"test"}}\n',
        '{"op":"done","usage":{"inputTokens":100,"outputTokens":200}}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
      onDone,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(onUI).toHaveBeenCalledWith({ tag: 'div', className: 'test' });
    expect(onDone).toHaveBeenCalledWith({ inputTokens: 100, outputTokens: 200 });
    expect(state.ui).toEqual({ tag: 'div', className: 'test' });
    expect(state.isDone).toBe(true);
    expect(state.usage).toEqual({ inputTokens: 100, outputTokens: 200 });
  });

  it('should handle errors from stream', async () => {
    const onError = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse(['{"op":"error","message":"Generation failed"}\n'])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onError,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(onError).toHaveBeenCalled();
    expect(state.error).toBeInstanceOf(Error);
    expect(state.error?.message).toBe('Generation failed');
    expect(state.isLoading).toBe(false);
  });

  it('should handle HTTP errors', async () => {
    const onError = vi.fn();

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error',
    });

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onError,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(onError).toHaveBeenCalled();
    expect(state.error).toBeInstanceOf(Error);
    expect(state.error?.message).toContain('500');
  });

  it('should handle abort', async () => {
    let resolvePromise: () => void;
    const neverResolve = new Promise<{ done: boolean; value: undefined }>((resolve) => {
      resolvePromise = () => resolve({ done: true, value: undefined });
    });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: vi.fn().mockReturnValue(neverResolve),
        }),
      },
    });

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
    };

    const { abort, promise } = streamUI(options);

    // Abort immediately
    abort();
    resolvePromise!();

    const state = await promise;
    expect(state.isLoading).toBe(false);
  });

  it('should send correct request', async () => {
    mockFetch.mockResolvedValueOnce(
      createMockResponse(['{"op":"done"}\n'])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: {
        prompt: 'Create a button',
        model: 'claude-haiku',
        userBehavior: { colorScheme: 'dark' },
      },
      headers: { 'X-Custom-Header': 'value' },
    };

    const { promise } = streamUI(options);
    await promise;

    expect(mockFetch).toHaveBeenCalledWith('/api/generate-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Custom-Header': 'value',
      },
      body: JSON.stringify({
        prompt: 'Create a button',
        model: 'claude-haiku',
        userBehavior: { colorScheme: 'dark' },
      }),
      signal: expect.any(AbortSignal),
    });
  });

  it('should handle set patch operations', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","className":"old-class","props":{}}}\n',
        '{"op":"set","path":"className","value":"new-class"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    // onUI is called twice: once for init, once for set
    expect(onUI).toHaveBeenCalledTimes(2);
    // Final state should have the updated className
    expect(state.ui?.className).toBe('new-class');
  });

  it('should handle append patch operations', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","children":[]}}\n',
        '{"op":"append","path":"children","value":{"tag":"span"}}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(state.ui?.children).toEqual([{ tag: 'span' }]);
  });

  it('should handle append patch on non-existent path', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div"}}\n',
        '{"op":"append","path":"nonexistent.deep.path","value":"test"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    // Should not throw, just do nothing
    expect(state.ui?.tag).toBe('div');
    expect(state.isDone).toBe(true);
  });

  it('should handle set patch on non-existent path', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div"}}\n',
        '{"op":"set","path":"nonexistent.deep.path","value":"test"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    // Should not throw, just do nothing
    expect(state.ui?.tag).toBe('div');
    expect(state.isDone).toBe(true);
  });

  it('should handle remove patch operations', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","children":[{"tag":"span"},{"tag":"p"}]}}\n',
        '{"op":"remove","path":"children.0"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(state.ui?.children).toEqual([{ tag: 'p' }]);
  });

  it('should handle remove patch on object property (non-array)', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","props":{"id":"test","className":"old"}}}\n',
        '{"op":"remove","path":"props.className"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    // className should be removed, but id should remain
    expect(state.ui?.props?.id).toBe('test');
    expect(state.ui?.props?.className).toBeUndefined();
  });

  it('should handle remove patch on non-existent path', async () => {
    const onUI = vi.fn();

    mockFetch.mockResolvedValueOnce(
      createMockResponse([
        '{"op":"init","value":{"tag":"div","props":{}}}\n',
        '{"op":"remove","path":"nonexistent.deep.path"}\n',
        '{"op":"done"}\n',
      ])
    );

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onUI,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    // Should not throw, just do nothing
    expect(state.ui?.tag).toBe('div');
    expect(state.isDone).toBe(true);
  });

  it('should handle network errors', async () => {
    const onError = vi.fn();

    mockFetch.mockRejectedValueOnce(new Error('Network error'));

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onError,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(onError).toHaveBeenCalled();
    expect(state.error?.message).toBe('Network error');
  });

  it('should handle null response body', async () => {
    const onError = vi.fn();

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: null,
    });

    const options: StreamOptions = {
      url: '/api/generate-stream',
      body: { prompt: 'Create a div' },
      onError,
    };

    const { promise } = streamUI(options);
    const state = await promise;

    expect(onError).toHaveBeenCalled();
    expect(state.error?.message).toBe('Response body is null');
  });
});
