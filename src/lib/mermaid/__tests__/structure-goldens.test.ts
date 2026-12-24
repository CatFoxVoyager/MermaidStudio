// v13 structural goldens (ENG-08) — captured against mermaid 13.0.0 on
// 2026-12-24, Phase 52 (Pipeline, sécurité, embed CDN & PWA), Plan 52-02.
//
// Replaces the skipped v11 (PIPE-01) and v12 (PIPE-02) describes. Every
// recorded assertion below encodes the probed mermaid 13.0.0 structural
// contract, observed from real renders in jsdom through renderDiagram — see
// tests/goldens/README.md ("v13 provenance") for the full observed-selector
// table and the archived v12 baseline reference.
//
// NEVER weaken or loosen a recorded assertion to make a future mermaid version
// pass: a 0-match IS the failure signal — the finding gets surfaced and the
// owning phase decides the selector fix, never an edited baseline.
//
// Suite-level rules:
// - Structural assertions ONLY: selector counts, data-id contracts, layer
//   order, inline arrowheads, absence of removed v12 mechanisms. No whole-SVG
//   snapshot, no assertions on path data, translate coordinates, or style values.
// - Count-first guards: assert the probed count before any identity assertion.
// - describe timeout 30000: each real render costs seconds.
// - The installed mermaid version is read from node_modules/mermaid/package.json
//   — never hardcoded — so a dependency bump fails the version assertion loudly.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderDiagram } from '../core';
import { parseDiagram } from '../codeUtils';
import { postProcessDiagramSvg } from '@/utils/svgPostProcessing';

const FLOWCHART = `flowchart TD
  A[Start] -->|yes| B{Check}
  B -->|ok| C[End]
  B -->|fix| A
linkStyle default stroke:#333333,fill:#ffffff,fill-opacity:1`;

const SEQUENCE = `sequenceDiagram
  participant A as Client
  participant B as Server
  A->>B: Request
  B-->>A: Response`;

const REPO_ROOT = resolve(__dirname, '../../../..');

