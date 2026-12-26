// THM-01 / THM-04 — theme × family × dark/light render matrix on Mermaid 13.0.0
// (Phase 23, plan 23-04; rebuilt for v13 by Phase 51, plan 51-05). The widest
// observational net of the theme campaign: 12 palettes (10 builtins + 2
// synthetic custom derived palettes, D4) × 8 rendering families (flowchart,
// sequence, class, state, ER, pie, gantt, mindmap — every distinct rendering
// family represented, D1) × 2 modes (light/dark) = a fixed 192-cell grid, every
// cell rendered through the app's single mermaid entrypoint (renderDiagram →
// validateDiagramContent → sanitizeMermaidSVG — never mermaid.render directly,
// Pitfall 2) and asserted against the app's own derivation engine with EXACT
// hex equality after toHex() normalization (D5 epsilon 0 — no ΔE, no tolerance,
// no skip-lists).
//
// The chain under observation (THM-01/THM-02):
//   coreColors → deriveThemeVariables(coreColors, isDark) → doInit initialize
//   themeVariables → mermaid 13 root style CSS custom properties → rendered SVG.
//
// v13 observability method (Phase 51): mermaid 13 emits no `<style>` block. Its
// root `<svg style="…">` declares CSS custom-property aliases such as
// `--_mb:var(--mermaid-mainBkg,var(--_p))` and elements carry attributes like
// `fill="var(--_mb)"`. Every cell resolves its observed element attribute
// through those nested var() chains to the literal fallback and compares the
// exact derived palette value (toHex is format equivalence only). The expected
// value is computed IN-TEST by the same deriveThemeVariables call the render
// consumed. Missing declarations, cycles and missing observables throw loudly —
// a 0-match is a failure signal, never a vacuous pass.
//
// D3 disposition record (epsilon 0): the 192-cell grid asserts exact derived
// values for every family; no unclassified diffs, no skip lists.
//
// Phase 49's assertV13Palette placeholder ("some derived hex appears somewhere
// in the SVG") is intentionally deleted — Phase 51 owns the exact matrix. The
// mindmap family renders literal palette hexes (no var() aliases); the resolver
// returns those literals unchanged and the same exact comparison applies.
import { describe, it, expect, vi } from 'vitest';
import mermaid from 'mermaid';
import type { RenderResult } from 'mermaid';
import { renderDiagram, initMermaid } from '../core';
import { builtinThemes, NATIVE_MERMAID_THEMES } from '@/constants/themes';
import { deriveThemeVariables } from '@/constants/themeDerivation';
import { toHex } from '@/utils/colorConversion';
import { CUSTOM_PALETTE_A, CUSTOM_PALETTE_B } from '@/constants/__tests__/fixtures/palettes';
import type { MermaidTheme, ThemeCoreColors } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures — one minimal static diagram per family (D1). No linkStyle/styles
// directives anywhere: every asserted color must come from the THEME chain,
// not from in-content user styling.
// ---------------------------------------------------------------------------
const FAMILY_FIXTURES = {
  flowchart: `flowchart TD
  A[Start] -->|yes| B{Check}
  B --> C[End]`,
  sequence: `sequenceDiagram
  participant A as Client
  participant B as Server
  A->>B: Request
  B-->>A: Response`,
  class: `classDiagram
  class Animal {
    +int age
  }
  Animal <|-- Dog`,
  state: `stateDiagram-v2
  [*] --> S1
  S1 --> S2
  S2 --> [*]`,
  er: `erDiagram
  CUSTOMER ||--o{ ORDER : places`,
  pie: `pie title Sample
  "Alpha" : 40
  "Beta" : 60`,
  gantt: `gantt
  title Plan
  dateFormat YYYY-MM-DD
  section S1
  Task1 :a1, 2024-01-01, 30d
  section S2
  Task2 :after a1, 20d`,
  mindmap: `mindmap
  root((Root))
    Child1
    Child2`,
} as const;

type FamilyId = keyof typeof FAMILY_FIXTURES;
type Mode = 'light' | 'dark';
const MODES: Mode[] = ['light', 'dark'];

// D1 grid integrity: exactly 8 rendering families, no shrinking (the plan's
// prohibitions forbid reducing the D1×D4 grid; per-command scope shrinks, the
// grid does not).
const FAMILY_IDS = Object.keys(FAMILY_FIXTURES) as FamilyId[];
if (FAMILY_IDS.length !== 8) {
  throw new Error(`D1 grid integrity: expected 8 families, found ${FAMILY_IDS.length}`);
}

