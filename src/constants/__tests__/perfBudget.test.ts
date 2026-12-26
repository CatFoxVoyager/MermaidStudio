import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Path guards (src/constants/__tests__ -> repo root):
// - scripts/check-editor-lazy.mjs: the deterministic entry-budget guard.
// - package.json: wires the post-build chunk guards in CI.
// - docs/reports/mermaid13-render-benchmark.md: tracked v12 -> v13 render
//   benchmark record, which must name the locked deterministic budget.
const EDITOR_LAZY_GUARD = resolve(__dirname, '../../../scripts/check-editor-lazy.mjs');
const PACKAGE_JSON = resolve(__dirname, '../../../package.json');
const BENCHMARK_REPORT = resolve(__dirname, '../../../docs/reports/mermaid13-render-benchmark.md');

const GUARD_SCRIPTS = ['check:elk', 'check:editor-lazy', 'check:ai-lazy', 'check:cdn-embed'];

/**
 * VER-05 regression guard (Phase 52): the hard performance gate is the
 * deterministic 342 kB entry budget plus the ELK/editor-lazy/AI-lazy chunk
 * guards. Wall-clock render timings are recorded informationally only.
 */
describe('perf budget and chunk guard pins (VER-05, 52-05)', () => {
  it('pins the deterministic entry budget at 342 kB in the editor-lazy guard', () => {
    const guard = readFileSync(EDITOR_LAZY_GUARD, 'utf8');
    const match = guard.match(/const\s+ENTRY_BUDGET_KB\s*=\s*(\d+)\s*;/);
    expect(match?.[1], 'ENTRY_BUDGET_KB declaration missing from check-editor-lazy.mjs').toBe(
      '342'
    );
    expect(guard).toContain('ENTRY_BUDGET_KB = 342');
  });

  it.each(GUARD_SCRIPTS)('wires the %s guard script in package.json', scriptName => {
    const pkg = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8'));
    expect(pkg.scripts, 'package.json has no scripts block').toBeTruthy();
    expect(
      pkg.scripts[scriptName],
      `package.json is missing the ${scriptName} script`
    ).toBeTruthy();
  });

  it('benchmark report carries the locked budget note and marks timing informational', () => {
    const report = readFileSync(BENCHMARK_REPORT, 'utf8');
    expect(report).toContain('342 kB entry budget');
    expect(report).toContain('chunk guards');
    expect(report).toMatch(/informational/i);
    expect(report).toMatch(/never asserted/i);
  });
});
