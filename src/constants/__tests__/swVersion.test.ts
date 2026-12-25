import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Path guard (src/constants/__tests__ -> repo root): the service worker that
// ships the PWA cache and its invalidation signal.
const SW_PATH = resolve(__dirname, '../../../public/sw.js');

/**
 * VER-05 regression guard: the cache storage key is CACHE_KEY, composed from
 * both CACHE_NAME and CACHE_VERSION, so bumping either invalidates the cache.
 * These static checks pin the bumped release name, the version date, and the
 * activate cleanup contract over CACHE_KEY (52 IN-01).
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

  it('derives CACHE_KEY from CACHE_NAME and CACHE_VERSION and uses it for every cache open', () => {
    expect(sw).toMatch(/const CACHE_KEY = `\$\{CACHE_NAME\}-\$\{CACHE_VERSION\}`;/);
    const opens = sw.match(/caches\.open\(([^)]+)\)/g) ?? [];
    expect(opens.length).toBeGreaterThanOrEqual(3);
    for (const call of opens) expect(call).toBe('caches.open(CACHE_KEY)');
  });

  it('activate deletes every cache whose name differs from CACHE_KEY and claims clients', () => {
    expect(sw).toMatch(/\.filter\(\(name\) => name !== CACHE_KEY\)/);
    expect(sw).toMatch(/caches\.delete\(name\)/);
    expect(sw).toMatch(/self\.clients\.claim\(\)/);
  });
});