function readInstalledMermaidVersion(): string {
  const pkgPath = resolve(REPO_ROOT, 'node_modules/mermaid/package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
  if (!pkg.version) {
    throw new Error(`no version field in ${pkgPath}`);
  }
  return pkg.version;
}

const INSTALLED_MERMAID_VERSION = readInstalledMermaidVersion();

/**
 * Render through the app's single mermaid entrypoint and parse the raw
 * post-sanitize output (PRE-postProcessDiagramSvg — that is the mermaid-emitted
 * contract; the pipeline reorders the top-level layers, so it must not run first).
 * getBBox errors are a jsdom text-metrics limitation, not a diagram error
 * (existing pattern from subgraph-render.test.ts).
 */
async function renderFixture(source: string, id: string): Promise<Document> {
  const { svg, error } = await renderDiagram(source, id);
  if (error && !error.includes('getBBox')) {
    throw new Error(`Unexpected render error: ${error}`);
  }
  expect(svg).not.toBe('');
  return new DOMParser().parseFromString(svg, 'image/svg+xml');
}

function topLevelLayerClasses(svg: Element | null): string[] {
  if (!svg) return [];
  return Array.from(svg.children).map(child => {
    const cls = child.getAttribute('class') ?? '';
    return cls.trim().split(/\s+/)[0];
  });
}

describe('v13 structural goldens — flowchart (ENG-08)', { timeout: 30000 }, () => {
  it('locks the root data-mermaid-version, mermaid-flowchart class and --_ff font reference', async () => {
    const doc = await renderFixture(FLOWCHART, 'golden_flow_v13_root');
    const root = doc.querySelector('svg');
    expect(root).not.toBeNull();
    // Observed 13.0.0: root data-mermaid-version equals the installed package
    // version; a dependency bump surfaces here before any selector drifts.
    expect(INSTALLED_MERMAID_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(root!.getAttribute('data-mermaid-version')).toBe(INSTALLED_MERMAID_VERSION);
    expect(root!.getAttribute('class') ?? '').toContain('mermaid-flowchart');
    // Observed 13.0.0: root font-family="var(--_ff)" (the --_ff chain lives on
    // the root style attribute; the v12 font-family style read is gone).
    expect(root!.getAttribute('font-family') ?? '').toContain('--_ff');
  });

  it('counts three edge groups, three 1:1 edge labels and three data-id nodes, with inline markers only', async () => {
    const doc = await renderFixture(FLOWCHART, 'golden_flow_v13_structure');

    // Count-first guard: the fixture declares exactly 3 edges and 3 nodes.
    // A 0-match or a drifted count fails loudly here before any identity row.
    const edgeGroups = Array.from(doc.querySelectorAll('g.edge.flowchart-link[data-id]'));
    expect(edgeGroups).toHaveLength(3);
    const edgeDataIds = edgeGroups.map(group => group.getAttribute('data-id'));
    expect(edgeDataIds).toEqual(['L_A_B_0', 'L_B_C_0', 'L_B_A_0']);

    // Observed 13.0.0: one g.edgeLabel[data-id] per edge group, 1:1.
    const labels = Array.from(doc.querySelectorAll('g.edgeLabel[data-id]'));
    expect(labels).toHaveLength(3);
    expect(labels.map(label => label.getAttribute('data-id'))).toEqual(edgeDataIds);

    // Observed 13.0.0: node identity is data-id (no flowchart-X-N id).
    const nodes = Array.from(doc.querySelectorAll('g.node[data-id]'));
    expect(nodes).toHaveLength(3);
    expect(nodes.map(node => node.getAttribute('data-id'))).toEqual(['A', 'B', 'C']);

    // Observed 13.0.0: one inline path.marker arrowhead per edge group; no
    // <marker> element, no marker-end attribute, and no g.root wrapper.
    expect(doc.querySelectorAll('path.marker').length).toBe(3);
    for (const group of edgeGroups) {
      expect(group.querySelectorAll('path.marker').length).toBe(1);
    }
    expect(doc.querySelectorAll('marker').length).toBe(0);
    expect(doc.querySelectorAll('[marker-end]').length).toBe(0);
    expect(doc.querySelectorAll('g.root').length).toBe(0);
  });

  it('locks the natural top-level layer order and the pipeline-enforced order without g.root', async () => {
    const { svg, error } = await renderDiagram(FLOWCHART, 'golden_flow_v13_order');
    if (error && !error.includes('getBBox')) {
      throw new Error(`Unexpected render error: ${error}`);
    }
    expect(svg).not.toBe('');

    const rawDoc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const rawRoot = rawDoc.querySelector('svg');
    // Count-first guard: the three layers are direct <svg> children (no g.root,
    // no clusters in this fixture).
    expect(rawDoc.querySelectorAll('g.root').length).toBe(0);
    const rawLayers = topLevelLayerClasses(rawRoot);
    expect(rawLayers).toHaveLength(3);
    // Observed 13.0.0 natural order: edgePaths, edgeLabels, nodes.
    expect(rawLayers).toEqual(['edgePaths', 'edgeLabels', 'nodes']);

    const processed = postProcessDiagramSvg(svg, parseDiagram(FLOWCHART));
    const processedDoc = new DOMParser().parseFromString(processed, 'image/svg+xml');
    const processedRoot = processedDoc.querySelector('svg');
    // Count-first guard: the reorder must not lose or add top-level layers.
    expect(processedDoc.querySelectorAll('g.root').length).toBe(0);
    const processedLayers = topLevelLayerClasses(processedRoot);
    expect(processedLayers).toHaveLength(3);
    // Observed post-pipeline order: nodes, edgePaths, edgeLabels — labels
    // painted last, proving the v13 layer reorder still does real work.
    expect(processedLayers).toEqual(['nodes', 'edgePaths', 'edgeLabels']);
  });
});

describe('v13 structural goldens — sequence (ENG-08)', { timeout: 30000 }, () => {
  it('counts one messageLine0, one messageLine1, two messageText, data-id message groups and polygon arrowheads, with no markers', async () => {
    const doc = await renderFixture(SEQUENCE, 'golden_seq_v13');

    // Count-first guard: the fixture declares two messages.
    const messages = Array.from(doc.querySelectorAll('g.message[data-id]'));
    expect(messages).toHaveLength(2);
    expect(messages.map(message => message.getAttribute('data-id'))).toEqual([
      'm:A>B',
      'm:B>A',
    ]);

    expect(doc.querySelectorAll('.messageLine0').length).toBe(1);
    expect(doc.querySelectorAll('.messageLine1').length).toBe(1);
    expect(doc.querySelectorAll('.messageText').length).toBe(2);
    // Observed 13.0.0: inline polygon arrowheads, one per message (2 total).
    expect(doc.querySelectorAll('polygon.arrowhead').length).toBe(2);
    expect(doc.querySelectorAll('marker').length).toBe(0);
    expect(doc.querySelectorAll('[marker-end]').length).toBe(0);
  });
});

describe('v13 golden provenance record (ENG-08)', () => {
  const readme = readFileSync(resolve(REPO_ROOT, 'tests/goldens/README.md'), 'utf8');

  it('records the v13 provenance section and the capture command', () => {
    expect(readme).toContain('## v13 provenance');
    expect(readme).toContain(
      'pnpm exec vitest run src/lib/mermaid/__tests__/structure-goldens.test.ts'
    );
  });

  it('records the v13 observed-selector table', () => {
    expect(readme).toContain('### v13 observed-selector table');
    expect(readme).toContain('g.edge.flowchart-link[data-id]');
    expect(readme).toContain('g.edgeLabel[data-id]');
    expect(readme).toContain('g.node[data-id]');
    expect(readme).toContain('path.marker');
  });

  it('records the sequence arrowhead count exactly (no loosened at-least count)', () => {
    expect(readme).toContain('| `polygon.arrowhead` | sequence | **2** (asserted exactly) |');
    expect(readme).not.toContain('at least 1 asserted');
  });

  it('points at the archived v12 baseline', () => {
    expect(readme).toContain('### v12 archive');
    expect(readme).toContain('.planning/milestones/v2.0-baseline/v12/');
    expect(readme).toContain('32 fixtures in light and dark');
    expect(readme).toContain("installedMermaid: '12.4.1'");
  });
});
