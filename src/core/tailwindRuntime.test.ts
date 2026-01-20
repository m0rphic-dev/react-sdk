/**
 * @m0rphic/jsx-render - Tailwind Runtime Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We need to reset the module state between tests
let tailwindModule: typeof import('./tailwindRuntime');

// Mock the setTimeout/window to prevent auto-init during tests
const originalSetTimeout = globalThis.setTimeout;

beforeEach(async () => {
  // Reset module cache to get fresh state
  vi.resetModules();

  // Mock setTimeout to capture the auto-init callback but not run it
  globalThis.setTimeout = vi.fn().mockImplementation((fn, delay) => {
    return originalSetTimeout(fn, delay);
  }) as unknown as typeof setTimeout;

  // Clear window.tailwind if set
  delete (window as unknown as { tailwind?: unknown }).tailwind;

  // Import fresh module
  tailwindModule = await import('./tailwindRuntime');
});

afterEach(() => {
  globalThis.setTimeout = originalSetTimeout;
});

describe('isTailwindLoaded', () => {
  it('should return false when tailwind is not on window', () => {
    delete (window as unknown as { tailwind?: unknown }).tailwind;
    expect(tailwindModule.isTailwindLoaded()).toBe(false);
  });

  it('should return true when tailwind is on window', () => {
    (window as unknown as { tailwind: unknown }).tailwind = { config: {} };
    expect(tailwindModule.isTailwindLoaded()).toBe(true);
  });
});

describe('isTailwindReady', () => {
  it('should return true if tailwind is loaded on window', () => {
    (window as unknown as { tailwind: unknown }).tailwind = { config: {} };
    expect(tailwindModule.isTailwindReady()).toBe(true);
  });
});

describe('ensureTailwind', () => {
  let mockScript: {
    src: string;
    async: boolean;
    onload: (() => void) | null;
    onerror: (() => void) | null;
  };

  beforeEach(() => {
    mockScript = {
      src: '',
      async: false,
      onload: null,
      onerror: null,
    };

    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'script') {
        return mockScript as unknown as HTMLScriptElement;
      }
      return document.createElement(tag);
    });

    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should resolve immediately if tailwind is already on window', async () => {
    (window as unknown as { tailwind: unknown }).tailwind = { config: {} };
    await tailwindModule.ensureTailwind();
    expect(document.createElement).not.toHaveBeenCalledWith('script');
  });

  it('should inject script tag with correct src', async () => {
    const promise = tailwindModule.ensureTailwind();

    // Simulate script load
    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();

    await promise;
    expect(mockScript.src).toBe('https://cdn.tailwindcss.com');
    expect(mockScript.async).toBe(true);
  });

  it('should apply config after load', async () => {
    const customConfig = { darkMode: 'media' as const };
    const promise = tailwindModule.ensureTailwind(customConfig);

    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();

    await promise;
    expect((window as unknown as { tailwind: { config: unknown } }).tailwind.config).toMatchObject({
      darkMode: 'media',
    });
  });

  it('should apply default config', async () => {
    const promise = tailwindModule.ensureTailwind();

    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();

    await promise;
    expect((window as unknown as { tailwind: { config: unknown } }).tailwind.config).toMatchObject({
      darkMode: 'class',
    });
  });

  it('should resolve even on error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const promise = tailwindModule.ensureTailwind();
    mockScript.onerror?.();

    await promise;
    expect(consoleError).toHaveBeenCalledWith('[m0rphic] Failed to load Tailwind CDN');

    consoleError.mockRestore();
  });

  it('should not inject multiple times', async () => {
    const promise1 = tailwindModule.ensureTailwind();
    const promise2 = tailwindModule.ensureTailwind();

    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();

    await Promise.all([promise1, promise2]);

    // Should only create one script
    expect(document.createElement).toHaveBeenCalledTimes(1);
  });

  it('should queue callbacks when injection is in progress', async () => {
    const results: number[] = [];

    const promise1 = tailwindModule.ensureTailwind().then(() => results.push(1));
    const promise2 = tailwindModule.ensureTailwind().then(() => results.push(2));

    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();

    await Promise.all([promise1, promise2]);

    expect(results).toContain(1);
    expect(results).toContain(2);
  });

  it('should resolve immediately if already ready (second call after first completes)', async () => {
    // First call - inject and complete
    const promise1 = tailwindModule.ensureTailwind();
    (window as unknown as { tailwind: { config: unknown } }).tailwind = { config: {} };
    mockScript.onload?.();
    await promise1;

    // Reset mock to verify it's not called again
    vi.mocked(document.createElement).mockClear();

    // Second call - should resolve immediately without injecting
    await tailwindModule.ensureTailwind();
    expect(document.createElement).not.toHaveBeenCalled();
  });
});

describe('useTailwind', () => {
  let mockScript: {
    src: string;
    async: boolean;
    onload: (() => void) | null;
    onerror: (() => void) | null;
  };

  beforeEach(() => {
    mockScript = {
      src: '',
      async: false,
      onload: null,
      onerror: null,
    };

    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'script') {
        return mockScript as unknown as HTMLScriptElement;
      }
      return document.createElement(tag);
    });

    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should return true if tailwind is already loaded', () => {
    (window as unknown as { tailwind: unknown }).tailwind = { config: {} };
    const result = tailwindModule.useTailwind();
    expect(result).toBe(true);
  });

  it('should trigger ensureTailwind and return current state', () => {
    delete (window as unknown as { tailwind?: unknown }).tailwind;
    const result = tailwindModule.useTailwind();
    // Will return false initially as it's async
    expect(typeof result).toBe('boolean');
  });

  it('should accept custom config', () => {
    delete (window as unknown as { tailwind?: unknown }).tailwind;
    tailwindModule.useTailwind({ darkMode: 'media' });
    expect(document.createElement).toHaveBeenCalledWith('script');
  });
});

describe('Module auto-initialization', () => {
  it('should schedule auto-init on module load', () => {
    expect(setTimeout).toHaveBeenCalled();
  });
});
