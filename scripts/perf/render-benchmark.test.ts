// @ts-nocheck — benchmark tooling executed by scripts/perf/vitest.config.ts,
// outside tsconfig.app; Node types are intentionally not part of the app graph.
//
// VER-05 (Phase 52) — v12 -> v13 raw mermaid.render benchmark.
//
// Measures raw `mermaid.render` timings for mermaid@12.4.1 (installed under the
// ignored node_modules/.cache/mermaid12 prefix by install-mermaid12.mjs) and
// mermaid@13.0.0 (the project install) over a fixed fixture subset, then writes
// the tracked report docs/reports/mermaid13-render-benchmark.md with provenance.
//
//   pnpm run benchmark:render
//   BENCHMARK_QUICK=1 pnpm run benchmark:render   # 4-render smoke run
//
// Timings are host-sensitive and recorded, never asserted in CI. The hard CI
// perf gate stays deterministic: the 342 kB entry budget and chunk guards.
import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import mermaid13 from 'mermaid';
import { SWEEP_FIXTURES } from '@/lib/mermaid/__tests__/fixtures/diagram-type-fixtures';

const EXPECTED_V12 = '12.4.1';
const EXPECTED_V13 = '13.0.0';

const FULL_FIXTURES = [
  'flowchart',
  'sequence',
  'classDiagram',
  'stateDiagram',
  'erDiagram',
  'sankey',
];
const QUICK_FIXTURES = ['flowchart', 'sequence'];

const FULL_WARMUP = 1;
const FULL_ITERATIONS = 5;
const QUICK_WARMUP = 0;
const QUICK_ITERATIONS = 1;

const QUICK = process.env.BENCHMARK_QUICK === '1';
const FIXTURE_KEYS = QUICK ? QUICK_FIXTURES : FULL_FIXTURES;
const WARMUP = QUICK ? QUICK_WARMUP : FULL_WARMUP;
const ITERATIONS = QUICK ? QUICK_ITERATIONS : FULL_ITERATIONS;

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
const PREFIX = join(REPO_ROOT, 'node_modules', '.cache', 'mermaid12');
const V12_PKG_PATH = join(PREFIX, 'node_modules', 'mermaid', 'package.json');
const V13_PKG_PATH = join(REPO_ROOT, 'node_modules', 'mermaid', 'package.json');
const REPORT_PATH = join(REPO_ROOT, 'docs', 'reports', 'mermaid13-render-benchmark.md');
const SMOKE_PATH = join(PREFIX, 'benchmark-smoke.md');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

let renderCounter = 0;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Nearest-rank p95: for N = 5 iterations this is the largest sample.
function p95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(0.95 * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))];
}

function fmt(value) {
  return value.toFixed(2);
}

/**
 * Resolve mermaid 12 from the isolated prefix. Fails loudly when the prefix is
 * missing or resolves to anything but 12.4.1.
 */
async function loadMermaid12() {
  if (!existsSync(V12_PKG_PATH)) {
    throw new Error(
      `mermaid 12 prefix is missing at ${V12_PKG_PATH} — run "node scripts/perf/install-mermaid12.mjs" first`,
    );
  }
  const pkg = readJson(V12_PKG_PATH);
  if (pkg.version !== EXPECTED_V12) {
    throw new Error(
      `mermaid 12 prefix resolved to version ${pkg.version}; expected ${EXPECTED_V12}`,
    );
  }
  const requireFromMermaid = createRequire(V12_PKG_PATH);
  const entry = requireFromMermaid.resolve('mermaid');
  const mod = await import(/* @vite-ignore */ pathToFileURL(entry).href);
  const api = mod.default ?? mod;
  if (!api || typeof api.render !== 'function') {
    throw new Error(`mermaid 12 entry ${entry} did not expose a render() API`);
  }
  return api;
}

async function renderOnce(api, id, content) {
  document.body.innerHTML = '';
  const started = performance.now();
  const out = await api.render(id, content);
  const elapsed = performance.now() - started;
  const svg = typeof out === 'string' ? out : out?.svg;
  document.body.innerHTML = '';
  if (typeof svg !== 'string' || svg.length === 0) {
    throw new Error(`render ${id} produced no SVG output`);
  }
  return elapsed;
}