// ---------------------------------------------------------------------------
// Palettes (D4): all 10 builtins + 2 synthetic custom derived palettes.
// Custom shapes come from the SHARED fixture src/constants/__tests__/fixtures/palettes.ts
// (IN-04; under src since IN-07 so the repo gates cover it) — the exact
// CUSTOM_PALETTE_A / CUSTOM_PALETTE_B objects the unit
// sweep in themes.test.ts locks, so the matrix covers the user-authored theme
// path with the same fixtures as the sweep (the old verbatim-copy +
// "keep in sync" comment arrangement is gone).
// The localStorage lookup path is out of scope (D4) — synthetics reach the
// render through the app default-theme channel (initMermaid → doInit
// preference chain) because getThemeById cannot resolve them.
// ---------------------------------------------------------------------------

interface MatrixPalette {
  label: string;
  coreColors: ThemeCoreColors;
  /** builtin id — rendered through renderDiagram's per-diagram themeId path */
  renderThemeId?: string;
}

const CUSTOM_THEMES: Record<string, MermaidTheme> = {
  'custom-a': {
    id: 'custom-a',
    name: 'Matrix Custom A',
    description: 'Synthetic user-authored palette A (23-04 matrix)',
    isBuiltin: false,
    coreColors: CUSTOM_PALETTE_A,
  },
  'custom-b': {
    id: 'custom-b',
    name: 'Matrix Custom B',
    description: 'Synthetic user-authored palette B (23-04 matrix)',
    isBuiltin: false,
    coreColors: CUSTOM_PALETTE_B,
  },
};

const PALETTES: MatrixPalette[] = [
  ...builtinThemes.map(t => ({
    label: t.id,
    coreColors: t.coreColors,
    renderThemeId: t.id,
  })),
  { label: 'custom-a', coreColors: CUSTOM_PALETTE_A },
  { label: 'custom-b', coreColors: CUSTOM_PALETTE_B },
];

// D4 grid integrity: exactly 12 palettes (10 builtins + 2 custom).
if (PALETTES.length !== 12) {
  throw new Error(`D4 grid integrity: expected 12 palettes, found ${PALETTES.length}`);
}

// IN-06: the it.each lookups do `PALETTES.find(p => p.label === label)!` and
// renderCell routes on `CUSTOM_THEMES[palette.label]` — both assume labels are
// unique. The length guard above cannot see a future builtin taking the
// custom-a/custom-b id (the grid would still total 12): `find` would resolve
// the builtin first, that palette would render through the per-diagram
// builtin path twice, and the user-authored default-theme path would silently
// lose all coverage — with zero failures.
if (new Set(PALETTES.map(p => p.label)).size !== PALETTES.length) {
  throw new Error('D4 grid integrity: palette labels must be unique');
}

// ---------------------------------------------------------------------------
// Harness — renderFixture copied verbatim from structure-goldens.test.ts
// (renderDiagram ONLY — Pitfall 2; getBBox swallow; DOMParser on the
// sanitized svg; describe-level timeout 30000 per the established convention).
// ---------------------------------------------------------------------------
/**
 * The jsdom getBBox limitation (no text metrics → the polyfilled/missing
 * implementation surfaces as a "... getBBox ... is not a function" TypeError).
 * Narrow the swallow to that message shape (IN-05): a genuine crash that only
 * MENTIONS getBBox — e.g. reading it off an undefined object inside a layout
 * engine ("Cannot read properties of undefined (reading 'getBBox')") — must
 * surface as an unexpected render error, not be silently tolerated.
 */
const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

async function renderFixture(source: string, id: string, themeId?: string): Promise<Document> {
  try {
    const { svg, error } = await renderDiagram(source, id, themeId);
    if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
      throw new Error(`Unexpected render error: ${error}`);
    }
    expect(svg).not.toBe('');
    return new DOMParser().parseFromString(svg, 'image/svg+xml');
  } finally {
    // Belt-and-braces temp-element cleanup (Phase 22 D9: mermaid leaves
    // {safeId} + d{safeId} only on FAILED renders, but the guard is
    // unconditional — frontmatter-precedence.test.ts convention).
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}

