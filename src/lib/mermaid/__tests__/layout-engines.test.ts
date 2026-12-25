// THM-04 lock test — layout engines under Mermaid 13 (Phase 23, extended in Phase 50-04).
//
// Warnings are read from the engine's own result: a spy on the default mermaid
// export's render() captures {code, message} entries, which renderDiagram drops.
// v13 prints nothing to the console, so console checks cannot fail; an unknown
// layout name yields LAYOUT_UNKNOWN, which is the negative control below.
//
// ─── Suite header record (ii): MermaidConfigModal orphan status ─────────────
// src/components/modals/settings/MermaidConfigModal.tsx is an ORPHANED component
// (grep-verified zero import sites; only its own definition matches). Its
// component contract is deliberately NOT tested here (documented planner
// decision, research Pitfall 6): THM-04 concerns actual layout switching,
// proven end-to-end below through the live write path
// (AdvancedStylePanel `update({ layoutEngine })` → applyStyleToContent →
// frontmatter `config.layout` → mermaid's layout registry — groups 1-3).
// Its DEFAULT_CONFIG.layout === 'dagre' is consistent with the dagre pin
// locked in group 2; its DEFAULT_CONFIG.darkMode: true / fontFamily: 'Arial'
// divergences from doInit are irrelevant while the component is unmounted.
//
// Harness conventions copied verbatim from structure-goldens.test.ts
// (getBBox swallow; describe timeout 30000; DOMParser on the sanitized svg).
// All renders go through renderDiagram — never mermaid.render directly
// (bypassing the doInit pin + hasCustomTheme gate would prove nothing).
import { describe, it, expect, vi } from 'vitest';
import mermaid from 'mermaid';
import { renderDiagram } from '../core';
import { GRID_CAPABLE_DIAGRAM_TYPES, type DiagramType } from '@/types';
import { parseFrontmatter } from '../codeUtils';
import { applyStyleToContent } from '@/constants/themeDerivation';

const BODY = `flowchart TD
  A[Start] --> B{Check}
  B -->|ok| C[End]
  B -->|fix| D[Retry]
  D --> A`;

/** The exact frontmatter shape the app's write path produces
 *  (themeDerivation.ts:917-920 sets newConfig.layout under `config:`). */
const withLayout = (layout: string) => `---
config:
  layout: ${layout}
---

${BODY}`;

/**
 * The jsdom getBBox limitation (no text metrics → the polyfilled/missing
 * implementation surfaces as a "... getBBox ... is not a function" TypeError).
 * Narrow the swallow to that message shape (IN-05): a genuine crash that only
 * MENTIONS getBBox — e.g. reading it off an undefined object inside a layout
 * engine ("Cannot read properties of undefined (reading 'getBBox')") — must
 * surface as an unexpected render error, not be silently tolerated.
 */
const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

/**
 * Render through the app's single mermaid entrypoint and parse the raw
 * post-sanitize output. getBBox errors are a jsdom text-metrics limitation,
 * not a diagram error (existing pattern from structure-goldens.test.ts).
 */
async function renderFixture(source: string, id: string): Promise<Document> {
  const { svg, error } = await renderDiagram(source, id);
  if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
    throw new Error(`Unexpected render error: ${error}`);
  }
  expect(svg).not.toBe('');
  return new DOMParser().parseFromString(svg, 'image/svg+xml');
}

/** Geometry comparator (D13/D15): first .edgePaths path `d` + first .node
 *  `transform`. NEVER element ids — mermaid derives them from unique per-render
 *  safeIds, so they legitimately differ between renders. */
interface GeometrySignature {
  edgeD: string;
  nodeTransform: string;
}

function geometrySignature(doc: Document): GeometrySignature {
  return {
    edgeD: doc.querySelector('.edgePaths path')?.getAttribute('d') ?? '<no-edge-path>',
    nodeTransform: doc.querySelector('.node')?.getAttribute('transform') ?? '<no-node>',
  };
}

function expectGeometryPresent(sig: GeometrySignature): void {
  // Non-vacuous guard (Phase 22 Pitfall-3 discipline): a selector that matched
  // nothing would make every equality/difference assertion below vacuous.
  expect(sig.edgeD).not.toBe('<no-edge-path>');
  expect(sig.nodeTransform).not.toBe('<no-node>');
}