async function measure(api, versionLabel, fixtureKeys, warmup, iterations) {
  const rows = [];
  let totalMeasurements = 0;

  for (const key of fixtureKeys) {
    const fixture = SWEEP_FIXTURES[key];
    if (!fixture) throw new Error(`missing SWEEP_FIXTURES entry for "${key}"`);
    const content = fixture.content;

    for (let w = 0; w < warmup; w += 1) {
      await renderOnce(api, `bench_${versionLabel}_${key}_warm_${w}_${renderCounter++}`, content);
    }

    const samples = [];
    for (let i = 0; i < iterations; i += 1) {
      const id = `bench_${versionLabel}_${key}_i${i}_${renderCounter++}`;
      const ms = await renderOnce(api, id, content);
      if (!Number.isFinite(ms)) throw new Error(`render ${id} produced a non-finite timing`);
      samples.push(ms);
    }

    if (samples.length === 0) {
      throw new Error(`zero measurements collected for ${versionLabel} fixture "${key}"`);
    }
    totalMeasurements += samples.length;
    rows.push({
      fixture: key,
      samples,
      median: median(samples),
      p95: p95(samples),
    });
  }

  if (totalMeasurements === 0) {
    throw new Error(`zero measurements collected for ${versionLabel}`);
  }
  return { rows, totalMeasurements };
}

function buildReport({ v12, v13, provenance }) {
  const lines = [];
  const modeLabel = QUICK ? 'smoke (BENCHMARK_QUICK=1)' : 'full';

  lines.push('# Mermaid v12 to v13 raw render benchmark');
  lines.push('');
  lines.push(
    `Raw \`mermaid.render\` timings for **mermaid@12.4.1** versus **mermaid@13.0.0** in jsdom. ` +
      `This is the tracked v12 to v13 render benchmark record (VER-05).`,
  );
  lines.push('');
  lines.push('## Provenance');
  lines.push('');
  lines.push('| Field | Value |');
  lines.push('|-------|-------|');
  lines.push(`| Capture date (host clock) | ${provenance.capturedAt} |`);
  lines.push(`| Capture command | \`${provenance.command}\` |`);
  lines.push(`| Capture mode | ${modeLabel} |`);
  lines.push(`| Runtime | Node ${provenance.nodeVersion} |`);
  lines.push(`| DOM environment | jsdom ${provenance.jsdomVersion} (vitest ${provenance.vitestVersion}) |`);
  lines.push(
    `| Mermaid versions | mermaid@${EXPECTED_V12} (isolated prefix \`node_modules/.cache/mermaid12\`), mermaid@${EXPECTED_V13} (project install) |`,
  );
  lines.push(`| Fixtures | ${FIXTURE_KEYS.join(', ')} |`);
  lines.push(
    `| Iterations | ${WARMUP} warmup + ${ITERATIONS} measured per fixture per version (${FIXTURE_KEYS.length * 2 * (WARMUP + ITERATIONS)} total renders: ${v12.totalMeasurements + v13.totalMeasurements} measured + ${FIXTURE_KEYS.length * 2 * WARMUP} warmup) |`,
  );
  lines.push(
    `| Render settings | raw \`mermaid.render\`; \`startOnLoad: false\`, \`securityLevel: 'strict'\`; v12 \`flowchart.htmlLabels: false\` (SVG text labels in both versions) |`,
  );
  lines.push('');
  lines.push('## Raw render timings');
  lines.push('');
  lines.push(
    '| Fixture | mermaid@12.4.1 median (ms) | mermaid@12.4.1 p95 (ms) | mermaid@13.0.0 median (ms) | mermaid@13.0.0 p95 (ms) |',
  );
  lines.push(
    '|---------|----------------------------|-------------------------|----------------------------|-------------------------|',
  );

  let v12MedianTotal = 0;
  let v12P95Total = 0;
  let v13MedianTotal = 0;
  let v13P95Total = 0;

  for (let i = 0; i < FIXTURE_KEYS.length; i += 1) {
    const row12 = v12.rows[i];
    const row13 = v13.rows[i];
    v12MedianTotal += row12.median;
    v12P95Total += row12.p95;
    v13MedianTotal += row13.median;
    v13P95Total += row13.p95;
    lines.push(
      `| ${row12.fixture} | ${fmt(row12.median)} | ${fmt(row12.p95)} | ${fmt(row13.median)} | ${fmt(row13.p95)} |`,
    );
  }

  lines.push(
    `| **Total** | ${fmt(v12MedianTotal)} | ${fmt(v12P95Total)} | ${fmt(v13MedianTotal)} | ${fmt(v13P95Total)} |`,
  );
  lines.push('');
  lines.push(
    `p95 uses the nearest-rank definition (the ceil(0.95 x N)-th sorted sample; equal to the maximum for N = ${ITERATIONS}). ` +
      `Median is the middle sample (N = ${ITERATIONS}). The **Total** row sums the per-fixture values.`,
  );
  lines.push('');
  lines.push('## Locked performance budget');
  lines.push('');
  lines.push(
    `The hard CI performance gate is deterministic and remains the **342 kB entry budget** ` +
      `(\`ENTRY_BUDGET_KB = 342\` in \`scripts/check-editor-lazy.mjs\`, compared as bytes / 1024 unrounded) ` +
      `plus the ELK, editor-lazy and AI-lazy chunk guards (\`pnpm run check:elk\`, \`pnpm run check:editor-lazy\`, ` +
      `\`pnpm run check:ai-lazy\`). \`src/constants/__tests__/perfBudget.test.ts\` pins the budget and guard scripts.`,
  );
  lines.push('');
  lines.push(
    'Wall-clock timings in this report are informational only — they are host-sensitive and are never asserted in CI.',
  );
  lines.push('');

  return lines.join('\n');
}

