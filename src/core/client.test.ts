/**
 * @m0rphic/jsx-render - API Client Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createUIClient,
  configureDefaultClient,
  getDefaultClient,
  UIClientError,
} from './client';
import type { UIClient, StyleTokenNamespace } from './types';

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Helper to create mock responses with both .json() and .text() methods
function createMockResponse(data: unknown, options: { ok?: boolean; status?: number } = {}) {
  const { ok = true, status = 200 } = options;
  const jsonString = JSON.stringify(data);
  return {
    ok,
    status,
    text: () => Promise.resolve(jsonString),
    json: () => Promise.resolve(data),
  };
}

beforeEach(() => {
  mockFetch.mockReset();
});

// ============================================================================
// UIClientError
// ============================================================================

describe('UIClientError', () => {
  it('should create error with message', () => {
    const error = new UIClientError('Test error');
    expect(error.message).toBe('Test error');
    expect(error.name).toBe('UIClientError');
  });

  it('should include status', () => {
    const error = new UIClientError('Not found', 404);
    expect(error.status).toBe(404);
  });

  it('should include response', () => {
    const response = { error: 'details' };
    const error = new UIClientError('Error', 500, response);
    expect(error.response).toEqual(response);
  });

  it('should include timing', () => {
    const timing = { totalMs: 1000, totalSeconds: 1 };
    const error = new UIClientError('Error', 500, null, timing);
    expect(error.timing).toEqual(timing);
  });

  it('should be instanceof Error', () => {
    const error = new UIClientError('Test');
    expect(error instanceof Error).toBe(true);
  });
});

// ============================================================================
// createUIClient
// ============================================================================

describe('createUIClient', () => {
  const baseUrl = 'http://localhost:3021/api';

  describe('client creation', () => {
    it('should create client with baseUrl', () => {
      const client = createUIClient({ baseUrl });
      expect(client).toBeDefined();
      expect(typeof client.generate).toBe('function');
      expect(typeof client.generateWithStyles).toBe('function');
      expect(typeof client.generateStyle).toBe('function');
      expect(typeof client.health).toBe('function');
    });

    it('should normalize baseUrl (remove trailing slash)', () => {
      const client = createUIClient({ baseUrl: 'http://localhost:3021/api/' });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ status: 'ok', timestamp: '2024-01-01' })
      );
      client.health();
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3021/api/health',
        expect.any(Object)
      );
    });

    it('should accept custom fetch implementation', () => {
      const customFetch = vi.fn().mockResolvedValue(
        createMockResponse({ status: 'ok', timestamp: '2024-01-01' })
      );
      const client = createUIClient({ baseUrl, fetch: customFetch });
      client.health();
      expect(customFetch).toHaveBeenCalled();
    });
  });

  describe('generate', () => {
    it('should call /generate endpoint', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          success: true,
          ui: { tag: 'div', children: 'Hello' },
          usage: { inputTokens: 100, outputTokens: 50 },
          timing: { totalMs: 1000, totalSeconds: 1 },
          model: 'claude-3-5-haiku',
        })
      );

      const result = await client.generate('Create a button');

      expect(mockFetch).toHaveBeenCalledWith(
        `${baseUrl}/generate`,
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: 'Create a button' }),
        })
      );
      expect(result.ui.tag).toBe('div');
      expect(result.usage?.inputTokens).toBe(100);
      expect(result.timing?.totalSeconds).toBe(1);
      expect(result.model).toBe('claude-3-5-haiku');
    });

    it('should pass options to request', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: { tag: 'div' } })
      );

      await client.generate('Create a button', {
        userBehavior: { colorScheme: 'dark', device: 'mobile' },
        model: 'claude-sonnet-4',
        custom: { extra: 'data' },
      });

      expect(mockFetch).toHaveBeenCalledWith(
        `${baseUrl}/generate`,
        expect.objectContaining({
          body: JSON.stringify({
            prompt: 'Create a button',
            userBehavior: { colorScheme: 'dark', device: 'mobile' },
            model: 'claude-sonnet-4',
            extra: 'data',
          }),
        })
      );
    });

    it('should parse string UI response', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          success: true,
          ui: JSON.stringify({ tag: 'div', children: 'Parsed' }),
        })
      );

      const result = await client.generate('Create a button');
      expect(result.ui.tag).toBe('div');
      expect(result.ui.children).toBe('Parsed');
    });

    it('should throw on invalid string UI', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: 'not valid json' })
      );

      await expect(client.generate('Create a button')).rejects.toThrow(
        'Invalid UI JSON received from backend'
      );
    });

    it('should throw on invalid UI object (missing tag)', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: { children: 'no tag' } })
      );

      await expect(client.generate('Create a button')).rejects.toThrow(
        'Invalid UI data received from backend'
      );
    });

    it('should throw on null UI', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: null })
      );

      await expect(client.generate('Create a button')).rejects.toThrow(
        'Invalid UI data received from backend'
      );
    });
  });

  describe('generateWithStyles', () => {
    const mockNamespace: StyleTokenNamespace = {
      id: 'test',
      name: 'Test',
      tokens: {
        card: { name: 'card', classes: 'bg-white p-4' },
      },
    };

    it('should call /generate-with-styles endpoint', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: { tag: 'div' } })
      );

      await client.generateWithStyles('Create a card', mockNamespace);

      expect(mockFetch).toHaveBeenCalledWith(
        `${baseUrl}/generate-with-styles`,
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('styleNamespace'),
        })
      );
    });

    it('should include all options', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, ui: { tag: 'div' } })
      );

      await client.generateWithStyles('Create a card', mockNamespace, {
        userBehavior: { colorScheme: 'light' },
        model: 'claude-sonnet-4',
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.styleNamespace).toBeDefined();
      expect(body.userBehavior).toEqual({ colorScheme: 'light' });
      expect(body.model).toBe('claude-sonnet-4');
    });
  });

  describe('generateStyle', () => {
    it('should call /generate-style endpoint', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          success: true,
          namespace: {
            id: 'generated',
            name: 'Generated',
            tokens: {},
          },
        })
      );

      const result = await client.generateStyle('Modern minimal style');

      expect(mockFetch).toHaveBeenCalledWith(
        `${baseUrl}/generate-style`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ prompt: 'Modern minimal style' }),
        })
      );
      expect(result.namespace.id).toBe('generated');
    });

    it('should pass options', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: true, namespace: { id: 'test', name: 'Test', tokens: {} } })
      );

      await client.generateStyle('Dark theme', {
        colorScheme: 'dark',
        model: 'claude-sonnet-4',
        custom: { extra: true },
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.colorScheme).toBe('dark');
      expect(body.model).toBe('claude-sonnet-4');
      expect(body.extra).toBe(true);
    });
  });

  describe('health', () => {
    it('should call /health endpoint', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ status: 'ok', timestamp: '2024-01-01T00:00:00Z' })
      );

      const result = await client.health();

      expect(mockFetch).toHaveBeenCalledWith(
        `${baseUrl}/health`,
        expect.objectContaining({ method: 'GET' })
      );
      expect(result.status).toBe('ok');
    });
  });

  describe('error handling', () => {
    it('should throw UIClientError on HTTP error', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ error: 'Internal server error' }, { ok: false, status: 500 })
      );

      try {
        await client.generate('test');
        expect.fail('Should have thrown');
      } catch (e) {
        expect(e instanceof UIClientError).toBe(true);
        expect((e as UIClientError).status).toBe(500);
      }
    });

    it('should throw UIClientError on API error (success: false)', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          success: false,
          error: 'API error message',
          timing: { totalMs: 500, totalSeconds: 0.5 },
        })
      );

      try {
        await client.generate('test');
      } catch (e) {
        expect(e instanceof UIClientError).toBe(true);
        expect((e as UIClientError).message).toBe('API error message');
        expect((e as UIClientError).timing?.totalSeconds).toBe(0.5);
      }
    });

    it('should throw UIClientError with default message on API error without error field', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ success: false })
      );

      await expect(client.generate('test')).rejects.toThrow('API returned an error');
    });

    it('should throw on timeout', async () => {
      const client = createUIClient({ baseUrl, timeout: 100 });

      // Mock AbortController and abort after timeout
      const abortError = new Error('Aborted');
      abortError.name = 'AbortError';
      mockFetch.mockRejectedValueOnce(abortError);

      await expect(client.generate('test')).rejects.toThrow('Request timeout after 100ms');
    });

    it('should rethrow UIClientError as-is', async () => {
      const client = createUIClient({ baseUrl });
      const originalError = new UIClientError('Original error', 400);
      mockFetch.mockRejectedValueOnce(originalError);

      await expect(client.generate('test')).rejects.toBe(originalError);
    });

    it('should wrap generic Error', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      await expect(client.generate('test')).rejects.toThrow('Network error');
    });

    it('should handle unknown error type', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockRejectedValueOnce('string error');

      await expect(client.generate('test')).rejects.toThrow('Unknown error occurred');
    });

    it('should handle empty response body', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () => Promise.resolve(''),
      });

      await expect(client.generate('test')).rejects.toThrow('Server returned empty response');
    });

    it('should handle invalid JSON response', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () => Promise.resolve('not valid json {{{'),
      });

      await expect(client.generate('test')).rejects.toThrow('Invalid JSON response from server');
    });

    it('should handle whitespace-only response', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () => Promise.resolve('   \n\t  '),
      });

      await expect(client.generate('test')).rejects.toThrow('Server returned empty response');
    });

    it('should use error from response when HTTP error', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ error: 'Bad request details' }, { ok: false, status: 400 })
      );

      await expect(client.generate('test')).rejects.toThrow('Bad request details');
    });

    it('should use status in error message when no error field', async () => {
      const client = createUIClient({ baseUrl });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({}, { ok: false, status: 503 })
      );

      await expect(client.generate('test')).rejects.toThrow('Request failed with status 503');
    });
  });

  describe('headers', () => {
    it('should include default headers', async () => {
      const client = createUIClient({
        baseUrl,
        headers: { Authorization: 'Bearer token', 'X-Custom': 'value' },
      });
      mockFetch.mockResolvedValueOnce(
        createMockResponse({ status: 'ok', timestamp: '2024-01-01' })
      );

      await client.health();

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer token',
            'X-Custom': 'value',
          },
        })
      );
    });
  });
});

// ============================================================================
// Default Client
// ============================================================================

describe('Default Client', () => {
  beforeEach(() => {
    // Reset default client
    (globalThis as unknown as { __defaultClient?: UIClient }).__defaultClient = undefined;
  });

  describe('getDefaultClient', () => {
    it('should throw if not configured', () => {
      expect(() => getDefaultClient()).toThrow(
        'Default UI client not configured. Call configureDefaultClient() first or use createUIClient() to create a client instance.'
      );
    });
  });

  describe('configureDefaultClient', () => {
    it('should configure and get default client', () => {
      configureDefaultClient({ baseUrl: 'http://localhost:3021/api' });
      const client = getDefaultClient();
      expect(client).toBeDefined();
      expect(typeof client.generate).toBe('function');
    });
  });
});
