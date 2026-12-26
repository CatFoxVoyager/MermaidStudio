import { describe, it, expect, vi, beforeEach } from 'vitest';
import mermaid from 'mermaid';
import type { RenderResult } from 'mermaid';
import { normalizeRenderInput, sanitizeThemeCss, injectScopedThemeCss } from '../themeCss';
import { renderDiagram, initMermaid } from '../core';
import { applyStyleToContent } from '@/constants/themeDerivation';
import { sanitizeSVG } from '@/utils/sanitization';

const FLOWCHART_BODY = `flowchart TD
  A[Start] --> B[End]`;

function styleTextFromSvg(svg: string): string | null {
  const doc = new DOMParser().parseFromString(svg, 'text/html');
  return doc.querySelector('style[data-theme-css]')?.textContent ?? null;
}

beforeEach(() => {
  initMermaid('light');
});

describe('normalizeRenderInput — frontmatter themeCSS extraction', () => {
  it('reads a top-level sibling themeCSS and comments out its line without changing line count', () => {
    const content = `---
themeCSS: '.node rect { fill: rgb(255, 0, 0); }'
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });

    expect(out.css).toBe('.node rect { fill: rgb(255, 0, 0); }');
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
    expect(out.cleanContent).not.toContain('themeCSS');
    expect(out.cleanContent.startsWith('---\n')).toBe(true);
    expect(out.cleanContent).toContain('\n#');
    expect(out.handDrawn).toBe(false);
    expect(out.handDrawnSeed).toBeUndefined();
    expect(out.themeOverride).toBeNull();
  });

  it('reads legacy config.themeCSS and strips only that key', () => {
    const content = `---
config:
  themeCSS: '.node rect { fill: rgb(255, 0, 0); }'
  theme: base
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });

    expect(out.css).toBe('.node rect { fill: rgb(255, 0, 0); }');
    expect(out.cleanContent).not.toContain('themeCSS');
    expect(out.cleanContent).toContain('theme: base');
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
  });

  it('decodes single-quoted YAML scalars (doubled single quote)', () => {
    const content = `---
themeCSS: '.a { content: ''x''; }'
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.css).toBe(".a { content: 'x'; }");
  });

  it('decodes JSON double-quoted multiline scalars written by objectToYaml', () => {
    const css = '.a { fill: red; }\n.b { fill: blue; }';
    const content = `---
themeCSS: ${JSON.stringify(css)}
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.css).toBe(css);
    expect(out.css).toContain('\n');
  });

  it('prefers the sibling themeCSS over legacy config.themeCSS', () => {
    const content = `---
themeCSS: '.a { fill: red; }'
config:
  themeCSS: '.b { fill: blue; }'
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.css).toBe('.a { fill: red; }');
    expect(out.cleanContent).not.toContain('themeCSS');
  });

  it('leaves content without frontmatter untouched', () => {
    const out = normalizeRenderInput(FLOWCHART_BODY, { isDark: false, diagramType: 'flowchart' });
    expect(out.cleanContent).toBe(FLOWCHART_BODY);
    expect(out.css).toBe('');
  });
});

describe('normalizeRenderInput — legacy look, handDrawn and init directives', () => {
  it('maps frontmatter look classic to the classic family for the current mode and strips look', () => {
    const content = `---
config:
  look: classic
---
${FLOWCHART_BODY}`;
    const light = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(light.themeOverride).toBe('classic');
    expect(light.cleanContent).not.toMatch(/\blook\s*:/);
    expect(light.cleanContent.split('\n').length).toBe(content.split('\n').length);

    const dark = normalizeRenderInput(content, { isDark: true, diagramType: 'flowchart' });
    expect(dark.themeOverride).toBe('classic-dark');
  });

  it('maps frontmatter look neo to the neo family and lets an explicit config.theme win', () => {
    const neoContent = `---
config:
  look: neo
---
${FLOWCHART_BODY}`;
    expect(
      normalizeRenderInput(neoContent, { isDark: false, diagramType: 'flowchart' }).themeOverride
    ).toBe('neo');
    expect(
      normalizeRenderInput(neoContent, { isDark: true, diagramType: 'flowchart' }).themeOverride
    ).toBe('neo-dark');

    const explicit = `---
config:
  theme: forest
  look: classic
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(explicit, { isDark: false, diagramType: 'flowchart' });
    expect(out.themeOverride).toBeNull();
    expect(out.cleanContent).toContain('theme: forest');
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.cleanContent.split('\n').length).toBe(explicit.split('\n').length);
  });

  it('detects legacy look handDrawn at root, in section paths and in init directives', () => {
    const rootHandDrawn = `---
config:
  look: handDrawn
---
${FLOWCHART_BODY}`;
    const rootOut = normalizeRenderInput(rootHandDrawn, {
      isDark: false,
      diagramType: 'flowchart',
    });
    expect(rootOut.handDrawn).toBe(true);
    expect(rootOut.themeOverride).toBeNull();
    expect(rootOut.cleanContent).not.toMatch(/\blook\s*:/);

    const sectionHandDrawn = `---
config:
  flowchart:
    look: handDrawn
---
${FLOWCHART_BODY}`;
    const sectionOut = normalizeRenderInput(sectionHandDrawn, {
      isDark: false,
      diagramType: 'flowchart',
    });
    expect(sectionOut.handDrawn).toBe(true);
    expect(sectionOut.cleanContent).not.toMatch(/\blook\s*:/);
    expect(sectionOut.cleanContent.split('\n').length).toBe(sectionHandDrawn.split('\n').length);

    const initHandDrawn = `%%{init: {'look': 'handDrawn'}}%%\n${FLOWCHART_BODY}`;
    const initOut = normalizeRenderInput(initHandDrawn, {
      isDark: false,
      diagramType: 'flowchart',
    });
    expect(initOut.handDrawn).toBe(true);
    expect(initOut.cleanContent).not.toMatch(/\blook\s*:/);
    expect(initOut.cleanContent.split('\n').length).toBe(initHandDrawn.split('\n').length);
  });

  it('reads config.handDrawn and a valid handDrawnSeed while keeping those keys', () => {
    const content = `---
config:
  handDrawn: true
  handDrawnSeed: 42
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.handDrawn).toBe(true);
    expect(out.handDrawnSeed).toBe(42);
    expect(out.cleanContent).toContain('handDrawn: true');
    expect(out.cleanContent).toContain('handDrawnSeed: 42');
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
  });

  it('decodes look, handDrawnSeed and themeCSS values carrying trailing YAML comments (51 IN-03)', () => {
    const content = `---
themeCSS: '.a { fill: red; }' # trailing note
config:
  look: classic # keep classic
  handDrawnSeed: 42 # seed note
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.themeOverride).toBe('classic');
    expect(out.css).toBe('.a { fill: red; }');
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);

    const handDrawn = `---
config:
  look: handDrawn # sketch style
---
${FLOWCHART_BODY}`;
    expect(
      normalizeRenderInput(handDrawn, { isDark: false, diagramType: 'flowchart' }).handDrawn
    ).toBe(true);

    const seed = `---
config:
  handDrawn: true
  handDrawnSeed: 7 # explicit seed
---
${FLOWCHART_BODY}`;
    expect(
      normalizeRenderInput(seed, { isDark: false, diagramType: 'flowchart' }).handDrawnSeed
    ).toBe(7);
  });

  it('ignores a negative or fractional handDrawnSeed', () => {
    const negative = `---\nconfig:\n  handDrawnSeed: -3\n---\n${FLOWCHART_BODY}`;
    const fractional = `---\nconfig:\n  handDrawnSeed: 1.5\n---\n${FLOWCHART_BODY}`;
    expect(
      normalizeRenderInput(negative, { isDark: false, diagramType: 'flowchart' }).handDrawnSeed
    ).toBeUndefined();
    expect(
      normalizeRenderInput(fractional, { isDark: false, diagramType: 'flowchart' }).handDrawnSeed
    ).toBeUndefined();
  });

  it('forces handDrawn off for wardley maps regardless of input', () => {
    const content = `---
config:
  handDrawn: true
  look: handDrawn
---
wardley-beta
  component A [0.5, 0.5]`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'wardley' });
    expect(out.handDrawn).toBe(false);
  });

  it('WR-08: omits handDrawnSeed when hand-drawn is inactive', () => {
    const content = `---
config:
  handDrawnSeed: 7
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.handDrawn).toBe(false);
    expect(out.handDrawnSeed).toBeUndefined();

    const initSeed = `%%{init: {'handDrawnSeed': 9}}%%\n${FLOWCHART_BODY}`;
    const initOut = normalizeRenderInput(initSeed, { isDark: false, diagramType: 'flowchart' });
    expect(initOut.handDrawn).toBe(false);
    expect(initOut.handDrawnSeed).toBeUndefined();
  });

  it('WR-08: omits handDrawnSeed when hand-drawn is blocked on wardley maps', () => {
    const content = `---
config:
  handDrawn: true
  handDrawnSeed: 9
---
wardley-beta
  component A [0.5, 0.5]`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'wardley' });
    expect(out.handDrawn).toBe(false);
    expect(out.handDrawnSeed).toBeUndefined();
  });

  it('strips look from a single-line init directive while keeping other keys and line count', () => {
    const content = `%%{init: {'theme': 'forest', 'look': 'classic'}}%%\n${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.themeOverride).toBeNull();
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.cleanContent).toContain("'theme': 'forest'");
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
  });

  it('maps an init directive look classic when no theme is explicit', () => {
    const content = `%%{init: {'look': 'classic'}}%%\n${FLOWCHART_BODY}`;
    expect(
      normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' }).themeOverride
    ).toBe('classic');
    expect(
      normalizeRenderInput(content, { isDark: true, diagramType: 'flowchart' }).themeOverride
    ).toBe('classic-dark');
  });

  it('strips look and themeCSS from a multi-line init directive without moving lines', () => {
    const content = `%%{init: {
  theme: 'forest',
  look: 'classic',
  themeCSS: '.a { fill: red; }',
  flowchart: { curve: 'basis' }
}}%%
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.css).toBe('.a { fill: red; }');
    expect(out.themeOverride).toBeNull();
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.cleanContent).not.toMatch(/\bthemeCSS\s*:/);
    expect(out.cleanContent).toContain("theme: 'forest'");
    expect(out.cleanContent).toContain("curve: 'basis'");
  });

  it('reads handDrawn and handDrawnSeed from an init directive', () => {
    const content = `%%{init: {'handDrawn': true, 'handDrawnSeed': 9}}%%\n${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.handDrawn).toBe(true);
    expect(out.handDrawnSeed).toBe(9);
    expect(out.cleanContent.split('\n').length).toBe(content.split('\n').length);
  });

  it('WR-03: extracts a YAML block-scalar themeCSS and removes the whole block', () => {
    const content = `---
config:
  themeCSS: |
    .node { fill: red; }
    .edge { stroke: blue; }
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.css).toBe('.node { fill: red; }\n.edge { stroke: blue; }\n');
    expect(out.cleanContent.split('\n')).toHaveLength(content.split('\n').length);
    expect(out.cleanContent).not.toContain('themeCSS');
    expect(out.cleanContent).not.toContain('.node');
    expect(out.cleanContent).not.toContain('.edge');
  });

  it('WR-03: decodes folded/chomped block scalars for look', () => {
    const content = `---
config:
  look: >-
    classic
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.themeOverride).toBe('classic');
    expect(out.cleanContent).not.toContain('classic');
    expect(out.cleanContent.split('\n')).toHaveLength(content.split('\n').length);
  });

  it('WR-03: strips look and detects explicit theme in flow-style config', () => {
    const content = `---
config: { theme: forest, look: classic }
---
${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(content, { isDark: false, diagramType: 'flowchart' });
    expect(out.themeOverride).toBeNull();
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.cleanContent).toContain('theme: forest');
    expect(out.cleanContent.split('\n')).toHaveLength(content.split('\n').length);

    const lookOnly = `---
config: { look: classic }
---
${FLOWCHART_BODY}`;
    const mapped = normalizeRenderInput(lookOnly, { isDark: true, diagramType: 'flowchart' });
    expect(mapped.themeOverride).toBe('classic-dark');
    expect(mapped.cleanContent).not.toMatch(/\blook\s*:/);
  });

  it('WR-03: extracts flow-style themeCSS and handles multi-line flow config', () => {
    const cssContent = `---
config: { themeCSS: '.a { fill: red; }', theme: base }
---
${FLOWCHART_BODY}`;
    const cssOut = normalizeRenderInput(cssContent, { isDark: false, diagramType: 'flowchart' });
    expect(cssOut.css).toBe('.a { fill: red; }');
    expect(cssOut.cleanContent).not.toContain('themeCSS');
    expect(cssOut.cleanContent).toContain('theme: base');

    const multi = `---
config: {
  theme: forest,
  look: classic
}
---
${FLOWCHART_BODY}`;
    const multiOut = normalizeRenderInput(multi, { isDark: false, diagramType: 'flowchart' });
    expect(multiOut.themeOverride).toBeNull();
    expect(multiOut.cleanContent).not.toMatch(/\blook\s*:/);
    expect(multiOut.cleanContent).toContain('theme: forest');
    expect(multiOut.cleanContent.split('\n')).toHaveLength(multi.split('\n').length);
  });

  it('WR-05: normalizes legacy init-directive theme default/dark when a legacy look is present', () => {
    const light = `%%{init: {"theme": "default", "look": "classic"}}%%\n${FLOWCHART_BODY}`;
    const out = normalizeRenderInput(light, { isDark: false, diagramType: 'flowchart' });
    expect(out.cleanContent).toContain('"theme": "classic"');
    expect(out.cleanContent).not.toContain('"default"');
    expect(out.cleanContent).not.toMatch(/\blook\s*:/);
    expect(out.themeOverride).toBeNull();
    expect(out.cleanContent.split('\n')).toHaveLength(light.split('\n').length);

    const dark = `%%{init: {'theme': 'dark', 'look': 'neo'}}%%\n${FLOWCHART_BODY}`;
    const darkOut = normalizeRenderInput(dark, { isDark: false, diagramType: 'flowchart' });
    expect(darkOut.cleanContent).toContain("'theme': 'classic-dark'");
    expect(darkOut.cleanContent).not.toMatch(/\blook\s*:/);

    // Without a legacy look, v13 theme default stays the new indigo default.
    const modern = `%%{init: {"theme": "default"}}%%\n${FLOWCHART_BODY}`;
    const modernOut = normalizeRenderInput(modern, { isDark: false, diagramType: 'flowchart' });
    expect(modernOut.cleanContent).toContain('"theme": "default"');
  });
});

describe('sanitizeThemeCss — selector scoping', () => {
  it('prefixes each selector of a rule with the sanitized SVG root id', () => {
    const out = sanitizeThemeCss('.node rect { fill: red; }', 'my-svg');
    expect(out).toContain('#my-svg .node rect');
  });

  it('rejects the whole block when it contains a less-than character', () => {
    expect(sanitizeThemeCss('.a { fill: red; } </style><script>x</script>', 'root')).toBe('');
  });
});

describe('injectScopedThemeCss — DOM injection', () => {
  it('returns the input SVG unchanged when document is unavailable', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" id="root1"><rect/></svg>';
    vi.stubGlobal('document', undefined);
    try {
      expect(injectScopedThemeCss(svg, '.a { fill: red; }')).toBe(svg);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('inserts a scoped style[data-theme-css] element as the SVG first child', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" id="root1"><rect/></svg>';
    const out = injectScopedThemeCss(svg, '.a { fill: red; }');
    expect(out).toContain('data-theme-css');
    const doc = new DOMParser().parseFromString(out, 'text/html');
    const styleEl = doc.querySelector('style[data-theme-css]');
    expect(styleEl).not.toBeNull();
    expect(styleEl!.textContent).toContain('#root1 .a');
    expect(doc.querySelector('svg')?.firstElementChild?.tagName.toLowerCase()).toBe('style');
  });

  it('adds no style element when css is empty', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" id="root1"><rect/></svg>';
    expect(injectScopedThemeCss(svg, '')).toBe(svg);
  });

  it('WR-04: refuses a document-global svg fallback when the root has no id', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
    expect(injectScopedThemeCss(svg, 'body { display: none; }')).toBe(svg);
    expect(injectScopedThemeCss(svg, 'svg { display: none; }')).toBe(svg);
    expect(sanitizeThemeCss('body { display: none; }', '')).toBe('');
    expect(sanitizeThemeCss('svg { display: none; }', '')).toBe('');
  });
});

describe('renderDiagram — authored themeCSS pipeline (tracer slice)', () => {
  it('injects a sibling themeCSS rule scoped to the SVG root id', async () => {
    const content = `---
themeCSS: '.node rect { fill: rgb(255, 0, 0); }'
---
${FLOWCHART_BODY}`;
    const { svg, error } = await renderDiagram(content, 'theme_css_sibling');
    expect(error).toBeNull();
    const svgEl = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg');
    expect(svgEl).not.toBeNull();
    expect(svg).toContain('data-theme-css');
    const styleText = styleTextFromSvg(svg);
    expect(styleText).not.toBeNull();
    expect(styleText).toContain(`#${svgEl!.id} .node rect`);
  });

  it('extracts and strips legacy config.themeCSS before mermaid.render', async () => {
    const content = `---
config:
  themeCSS: '.node rect { fill: rgb(255, 0, 0); }'
---
${FLOWCHART_BODY}`;
    const originalRender = mermaid.render.bind(mermaid) as (
      id: string,
      text: string,
      containerOrOptions?: unknown
    ) => Promise<RenderResult>;
    const renderTexts: string[] = [];
    const spy = vi
      .spyOn(mermaid, 'render')
      .mockImplementation(
        async (id: string, text: string, containerOrOptions?: unknown): Promise<RenderResult> => {
          renderTexts.push(text);
          return originalRender(id, text, containerOrOptions);
        }
      );
    try {
      const { svg, error } = await renderDiagram(content, 'theme_css_legacy');
      expect(error).toBeNull();
      expect(svg).toContain('data-theme-css');
    } finally {
      spy.mockRestore();
    }
    const traced = renderTexts.at(-1) ?? '';
    expect(traced).toContain('flowchart TD');
    expect(traced).not.toMatch(/themeCSS\s*:/);
    expect(traced).not.toContain('themeCSS');
  });

  it('round-trips a multiline applyStyleToContent CSS string into a scoped style with a real newline', async () => {
    const styled = applyStyleToContent(
      FLOWCHART_BODY,
      { themeCSS: '.a { fill: red; }\n.b { fill: blue; }' },
      false
    );
    const { svg, error } = await renderDiagram(styled, 'theme_css_roundtrip');
    expect(error).toBeNull();
    const styleText = styleTextFromSvg(svg);
    expect(styleText).not.toBeNull();
    expect(styleText).toContain('.a { fill: red; }');
    expect(styleText).toContain('.b { fill: blue; }');
    expect(styleText).toMatch(/\.a \{ fill: red; \}\n[^\n]*\.b \{ fill: blue; \}/);
  });

  it('adds no data-theme-css style when authored CSS is absent', async () => {
    const { svg, error } = await renderDiagram(FLOWCHART_BODY, 'theme_css_absent');
    expect(error).toBeNull();
    expect(svg).not.toContain('data-theme-css');
    expect(styleTextFromSvg(svg)).toBeNull();
  });

  it('still renders the diagram when the authored CSS is rejected', async () => {
    const content = `---
themeCSS: '.a { fill: red; } <'
---
${FLOWCHART_BODY}`;
    const { svg, error } = await renderDiagram(content, 'theme_css_rejected');
    expect(error).toBeNull();
    expect(svg).not.toBe('');
    expect(svg).not.toContain('data-theme-css');
  });

  it('keeps a :root custom-property rule scoped to the SVG root id in the final string', async () => {
    const content = `---
themeCSS: ':root { --mermaid-primaryColor: #ff6b6b; }'
---
${FLOWCHART_BODY}`;
    const { svg, error } = await renderDiagram(content, 'theme_css_custom_prop');
    expect(error).toBeNull();
    const styleText = styleTextFromSvg(svg);
    expect(styleText).not.toBeNull();
    expect(styleText).toMatch(/#\S+ \{ --mermaid-primaryColor: #ff6b6b; \}/);
    expect(styleText).not.toContain(':root');
  });
});