/** Render through renderDiagram and read the engine's own warning codes. Under
 *  jsdom a CONFIG_REMOVED_KEY entry is always present: filter by code. */
async function renderWithWarnings(
  source: string,
  id: string
): Promise<{ doc: Document; codes: string[] }> {
  const original = mermaid.render.bind(mermaid);
  let codes: string[] = [];
  const spy = vi
    .spyOn(mermaid, 'render')
    .mockImplementation(async (...args: Parameters<typeof original>) => {
      const result = await original(...args);
      codes = ((result as { warnings?: Array<{ code?: string }> }).warnings ?? []).map(w =>
        String(w?.code ?? '')
      );
      return result;
    });
  try {
    return { doc: await renderFixture(source, id), codes };
  } finally {
    spy.mockRestore();
  }
}

const layoutProblems = (codes: string[]): string[] =>
  codes.filter(code => code.endsWith('_NOT_INSTALLED') || code === 'LAYOUT_UNKNOWN');

describe('THM-04 — layout engines under mermaid 13 (Phase 23 / 23-01)', { timeout: 30000 }, () => {
  // ── Group 1: non-empty render per entry (D13) ────────────────────────────
  describe('each selector entry renders a non-empty sanitized SVG', () => {
    it.each(['dagre', 'elk', 'elk.stress'] as const)(
      'renders non-empty via frontmatter config.layout: %s',
      async engine => {
        const doc = await renderFixture(
          withLayout(engine),
          `thm04_entry_${engine.replace('.', '_')}`
        );
        const sig = geometrySignature(doc);
        expectGeometryPresent(sig);
      }
    );

    it('elk.stress RESOLVES under bundled ELK (probe-observed branch, D12/D13)', async () => {
      // The D13 probe (2026-09-13) observed elk.stress resolving: the stress
      // algorithm itself ran — geometry distinct from both dagre and elk.layered —
      // with no fallback warning. A fallback CANNOT hide silently: mermaid's
      // last-resort is dagre (deterministic — would equal the dagre render), and
      // an elk fallback would equal the elk render. Both are discriminated below.
      const { doc, codes } = await renderWithWarnings(
        withLayout('elk.stress'),
        'thm04_stress_resolves'
      );
      expect(layoutProblems(codes), 'elk.stress produced a layout warning').toEqual([]);

      const stressSig = geometrySignature(doc);
      expectGeometryPresent(stressSig);

      const dagreSig = geometrySignature(
        await renderFixture(withLayout('dagre'), 'thm04_stress_cmp_dagre')
      );
      const elkSig = geometrySignature(
        await renderFixture(withLayout('elk'), 'thm04_stress_cmp_elk')
      );
      // Distinct from dagre → no dagre last-resort fallback.
      expect(stressSig).not.toEqual(dagreSig);
      // Distinct from elk → the stress algorithm (not elk.layered) executed.
      expect(stressSig).not.toEqual(elkSig);
    });
  });

  // ── Group 2: dagre-pin discriminator (D15) ───────────────────────────────
  describe('dagre-pin discriminator (D15) — the doInit pin holds on real renders', () => {
    it('body-only geometry equals explicit frontmatter dagre and differs from elk', async () => {
      // Task 1's double body-only render established render-to-render geometry
      // determinism — the premise this equality relies on.
      const bodyOnly = geometrySignature(await renderFixture(BODY, 'thm04_pin_body'));
      const explicitDagre = geometrySignature(
        await renderFixture(withLayout('dagre'), 'thm04_pin_dagre')
      );
      const explicitElk = geometrySignature(
        await renderFixture(withLayout('elk'), 'thm04_pin_elk')
      );
      expectGeometryPresent(bodyOnly);
      expectGeometryPresent(explicitDagre);
      expectGeometryPresent(explicitElk);

      // A diagram WITHOUT frontmatter layout produces dagre geometry identical
      // to an explicit frontmatter layout-dagre render — the initialize
      // `layout: 'dagre'` pin (core.ts doInit) is doing real work on mermaid 12
      // (whose defaultConfig flipped to `layout: 'elk'`).
      expect(bodyOnly).toEqual(explicitDagre);
      // ...and that pinned geometry is genuinely dagre, not the v12 elk default.
      expect(bodyOnly).not.toEqual(explicitElk);
    });
  });

  // ── Group 3: selector write path (the "selector switches" side of THM-04) ─
  describe('layout selector write path — applyStyleToContent → frontmatter config.layout', () => {
    // The app's real transform, exactly what AdvancedStylePanel's
    // `update({ layoutEngine })` triggers (themeDerivation.ts:917-920 — the
    // write fires for flowchart-family bodies, which the fixture is).
    it.each(['dagre', 'elk', 'elk.stress'] as const)(
      'writes layoutEngine %s into frontmatter config.layout',
      engine => {
        const written = applyStyleToContent(BODY, { layoutEngine: engine });
        const { frontmatter } = parseFrontmatter(written);
        expect(frontmatter.config?.layout).toBe(engine);
      }
    );

    it('emits frontmatter of the same shape the render suites consume', () => {
      const written = applyStyleToContent(BODY, { layoutEngine: 'elk.stress' });
      const { frontmatter, body } = parseFrontmatter(written);
      expect(frontmatter.config?.layout).toBe('elk.stress');
      expect(body).toContain('flowchart TD');
    });
  });
});

