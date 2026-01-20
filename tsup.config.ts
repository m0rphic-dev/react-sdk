import { defineConfig } from 'tsup';

export default defineConfig([
  // Main entry (core + generator)
  {
    entry: ['src/index.ts'],
    format: ['cjs', 'esm'],
    dts: true,
    sourcemap: true,
    clean: true,
    external: ['react', 'react-dom'],
  },
  // React entry (hooks + components)
  {
    entry: ['src/react.ts'],
    format: ['cjs', 'esm'],
    dts: true,
    sourcemap: true,
    external: ['react', 'react-dom'],
    outDir: 'dist',
  },
  // Server entry (Node.js backend APIs)
  {
    entry: ['src/server/index.ts'],
    format: ['cjs', 'esm'],
    dts: true,
    sourcemap: true,
    external: ['react', 'react-dom', '@anthropic-ai/sdk'],
    outDir: 'dist/server',
  },
]);
