/**
 * @m0rphic/jsx-render/react
 *
 * React-specific exports: hooks, components, and streaming support.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { JSXElement } from './core/types';
import {
  streamUI as streamUICore,
  type StreamOptions,
  type StreamState,
  type PatchOp,
} from './core/streaming';

// Re-export core types and functions
export * from './index';

// Re-export streaming types
export type { PatchOp, StreamState, StreamOptions } from './core/streaming';

// ============================================================================
// useUIStream Hook
// ============================================================================

/**
 * Options for the useUIStream hook
 */
export interface UseUIStreamOptions {
  /** API endpoint URL for streaming UI generation */
  url: string;

  /** Custom headers to include in requests */
  headers?: Record<string, string>;

  /** Callback when UI is updated */
  onUI?: (ui: JSXElement) => void;

  /** Callback when an error occurs */
  onError?: (error: Error) => void;

  /** Callback when generation completes */
  onDone?: (usage: { inputTokens: number; outputTokens: number } | null) => void;
}

/**
 * Request body for streaming UI generation
 */
export interface StreamRequestBody {
  prompt: string;
  model?: string;
  maxTokens?: number;
  userBehavior?: {
    colorScheme?: 'light' | 'dark';
    device?: 'mobile' | 'tablet' | 'desktop';
    locale?: string;
  };
  styleNamespace?: unknown;
  availableHandlers?: string[];
}

/**
 * Return type for useUIStream hook
 */
export interface UseUIStreamReturn {
  /** Current UI element (null if not yet received) */
  ui: JSXElement | null;

  /** Whether streaming is in progress */
  isStreaming: boolean;

  /** Error if any occurred */
  error: Error | null;

  /** Token usage (available after completion) */
  usage: { inputTokens: number; outputTokens: number } | null;

  /** Start streaming UI generation */
  generate: (body: StreamRequestBody) => void;

  /** Abort current streaming request */
  abort: () => void;

  /** Reset state */
  reset: () => void;
}

/**
 * React hook for streaming UI generation via JSONL
 *
 * @example
 * ```tsx
 * import { useUIStream, DynamicUI } from '@m0rphic/jsx-render/react';
 *
 * function App() {
 *   const { ui, isStreaming, error, generate } = useUIStream({
 *     url: '/api/generate-stream',
 *   });
 *
 *   return (
 *     <div>
 *       <button onClick={() => generate({ prompt: 'Create a login form' })}>
 *         Generate
 *       </button>
 *       {isStreaming && <div>Loading...</div>}
 *       {error && <div>Error: {error.message}</div>}
 *       {ui && <DynamicUI jsx={ui} />}
 *     </div>
 *   );
 * }
 * ```
 */
export function useUIStream(options: UseUIStreamOptions): UseUIStreamReturn {
  const { url, headers, onUI, onError, onDone } = options;

  const [ui, setUI] = useState<JSXElement | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [usage, setUsage] = useState<{ inputTokens: number; outputTokens: number } | null>(null);

  const abortRef = useRef<(() => void) | null>(null);

  const abort = useCallback(() => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
      setIsStreaming(false);
    }
  }, []);

  const reset = useCallback(() => {
    abort();
    setUI(null);
    setError(null);
    setUsage(null);
    setIsStreaming(false);
  }, [abort]);

  const generate = useCallback(
    (body: StreamRequestBody) => {
      // Abort any existing request
      abort();

      // Reset state
      setUI(null);
      setError(null);
      setUsage(null);
      setIsStreaming(true);

      const { abort: abortFn, promise } = streamUICore({
        url,
        body,
        headers,
        onUI: (newUI) => {
          setUI({ ...newUI }); // Create new reference for React update
          onUI?.(newUI);
        },
        onError: (err) => {
          setError(err);
          setIsStreaming(false);
          onError?.(err);
        },
        onDone: (usageInfo) => {
          setUsage(usageInfo);
          setIsStreaming(false);
          onDone?.(usageInfo);
        },
      });

      abortRef.current = abortFn;

      promise.catch((err) => {
        if (err instanceof Error && err.name !== 'AbortError') {
          setError(err);
          setIsStreaming(false);
          onError?.(err);
        }
      });
    },
    [url, headers, onUI, onError, onDone, abort]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current();
      }
    };
  }, []);

  return {
    ui,
    isStreaming,
    error,
    usage,
    generate,
    abort,
    reset,
  };
}

// ============================================================================
// Non-streaming generation hook (convenience wrapper)
// ============================================================================

/**
 * Options for useUIGenerate hook
 */
export interface UseUIGenerateOptions {
  /** API endpoint URL for UI generation */
  url: string;

  /** Custom headers */
  headers?: Record<string, string>;

  /** Callback on success */
  onSuccess?: (ui: JSXElement, usage: { inputTokens: number; outputTokens: number }) => void;

  /** Callback on error */
  onError?: (error: Error) => void;
}

/**
 * Return type for useUIGenerate hook
 */
export interface UseUIGenerateReturn {
  /** Generated UI element */
  ui: JSXElement | null;

  /** Loading state */
  isLoading: boolean;

  /** Error if any */
  error: Error | null;

  /** Token usage */
  usage: { inputTokens: number; outputTokens: number } | null;

  /** Generate UI (non-streaming) */
  generate: (body: StreamRequestBody) => Promise<void>;

  /** Reset state */
  reset: () => void;
}

/**
 * React hook for non-streaming UI generation
 *
 * @example
 * ```tsx
 * import { useUIGenerate, DynamicUI } from '@m0rphic/jsx-render/react';
 *
 * function App() {
 *   const { ui, isLoading, generate } = useUIGenerate({
 *     url: '/api/generate',
 *   });
 *
 *   return (
 *     <div>
 *       <button
 *         onClick={() => generate({ prompt: 'Create a button' })}
 *         disabled={isLoading}
 *       >
 *         {isLoading ? 'Generating...' : 'Generate'}
 *       </button>
 *       {ui && <DynamicUI jsx={ui} />}
 *     </div>
 *   );
 * }
 * ```
 */
export function useUIGenerate(options: UseUIGenerateOptions): UseUIGenerateReturn {
  const { url, headers, onSuccess, onError } = options;

  const [ui, setUI] = useState<JSXElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [usage, setUsage] = useState<{ inputTokens: number; outputTokens: number } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setUI(null);
    setError(null);
    setUsage(null);
    setIsLoading(false);
  }, []);

  const generate = useCallback(
    async (body: StreamRequestBody): Promise<void> => {
      // Abort any existing request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setUI(null);
      setError(null);
      setUsage(null);
      setIsLoading(true);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        const text = await response.text();
        if (!text || text.trim() === '') {
          throw new Error(`Server returned empty response (status ${response.status})`);
        }

        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Invalid JSON response: ${text.slice(0, 100)}`);
        }

        if (!response.ok) {
          const errorData = data as { error?: string };
          throw new Error(errorData.error || `HTTP ${response.status}`);
        }

        const result = data as {
          success: boolean;
          ui?: JSXElement;
          usage?: { inputTokens: number; outputTokens: number };
          error?: string;
        };

        if (!result.success || !result.ui) {
          throw new Error(result.error || 'No UI returned');
        }

        setUI(result.ui);
        setUsage(result.usage || null);
        onSuccess?.(result.ui, result.usage || { inputTokens: 0, outputTokens: 0 });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        onError?.(error);
      } finally {
        setIsLoading(false);
      }
    },
    [url, headers, onSuccess, onError]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return {
    ui,
    isLoading,
    error,
    usage,
    generate,
    reset,
  };
}
