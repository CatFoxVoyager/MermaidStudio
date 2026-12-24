import { describe, it, expect, vi, beforeEach } from 'vitest';
import mermaid from 'mermaid';
import type { RenderResult } from 'mermaid';
import { normalizeRenderInput, sanitizeThemeCss, injectScopedThemeCss } from '../themeCss';
import { renderDiagram, initMermaid } from '../core';
import { applyStyleToContent } from '@/constants/themeDerivation';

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
    const spy = vi.spyOn(mermaid, 'render').mockImplementation(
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
});
