import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Dedicated capture harness for the v12 baseline (VER-01, Phase 48). It lives
// outside the app's vitest include (which only matches **/__tests__/**) and
// outside tsconfig.app, so Node APIs used by a one-off capture never leak into
// the production type-check.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
  },
  test: {
    root: fileURLToPath(new URL('.', import.meta.url)),
    environment: 'jsdom',
    setupFiles: [fileURLToPath(new URL('../../tests/vitest.setup.ts', import.meta.url))],
    include: ['v12-baseline-capture.test.ts'],
    testTimeout: 300_000,
    hookTimeout: 30_000,
  },
});
