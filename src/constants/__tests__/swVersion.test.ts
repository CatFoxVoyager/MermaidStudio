import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Path guard (src/constants/__tests__ -> repo root): the service worker that
// ships the PWA cache and its invalidation signal.
const SW_PATH = resolve(__dirname, '../../../public/sw.js');

/**
 * VER-05 regression guard: bumping only CACHE_VERSION leaves CACHE_NAME on the
 * old v5 cache, so stale v12 chunks survive activation. These static checks
 * pin the bumped cache name and keep the activate cleanup contract intact.
 */
describe('public/sw.js cache version', () => {
  const sw = readFileSync(SW_PATH, 'utf8');

  it('declares the bumped mermaidstudio-v6 cache name', () => {
    expect(sw).toMatch(/const CACHE_NAME = 'mermaidstudio-v6';/);
  });

  it('does not reference the previous mermaidstudio-v5 cache name', () => {
    expect(sw).not.toContain('mermaidstudio-v5');
  });

  it('declares CACHE_VERSION as an ISO YYYY-MM-DD date', () => {
    expect(sw).toMatch(/const CACHE_VERSION = '\d{4}-\d{2}-\d{2}';/);
  });

  it('activate deletes every cache whose name differs from CACHE_NAME and claims clients', () => {
    expect(sw).toMatch(/\.filter\(\(name\) => name !== CACHE_NAME\)/);
    expect(sw).toMatch(/caches\.delete\(name\)/);
    expect(sw).toMatch(/self\.clients\.claim\(\)/);
  });
});
