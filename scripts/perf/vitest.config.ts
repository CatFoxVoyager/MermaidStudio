import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Dedicated jsdom harness for the v12 -> v13 raw mermaid.render benchmark
// (VER-05, Phase 52). It lives outside the app's vitest include (which only
// matches **/__tests__/**) and outside tsconfig.app, so the benchmark never
// runs as part of the application suite.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
  },
  test: {
    root: fileURLToPath(new URL('.', import.meta.url)),
    environment: 'jsdom',
    setupFiles: [fileURLToPath(new URL('../../tests/vitest.setup.ts', import.meta.url))],
    include: ['render-benchmark.test.ts'],
    testTimeout: 300_000,
    hookTimeout: 30_000,
  },
});
