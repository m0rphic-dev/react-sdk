/**
 * @m0rphic/jsx-render - API Client
 *
 * Client for communicating with UI generation backends.
 * Handles request building, response parsing, and error handling.
 */

import type { JSXElement, StyleTokenNamespace } from './types';

// ============================================================================
// Types
// ============================================================================

/**
 * Configuration for the UI client
 */
export interface UIClientConfig {
  /** Base URL for the API endpoint */
  baseUrl: string;

  /** Default headers to include in all requests */
  headers?: Record<string, string>;

  /** Request timeout in milliseconds (default: 60000) */
  timeout?: number;

  /** Custom fetch implementation (for SSR or testing) */
  fetch?: typeof fetch;
}

/**
 * Options for UI generation
 */
export interface GenerateUIOptions {
  /** User behavior/preferences for personalization */
  userBehavior?: {
    colorScheme?: 'light' | 'dark';
    device?: 'mobile' | 'tablet' | 'desktop';
    locale?: string;
  };

  /** Model to use (if backend supports model selection) */
  model?: string;

  /** Style namespace to use for token-based generation */
  styleNamespace?: StyleTokenNamespace;

  /** Additional custom options to pass to the backend */
  custom?: Record<string, unknown>;
}

/**
 * Result from UI generation
 */
export interface GenerateUIResult {
  /** The generated UI element */
  ui: JSXElement;

  /** Token usage (if provided by backend) */
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };

  /** Timing information (if provided by backend) */
  timing?: {
    totalMs: number;
    totalSeconds: number;
  };

  /** Model used (if provided by backend) */
  model?: string;
}

/**
 * Options for style generation
 */
export interface GenerateStyleOptions {
  /** Color scheme preference */
  colorScheme?: 'light' | 'dark' | 'both';

  /** Model to use (if backend supports model selection) */
  model?: string;

  /** Additional custom options */
  custom?: Record<string, unknown>;
}

/**
 * Result from style generation
 */
export interface GenerateStyleResult {
  /** The generated style namespace */
  namespace: StyleTokenNamespace;

  /** Token usage (if provided by backend) */
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };

  /** Timing information */
  timing?: {
    totalMs: number;
    totalSeconds: number;
  };
}

/**
 * API error with additional context
 */
export class UIClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly response?: unknown,
    public readonly timing?: { totalMs: number; totalSeconds: number }
  ) {
    super(message);
    this.name = 'UIClientError';
  }
}

// ============================================================================
// Client Implementation
// ============================================================================

/**
 * UI Client for communicating with generation backends
 */
export interface UIClient {
  /**
   * Generate UI from a natural language prompt
   */
  generate(prompt: string, options?: GenerateUIOptions): Promise<GenerateUIResult>;

  /**
   * Generate UI with style tokens
   */
  generateWithStyles(
    prompt: string,
    styleNamespace: StyleTokenNamespace,
    options?: GenerateUIOptions
  ): Promise<GenerateUIResult>;

  /**
   * Generate style tokens from a natural language description
   */
  generateStyle(prompt: string, options?: GenerateStyleOptions): Promise<GenerateStyleResult>;

  /**
   * Health check
   */
  health(): Promise<{ status: string; timestamp: string }>;
}

/**
 * Creates a UI client for communicating with a generation backend
 *
 * @example
 * ```typescript
 * import { createUIClient } from '@m0rphic/jsx-render';
 *
 * const client = createUIClient({
 *   baseUrl: 'http://localhost:3021/api',
 * });
 *
 * // Generate UI
 * const result = await client.generate('Create a login form');
 * console.log(result.ui);
 *
 * // Generate with style tokens
 * const styled = await client.generateWithStyles(
 *   'Create a card component',
 *   myStyleNamespace
 * );
 * ```
 */
