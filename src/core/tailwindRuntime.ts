/**
 * @m0rphic/jsx-render - Tailwind Runtime Support
 *
 * Automatically ensures Tailwind CSS is available for dynamically generated classes.
 * This solves the JIT compilation problem where runtime-generated classes aren't in the bundle.
 */

// Track initialization state
let tailwindInjected = false;
let tailwindReady = false;
let readyCallbacks: Array<() => void> = [];

/**
 * Tailwind CDN configuration
 */
export interface TailwindConfig {
  darkMode?: 'class' | 'media';
  theme?: {
    extend?: Record<string, unknown>;
  };
  plugins?: unknown[];
}

const DEFAULT_CONFIG: TailwindConfig = {
  darkMode: 'class',
  theme: {
    extend: {},
  },
};

/**
 * Checks if Tailwind CDN is already loaded
 */
export function isTailwindLoaded(): boolean {
  return typeof (window as unknown as { tailwind?: unknown }).tailwind !== 'undefined';
}

/**
 * Ensures Tailwind CDN is loaded and configured.
 * Safe to call multiple times - will only inject once.
 *
 * @param config - Optional Tailwind configuration
 * @returns Promise that resolves when Tailwind is ready
 *
 * @example
 * // Call once at app startup
 * await ensureTailwind();
 *
 * // Or with custom config
 * await ensureTailwind({
 *   darkMode: 'class',
 *   theme: { extend: { colors: { brand: '#ff0000' } } }
 * });
 */
export function ensureTailwind(config?: TailwindConfig): Promise<void> {
  return new Promise((resolve) => {
    // If already ready, resolve immediately
    if (tailwindReady) {
      resolve();
      return;
    }

    // If already injected but not ready, wait for it
    if (tailwindInjected) {
      readyCallbacks.push(resolve);
      return;
    }

    // Check if Tailwind is already on the page (user added it manually)
    if (isTailwindLoaded()) {
      tailwindInjected = true;
      tailwindReady = true;
      resolve();
      return;
    }

    // Mark as injected to prevent duplicate injections
    tailwindInjected = true;

    // Add callback for when ready
    readyCallbacks.push(resolve);

    // Inject Tailwind CDN script
    const script = document.createElement('script');
    script.src = 'https://cdn.tailwindcss.com';
    script.async = true;

    script.onload = () => {
      // Configure Tailwind after it loads
      const mergedConfig = { ...DEFAULT_CONFIG, ...config };
      (window as unknown as { tailwind: { config: TailwindConfig } }).tailwind.config = mergedConfig;

      // Mark as ready and notify all waiting callbacks
      tailwindReady = true;
      readyCallbacks.forEach((cb) => cb());
      readyCallbacks = [];

      console.log('[m0rphic] Tailwind CSS runtime loaded');
    };

    script.onerror = () => {
      console.error('[m0rphic] Failed to load Tailwind CDN');
      // Still resolve to not block rendering, classes just won't work
      tailwindReady = true;
      readyCallbacks.forEach((cb) => cb());
      readyCallbacks = [];
    };

    // Inject into document head
    document.head.appendChild(script);
  });
}

/**
 * Synchronously checks if Tailwind runtime is ready.
 * Use this to conditionally show loading states.
 */
export function isTailwindReady(): boolean {
  return tailwindReady || isTailwindLoaded();
}

/**
 * React hook for ensuring Tailwind is loaded.
 * Returns loading state that components can use.
 *
 * @example
 * function MyComponent() {
 *   const tailwindReady = useTailwind();
 *
 *   if (!tailwindReady) {
 *     return <div>Loading styles...</div>;
 *   }
 *
 *   return <DynamicUI />;
 * }
 */
export function useTailwind(config?: TailwindConfig): boolean {
  // This is a simple implementation - in a real app you'd use React.useState/useEffect
  // For now, just trigger the load and return current state
  if (!tailwindInjected && typeof window !== 'undefined') {
    ensureTailwind(config);
  }
  return tailwindReady || isTailwindLoaded();
}

/**
 * Auto-initialize Tailwind when this module is imported (browser only).
 * This provides zero-config setup for most use cases.
 */
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  // Auto-inject on module load with a small delay to not block initial render
  setTimeout(() => {
    if (!tailwindInjected && !isTailwindLoaded()) {
      ensureTailwind().catch(() => {
        // Silently handle errors - Tailwind is optional enhancement
      });
    }
  }, 0);
}
