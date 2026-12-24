/**
 * THM-03 render layer — frontmatter config precedence on mermaid 12 (Plan 23-03 Task 2).
 *
 * D8: every layer of `frontmatter > initialize() > per-type default > global default`
 * is tested as winner AND loser. D10: two real layers, split where the levels
 * actually compete:
 *
 *   1. IN-APP LAYER (first describe) — every render goes through `renderDiagram`
 *      (23-RESEARCH.md Pattern 1 / Pitfall 2: a THM-03 file that bypasses the
 *      app gate proves nothing about the app). The layers under test are the
 *      app's own: the hasCustomTheme gate (core.ts:135-147), the render-time
 *      per-diagram theme (setDiagramTheme — the A3 mapping of CONTEXT's
 *      "per-type default"), the user default (setDefaultTheme — "global
 *      default"), and the content %% @theme marker.
 *
 *   2. MERMAID-INTERNAL LAYER (second describe) — direct `mermaid.initialize` +
 *      `mermaid.render` (sanctioned carve-out, 23-RESEARCH.md Pattern 2): the
 *      layer where initialize() and v12's per-type defaultConfig sections
 *      actually compete. WHY THE SPLIT IS NECESSARY (architectural fact,
 *      recorded per the plan): in-app the two CANNOT compete — doInit delivers
 *      the per-type diagram theme THROUGH initialize's themeVariables
 *      (core.ts:22-31: one channel, no competition possible), and when content
 *      carries frontmatter/init the gate suppresses that channel entirely.
 *
 * Observable method (D2/Pitfall 3): ONE computed color per case. In-app cases
 * read the `.node rect` fill rule out of the SVG <style> block text; the
 * mermaid-internal cases read a real fill ATTRIBUTE. Never getComputedStyle.
 * All expected hexes were OBSERVED on mermaid 12.0.0 via a temporary probe
 * render before being asserted (golden discipline — never invented).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderDiagram, setDefaultTheme, initMermaid } from '../core';
import mermaid from 'mermaid';
import { getThemeById } from '@/constants/themes';
import { deriveThemeVariables } from '@/constants/themeDerivation';
import { toHex } from '@/utils/colorConversion';

// ---------------------------------------------------------------------------
// Fixtures (static template literals — core.test.ts style)
// ---------------------------------------------------------------------------

// Frontmatter carrying an explicit primaryColor override: the directive layer
// mermaid resolves BEFORE any initialize/default config.
const FM_PRIMARY_COLOR = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff0000'
---
flowchart TD
  A[Start] --> B[End]`;

// The same diagram body with NO frontmatter — flips the app's hasCustomTheme
// gate off so the app's own themeVariables channel (if any) is active.
const BODY_ONLY = `flowchart TD
  A[Start] --> B[End]`;

// Content-level %% @theme marker — a mermaid COMMENT (invisible to mermaid's
// parser) that the app reads to pick the per-diagram theme (core.ts:139-140).
const MARKER_BODY = `%% @theme sunset
flowchart TD
  A[Start] --> B[End]`;

// v12 negative case: an unrecognised theme name in frontmatter.
const FM_BAD_THEME = `---
config:
  theme: does-not-exist
---
flowchart TD
  A[Start] --> B[End]`;

// Internal-layer fixture: a minimal state diagram. State shapes emit real
// fill attributes on the .outer-path path (validated by probe) — unlike
// flowchart, whose v12 colors live only in the <style> block.
const STATE_DIAGRAM = `stateDiagram-v2
  [*] --> S1
  S1 --> [*]`;

// ---------------------------------------------------------------------------
// Observables (validated by one probe render before authoring — Pitfall 3)
// ---------------------------------------------------------------------------

// OBSERVED on mermaid 13.0.0 (jsdom probe, 2026-12-23): v13 emits no <style>
// block; the root <svg style="…"> carries root CSS custom properties (--_mb,
// --_p, …) whose var() fallbacks resolve to the active theme's literals.
// Observables read and resolve those root variables instead of v12 style rules.
function rootStyleDeclarations(svg: string): Map<string, string> {
  expect(svg).not.toBe('');
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    throw new Error('Probe-validated observable missing: no <svg> root element');
  }
  const style = svgEl.getAttribute('style') ?? '';
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < style.length; i++) {
    const ch = style[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      parts.push(style.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(style.slice(start));
  const decls = new Map<string, string>();
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx > 0) {
      decls.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
  }
  return decls;
}

function resolveVarChain(
  decls: Map<string, string>,
  value: string | undefined,
  depth = 0
): string {
  if (value === undefined || value === '') {
    throw new Error('Probe-validated observable missing: empty CSS variable value');
  }
  if (depth > 10) {
    throw new Error(`Unresolved CSS variable chain: ${value}`);
  }
  const match = value.match(/^var\((--[A-Za-z0-9_-]+)(?:,([\s\S]*))?\)$/);
  if (!match) return value;
  const own = decls.get(match[1]);
  if (own !== undefined) return resolveVarChain(decls, own, depth + 1);
  if (match[2] !== undefined) return resolveVarChain(decls, match[2].trim(), depth + 1);
  throw new Error(`Probe-validated observable unresolved: ${match[1]}`);
}

function rootVar(svg: string, name: string): string {
  const decls = rootStyleDeclarations(svg);
  const raw = decls.get(name);
  if (raw === undefined) {
    throw new Error(`Probe-validated observable missing: root ${name} in <svg style>`);
  }
  return resolveVarChain(decls, raw);
}

// Root --_mb resolves through var(--mermaid-mainBkg, …) to the active theme's
// node fill (base primaryColor, native theme mainBkg, or derived custom
// mainBkg). Probe-validated on mermaid 13.0.0.
function flowchartNodeFill(svg: string): string {
  return toHex(rootVar(svg, '--_mb'));
}

function stateShapeFill(svg: string): string {
  return toHex(rootVar(svg, '--_mb'));
}

// Expected in-app colors come from the app's own derivation engine (the THM-02
// surface): the theme's primaryColor passes through untouched (and equals
// mainBkg for the palettes used here, which is what root --_mb resolves to).
function derivedPrimary(themeId: string): string {
  const theme = getThemeById(themeId);
  if (!theme) throw new Error(`Theme ${themeId} not found`);
  return toHex(deriveThemeVariables(theme.coreColors, false).primaryColor);
}

// mermaid 12 leaves temp elements only on FAILED renders (renderDiagram's catch
// cleans both id forms); this guard covers success renders too and keeps every
// case's residue out of subsequent cases. Unique ids per case.
function cleanupTempElements(id: string): void {
  document.getElementById(id)?.remove();
  document.getElementById(`d${id}`)?.remove();
}

// Observed resolved hexes (mermaid 13.0.0, jsdom probes 2026-12-23) — recorded
// here so the asserts below carry their provenance:
//   base built-in fallback mainBkg/primaryColor (theme-base): #fff4dd
//   v13 'default' theme mainBkg (and unrecognised-theme fallback): #f0f1fe
//   mermaid 'forest' theme mainBkg: #cde498

// v13 observable (root CSS variables) reinstates the precedence matrix that
// the v12 style-rule hex tests locked.
describe('THM-03 in-app precedence through renderDiagram (D8/D10)', { timeout: 30000 }, () => {
  beforeEach(() => {
    initMermaid('light', 'base', null);
    // renderDiagram resets the per-diagram theme on every call (core.ts:141-145)
    // but the GLOBAL default is module state it never touches — reset it here
    // so each case establishes exactly the layer configuration it tests.
    setDefaultTheme(null);
  });

  afterEach(() => {
    setDefaultTheme(null);
  });

  it('1-winner: frontmatter primaryColor defeats the initialize() layer (gate suppresses themeVariables)', async () => {
    // A global default IS installed: were the hasCustomTheme gate (core.ts:135-147)
    // to regress, doInit would deliver sunset's derived themeVariables through
    // initialize and the frontmatter could not win by non-competition.
    const sunset = getThemeById('sunset');
    if (!sunset) throw new Error('sunset theme missing');
    setDefaultTheme(sunset);

    const id = 'prec_fm_winner';
    try {
      const { svg, error } = await renderDiagram(FM_PRIMARY_COLOR, id);
      expect(error).toBeNull();
      // Directive layer resolves first (frontmatter config.themeVariables) —
      // probe-observed: fill #ff0000.
      expect(flowchartNodeFill(svg)).toBe('#ff0000');
    } finally {
      cleanupTempElements(id);
    }
  });

  it('1-loser: same body WITHOUT frontmatter renders the initialize-derived color instead', async () => {
    const sunset = getThemeById('sunset');
    if (!sunset) throw new Error('sunset theme missing');
    setDefaultTheme(sunset);

    const id = 'prec_fm_loser';
    try {
      const { svg, error } = await renderDiagram(BODY_ONLY, id);
      expect(error).toBeNull();
      // Gate flipped off: doInit(useBase=false) now carries the derived
      // themeVariables through initialize — sunset's primaryColor, not the
      // frontmatter hex.
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('sunset'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('2-winner: render-time per-diagram theme (themeId) beats the global default', async () => {
    const sunset = getThemeById('sunset');
    const corporateBlue = getThemeById('corporate-blue');
    if (!sunset || !corporateBlue) throw new Error('builtin theme missing');
    setDefaultTheme(sunset); // global default = sunset

    const id = 'prec_pertype_winner';
    try {
      // A3 mapping: the caller's themeId is the app's "per-type default" layer
      // (per-diagram theme via setDiagramTheme, core.ts:22-31 preference chain).
      const { svg, error } = await renderDiagram(BODY_ONLY, id, 'corporate-blue');
      expect(error).toBeNull();
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('corporate-blue'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('2-loser: per-diagram theme absent falls to the global default', async () => {
    const sunset = getThemeById('sunset');
    if (!sunset) throw new Error('sunset theme missing');
    setDefaultTheme(sunset);

    const id = 'prec_pertype_loser';
    try {
      // No themeId: renderDiagram calls setDiagramTheme(null) (core.ts:144) and
      // doInit falls to the defaultTheme preference (core.ts:25-27).
      const { svg, error } = await renderDiagram(BODY_ONLY, id);
      expect(error).toBeNull();
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('sunset'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('3-winner: global default beats none (default installed, no diagram theme)', async () => {
    const corporateBlue = getThemeById('corporate-blue');
    if (!corporateBlue) throw new Error('corporate-blue theme missing');
    setDefaultTheme(corporateBlue);

    const id = 'prec_global_winner';
    try {
      const { svg, error } = await renderDiagram(BODY_ONLY, id);
      expect(error).toBeNull();
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('corporate-blue'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('3-loser: no default and no diagram theme takes the mermaid built-in base path', async () => {
    const id = 'prec_global_loser';
    try {
      const { svg, error } = await renderDiagram(BODY_ONLY, id);
      expect(error).toBeNull();
      // No custom themeVariables anywhere (core.ts:28-31): the built-in base
      // theme applies. OBSERVED: #fff4dd — the documented theme-base constructor
      // primaryColor (chunk-KMA2NSDO.mjs:892, quoted in 23-RESEARCH.md).
      expect(flowchartNodeFill(svg)).toBe('#fff4dd');
    } finally {
      cleanupTempElements(id);
    }
  });

  it('4-winner: content %% @theme marker defeats the caller themeId', async () => {
    const id = 'prec_marker_winner';
    try {
      // core.ts:139-140 — extractThemeIdFromContent wins over the themeId arg.
      const { svg, error } = await renderDiagram(MARKER_BODY, id, 'corporate-blue');
      expect(error).toBeNull();
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('sunset'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('4-loser: no marker renders the caller themeId', async () => {
    const id = 'prec_marker_loser';
    try {
      const { svg, error } = await renderDiagram(BODY_ONLY, id, 'corporate-blue');
      expect(error).toBeNull();
      expect(flowchartNodeFill(svg)).toBe(derivedPrimary('corporate-blue'));
    } finally {
      cleanupTempElements(id);
    }
  });

  it('5-negative: unrecognised frontmatter theme name renders without crash, resolving to the fallback palette', async () => {
    const id = 'prec_bad_theme';
    try {
      const { svg, error } = await renderDiagram(FM_BAD_THEME, id);
      // v12 state of the art: no crash — the unrecognised name degrades safely.
      expect(error).toBeNull();
      expect(svg).not.toBe('');

      // OBSERVED (mermaid 13.0.0, jsdom probe 2026-12-23): an unrecognised
      // theme name degrades safely to the v13 default theme palette
      // (mainBkg #f0f1fe) — never crashing, never a blank palette state.
      expect(flowchartNodeFill(svg)).toBe('#f0f1fe');
    } finally {
      cleanupTempElements(id);
    }
  });
});

describe(
  'THM-03 mermaid-internal layer: initialize() theme precedence (v13, Pattern 2)',
  { timeout: 60000 },
  () => {
    // Sanctioned direct initialize + render layer (23-RESEARCH.md Pattern 2 /
    // Pitfall 2 carve-out): where the app gate is irrelevant by design.
    //
    // v13 dropped the v12 look key and its per-type palette sections; these
    // cases assert the initialize theme through the root CSS variables instead.
    // layout:'dagre' stays pinned so the theme is the only competing concern.
    //
    // Pollution discipline: every subsequent renderDiagram re-initializes via
    // doInit (full initialize replaces the site config), so these direct
    // initializes cannot leak into the in-app cases; ids are unique per case and
    // both temp-element forms are removed in finally (the guard is unconditional).

    afterEach(() => {
      // Re-establish the app's config so any later suite in this file starts
      // from production initialize state (belt-and-braces).
      initMermaid('light', 'base', null);
    });

    it('6: initialize() theme forest resolves the forest palette (v13 mainBkg)', async () => {
      mermaid.initialize({ startOnLoad: false, theme: 'forest', layout: 'dagre' });
      const id = 'prec_state_init_forest';
      try {
        const { svg } = await mermaid.render(id, STATE_DIAGRAM);
        // OBSERVED (mermaid 13.0.0, jsdom probe 2026-12-23): forest's root
        // --_mb fallback is #cde498, distinct from the v13 default (#f0f1fe).
        expect(stateShapeFill(svg)).toBe('#cde498');
      } finally {
        cleanupTempElements(id);
      }
    });

    it('7: theme-silent initialize resolves the v13 default palette (explicit default control matches)', async () => {
      mermaid.initialize({ startOnLoad: false, layout: 'dagre' });
      const id = 'prec_state_silent';
      try {
        const { svg } = await mermaid.render(id, STATE_DIAGRAM);
        // OBSERVED (mermaid 13.0.0, jsdom probe 2026-12-23): initialize without
        // a theme resolves the global v13 default theme mainBkg #f0f1fe (the
        // v12 per-type state section palette no longer exists).
        expect(stateShapeFill(svg)).toBe('#f0f1fe');

        // Contrast control: explicit theme:'default' resolves the same v13
        // default palette, confirming the silent fallback is the default theme.
        mermaid.initialize({
          startOnLoad: false,
          theme: 'default',
          layout: 'dagre',
        });
        const controlId = 'prec_state_default_control';
        try {
          const { svg: controlSvg } = await mermaid.render(controlId, STATE_DIAGRAM);
          expect(stateShapeFill(controlSvg)).toBe('#f0f1fe');
        } finally {
          cleanupTempElements(controlId);
        }
      } finally {
        cleanupTempElements(id);
      }
    });
  }
);