export function createUIClient(config: UIClientConfig): UIClient {
  const {
    baseUrl,
    headers: defaultHeaders = {},
    timeout = 60000,
    fetch: customFetch = globalThis.fetch,
  } = config;

  // Normalize baseUrl (remove trailing slash)
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');

  /**
   * Makes a request to the API
   */
  async function request<T>(
    endpoint: string,
    method: 'GET' | 'POST',
    body?: unknown
  ): Promise<T> {
    const url = `${normalizedBaseUrl}${endpoint}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    const startTime = Date.now();

    try {
      const response = await customFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...defaultHeaders,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const elapsed = Date.now() - startTime;

      // Try to parse JSON response, handle empty/invalid responses
      let data: unknown;
      try {
        const text = await response.text();
        if (!text || text.trim() === '') {
          throw new UIClientError(
            `Server returned empty response (status ${response.status})`,
            response.status,
            null,
            { totalMs: elapsed, totalSeconds: elapsed / 1000 }
          );
        }
        data = JSON.parse(text);
      } catch (parseError) {
        if (parseError instanceof UIClientError) {
          throw parseError;
        }
        throw new UIClientError(
          `Invalid JSON response from server: ${parseError instanceof Error ? parseError.message : 'Parse error'}`,
          response.status,
          null,
          { totalMs: elapsed, totalSeconds: elapsed / 1000 }
        );
      }

      // Type assertion for the parsed data
      const jsonData = data as Record<string, unknown> | null;

      if (!response.ok) {
        throw new UIClientError(
          (jsonData?.error as string) || `Request failed with status ${response.status}`,
          response.status,
          jsonData,
          { totalMs: elapsed, totalSeconds: elapsed / 1000 }
        );
      }

      // Check for API-level errors
      if (jsonData?.success === false) {
        throw new UIClientError(
          (jsonData?.error as string) || 'API returned an error',
          response.status,
          jsonData,
          (jsonData?.timing as { totalMs: number; totalSeconds: number }) || {
            totalMs: elapsed,
            totalSeconds: elapsed / 1000,
          }
        );
      }

      return jsonData as T;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof UIClientError) {
        throw error;
      }

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new UIClientError(`Request timeout after ${timeout}ms`);
        }
        throw new UIClientError(error.message);
      }

      throw new UIClientError('Unknown error occurred');
    }
  }

  /**
   * Ensures UI data is an object (handles string responses from some backends)
   */
  function ensureUIObject(ui: unknown): JSXElement {
    if (typeof ui === 'string') {
      try {
        return JSON.parse(ui) as JSXElement;
      } catch {
        throw new UIClientError('Invalid UI JSON received from backend');
      }
    }

    if (typeof ui === 'object' && ui !== null && 'tag' in ui) {
      return ui as JSXElement;
    }

    throw new UIClientError('Invalid UI data received from backend');
  }

  return {
    async generate(prompt: string, options?: GenerateUIOptions): Promise<GenerateUIResult> {
      const response = await request<{
        success: boolean;
        ui: unknown;
        model?: string;
        usage?: { inputTokens: number; outputTokens: number };
        timing?: { totalMs: number; totalSeconds: number };
      }>('/generate', 'POST', {
        prompt,
        userBehavior: options?.userBehavior,
        model: options?.model,
        ...options?.custom,
      });

      return {
        ui: ensureUIObject(response.ui),
        usage: response.usage,
        timing: response.timing,
        model: response.model,
      };
    },

    async generateWithStyles(
      prompt: string,
      styleNamespace: StyleTokenNamespace,
      options?: GenerateUIOptions
    ): Promise<GenerateUIResult> {
      const response = await request<{
        success: boolean;
        ui: unknown;
        model?: string;
        usage?: { inputTokens: number; outputTokens: number };
        timing?: { totalMs: number; totalSeconds: number };
      }>('/generate-with-styles', 'POST', {
        prompt,
        styleNamespace,
        userBehavior: options?.userBehavior,
        model: options?.model,
        ...options?.custom,
      });

      return {
        ui: ensureUIObject(response.ui),
        usage: response.usage,
        timing: response.timing,
        model: response.model,
      };
    },

    async generateStyle(
      prompt: string,
      options?: GenerateStyleOptions
    ): Promise<GenerateStyleResult> {
      const response = await request<{
        success: boolean;
        namespace: StyleTokenNamespace;
        usage?: { inputTokens: number; outputTokens: number };
        timing?: { totalMs: number; totalSeconds: number };
      }>('/generate-style', 'POST', {
        prompt,
        colorScheme: options?.colorScheme,
        model: options?.model,
        ...options?.custom,
      });

      return {
        namespace: response.namespace,
        usage: response.usage,
        timing: response.timing,
      };
    },

    async health(): Promise<{ status: string; timestamp: string }> {
      return request<{ status: string; timestamp: string }>('/health', 'GET');
    },
  };
}

/**
 * Default client instance (must be configured before use)
 */
let defaultClient: UIClient | null = null;

/**
 * Configure the default client
 */
export function configureDefaultClient(config: UIClientConfig): void {
  defaultClient = createUIClient(config);
}

/**
 * Get the default client (throws if not configured)
 */
export function getDefaultClient(): UIClient {
  if (!defaultClient) {
    throw new Error(
      'Default UI client not configured. Call configureDefaultClient() first or use createUIClient() to create a client instance.'
    );
  }
  return defaultClient;
}