describe(
  'Phase 45 LAY-01/02/03 — 7 ELK algorithms, ELK options & lazy tidy-tree Mindmap',
  { timeout: 60000 },
  () => {
    const ALL_7_ELK = [
      'elk',
      'elk.stress',
      'elk.force',
      'elk.mrtree',
      'elk.sporeOverlap',
      'elk.box',
      'elk.rectpacking',
    ] as const;

    it.each(ALL_7_ELK)('renders flowchart cleanly with ELK algorithm %s', async algo => {
      const doc = await renderFixture(withLayout(algo), `p45_elk_${algo.replace('.', '_')}`);
      expectGeometryPresent(geometrySignature(doc));
    });

    it('writes and preserves config.elk sub-options on ELK-capable classDiagram and never overrides swimlane', () => {
      const classSrc = `classDiagram\n  Animal <|-- Dog`;
      const styledClass = applyStyleToContent(classSrc, {
        layoutEngine: 'elk.mrtree',
        elkMergeEdges: true,
        elkNodePlacementStrategy: 'NETWORK_SIMPLEX',
        elkNodePlacementAlignment: 'LEFTUP',
        elkPreset: 'modelOrder',
      });
      expect(styledClass).toContain("layout: 'elk.mrtree'");
      expect(styledClass).toContain('mergeEdges: true');
      expect(styledClass).toContain("nodePlacementStrategy: 'NETWORK_SIMPLEX'");
      expect(styledClass).toContain("nodePlacementAlignment: 'LEFTUP'");
      expect(styledClass).toContain("preset: 'modelOrder'");

      // Swimlane must NEVER receive config.layout or config.elk
      const swimSrc = `swimlane-beta\n  subgraph A\n    N1[Step]\n  end`;
      const styledSwim = applyStyleToContent(swimSrc, {
        layoutEngine: 'elk.force',
        elkMergeEdges: true,
      });
      expect(styledSwim).not.toContain('elk.force');
      expect(styledSwim).not.toContain('mergeEdges');
    });

    it('LAY-03: renders a Mindmap with tidy-tree and reports no layout warning', async () => {
      const mindmapTidy = `---
config:
  layout: tidy-tree
---
mindmap
  root((Core))
    Branch A
      Leaf 1
      Leaf 2
    Branch B
      Leaf 3`;
      const { doc, codes } = await renderWithWarnings(mindmapTidy, 'p45_mindmap_tidy_tree');
      expect(doc.querySelector('svg')).not.toBeNull();
      expect(layoutProblems(codes)).toEqual([]);
    });
  }
);