/**
 * Establish exactly the app theme configuration one cell tests, then render
 * its fixture. Builtins go through the app's per-diagram theme path
 * (renderDiagram themeId → setDiagramTheme → getThemeById); synthetics go
 * through the app default-theme path (initMermaid appDefaultTheme → doInit
 * preference chain) — the only path available to user-authored palettes.
 * Both converge in doInit on themeVariables = deriveThemeVariables(coreColors,
 * isDark) — the exact engine call every cell's expectations come from.
 */
async function renderCell(family: FamilyId, palette: MatrixPalette, mode: Mode): Promise<Document> {
  const cellId = `tmx_${family}_${palette.label.replace(/[^a-zA-Z0-9_]/g, '_')}_${mode}`;
  if (palette.renderThemeId) {
    initMermaid(mode, 'base', null);
  } else {
    initMermaid(mode, 'base', CUSTOM_THEMES[palette.label]);
  }
  return renderFixture(FAMILY_FIXTURES[family], cellId, palette.renderThemeId);
}

// ---------------------------------------------------------------------------
// v13 variable-chain resolver — parses the root `<svg style>` declaration map,
// follows nested `var(--mermaid-TOKEN, fallback)` chains from `--_*` aliases
// to a literal fallback. Missing declarations and cycles throw so a 0-match
// can never read as a pass.
// ---------------------------------------------------------------------------
function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === '\\' && i + 1 < input.length) {
        current += input[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    }
    if (ch === delimiter && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

function parseV13Declarations(rootStyle: string): Map<string, string> {
  const declarations = new Map<string, string>();
  for (const part of splitTopLevel(rootStyle, ';')) {
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    const name = part.slice(0, colon).trim();
    if (!name.startsWith('--')) continue;
    declarations.set(name, part.slice(colon + 1).trim());
  }
  return declarations;
}

function parseVarCall(expression: string): { name: string; fallback: string | null } | null {
  if (!expression.startsWith('var(') || !expression.endsWith(')')) return null;
  const inner = expression.slice(4, -1);
  const parts = splitTopLevel(inner, ',');
  const name = parts[0]?.trim() ?? '';
  if (!/^--[A-Za-z0-9_-]+$/.test(name)) return null;
  return {
    name,
    fallback: parts.length > 1 ? parts.slice(1).join(',').trim() : null,
  };
}

function resolveV13Expression(
  declarations: Map<string, string>,
  expression: string,
  seen: Set<string>
): string {
  const trimmed = expression.trim();
  if (!trimmed) throw new Error('v13 resolver: empty variable expression');
  // A bare `--_x` alias is equivalent to `var(--_x)` with no inline fallback.
  const normalized =
    trimmed.startsWith('--') && !trimmed.includes('(') ? `var(${trimmed})` : trimmed;
  const call = parseVarCall(normalized);
  if (!call) return normalized; // literal hex / color keyword fallback
  const declared = declarations.get(call.name);
  if (declared !== undefined) {
    if (seen.has(call.name)) {
      throw new Error(`v13 resolver: cycle at ${call.name}`);
    }
    seen.add(call.name);
    return resolveV13Expression(declarations, declared, seen);
  }
  if (call.fallback !== null) {
    return resolveV13Expression(declarations, call.fallback, seen);
  }
  throw new Error(`v13 resolver: missing declaration for ${call.name}`);
}

/**
 * Resolve a v13 root CSS custom-property chain (`--_mb` or `var(--_mb)`) to
 * its literal fallback: `--_mb:var(--mermaid-mainBkg,var(--_p))` resolves
 * through `--_p:var(--mermaid-primaryColor,#ff6b6b)` to `#ff6b6b`. Throws on
 * missing declarations and cycles.
 */
function resolveV13Variable(rootStyle: string, aliasOrVar: string): string {
  const declarations = parseV13Declarations(rootStyle);
  return resolveV13Expression(declarations, aliasOrVar, new Set<string>());
}

// ---------------------------------------------------------------------------
// Observable read paths (Pitfall 3): every selector below was validated
// against BOTH modes by a jsdom probe against mermaid 13.0.0 (2026-12-23):
// each element carries a `var(--_*)` attribute (mindmap renders literal palette
// hexes) that resolves through the root style alias chain to the derivation
// entry named in `variable`. A family whose observable went missing throws
// loudly — never a vacuous '' === '' pass.
// ---------------------------------------------------------------------------
interface V13Observable {
  selector: string;
  index: number;
  attr: 'fill' | 'stroke';
  variable: string;
}

const FAMILY_OBSERVABLES: Record<FamilyId, V13Observable[]> = {
  flowchart: [
    { selector: 'g.nodes rect', index: 0, attr: 'fill', variable: 'mainBkg' },
    { selector: 'g.nodes rect', index: 0, attr: 'stroke', variable: 'nodeBorder' },
    { selector: 'g.edgePaths', index: 0, attr: 'stroke', variable: 'lineColor' },
    { selector: 'path.marker', index: 0, attr: 'fill', variable: 'arrowheadColor' },
    { selector: 'g.nodes', index: 0, attr: 'fill', variable: 'nodeTextColor' },
  ],
  sequence: [
    { selector: 'rect.actor', index: 0, attr: 'fill', variable: 'actorBkg' },
    { selector: 'rect.actor', index: 0, attr: 'stroke', variable: 'actorBorder' },
    { selector: 'line.messageLine0', index: 0, attr: 'stroke', variable: 'signalColor' },
    { selector: 'line.actor-line', index: 0, attr: 'stroke', variable: 'actorLineColor' },
    { selector: 'text.actor', index: 0, attr: 'fill', variable: 'actorTextColor' },
    { selector: 'text.messageText', index: 0, attr: 'fill', variable: 'signalTextColor' },
  ],
  class: [
    { selector: 'g.nodes rect', index: 0, attr: 'fill', variable: 'mainBkg' },
    { selector: 'g.nodes rect', index: 0, attr: 'stroke', variable: 'nodeBorder' },
    { selector: 'g.edgePaths', index: 0, attr: 'stroke', variable: 'lineColor' },
    { selector: 'g.nodes', index: 0, attr: 'fill', variable: 'classText' },
  ],
  state: [
    { selector: 'g.nodes rect', index: 0, attr: 'fill', variable: 'stateBkg' },
    { selector: 'g.nodes rect', index: 0, attr: 'stroke', variable: 'nodeBorder' },
    { selector: 'g.edgePaths', index: 0, attr: 'stroke', variable: 'transitionColor' },
    { selector: 'circle.state-start', index: 0, attr: 'fill', variable: 'lineColor' },
    { selector: 'path.marker', index: 0, attr: 'fill', variable: 'arrowheadColor' },
    { selector: 'g.nodes', index: 0, attr: 'fill', variable: 'stateLabelColor' },
  ],
  er: [
    { selector: 'g.nodes rect', index: 0, attr: 'fill', variable: 'mainBkg' },
    { selector: 'g.nodes rect', index: 0, attr: 'stroke', variable: 'nodeBorder' },
    { selector: 'path', index: 0, attr: 'stroke', variable: 'lineColor' },
    { selector: 'g.nodes', index: 0, attr: 'fill', variable: 'nodeTextColor' },
  ],
  pie: [
    { selector: 'path.pieCircle', index: 0, attr: 'fill', variable: 'pie1' },
    { selector: 'path.pieCircle', index: 1, attr: 'fill', variable: 'pie2' },
    { selector: 'text.pieTitleText', index: 0, attr: 'fill', variable: 'pieTitleTextColor' },
    { selector: 'text.slice', index: 0, attr: 'fill', variable: 'pieSectionTextColor' },
  ],
  gantt: [
    { selector: 'rect.task', index: 0, attr: 'fill', variable: 'taskBkgColor' },
    { selector: 'rect.task', index: 0, attr: 'stroke', variable: 'taskBorderColor' },
    { selector: 'rect.section', index: 0, attr: 'fill', variable: 'sectionBkgColor' },
    { selector: 'text.titleText', index: 0, attr: 'fill', variable: 'titleColor' },
    { selector: 'text.taskText', index: 0, attr: 'fill', variable: 'taskTextColor' },
  ],
  mindmap: [
    { selector: 'path.node-default', index: 0, attr: 'fill', variable: 'cScale1' },
    { selector: 'path.node-default', index: 1, attr: 'fill', variable: 'cScale2' },
  ],
};

// ---------------------------------------------------------------------------
// Assertion engine — exact derived-cell comparison, epsilon 0. A missing root
// style, selector, attribute, declaration or derivation entry throws loudly.
// ---------------------------------------------------------------------------
function assertV13Cell(
  family: FamilyId,
  doc: Document,
  derived: Record<string, string>,
  cellLabel: string
): void {
  const rootStyle = doc.querySelector('svg')?.getAttribute('style') ?? '';
  if (!rootStyle) {
    throw new Error(`${cellLabel}: observable missing — svg root carries no style attribute`);
  }
  const observables = FAMILY_OBSERVABLES[family];
  if (observables.length === 0) {
    throw new Error(`${cellLabel}: no observable configured for family ${family}`);
  }
  for (const observable of observables) {
    const elements = doc.querySelectorAll(observable.selector);
    if (elements.length <= observable.index) {
      throw new Error(
        `${cellLabel}: observable missing — ${observable.selector}[${observable.index}] matched ${elements.length} element(s)`
      );
    }
    const raw = elements[observable.index].getAttribute(observable.attr);
    if (!raw) {
      throw new Error(
        `${cellLabel}: observable missing — ${observable.selector}[${observable.index}] has no ${observable.attr}`
      );
    }
    const expected = derived[observable.variable];
    if (typeof expected !== 'string') {
      throw new Error(`${cellLabel}: derivation map has no entry for ${observable.variable}`);
    }
    const resolved = resolveV13Variable(rootStyle, raw);
    expect(
      toHex(resolved),
      `${cellLabel}: ${observable.selector}[${observable.index}] ${observable.attr}=${raw} resolved ${resolved} vs derived ${observable.variable}=${expected}`
    ).toBe(toHex(expected));
  }
}

// ---------------------------------------------------------------------------
// Resolver contract — missing declarations and cycles throw, never return ''.
// ---------------------------------------------------------------------------
describe('theme matrix — v13 variable resolver contract', () => {
  it('resolves nested alias chains to the literal fallback', () => {
    const rootStyle =
      '--_mb:var(--mermaid-mainBkg,var(--_p));--_p:var(--mermaid-primaryColor,#ff6b6b)';
    expect(resolveV13Variable(rootStyle, '--_mb')).toBe('#ff6b6b');
    expect(resolveV13Variable(rootStyle, 'var(--_mb)')).toBe('#ff6b6b');
  });

  it('throws on a missing declaration instead of returning empty', () => {
    expect(() => resolveV13Variable('--_a:var(--mermaid-x,#111111)', '--_missing')).toThrow(
      /missing declaration/
    );
    expect(() => resolveV13Variable('--_a:var(--mermaid-x)', '--_a')).toThrow(
      /missing declaration/
    );
  });

  it('throws on a cycle instead of looping or returning empty', () => {
    const cyclic = '--_a:var(--mermaid-a,var(--_b));--_b:var(--mermaid-b,var(--_a))';
    expect(() => resolveV13Variable(cyclic, '--_a')).toThrow(/cycle/);
  });
});

// ---------------------------------------------------------------------------
// The matrix — TWO top-level describes (research OQ3 runtime budget): each
// half runs as its own targeted command if needed. The GRID stays 192 cells;
// per-command scope shrinks, never the grid. 24 cells per family (12 palettes
// × 2 modes), one render per cell, every cell asserted against the engine.
// ---------------------------------------------------------------------------

// ── Half 1: flowchart, sequence, class, state ──────────────────────────────
describe.each(FAMILY_IDS.slice(0, 4) as FamilyId[])('theme matrix — family: %s', family => {
  it.each(PALETTES.flatMap(p => MODES.map(mode => ({ label: p.label, mode }))))(
    '[$label × $mode] resolves every observed variable to the derived color (THM-01/THM-05)',
    { timeout: 30000 },
    async ({ label, mode }) => {
      const palette = PALETTES.find(p => p.label === label)!;
      const derived = deriveThemeVariables(palette.coreColors, mode === 'dark');
      const doc = await renderCell(family, palette, mode);
      const cellLabel = `${family} [${label} × ${mode}]`;
      assertV13Cell(family, doc, derived, cellLabel);
    }
  );
});

// ── Half 2: er, pie, gantt, mindmap ────────────────────────────────────────
describe.each(FAMILY_IDS.slice(4) as FamilyId[])('theme matrix — family: %s', family => {
  it.each(PALETTES.flatMap(p => MODES.map(mode => ({ label: p.label, mode }))))(
    '[$label × $mode] resolves every observed variable to the derived color (THM-01/THM-05)',
    { timeout: 30000 },
    async ({ label, mode }) => {
      const palette = PALETTES.find(p => p.label === label)!;
      const derived = deriveThemeVariables(palette.coreColors, mode === 'dark');
      const doc = await renderCell(family, palette, mode);
      assertV13Cell(family, doc, derived, `${family} [${label} × ${mode}]`);
    }
  );
});

// ---------------------------------------------------------------------------
// E6-empty guard: invalid/empty matrix input routes to the existing
// renderDiagram error path — the error svg ({safeId}) and its d{safeId}
// container are removed (core.ts:163-174) — never a blank palette state. The
// matrix harness itself can never produce a vacuous pass: every observable
// throws on a 0-match.
// ---------------------------------------------------------------------------
describe('theme matrix — input routing (E6-empty)', { timeout: 30000 }, () => {
  it('routes empty input to the error path and removes both temp elements', async () => {
    initMermaid('light', 'base', null);
    const id = 'tmx_empty_input';
    try {
      const { svg, error } = await renderDiagram('', id);
      expect(svg).toBe('');
      expect(
        error,
        'empty input must produce an error, never a blank palette state'
      ).not.toBeNull();
      expect(document.getElementById(id)).toBeNull();
      expect(document.getElementById(`d${id}`)).toBeNull();
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

// ---------------------------------------------------------------------------
// Phase 41 DIAG-04/DIAG-05 family-scoped theme checks (new themeable families):
// exercises core.ts's deriveThemeVariablesForDiagramType routing (including
// nested objects for radar/cynefin/wardley and contrast tokens for
// eventmodeling/cynefin) across light and dark modes while keeping the
// 192-cell core 8-family grid untouched.
// ---------------------------------------------------------------------------
const PHASE_41_THEMEABLE_FIXTURES: Record<string, string> = {
  venn: `venn-beta
  set A
  set B
  union A,B`,
  treemap: `treemap-beta
"Root"
  "Child A": 60
  "Child B": 40`,
  cynefin: `cynefin-beta
  title Decision
  complex
    "Experiment"
  clear
    "Runbook"`,
  wardley: `wardley-beta
  title Value Chain
  anchor User [0.95, 0.5]
  component App [0.7, 0.5]
  User -> App`,
  eventmodeling: `eventmodeling
  tf 01 ui Form
  tf 02 cmd Submit
  tf 03 evt Submitted`,
  radar: `radar-beta
  axis A, B, C
  curve Team{80, 60, 90}`,
};

describe(
  'Phase 41 themeable families — family-scoped themeVariables render (DIAG-04/05)',
  { timeout: 30000 },
  () => {
    for (const mode of MODES) {
      it.each(Object.entries(PHASE_41_THEMEABLE_FIXTURES))(
        'renders %s (' + mode + ') with family-scoped themeVariables and custom palette',
        async (family, source) => {
          const proto = (
            globalThis as unknown as { SVGElement?: { prototype: Record<string, unknown> } }
          ).SVGElement?.prototype;
          if (proto && typeof proto.getComputedTextLength !== 'function') {
            proto.getComputedTextLength = function getComputedTextLength(this: SVGElement): number {
              return (this.textContent ?? '').length * 8;
            };
          }
          const palette = PALETTES[0];
          initMermaid(mode, 'base', null);
          const id = `tmx41_${family}_${mode}`;
          try {
            const { svg, error } = await renderDiagram(source, id, palette.renderThemeId);
            if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
              throw new Error(`Unexpected render error for ${family} (${mode}): ${error}`);
            }
            expect(svg).not.toBe('');
            expect(svg).toMatch(/<(path|rect|circle|polygon|text|line)[\s>]/);
          } finally {
            document.getElementById(id)?.remove();
            document.getElementById(`d${id}`)?.remove();
          }
        }
      );
    }
  }
);

describe(
  'Phase 44 THM-01 — all 11 official Mermaid v12 native themes render cleanly',
  { timeout: 60000 },
  () => {
    const NATIVE_THEMES = [
      'redux-color',
      'redux-dark-color',
      'redux',
      'redux-dark',
      'neo',
      'neo-dark',
      'default',
      'neutral',
      'dark',
      'forest',
      'base',
    ] as const;

    it.each(NATIVE_THEMES)(
      'renders flowchart with native theme "%s" via renderDiagram',
      async nativeTheme => {
        initMermaid(nativeTheme.includes('dark') ? 'dark' : 'light', nativeTheme, null);
        const id = `tmx44_native_${nativeTheme.replace(/-/g, '_')}`;
        try {
          const { svg, error } = await renderDiagram(
            FAMILY_FIXTURES.flowchart,
            id,
            `mermaid-${nativeTheme}`
          );
          expect(error, `native theme "${nativeTheme}" returned an error: ${error}`).toBeNull();
          expect(svg).toContain('<svg');
          expect(svg).toMatch(/<(path|rect|polygon)[\s>]/);
        } finally {
          document.getElementById(id)?.remove();
          document.getElementById(`d${id}`)?.remove();
        }
      }
    );
  }
);

// ---------------------------------------------------------------------------
// Phase 51 THM-04/THM-05 — native 13-theme audit matrix.
// Iterates the 13-entry NATIVE_MERMAID_THEMES registry in light and dark on
// the flowchart fixture and asserts the installed v13 theme specs:
//   --_ff: Arimo stack for the 9 non-redux themes, Recursive stack for the 4
//          redux themes;
//   --_fs: 16px for the classic family (classic, classic-dark, forest,
//          neutral, base), 14px for indigo (default, dark), neo (neo,
//          neo-dark) and redux;
//   --_mb: resolved fallback equals the theme's mainBkg from the spec table;
//   no removed-key warning (CONFIG_REMOVED_KEY / LOOK_REMOVED) from mermaid.render.
// ---------------------------------------------------------------------------
type NativeFamily = 'indigo' | 'classic' | 'neo' | 'redux';

interface NativeV13Spec {
  family: NativeFamily;
  fontStack: 'Arimo' | 'Recursive';
  fontSize: '14px' | '16px';
  mainBkg: string;
}

const NATIVE_V13_SPECS: Record<string, NativeV13Spec> = {
  default: { family: 'indigo', fontStack: 'Arimo', fontSize: '14px', mainBkg: '#f0f1fe' },
  dark: { family: 'indigo', fontStack: 'Arimo', fontSize: '14px', mainBkg: '#23254a' },
  'redux-color': { family: 'redux', fontStack: 'Recursive', fontSize: '14px', mainBkg: '#ffffff' },
  redux: { family: 'redux', fontStack: 'Recursive', fontSize: '14px', mainBkg: '#ffffff' },
  'redux-dark': { family: 'redux', fontStack: 'Recursive', fontSize: '14px', mainBkg: '#111113' },
  'redux-dark-color': {
    family: 'redux',
    fontStack: 'Recursive',
    fontSize: '14px',
    mainBkg: '#111113',
  },
  classic: { family: 'classic', fontStack: 'Arimo', fontSize: '16px', mainBkg: '#ececff' },
  'classic-dark': { family: 'classic', fontStack: 'Arimo', fontSize: '16px', mainBkg: '#1f2020' },
  forest: { family: 'classic', fontStack: 'Arimo', fontSize: '16px', mainBkg: '#cde498' },
  neutral: { family: 'classic', fontStack: 'Arimo', fontSize: '16px', mainBkg: '#eeeeee' },
  // base declares --_mb:var(--mermaid-mainBkg,var(--_p)) with --_p:var(--mermaid-primaryColor,#fff4dd)
  base: { family: 'classic', fontStack: 'Arimo', fontSize: '16px', mainBkg: '#fff4dd' },
  neo: { family: 'neo', fontStack: 'Arimo', fontSize: '14px', mainBkg: '#ffffff' },
  'neo-dark': { family: 'neo', fontStack: 'Arimo', fontSize: '14px', mainBkg: '#2a2020' },
};

async function renderCapturingWarnings(content: string, id: string, themeId?: string) {
  type RawRender = (
    renderId: string,
    text: string,
    containerOrOptions?: unknown
  ) => Promise<RenderResult>;
  const original = mermaid.render.bind(mermaid) as RawRender;
  let warnings: unknown = undefined;
  const spy = vi
    .spyOn(mermaid, 'render')
    .mockImplementation(
      async (
        renderId: string,
        text: string,
        containerOrOptions?: unknown
      ): Promise<RenderResult> => {
        const result = await original(renderId, text, containerOrOptions);
        warnings = result.warnings;
        return result;
      }
    );
  try {
    const out = await renderDiagram(content, id, themeId);
    return { ...out, warnings };
  } finally {
    spy.mockRestore();
  }
}

describe(
  'Phase 51 THM-04/THM-05 — all 13 native themes audited in light and dark',
  { timeout: 60000 },
  () => {
    it('covers every NATIVE_MERMAID_THEMES entry with a v13 spec row', () => {
      expect(NATIVE_MERMAID_THEMES).toHaveLength(13);
      for (const theme of NATIVE_MERMAID_THEMES) {
        const baseTheme = theme.baseTheme ?? '';
        expect(
          NATIVE_V13_SPECS[baseTheme],
          `NATIVE_V13_SPECS is missing the v13 spec row for "${baseTheme}"`
        ).toBeDefined();
      }
    });

    const cases = NATIVE_MERMAID_THEMES.flatMap(theme =>
      MODES.map(mode => ({ theme, baseTheme: theme.baseTheme ?? '', mode }))
    );

    it.each(cases)(
      '[$baseTheme × $mode] resolves family fonts, fontSize and mainBkg with no removed-key warning',
      async ({ theme, baseTheme, mode }) => {
        const spec = NATIVE_V13_SPECS[baseTheme];
        if (!spec) throw new Error(`missing v13 spec row for ${baseTheme}`);
        initMermaid(mode, 'base', null);
        const id = `tmx51_native_${baseTheme.replace(/-/g, '_')}_${mode}`;
        const result = await renderCapturingWarnings(FAMILY_FIXTURES.flowchart, id, theme.id);
        try {
          expect(
            result.error,
            `native theme "${baseTheme}" returned an error: ${result.error}`
          ).toBeNull();
          const warnings = Array.isArray(result.warnings) ? result.warnings : [];
          const codes = warnings.map(warning =>
            String((warning as { code?: string })?.code ?? warning)
          );
          expect(codes, `${baseTheme} (${mode}) warnings`).not.toContain('LOOK_REMOVED');
          expect(codes, `${baseTheme} (${mode}) warnings`).not.toContain('CONFIG_REMOVED_KEY');

          const doc = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
          const rootStyle = doc.querySelector('svg')?.getAttribute('style') ?? '';
          expect(rootStyle, `${baseTheme} (${mode}) root style`).not.toBe('');

          const fontStack = resolveV13Variable(rootStyle, '--_ff');
          if (spec.fontStack === 'Recursive') {
            expect(fontStack, `${baseTheme} (${mode}) --_ff`).toMatch(
              /^"Recursive Variable", Recursive\b/
            );
          } else {
            expect(fontStack, `${baseTheme} (${mode}) --_ff`).toMatch(/^Arimo\b/);
            expect(fontStack, `${baseTheme} (${mode}) --_ff`).not.toContain('Recursive');
          }

          expect(resolveV13Variable(rootStyle, '--_fs')).toBe(spec.fontSize);
          expect(toHex(resolveV13Variable(rootStyle, '--_mb'))).toBe(toHex(spec.mainBkg));
        } finally {
          document.getElementById(id)?.remove();
          document.getElementById(`d${id}`)?.remove();
        }
      }
    );
  }
);

describe(
  'Phase 46 AGF-01 — agentflow renders cleanly with custom & native themes',
  { timeout: 30000 },
  () => {
    const AGENTFLOW_FIXTURE = `agentflow-beta TB
  connector crm["CRM"]
  flow triage["Triage"]
    inp@{ shape: input, label: "Ticket" }
    t1@{ shape: task, label: "Classify" }
    inp --> t1
  end`;

    for (const mode of MODES) {
      it(`renders agentflow (${mode}) with family-scoped themeVariables and flowContainerStroke`, async () => {
        const palette = PALETTES[0];
        initMermaid(mode, 'base', null);
        const id = `tmx46_agentflow_${mode}`;
        try {
          const { svg, error } = await renderDiagram(AGENTFLOW_FIXTURE, id, palette.renderThemeId);
          if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
            throw new Error(`Unexpected render error for agentflow (${mode}): ${error}`);
          }
          expect(svg).not.toBe('');
          expect(svg).toMatch(/<(path|rect|circle|polygon|text|line)[\s>]/);
        } finally {
          document.getElementById(id)?.remove();
          document.getElementById(`d${id}`)?.remove();
        }
      });
    }
  }
);
