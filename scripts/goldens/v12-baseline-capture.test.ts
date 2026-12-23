// @ts-nocheck — capture tooling executed by scripts/goldens/vitest.config.ts,
// outside tsconfig.app; Node types are intentionally not part of the app graph.
//
// VER-01 (Phase 48, v2.0) — v12 baseline capture, run BEFORE the Mermaid 13 flip.
// Renders the full family matrix through the app's real pipeline
// (renderDiagram → initMermaid pins → mermaid.render → sanitizeMermaidSVG) in
// light and dark, and writes SVGs + manifest to
// `.planning/milestones/v2.0-baseline/v12/`.
//
//   pnpm exec vitest run --config scripts/goldens/vitest.config.ts
//
// Harness conventions copied from diagram-type-sweep.test.ts: jsdom-only
// polyfills (getBBox is global in tests/vitest.setup.ts; getComputedTextLength
// is installed locally because timeline/architecture/c4 route through it),
// renderDiagram ONLY, and no assertions on geometry values.
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderDiagram, initMermaid } from '@/lib/mermaid/core';
import { SWEEP_FIXTURES } from '@/lib/mermaid/__tests__/fixtures/diagram-type-fixtures';
import { TEMPLATES } from '@/constants/templates';

// import.meta.url is not a file: URL under Vitest, so resolve the repo root by
// walking up from the launch directory until package.json is found.
function resolveRepoRoot() {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'package.json'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('repo root not found from ' + process.cwd());
    dir = parent;
  }
  return dir;
}

const REPO_ROOT = resolveRepoRoot();
const OUT_DIR = join(REPO_ROOT, '.planning', 'milestones', 'v2.0-baseline', 'v12');
const THEMES = ['light', 'dark'];

function buildFixtures() {
  const byType = new Map();

  for (const [key, fixture] of Object.entries(SWEEP_FIXTURES)) {
    if (fixture.expectedError) continue;
    byType.set(key, { type: key, content: fixture.content, source: 'sweep' });
  }

  // Fill the remaining v1.8 families from the app's official templates.
  // First template per type wins.
  for (const template of TEMPLATES) {
    if (byType.has(template.type)) continue;
    byType.set(template.type, {
      type: template.type,
      content: template.content,
      source: 'template',
    });
  }

  return [...byType.values()].sort((left, right) => left.type.localeCompare(right.type));
}

describe('v12 baseline capture (VER-01)', () => {
  beforeAll(() => {
    // jsdom exposes SVGElement on the global scope; its prototype is indexed by
    // name because the member under test is a polyfill, not a typed API.
    const globalScope = globalThis;
    const proto = globalScope.SVGElement?.prototype;
    if (proto && typeof proto.getComputedTextLength !== 'function') {
      proto.getComputedTextLength = function getComputedTextLength() {
        return (this.textContent ?? '').length * 8;
      };
    }
  });

  it('captures every fixture in both themes with a provenance manifest', async () => {
    const fixtures = buildFixtures();
    expect(fixtures.length).toBeGreaterThanOrEqual(30);

    const installedVersion = JSON.parse(
      readFileSync(join(REPO_ROOT, 'node_modules', 'mermaid', 'package.json'), 'utf8'),
    ).version;

    mkdirSync(OUT_DIR, { recursive: true });

    const cells = [];

    for (const theme of THEMES) {
      initMermaid(theme);
      for (const fixture of fixtures) {
        const id = `baseline_${fixture.type}_${theme}`;
        const { svg, error } = await renderDiagram(fixture.content, id);
        const fileName = error ? null : `${fixture.type}-${theme}.svg`;
        if (fileName) {
          writeFileSync(join(OUT_DIR, fileName), svg, 'utf8');
        }
        cells.push({
          type: fixture.type,
          theme,
          source: fixture.source,
          file: fileName,
          bytes: error ? 0 : Buffer.byteLength(svg, 'utf8'),
          error,
        });
      }
    }

    const manifest = {
      provenance: {
        capturedAt: new Date().toISOString(),
        installedMermaid: installedVersion,
        pipeline: 'renderDiagram (initMermaid pins → mermaid.render → sanitizeMermaidSVG)',
        environment: 'jsdom (vitest, scripts/goldens/vitest.config.ts)',
        phase: '48 — Baseline & spike Mermaid 13',
        requirement: 'VER-01',
        command: 'pnpm exec vitest run --config scripts/goldens/vitest.config.ts',
      },
      themes: THEMES,
      fixtureCount: fixtures.length,
      cells,
    };
    writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

    const failures = cells.filter((cell) => cell.error !== null);
    expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  });
});