// ---------------------------------------------------------------------------
// Phase 50-04 — every layout the selector offers renders on the real engine
// ---------------------------------------------------------------------------
const GRID_FIXTURES: Record<string, string> = {
  flowchart: 'flowchart TD\n  A[S]-->B{C}\n  B-->D[E]\n  B-->F[G]',
  classDiagram: 'classDiagram\n  Animal <|-- Dog\n  Animal <|-- Cat\n  Dog --> Bone',
  stateDiagram: 'stateDiagram-v2\n  [*] --> A\n  A --> B\n  A --> C\n  B --> [*]',
  erDiagram: 'erDiagram\n  A ||--o{ B : has\n  B ||--|{ C : owns\n  A ||--o{ C : x',
  requirementDiagram:
    'requirementDiagram\n  requirement r1 {\n    id: 1\n    text: t\n    risk: high\n    verifymethod: test\n  }\n  element e1 {\n    type: sim\n  }\n  e1 - satisfies -> r1',
  usecaseDiagram: 'usecase-beta\n  actor User\n  User --> Login\n  User --> Out',
  agentflow:
    'agentflow-beta TB\n  flow triage["Triage"]\n    inp@{ shape: input }\n    t1@{ shape: task }\n    t2@{ shape: task }\n    inp --> t1\n    inp --> t2\n  end',
  architectureDiagram:
    'architecture-beta\n  service a(server)[A]\n  service b(database)[B]\n  service c(disk)[C]\n  a:R -- L:b\n  b:B -- T:c',
  mindmap: 'mindmap\n  root((R))\n    A\n      A1\n    B',
  json: 'json\n{\n  "name": "MermaidStudio",\n  "nested": { "alpha": 1, "beta": "two" },\n  "items": ["one", "two"]\n}',
  yaml: 'yaml\nservice: web-app\nnested:\n  host: db.internal\n  port: 5432\nitems:\n  - first\n  - second',
};

const withConfigLayout = (source: string, layout: string): string =>
  `---\nconfig:\n  layout: ${layout}\n---\n${source}`;

const anyGeometry = (doc: Document): string =>
  [...doc.querySelectorAll('.node, [data-id], g[id]')]
    .slice(0, 12)
    .map(el => el.getAttribute('transform') ?? '')
    .concat([...doc.querySelectorAll('path')].slice(0, 6).map(p => p.getAttribute('d') ?? ''))
    .join('|');

describe('50-04 — every offered layout renders with no layout warning', { timeout: 120000 }, () => {
  it.each([
    'elk',
    'elk.stress',
    'elk.force',
    'elk.mrtree',
    'elk.sporeOverlap',
    'elk.box',
    'elk.rectpacking',
  ])('flowchart with %s', async algo => {
    const { codes } = await renderWithWarnings(
      withLayout(algo),
      `p50_elk_${algo.replace('.', '_')}`
    );
    expect(layoutProblems(codes)).toEqual([]);
  });

  it.each(['tree', 'tidy-tree'])('mindmap with %s', async layout => {
    const { codes } = await renderWithWarnings(
      withConfigLayout(GRID_FIXTURES.mindmap, layout),
      `p50_mm_${layout.replace('-', '_')}`
    );
    expect(layoutProblems(codes)).toEqual([]);
  });

  it('the grid-capable set and the fixtures are the same eleven types', () => {
    expect([...GRID_CAPABLE_DIAGRAM_TYPES].sort()).toEqual(Object.keys(GRID_FIXTURES).sort());
  });

  it.each([...GRID_CAPABLE_DIAGRAM_TYPES] as DiagramType[])(
    'grid on %s renders without GRID_NOT_INSTALLED and changes the geometry',
    async type => {
      const source = GRID_FIXTURES[type];
      expect(source, `no fixture for ${type}`).toBeTruthy();
      const base = await renderWithWarnings(source, `p50_base_${type}`);
      const grid = await renderWithWarnings(withConfigLayout(source, 'grid'), `p50_grid_${type}`);
      expect(layoutProblems(grid.codes)).toEqual([]);
      expect(anyGeometry(grid.doc)).not.toBe(anyGeometry(base.doc));
    }
  );

  it('control: an unknown layout name yields LAYOUT_UNKNOWN', async () => {
    const { codes } = await renderWithWarnings(withLayout('nope'), 'p50_unknown_layout');
    expect(codes).toContain('LAYOUT_UNKNOWN');
  });

  it('tree and the legacy cose-bilkent mindmap name draw the same picture', async () => {
    const tree = await renderWithWarnings(
      withConfigLayout(GRID_FIXTURES.mindmap, 'tree'),
      'p50_mm_tree_eq'
    );
    const legacy = await renderWithWarnings(
      withConfigLayout(GRID_FIXTURES.mindmap, 'cose-bilkent'),
      'p50_mm_cose_eq'
    );
    expect(anyGeometry(legacy.doc)).toBe(anyGeometry(tree.doc));
  });
});
