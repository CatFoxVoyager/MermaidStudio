# Mermaid v12 to v13 raw render benchmark

Raw `mermaid.render` timings for **mermaid@12.4.1** versus **mermaid@13.0.0** in jsdom. This is the tracked v12 to v13 render benchmark record (VER-05).

## Provenance

| Field | Value |
|-------|-------|
| Capture date (host clock) | 2026-12-24T22:40:33.832Z |
| Capture command | `pnpm run benchmark:render` |
| Capture mode | full |
| Runtime | Node v26.13.1 |
| DOM environment | jsdom 31.2.0 (vitest 5.1.2) |
| Mermaid versions | mermaid@12.4.1 (isolated prefix `node_modules/.cache/mermaid12`), mermaid@13.0.0 (project install) |
| Fixtures | flowchart, sequence, classDiagram, stateDiagram, erDiagram, sankey |
| Iterations | 1 warmup + 5 measured per fixture per version (72 total renders: 60 measured + 12 warmup) |
| Render settings | raw `mermaid.render`; `startOnLoad: false`, `securityLevel: 'strict'`; v12 `flowchart.htmlLabels: false` (SVG text labels in both versions) |

## Raw render timings

| Fixture | mermaid@12.4.1 median (ms) | mermaid@12.4.1 p95 (ms) | mermaid@13.0.0 median (ms) | mermaid@13.0.0 p95 (ms) |
|---------|----------------------------|-------------------------|----------------------------|-------------------------|
| flowchart | 88.41 | 110.44 | 1.06 | 1.25 |
| sequence | 24.48 | 25.59 | 0.58 | 0.72 |
| classDiagram | 61.28 | 61.77 | 0.50 | 0.64 |
| stateDiagram | 61.33 | 62.52 | 0.46 | 0.50 |
| erDiagram | 46.02 | 59.57 | 0.44 | 0.54 |
| sankey | 12.71 | 13.57 | 0.43 | 0.84 |
| **Total** | 294.24 | 333.46 | 3.47 | 4.50 |

p95 uses the nearest-rank definition (the ceil(0.95 x N)-th sorted sample; equal to the maximum for N = 5). Median is the middle sample (N = 5). The **Total** row sums the per-fixture values.

## Locked performance budget

The hard CI performance gate is deterministic and remains the **342 kB entry budget** (`ENTRY_BUDGET_KB = 342` in `scripts/check-editor-lazy.mjs`, compared as bytes / 1024 unrounded) plus the ELK, editor-lazy and AI-lazy chunk guards (`pnpm run check:elk`, `pnpm run check:editor-lazy`, `pnpm run check:ai-lazy`). `src/constants/__tests__/perfBudget.test.ts` pins the budget and guard scripts.

Wall-clock timings in this report are informational only — they are host-sensitive and are never asserted in CI.