describe('v12 -> v13 raw mermaid.render benchmark (VER-05)', () => {
  beforeAll(() => {
    // jsdom implements no SVG text-metrics APIs; mermaid 12's text wrapping
    // routes through getComputedTextLength (see diagram-type-sweep.test.ts).
    const globalScope = globalThis;
    const proto = globalScope.SVGElement?.prototype;
    if (proto && typeof proto.getComputedTextLength !== 'function') {
      proto.getComputedTextLength = function getComputedTextLength() {
        return (this.textContent ?? '').length * 8;
      };
    }
  });

  it('measures both mermaid versions and writes the benchmark report', async () => {
    const v12api = await loadMermaid12();

    const v13pkg = readJson(V13_PKG_PATH);
    expect(v13pkg.version, 'project mermaid version must be 13.0.0').toBe(EXPECTED_V13);

    mermaid13.initialize({ startOnLoad: false, securityLevel: 'strict' });
    v12api.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      flowchart: { htmlLabels: false },
    });

    const v12 = await measure(v12api, 'v12', FIXTURE_KEYS, WARMUP, ITERATIONS);
    const v13 = await measure(mermaid13, 'v13', FIXTURE_KEYS, WARMUP, ITERATIONS);

    expect(v12.totalMeasurements, 'v12 must yield measurements').toBeGreaterThan(0);
    expect(v13.totalMeasurements, 'v13 must yield measurements').toBeGreaterThan(0);
    expect(v12.totalMeasurements).toBe(FIXTURE_KEYS.length * ITERATIONS);
    expect(v13.totalMeasurements).toBe(FIXTURE_KEYS.length * ITERATIONS);

    const provenance = {
      capturedAt: new Date().toISOString(),
      command: QUICK ? 'BENCHMARK_QUICK=1 pnpm run benchmark:render' : 'pnpm run benchmark:render',
      nodeVersion: process.version,
      jsdomVersion: readJson(join(REPO_ROOT, 'node_modules', 'jsdom', 'package.json')).version,
      vitestVersion: readJson(join(REPO_ROOT, 'node_modules', 'vitest', 'package.json')).version,
    };

    const report = buildReport({ v12, v13, provenance });
    const targetPath = QUICK ? SMOKE_PATH : REPORT_PATH;
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, report, 'utf8');

    const written = readFileSync(targetPath, 'utf8');
    expect(written).toContain(`mermaid@${EXPECTED_V12}`);
    expect(written).toContain(`mermaid@${EXPECTED_V13}`);
    expect(written).toContain('342 kB entry budget');
    expect(written).toContain('chunk guards');
    console.log(
      `[render-benchmark] ${QUICK ? 'smoke' : 'full'} report written to ${targetPath} ` +
        `(${v12.totalMeasurements + v13.totalMeasurements} measured renders)`,
    );
  });
});