describe('sanitizeThemeCss — allowlist, XSS vectors and scoping safety', () => {
  it('rejects a less-than character in a declaration (breakout guard)', () => {
    expect(sanitizeThemeCss(".a { fill: red; x: '<img src=x onerror=alert(1)>'; }", 'root')).toBe(
      ''
    );
  });

  it('rejects a closing style tag in lower and upper case', () => {
    expect(sanitizeThemeCss('.a { fill: red; } </style><b>x</b>', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { fill: red; } </STYLE><b>x</b>', 'root')).toBe('');
  });

  it('rejects a script tag', () => {
    expect(sanitizeThemeCss('.a { fill: red; } <script>alert(1)</script>', 'root')).toBe('');
  });

  it('rejects NUL and control characters but allows tabs and newlines', () => {
    expect(sanitizeThemeCss('.a { fill: red; }\u0000', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { fill: red; }\u0007', 'root')).toBe('');
    expect(sanitizeThemeCss('.a {\n\tfill: red;\n}', 'root')).toContain('#root .a');
  });

  it('drops an @import statement and keeps the surrounding valid rule', () => {
    const out = sanitizeThemeCss(
      ".ok { fill: red; }\n@import url('https://evil.example/x.css');",
      'root'
    );
    expect(out).not.toContain('@import');
    expect(out).toContain('#root .ok');
  });

  it('drops @charset', () => {
    const out = sanitizeThemeCss('.ok { fill: red; }\n@charset "utf-8";', 'root');
    expect(out).not.toContain('@charset');
    expect(out).toContain('#root .ok');
  });

  it('drops @namespace', () => {
    const out = sanitizeThemeCss(
      '.ok { fill: red; }\n@namespace svg url(http://www.w3.org/2000/svg);',
      'root'
    );
    expect(out).not.toContain('@namespace');
    expect(out).toContain('#root .ok');
  });

  it('drops @font-face block', () => {
    const out = sanitizeThemeCss(
      '.ok { fill: red; }\n@font-face { font-family: x; src: url(https://evil.example/f.woff); }',
      'root'
    );
    expect(out).not.toContain('@font-face');
    expect(out).toContain('#root .ok');
  });

  it('drops @page block', () => {
    const out = sanitizeThemeCss('.ok { fill: red; }\n@page { margin: 1cm; }', 'root');
    expect(out).not.toContain('@page');
    expect(out).toContain('#root .ok');
  });

  it('drops @keyframes block', () => {
    const out = sanitizeThemeCss(
      '.ok { fill: red; }\n@keyframes spin { from { opacity: 0; } to { opacity: 1; } }',
      'root'
    );
    expect(out).not.toContain('@keyframes');
    expect(out).toContain('#root .ok');
  });

  it('drops a rule with an external url()', () => {
    expect(sanitizeThemeCss('.a { background: url(https://evil.example/x.png); }', 'root')).toBe(
      ''
    );
    expect(sanitizeThemeCss('.a { background: url("https://evil.example/x.png"); }', 'root')).toBe(
      ''
    );
  });

  it('drops a rule with a data url', () => {
    expect(sanitizeThemeCss('.a { background: url(data:image/png;base64,AAA); }', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { background-image: data:image/png;base64,AAA; }', 'root')).toBe(
      ''
    );
  });

  it('drops a rule with expression(), javascript:, vbscript:, behavior: or -moz-binding', () => {
    expect(sanitizeThemeCss('.a { width: expression(alert(1)); }', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { background: url(javascript:alert(1)); }', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { background: url(vbscript:msgbox(1)); }', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { behavior: url(#default#time2); }', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { -moz-binding: url(http://evil.example/x.xml#x); }', 'root')).toBe(
      ''
    );
  });

  it('returns an empty string when braces are unbalanced', () => {
    expect(sanitizeThemeCss('.a { fill: red;', 'root')).toBe('');
    expect(sanitizeThemeCss('.a { fill: red; }}', 'root')).toBe('');
    expect(sanitizeThemeCss('@media (max-width: 600px) { .a { fill: red; }', 'root')).toBe('');
  });

  it('rewrites :root, html, body and svg selectors to the root id (with optional pseudo suffix)', () => {
    expect(sanitizeThemeCss(':root { fill: red; }', 'root')).toBe('#root { fill: red; }');
    expect(sanitizeThemeCss('html { fill: red; }', 'root')).toBe('#root { fill: red; }');
    expect(sanitizeThemeCss('body { display: none; }', 'root')).toBe('#root { display: none; }');
    expect(sanitizeThemeCss('svg { fill: red; }', 'root')).toBe('#root { fill: red; }');
    expect(sanitizeThemeCss('body:hover { fill: red; }', 'root')).toBe(
      '#root:hover { fill: red; }'
    );
  });

  it('scopes a body rule so it cannot escape into the host document', () => {
    const out = sanitizeThemeCss('body { display: none; }', 'root');
    expect(out).not.toMatch(/(^|[,\s])body\b/);
    expect(out).toContain('#root');
  });

  it('scopes comma-separated selectors and descendant selectors', () => {
    expect(sanitizeThemeCss('.a, .b { fill: red; }', 'root')).toBe(
      '#root .a, #root .b { fill: red; }'
    );
    expect(sanitizeThemeCss('.a > .b { fill: red; }', 'root')).toBe('#root .a > .b { fill: red; }');
  });

  it('scopes rules nested inside @media blocks', () => {
    const out = sanitizeThemeCss('@media (max-width: 600px) { .a { fill: red; } }', 'root');
    expect(out).toContain('@media (max-width: 600px)');
    expect(out).toContain('#root .a { fill: red; }');
    expect(out.match(/\.a \{/g)).toHaveLength(1);
    expect(out).not.toContain('{ .a {');
  });

  it('keeps a url(#fragment) reference', () => {
    const out = sanitizeThemeCss('.a { fill: url(#grad); }', 'root');
    expect(out).toContain('#root .a { fill: url(#grad); }');
  });

  it('keeps a custom property rule scoped to the root id', () => {
    const out = sanitizeThemeCss(':root { --mermaid-primaryColor: #ff6b6b; }', 'root');
    expect(out).toBe('#root { --mermaid-primaryColor: #ff6b6b; }');
  });

  it('survives a second sanitizeSVG pass (thumbnail path) with no raw less-than in the style text', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" id="root1"><rect/></svg>';
    const injected = injectScopedThemeCss(svg, '.a { fill: red; }');
    const again = sanitizeSVG(injected);
    expect(again).toContain('data-theme-css');
    expect(again).toContain('#root1 .a');
    const styleText = styleTextFromSvg(again);
    expect(styleText).not.toBeNull();
    expect(styleText).not.toContain('<');
  });

  it('returns the SVG unchanged when every authored rule is dropped', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" id="root1"><rect/></svg>';
    expect(injectScopedThemeCss(svg, '.a { background: url(https://evil.example/x.png); }')).toBe(
      svg
    );
  });

  it('rejects a closing style tag in authored CSS and still renders the diagram', async () => {
    const content = `---
themeCSS: '.a { fill: red; } </style><b>x</b>'
---
${FLOWCHART_BODY}`;
    const { svg, error } = await renderDiagram(content, 'theme_css_close_style');
    expect(error).toBeNull();
    expect(svg).not.toBe('');
    expect(svg).not.toContain('data-theme-css');
  });
});

describe('sanitizeThemeCss — escaped tokens and image-set bypasses (CR-01)', () => {
  it('rejects CSS backslash escapes that hide url()', () => {
    expect(
      sanitizeThemeCss('.a { background-image: u\\72l(https://evil.example/x.png); }', 'root1')
    ).toBe('');
    expect(sanitizeThemeCss('.a { background: u\\72l(j\\61vascript:alert(1)); }', 'root1')).toBe(
      ''
    );
    expect(sanitizeThemeCss('.a { background: url(\\64ata:image/png;base64,AAA); }', 'root1')).toBe(
      ''
    );
  });

  it('rejects image-set() and -webkit-image-set() bare URL strings', () => {
    expect(
      sanitizeThemeCss(
        '.b { background-image: image-set("https://evil.example/y.png" 1x); }',
        'root1'
      )
    ).toBe('');
    expect(
      sanitizeThemeCss(
        '.b { background-image: -webkit-image-set("https://evil.example/y.png" 1x); }',
        'root1'
      )
    ).toBe('');
    expect(
      sanitizeThemeCss('.b { background-image: image("https://evil.example/y.png"); }', 'root1')
    ).toBe('');
  });

  it('rejects escapes and image-set inside @supports and nested rules', () => {
    expect(
      sanitizeThemeCss(
        '@supports (background-image: image-set("https://evil.example/y.png" 1x)) { .a { background-image: image-set("https://evil.example/y.png" 1x); } }',
        'root1'
      )
    ).toBe('');
    expect(
      sanitizeThemeCss(
        '.a { & { background-image: u\\72l(https://evil.example/x.png); } }',
        'root1'
      )
    ).toBe('');
    expect(
      sanitizeThemeCss(
        '.a { .b { background-image: image-set("https://evil.example/y.png" 1x); } }',
        'root1'
      )
    ).toBe('');
  });

  it('keeps conforming gradient/color declarations green after hardening', () => {
    const out = sanitizeThemeCss(
      '.a { fill: red; background-image: linear-gradient(#fff, #000); filter: url(#blur); }',
      'root1'
    );
    expect(out).toContain('#root1 .a');
    expect(out).toContain('linear-gradient(#fff, #000)');
    expect(out).toContain('url(#blur)');
  });
});
