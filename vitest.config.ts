import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html', 'lcov'],
      include: ['src/core/**/*.ts', 'src/server/**/*.ts'],
      exclude: [
        'src/core/index.ts', // Re-export file
        'src/**/*.test.ts',
        'src/**/*.d.ts',
      ],
      thresholds: {
        // Threshold allows for these hard-to-test edge cases:
        // - tailwindRuntime.ts:155 - catch block in auto-init setTimeout (async edge case)
        // - renderer.ts:229 - branch coverage artifact
        // - streaming.ts:253-255 - AbortError handling (timing-dependent)
        // - server/index.ts:344-346 - Anthropic client creation without mock
        // - server/index.ts:426 - empty text event handler
        lines: 99.5,
        functions: 100,
        branches: 97.5,
        statements: 99.5,
      },
    },
  },
});
