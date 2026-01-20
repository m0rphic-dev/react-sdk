/**
 * @m0rphic/jsx-render - Client-side Streaming Support
 *
 * JSONL streaming utilities for progressive UI rendering.
 * Works with the server module's JSONL stream output.
 */

import type { JSXElement } from './types';

// ============================================================================
// Types
// ============================================================================

/**
 * JSONL Patch operation types (matches server module)
 */
export type PatchOp =
  | { op: 'init'; value: JSXElement }
  | { op: 'set'; path: string; value: unknown }
  | { op: 'append'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'done'; usage?: { inputTokens: number; outputTokens: number } }
  | { op: 'error'; message: string };

/**
 * Streaming state
 */
export interface StreamState {
  /** Current UI element (updated progressively) */
  ui: JSXElement | null;

  /** Loading state */
  isLoading: boolean;

  /** Error if any */
  error: Error | null;

  /** Whether streaming is complete */
  isDone: boolean;

  /** Token usage (available after completion) */
  usage: { inputTokens: number; outputTokens: number } | null;
}

/**
 * Stream options
 */
export interface StreamOptions {
  /** API endpoint URL */
  url: string;

  /** Request body */
  body: {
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
  };

  /** Custom headers */
  headers?: Record<string, string>;

  /** Callback for each patch */
  onPatch?: (patch: PatchOp) => void;

  /** Callback for UI updates */
  onUI?: (ui: JSXElement) => void;

  /** Callback for errors */
  onError?: (error: Error) => void;

  /** Callback when done */
  onDone?: (usage: { inputTokens: number; outputTokens: number } | null) => void;

  /** AbortSignal for cancellation */
  signal?: AbortSignal;
}

// ============================================================================
// JSONL Parser
// ============================================================================

/**
 * Parse a JSONL line into a PatchOp
 */
export function parseJSONLLine(line: string): PatchOp | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed) as PatchOp;
  } catch {
    return null;
  }
}

/**
 * Creates a JSONL stream reader that parses lines as they arrive
 */
export function createJSONLReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onPatch: (patch: PatchOp) => void
): () => Promise<void> {
  const decoder = new TextDecoder();
  let buffer = '';

  return async function read(): Promise<void> {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        // Process any remaining buffer
        if (buffer.trim()) {
          const patch = parseJSONLLine(buffer);
          if (patch) onPatch(patch);
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      // Process complete lines
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        const patch = parseJSONLLine(line);
        if (patch) onPatch(patch);
      }
    }
  };
}

// ============================================================================
// Streaming Client
// ============================================================================

/**
 * Stream UI from a JSONL endpoint
 *
 * @example
 * ```typescript
 * const { abort } = streamUI({
 *   url: '/api/generate-stream',
 *   body: { prompt: 'Create a login form' },
 *   onUI: (ui) => setUI(ui),
 *   onError: (err) => setError(err),
 *   onDone: (usage) => console.log('Done!', usage),
 * });
 *
 * // To cancel:
 * abort();
 * ```
 */
export function streamUI(options: StreamOptions): {
  abort: () => void;
  promise: Promise<StreamState>;
} {
  const controller = new AbortController();
  const signal = options.signal || controller.signal;

  const state: StreamState = {
    ui: null,
    isLoading: true,
    error: null,
    isDone: false,
    usage: null,
  };

  const promise = (async (): Promise<StreamState> => {
    try {
      const response = await fetch(options.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        body: JSON.stringify(options.body),
        signal,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`HTTP ${response.status}: ${text || 'Request failed'}`);
      }

      if (!response.body) {
        throw new Error('Response body is null');
      }

      const reader = response.body.getReader();
      const readJSONL = createJSONLReader(reader, (patch) => {
        options.onPatch?.(patch);

        switch (patch.op) {
          case 'init':
            state.ui = patch.value;
            options.onUI?.(patch.value);
            break;

          case 'set':
            if (state.ui) {
              applyPatch(state.ui, patch.path, patch.value);
              options.onUI?.(state.ui);
            }
            break;

          case 'append':
            if (state.ui) {
              applyAppend(state.ui, patch.path, patch.value);
              options.onUI?.(state.ui);
            }
            break;

          case 'remove':
            if (state.ui) {
              applyRemove(state.ui, patch.path);
              options.onUI?.(state.ui);
            }
            break;

          case 'done':
            state.isDone = true;
            state.isLoading = false;
            state.usage = patch.usage || null;
            options.onDone?.(patch.usage || null);
            break;

          case 'error':
            state.error = new Error(patch.message);
            state.isLoading = false;
            options.onError?.(state.error);
            break;
        }
      });

      await readJSONL();

      if (!state.isDone && !state.error) {
        state.isDone = true;
        state.isLoading = false;
      }

      return state;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        state.isLoading = false;
        return state;
      }

      state.error = err instanceof Error ? err : new Error(String(err));
      state.isLoading = false;
      options.onError?.(state.error);
      return state;
    }
  })();

  return {
    abort: () => controller.abort(),
    promise,
  };
}

// ============================================================================
// Patch Operations
// ============================================================================

/**
 * Apply a 'set' patch to a JSX element
 * Path format: "children.0.props.className" or "props.style.color"
 */
function applyPatch(root: JSXElement, path: string, value: unknown): void {
  const parts = path.split('.');
  let current: unknown = root;

  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[key];
    } else {
      return; // Path doesn't exist
    }
  }

  const lastKey = parts[parts.length - 1];
  if (current && typeof current === 'object') {
    (current as Record<string, unknown>)[lastKey] = value;
  }
}

/**
 * Apply an 'append' patch (for arrays like children)
 */
function applyAppend(root: JSXElement, path: string, value: unknown): void {
  const parts = path.split('.');
  let current: unknown = root;

  for (const key of parts) {
    if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[key];
    } else {
      return;
    }
  }

  if (Array.isArray(current)) {
    current.push(value);
  }
}

/**
 * Apply a 'remove' patch
 */
function applyRemove(root: JSXElement, path: string): void {
  const parts = path.split('.');
  let current: unknown = root;

  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[key];
    } else {
      return;
    }
  }

  const lastKey = parts[parts.length - 1];
  if (current && typeof current === 'object') {
    if (Array.isArray(current)) {
      const index = parseInt(lastKey, 10);
      if (!isNaN(index)) {
        current.splice(index, 1);
      }
    } else {
      delete (current as Record<string, unknown>)[lastKey];
    }
  }
}

// Re-export with alias for convenience
export { parseJSONLLine as parsePatch };
