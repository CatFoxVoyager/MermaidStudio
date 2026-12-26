/**
 * Tests for Mermaid core with SVG sanitization and input validation
 */

import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  renderDiagram,
  renderDiagramAscii,
  supportsAsciiFormat,
  initMermaid,
  detectDiagramType,
  setDiagramTheme,
} from '../core';
import type { DiagramType } from '@/types';
import mermaid from 'mermaid';
import type { RenderResult } from 'mermaid';
import DOMPurify from 'dompurify';
import { validateDiagramContent } from '@/utils/validation';
import { getThemeById } from '@/constants/themes';

// Shared error-path fixtures (PIPE-04).
//
// FM_ERROR: exactly 8 lines — frontmatter = lines 1-5 (closing --- on line 5, so
// the app's frontmatterEndLine = 5); the syntax error is physically on editor
// line 8. Mermaid parses the frontmatter-stripped body, so its raw report is
// body-relative line 3, and the offset must produce "line 8 (absolute)".
// Matches the 22-RESEARCH.md v12 spike verbatim (spike date 2026-09-13).
const FM_ERROR = `---
config:
  flowchart:
    curve: basis
---
flowchart TD
  A[Start] --> B
  B ---> ]Broken`;

// BODY_ONLY: the identical body without frontmatter — the error is physically
// on line 3 and mermaid's raw report already says line 3.
const BODY_ONLY = `flowchart TD
  A[Start] --> B
  B ---> ]Broken`;

// SEQ_FM_ERROR: 3-line frontmatter block (closing --- on line 3, so the app's
// frontmatterEndLine = 3), sequenceDiagram on line 4, invalid statement on
// line 5 (body-relative line 2). Probes research assumption A4: the v12
// sequence parser's raw error DOES carry a body-relative line reference.
const SEQ_FM_ERROR = `---
config:
---
sequenceDiagram
  ThisIsNotAStatement !!!`;

// Import the sanitization config for testing
const SANITIZATION_CONFIG = {
  ALLOWED_TAGS: [
    'svg',
    'g',
    'path',
    'rect',
    'circle',
    'ellipse',
    'polygon',
    'polyline',
    'line',
    'text',
    'tspan',
    'foreignObject',
    'span',
    'div',
    'p',
    'marker',
    'defs',
    'use',
    'style',
    'clipPath',
    'pattern',
    'mask',
    'symbol',
  ],
  ALLOWED_ATTR: [
    'xmlns',
    'viewBox',
    'preserveAspectRatio',
    'x',
    'y',
    'width',
    'height',
    'cx',
    'cy',
    'r',
    'rx',
    'ry',
    'fill',
    'stroke',
    'stroke-width',
    'stroke-dasharray',
    'stroke-linecap',
    'opacity',
    'text-anchor',
    'font-family',
    'font-size',
    'font-weight',
    'dominant-baseline',
    'd',
    'points',
    'transform',
    'pathLength',
    'id',
    'class',
    'href',
    'xlink:href',
    'marker-start',
    'marker-end',
    'marker-mid',
    'role',
    'aria-label',
  ],
};

describe('Mermaid Core SVG Sanitization', () => {
  describe('Input validation', () => {
    it('should reject oversized diagrams (>100KB)', async () => {
      const largeContent = 'flowchart TD\n' + '  A'.repeat(100000);
      const result = await renderDiagram(largeContent, 'test-id');

      expect(result.svg).toBe('');
      expect(result.error).toContain('exceeds maximum size');
    });

    it('should reject diagrams with too many lines (>2000)', async () => {
      const manyLines = Array(2500).fill('  A --> B').join('\n');
      const content = `flowchart TD\n${manyLines}`;
      const result = await renderDiagram(content, 'test-id');

      expect(result.svg).toBe('');
      expect(result.error).toContain('exceeds maximum line count');
    });

    it('should detect malicious patterns like script tags', async () => {
      const maliciousContent = 'flowchart TD\n  A --> B\n  C --> D<script>alert("xss")</script>';
      const result = await renderDiagram(maliciousContent, 'test-id');

      expect(result.svg).toBe('');
      expect(result.error).toContain('malicious');
    });

    it('should detect javascript: protocol', async () => {
      const maliciousContent = 'flowchart TD\n  A --> B[javascript:alert("xss")]';
      const result = await renderDiagram(maliciousContent, 'test-id');

      expect(result.svg).toBe('');
      expect(result.error).toContain('malicious');
    });

    it('should detect event handlers', async () => {
      const maliciousContent = 'flowchart TD\n  A[onclick="alert(\'xss\')"] --> B';
      const result = await renderDiagram(maliciousContent, 'test-id');

      expect(result.svg).toBe('');
      expect(result.error).toContain('malicious');
    });

    it('should allow valid diagrams within limits', async () => {
      const validContent =
        'flowchart TD\n  A[Start] --> B{Decision}\n  B -->|Yes| C[End]\n  B -->|No| A';
      const validation = validateDiagramContent(validContent);

      expect(validation.valid).toBe(true);
      expect(validation.error).toBeUndefined();
    });

    it('should render diagrams carrying embedded raster data URIs over 50k and 100k chars', async () => {
      const base64 = 'A'.repeat(160_000);
      const content = `flowchart LR\n  A@{ img: "data:image/png;base64,${base64}" }\n  A --> B[Done]`;
      const result = await renderDiagram(content, 'test-large-img');

      expect(result.error).toBeNull();
      expect(result.svg).not.toContain('Maximum text size in diagram exceeded');
      expect(result.svg).toContain('Done');
    });
  });

  describe('SVG sanitization', () => {
    it('should sanitize SVG output with DOMPurify before return', () => {
      const maliciousSvg = '<svg><script>alert("xss")</script></svg>';
      const sanitized = DOMPurify.sanitize(maliciousSvg, SANITIZATION_CONFIG);

      // Script tags should be removed
      expect(sanitized).not.toContain('<script>');
      expect(sanitized).not.toContain('alert');
    });

    it('should preserve text elements (critical for Mermaid labels)', () => {
      const svgWithText =
        '<svg xmlns="http://www.w3.org/2000/svg"><g><rect x="10" y="10" width="80" height="30"/><text x="50" y="30" text-anchor="middle">Hello World</text></g></svg>';
      const sanitized = DOMPurify.sanitize(svgWithText, SANITIZATION_CONFIG);

      // Text elements should be preserved
      expect(sanitized).toContain('<text');
      expect(sanitized).toContain('Hello World');
      expect(sanitized).toContain('text-anchor');
    });

    it('should preserve tspan elements (used for multi-line text)', () => {
      const svgWithTspan =
        '<svg xmlns="http://www.w3.org/2000/svg"><text><tspan x="10" dy="0">Line 1</tspan><tspan x="10" dy="20">Line 2</tspan></text></svg>';
      const sanitized = DOMPurify.sanitize(svgWithTspan, SANITIZATION_CONFIG);

      // Tspan elements should be preserved
      expect(sanitized).toContain('<tspan');
      expect(sanitized).toContain('Line 1');
      expect(sanitized).toContain('Line 2');
    });

    it('should allow safe SVG content like style tags', () => {
      const safeSvg = '<svg><style>.test { color: red; }</style></svg>';
      const sanitized = DOMPurify.sanitize(safeSvg, SANITIZATION_CONFIG);

      // Style tags should be allowed
      expect(sanitized).toContain('<style>');
      expect(sanitized).toContain('color: red');
    });

    it('should allow SVG attributes like viewBox', () => {
      const safeSvg = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>';
      const sanitized = DOMPurify.sanitize(safeSvg, SANITIZATION_CONFIG);

      // viewBox attribute should be allowed
      expect(sanitized).toContain('viewBox');
    });

    it('should block event handlers like onclick', () => {
      const maliciousSvg =
        '<svg><rect onclick="alert(\'xss\')" x="10" y="10" width="50" height="50"/></svg>';
      const sanitized = DOMPurify.sanitize(maliciousSvg, SANITIZATION_CONFIG);

      // onclick handler should be removed
      expect(sanitized).not.toContain('onclick');
    });

    it('should detect and block javascript: protocol in SVG', () => {
      const maliciousSvg = '<svg><a href="javascript:alert(\'xss\')">Click</a></svg>';
      const sanitized = DOMPurify.sanitize(maliciousSvg, SANITIZATION_CONFIG);

      // javascript: protocol should be removed
      expect(sanitized).not.toContain('javascript:');
    });

    it('should re-sanitize after custom theme edge label fix', () => {
      const safeSvg = '<svg><circle cx="50" cy="50" r="40"/></svg>';
      const sanitized = DOMPurify.sanitize(safeSvg, SANITIZATION_CONFIG);

      // Simulate modification
      const modifiedSvg = sanitized.replace('r="40"', 'r="50"');

      // Re-sanitize after modification
      const reSanitized = DOMPurify.sanitize(modifiedSvg, SANITIZATION_CONFIG);

      // Should still be clean
      expect(reSanitized).not.toContain('<script>');
      expect(reSanitized).not.toContain('javascript:');
    });

    it('should allow foreignObject element but sanitize its content', () => {
      const svgWithForeignObject =
        '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject x="10" y="10" width="100" height="50"><div>Rich label</div></foreignObject></svg>';
      const sanitized = DOMPurify.sanitize(svgWithForeignObject, SANITIZATION_CONFIG);

      // foreignObject tag itself should be preserved
      expect(sanitized).toContain('<foreignObject');

      // Note: DOMPurify may strip HTML content inside foreignObject for security
      // This is acceptable - Mermaid primarily uses text/tspan for labels
    });

    it('should block SMIL animation tags to reduce attack surface', () => {
      // Note: Mermaid uses CSS animations, not SMIL animations
      const svgWithAnimation =
        '<svg><circle cx="50" cy="50" r="40"><animate attributeName="r" from="40" to="50" dur="1s"/></circle></svg>';
      const sanitized = DOMPurify.sanitize(svgWithAnimation, SANITIZATION_CONFIG);

      // animate tag should be removed
      expect(sanitized).not.toContain('<animate');
    });

    it('should detect YAML frontmatter in content', () => {
      // Content with custom theme using YAML frontmatter
      const contentWithCustomTheme = `---
config:
  theme: base
  themeVariables:
    edgeLabelBackground: '#ffffff'
---
flowchart TD
  A --> B`;

      expect(contentWithCustomTheme.trimStart().startsWith('---')).toBe(true);
    });

    it('should extract edgeLabelBackground color from YAML frontmatter', () => {
      // Test the color extraction from YAML frontmatter
      const content = `---
config:
  theme: base
  themeVariables:
    edgeLabelBackground: '#ffffff'
---
flowchart TD
  A --> B`;

      const match = content.match(/edgeLabelBackground:\s*['"]?([^'"\n]+)/);
      expect(match).not.toBeNull();
      expect(match?.[1]).toBe('#ffffff');
    });

    it('should return null when edgeLabelBackground is not present', () => {
      const contentWithoutEdgeLabel = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff0000'
---
flowchart TD
  A --> B`;

      const match = contentWithoutEdgeLabel.match(/edgeLabelBackground:\s*['"]?([^'"\n]+)/);
      expect(match).toBeNull();
    });

    it('should calculate luminance for light background', () => {
      // Simulate the luminance calculation for white background
      const bg = '#ffffff';
      const r = parseInt(bg.substr(1, 2), 16);
      const g = parseInt(bg.substr(3, 2), 16);
      const b = parseInt(bg.substr(5, 2), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      expect(lum).toBeGreaterThan(0.5);
      // White background should use black text
      const textColor = lum > 0.5 ? '#000000' : '#ffffff';
      expect(textColor).toBe('#000000');
    });

    it('should calculate luminance for dark background', () => {
      // Simulate the luminance calculation for black background
      const bg = '#000000';
      const r = parseInt(bg.substr(1, 2), 16);
      const g = parseInt(bg.substr(3, 2), 16);
      const b = parseInt(bg.substr(5, 2), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      expect(lum).toBeLessThanOrEqual(0.5);
      // Dark background should use white text
      const textColor = lum > 0.5 ? '#000000' : '#ffffff';
      expect(textColor).toBe('#ffffff');
    });

    it('should handle edge label color fix safely in SVG string manipulation', () => {
      // Test the SVG manipulation without actual rendering
      const svgString =
        '<svg xmlns="http://www.w3.org/2000/svg"><g class="edgeLabel"><span>Label</span></g></svg>';

      // Simulate DOMParser manipulation (simplified)
      const textColor = '#000000';
      const modifiedSvg = svgString.replace(/<span>/g, `<span style="color: ${textColor}">`);

      expect(modifiedSvg).toContain('style="color: #000000"');
      // After modification, should still be sanitizable
      const sanitized = DOMPurify.sanitize(modifiedSvg, SANITIZATION_CONFIG);
      expect(sanitized).not.toContain('<script>');
    });
  });

  describe('initMermaid', () => {
    it('should initialize with default dark theme', () => {
      // This test verifies that initMermaid doesn't throw
      expect(() => initMermaid('dark')).not.toThrow();
    });

    it('should initialize with light theme', () => {
      expect(() => initMermaid('light')).not.toThrow();
    });

    it('should accept both theme variants', () => {
      expect(() => initMermaid('dark')).not.toThrow();
      expect(() => initMermaid('light')).not.toThrow();
    });

    it('pins flowchart.wrappingWidth to the v11 default 200 (mermaid 12 lock)', () => {
      // mermaid 12.0.0 lowered the flowchart.wrappingWidth default from 200
      // to 120 (and added minNodeWidth: 120): labels wider than the cap wrap
      // (break-spaces) and the shape is sized from the capped bbox, so
      // raising the font-size grows node HEIGHT while node width stays
      // frozen at ~200 — text overflows the box. Verified empirically on the
      // installed 12.0.0 with a browser harness (default cap: viewBox grows
      // 466x128 -> 466x371 from 16px to 30px font; wrappingWidth 400+:
      // width follows the font). Same v11-default pin as layout/look above.
      const initSpy = vi.spyOn(mermaid, 'initialize');
      try {
        initMermaid('dark');
        initMermaid('light');
        const config = initSpy.mock.calls.at(-1)?.[0];
        expect(config?.flowchart?.wrappingWidth).toBe(200);
      } finally {
        initSpy.mockRestore();
      }
    });

    it('keeps the dagre layout pin (v13 removed the look key)', () => {
      // v13 ignores `look` (LOOK_REMOVED) and takes geometry from the theme;
      // Phase 51 owns the look → theme mapping. The dagre pin remains.
      const initSpy = vi.spyOn(mermaid, 'initialize');
      try {
        initMermaid('dark');
        initMermaid('light');
        const config = initSpy.mock.calls.at(-1)?.[0];
        expect(config).toBeDefined();
        expect(config?.layout).toBe('dagre');
        expect(config && 'look' in config).toBe(false);
      } finally {
        initSpy.mockRestore();
      }
    });

    it('does not force global fontFamily or fontSize so v13 theme fonts resolve', () => {
      const initSpy = vi.spyOn(mermaid, 'initialize');
      try {
        initMermaid('dark');
        initMermaid('light');
        const config = initSpy.mock.calls.at(-1)?.[0];
        expect(config).toBeDefined();
        expect(config && 'fontFamily' in config).toBe(false);
        expect(config && 'fontSize' in config).toBe(false);
        expect(config?.flowchart?.wrappingWidth).toBe(200);
        expect(config?.layout).toBe('dagre');
      } finally {
        initSpy.mockRestore();
      }
    });

    it('still passes derived themeVariables when a custom theme is active', () => {
      const sunset = getThemeById('sunset');
      if (!sunset) throw new Error('sunset theme missing');
      const initSpy = vi.spyOn(mermaid, 'initialize');
      try {
        initMermaid('light', undefined, sunset);
        const config = initSpy.mock.calls.at(-1)?.[0];
        expect(config?.themeVariables).toBeDefined();
        expect(config && 'fontFamily' in config).toBe(false);
        expect(config && 'fontSize' in config).toBe(false);
      } finally {
        initSpy.mockRestore();
        initMermaid('light', undefined, null);
      }
    });
  });

  describe('detectDiagramType', () => {
    it('should detect flowchart TD type', () => {
      const content = 'flowchart TD\nA-->B';
      const type = detectDiagramType(content);
      expect(type).toBe('flowchart');
    });

    it('should detect flowchart LR type', () => {
      const content = 'flowchart LR\nA-->B';
      const type = detectDiagramType(content);
      expect(type).toBe('flowchart');
    });

    it('should detect graph type (old syntax)', () => {
      const content = 'graph TD\nA-->B';
      const type = detectDiagramType(content);
      expect(type).toBe('flowchart');
    });

    it('should detect sequence diagram type', () => {
      const content = 'sequenceDiagram\nA->B: Hello';
      const type = detectDiagramType(content);
      expect(type).toBe('sequence');
    });

    it('should detect class diagram type', () => {
      const content = 'classDiagram\nAnimal --> Duck';
      const type = detectDiagramType(content);
      expect(type).toBe('classDiagram');
    });

    it('should detect state diagram type', () => {
      const content = 'stateDiagram-v2\n[*] --> Active';
      const type = detectDiagramType(content);
      expect(type).toBe('stateDiagram');
    });

    it('should detect ER diagram type', () => {
      const content = 'erDiagram\nCustomer ||--o{ Order : places';
      const type = detectDiagramType(content);
      expect(type).toBe('erDiagram');
    });

    it('should detect gantt chart type', () => {
      const content = 'gantt\n    title A Gantt Diagram\n    section Section';
      const type = detectDiagramType(content);
      expect(type).toBe('gantt');
    });

    it('should detect pie chart type', () => {
      const content = 'pie title Pets\n    "Dogs" : 386';
      const type = detectDiagramType(content);
      expect(type).toBe('pie');
    });

    it('should detect mindmap type', () => {
      const content = 'mindmap\n  root((mindmap))';
      const type = detectDiagramType(content);
      expect(type).toBe('mindmap');
    });

    it('should detect git graph type', () => {
      const content = 'gitGraph\n    commit';
      const type = detectDiagramType(content);
      expect(type).toBe('gitGraph');
    });

    it('should return unknown for unrecognized types', () => {
      const content = 'not a valid diagram type';
      const type = detectDiagramType(content);
      expect(type).toBe('unknown');
    });

    it('should handle case-insensitive detection', () => {
      const content = 'FLOWCHART TD\nA-->B';
      const type = detectDiagramType(content);
      expect(type).toBe('flowchart');
    });

    it('should trim whitespace from content', () => {
      const content = '  \n  flowchart TD\nA-->B';
      const type = detectDiagramType(content);
      expect(type).toBe('flowchart');
    });

    it('should handle empty content', () => {
      const content = '';
      const type = detectDiagramType(content);
      expect(type).toBe('unknown');
    });

    it('should handle whitespace-only content', () => {
      const content = '   \n\n  \n   ';
      const type = detectDiagramType(content);
      expect(type).toBe('unknown');
    });
  });
});

describe('PIPE-04 D8 — frontmatter error lines (mermaid 12 lock)', { timeout: 30000 }, () => {
  it('reports the editor line for frontmatter-diagram syntax errors on mermaid 12 (offset kept)', async () => {
    const { error } = await renderDiagram(FM_ERROR, 'test_fm_line');

    // Anti-vacuous precondition: mermaid itself parsed and failed —
    // validateDiagramContent must not have rejected the fixture first.
    expect(error).not.toBeNull();
    expect(error).toContain('Unexpected character');

    // D8 lock (KEEP decision): raw v12 reports body-relative "line 3";
    // the app offset (frontmatterEndLine = 5) yields the line the user
    // actually wrote: 3 + 5 = 8.
    expect(error).toContain('line 8 (absolute)');
  });

  it('keeps the raw body-relative line for frontmatter-less syntax errors (offset gated on ---)', async () => {
    const { error } = await renderDiagram(BODY_ONLY, 'test_fmless_line');

    // Anti-vacuous precondition: mermaid actually failed.
    expect(error).not.toBeNull();
    expect(error).toContain('Unexpected character');

    // The offset logic is gated on content starting with --- and must not
    // fire without frontmatter: the raw body-relative reference survives
    // unchanged and never gains the "(absolute)" suffix.
    expect(error).toContain('line 3');
    expect(error).not.toContain('(absolute)');
  });

  it('reports the editor line for sequence-diagram frontmatter errors too (A4 probe)', async () => {
    const { error } = await renderDiagram(SEQ_FM_ERROR, 'test_seq_fm_line');

    // Anti-vacuous precondition: mermaid's sequence parser actually failed
    // (its raw v12 message form is "Parse error on line N", not "Lexical error").
    expect(error).not.toBeNull();
    expect(error).toContain('Expected an arrow');

    // OBSERVED on mermaid 12.0.0, 2026-09-13 (probe run during Plan 22-01
    // Task 3): the sequence parser's raw error carries a body-relative line
    // reference ("Parse error on line 2"), so the offset regex fires —
    // 2 + frontmatterEndLine(3) = 5, the physical line of the invalid
    // statement. A4's "no line reference → regex no-op" branch did NOT
    // materialize for sequence diagrams on v12.
    expect(error).toContain('line 5 (absolute)');
  });
});

describe('PIPE-04 D9/D10 — temp-element non-remnance (mermaid 12 lock)', { timeout: 30000 }, () => {
  // mermaid 12 leaves BOTH the error svg ({safeId}) and its d-prefixed container
  // div (d{safeId}) in the document after a failed render — its internal cleanup
  // runs only on the success path. renderDiagram's catch block removes both.
  // The negative control below proves that premise on the installed version;
  // the per-surface tests lock zero residue for the id schemes real callers use.
  //
  // Surface coverage note: the visual-editor (VisualEditorCanvas.tsx:93) and
  // fullscreen (FullscreenPreview.tsx:27) surfaces call renderDiagram exactly
  // like preview/export, so these function-level locks cover all five pipeline
  // call-sites by construction (enumerated in 22-RESEARCH.md Verified
  // Codebase Facts).

  it('raw mermaid.render failure throws WITHOUT leaving temp elements (v13 contract)', async () => {
    // Install the app's full mermaid config (dagre pins) before the raw library
    // render, so the control reproduces the app's exact setup.
    initMermaid('light');

    // The raw render must actually fail (premise of the control).
    await expect(mermaid.render('raw_fail_probe', BODY_ONLY)).rejects.toThrow();

    // mermaid 13's render() never draws the error image into the page; it only
    // throws. The v12 residue contract (error svg + d-prefixed container) is
    // therefore obsolete — the negative control now proves the new contract.
    expect(document.getElementById('raw_fail_probe')).toBeNull();
    expect(document.getElementById('draw_fail_probe')).toBeNull();

    // Defensive cleanup in case a future version regresses.
    document.getElementById('raw_fail_probe')?.remove();
    document.getElementById('draw_fail_probe')?.remove();
  });

  it('preview surface leaves no mermaid temp elements after a failed render', async () => {
    const id = 'preview_fail_probe'; // mirror PreviewPanel.tsx:532 render surface
    const { error } = await renderDiagram(FM_ERROR, id);

    // Anti-vacuous precondition: mermaid actually failed.
    expect(error).not.toBeNull();
    expect(error).toContain('Unexpected character');

    // Zero residue for BOTH id forms: the svg (pre-existing removal) and the
    // d-prefixed container div (cleanup extension).
    expect(document.querySelectorAll(`#${id}, #d${id}`).length).toBe(0);
  });

  it('export surface leaves no mermaid temp elements after a failed render', async () => {
    const id = `export_${Date.now()}`; // mirror ExportModal.tsx getSvgString id scheme
    const { error } = await renderDiagram(FM_ERROR, id);

    // Anti-vacuous precondition: mermaid actually failed.
    expect(error).not.toBeNull();
    expect(error).toContain('Unexpected character');

    // Zero residue for BOTH id forms of the computed export id.
    expect(document.querySelectorAll(`#${id}, #d${id}`).length).toBe(0);
    expect(document.querySelectorAll('.mermaid-render-sandbox').length).toBe(0);
  });

  it('mounts mermaid.render inside a counter-zoomed .mermaid-render-sandbox and cleans it up', async () => {
    let observedContainer: HTMLElement | undefined;
    let wasConnected = false;
    const spy = vi
      .spyOn(mermaid, 'render')
      .mockImplementation(async (_id, _text, containerOrOptions) => {
        const container =
          containerOrOptions instanceof HTMLElement ? containerOrOptions : undefined;
        observedContainer = container;
        wasConnected = Boolean(container?.isConnected);
        // Mock omits v13's optional RenderResult fields; the test only reads svg.
        const result = { svg: '<svg viewBox="0 0 100 50"></svg>', diagramType: 'flowchart-v2' };
        return result as RenderResult;
      });

    try {
      const { svg, error } = await renderDiagram('flowchart TD\n  A --> B', 'sandbox_probe');
      expect(error).toBeNull();
      expect(svg).toContain('<svg');
      expect(observedContainer).toBeInstanceOf(HTMLDivElement);
      expect(observedContainer?.className).toBe('mermaid-render-sandbox');
      expect(wasConnected).toBe(true);
      expect(document.querySelectorAll('.mermaid-render-sandbox').length).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('usecase type adoption (DIA-02, mermaid 12 usecase-beta)', { timeout: 30000 }, () => {
  // Grammar verified verbatim from the installed package
  // (dist/chunks/mermaid.esm/usecaseDiagram-MS3LPB57.mjs): systemBoundary blocks
  // close with `end` (systemBoundaryStatement :10934-10943 — NOT braces);
  // `..>` is only valid as an include/extend relation BETWEEN TWO USE CASES
  // with the label between arrow and target (`src ..> : include target`,
  // semanticRelation :10881-10898 + endpoint validation :12282-12285; probe
  // 2026-09-14: colon-after-target and stereotype forms both fail to parse);
  // `--|>` requires same-kind endpoints (:12286-12289). The 24-RESEARCH.md
  // candidate fixture's brace-closed boundary and bare `..>` dependency were
  // both corrected against the grammar, then render-validated before locking
  // (A4 observe-before-assert).
  const USECASE_FIXTURE = `usecase-beta
  actor User
  actor Admin
  Admin --|> User
  systemBoundary App
    "Log in"
    "View dashboard"
  end
  User --> "Log in"
  User --> "View dashboard"
  "Log in" ..> : include "View dashboard"`;

  // Same narrowed swallow as theme-matrix/structure-goldens (IN-05): a genuine
  // crash that only MENTIONS getBBox must surface, not be tolerated.
  const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

  it('detects usecase-beta content as usecaseDiagram', () => {
    expect(detectDiagramType(USECASE_FIXTURE)).toBe('usecaseDiagram');
  });

  it('does NOT trigger on the internal module-name spelling (research Pitfall 1 lock)', () => {
    // 'usecaseDiagram' is the app union label / mermaid's internal module chunk
    // name only — mermaid 12's detector fires on `usecase-beta` alone, so
    // content spelled with the module name must fall through to 'unknown'
    // (matching mermaid's own rejection of it).
    const moduleNameContent = USECASE_FIXTURE.replace('usecase-beta', 'usecaseDiagram');
    expect(detectDiagramType(moduleNameContent)).toBe('unknown');
  });

  it('does NOT detect a usecase-beta-prefixed longer word as usecaseDiagram (IN-03 detector parity)', () => {
    // mermaid 12's detector is /^\s*usecase-beta(?:\s|$)/ — the (?:\s|$)
    // boundary is load-bearing: a longer word like `usecase-betamax` is
    // invalid input the renderer rejects, and the app label must not claim
    // it either (pre-fix startsWith() mislabeled it usecaseDiagram).
    expect(detectDiagramType('usecase-betamax\n  actor User')).toBe('unknown');
  });

  it('renders the usecase-beta fixture to a non-empty sanitized svg through renderDiagram', async () => {
    initMermaid('light');
    const id = 'usecase_adoption_render';
    const { svg, error } = await renderDiagram(USECASE_FIXTURE, id);
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      // Non-empty sanitized SVG with at least one shape/text element (D1 floor).
      expect(svg).not.toBe('');
      expect(svg).toMatch(/<(rect|circle|ellipse|polygon|path|text)[\s>]/);
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

describe('renderDiagram edge label color preservation with linkStyle', { timeout: 30000 }, () => {
  const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

  it('preserves explicit linkStyle color while still contrasting unstyled labels against edgeLabelBackground', async () => {
    const content = `---
config:
  theme: base
  themeVariables:
    edgeLabelBackground: "#111111"
---
flowchart TB
  A[Start] ---|Styled| B[Mid]
  B ---|Unstyled| C[End]
linkStyle 0 stroke:#996500,color:#c99732,stroke-width:1.8px;`;
    const id = 'edge_label_color_preserve';
    const { svg, error } = await renderDiagram(content, id);
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      const doc = new DOMParser().parseFromString(svg, 'text/html');
      const labels = Array.from(doc.querySelectorAll('.edgeLabel'));
      const styledLabel = labels.find(l => l.textContent?.includes('Styled'));
      const unstyledLabel = labels.find(l => l.textContent?.includes('Unstyled'));
      expect(styledLabel).toBeDefined();
      expect(unstyledLabel).toBeDefined();
      // v13 SVG labels carry the color on <text fill>; an explicit linkStyle
      // literal fill is preserved while the unstyled --_fel label is contrasted.
      const styledText = styledLabel!.querySelector('text');
      expect(styledText?.getAttribute('fill')).toBe('#c99732');
      const unstyledText = unstyledLabel!.querySelector('text');
      expect(unstyledText?.getAttribute('fill')).toBe('#ffffff');
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

describe('renderDiagram v13 step badges and gradient stops (52-01)', { timeout: 30000 }, () => {
  const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

  beforeEach(() => {
    initMermaid('light', 'base', null);
  });

  it('appends edge-step-badges directly under the svg root with one badge per v13 edge', async () => {
    const content = `---
config:
  stepNumbers: true
---
flowchart LR
  A --> B
  B --> C
  C --> D`;
    const id = 'step_badges_v13';
    const { svg, error } = await renderDiagram(content, id);
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const svgRoot = doc.querySelector('svg');
      expect(svgRoot).not.toBeNull();
      const layer = svgRoot!.querySelector('g.edge-step-badges');
      expect(layer).not.toBeNull();
      expect(layer!.parentElement).toBe(svgRoot);
      const badges = Array.from(layer!.querySelectorAll('g.edge-step-badge'));
      expect(badges.length).toBe(3);
      expect(badges.map(b => b.getAttribute('data-step'))).toEqual(['1', '2', '3']);
      // One badge per primary v13 edge, never for the inline marker arrowheads.
      expect(doc.querySelectorAll('.edgePaths g.flowchart-link').length).toBe(3);
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('places the 22% label-avoidance fraction on the labelled edge only (mixed labels)', async () => {
    const content = `---
config:
  stepNumbers: true
---
flowchart LR
  A --> B
  B -->|mid| C
  C --> D`;
    const id = 'step_badges_mixed_v13';
    const { svg, error } = await renderDiagram(content, id);
    const samplePoint = (d: string, fraction: number): { x: number; y: number } => {
      const nums = Array.from(d.matchAll(/-?\d+(?:\.\d+)?/g), m => Number(m[0]));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push({ x: nums[i], y: nums[i + 1] });
      }
      if (pts.length === 1) return pts[0];
      const targetIdx = Math.min(
        pts.length - 2,
        Math.max(0, Math.floor((pts.length - 1) * fraction))
      );
      const localT = (pts.length - 1) * fraction - targetIdx;
      const a = pts[targetIdx];
      const b = pts[targetIdx + 1];
      return { x: a.x + (b.x - a.x) * localT, y: a.y + (b.y - a.y) * localT };
    };
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const groups = Array.from(doc.querySelectorAll('.edgePaths g.flowchart-link'));
      expect(groups.map(g => g.getAttribute('data-id'))).toEqual(['L_A_B_0', 'L_B_C_0', 'L_C_D_0']);
      const badges = Array.from(doc.querySelectorAll('g.edge-step-badge'));
      expect(badges.map(b => b.getAttribute('data-step'))).toEqual(['1', '2', '3']);
      // Only the middle edge (L_B_C_0) carries a label -> only it moves to 22%.
      const fractions = [0.5, 0.22, 0.5];
      groups.forEach((group, idx) => {
        const path = group.querySelector('path:not(.marker)');
        const expected = samplePoint(path?.getAttribute('d') ?? '', fractions[idx]);
        expect(badges[idx].getAttribute('transform')).toBe(
          `translate(${expected.x.toFixed(1)},${expected.y.toFixed(1)})`
        );
      });
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('emits plain stop elements inside gradient definitions', async () => {
    const content = `---
config:
  theme: default
  themeVariables:
    useGradient: true
---
flowchart TD
  A[Start] --> B{Check}
  B --> C[End]`;
    const id = 'gradient_stops_plain';
    const { svg, error } = await renderDiagram(content, id);
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      expect(svg).not.toContain('svg:stop');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.querySelectorAll('linearGradient stop').length).toBeGreaterThan(0);
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

describe(
  'theme CSS and legacy look normalization at the render boundary (51-01)',
  { timeout: 30000 },
  () => {
    const warningCodes = (warnings: unknown): string[] =>
      (Array.isArray(warnings) ? warnings : []).map(warning =>
        String((warning as { code?: string })?.code ?? warning)
      );

    async function renderCapturingWarnings(content: string, id: string, themeId?: string) {
      type RawRender = (
        id: string,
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

    it('emits no LOOK_REMOVED or CONFIG_REMOVED_KEY warning for legacy look, themeCSS and handDrawn content', async () => {
      initMermaid('light');

      const legacyLook = `---
config:
  look: classic
---
flowchart TD
  A --> B`;
      const lookResult = await renderCapturingWarnings(legacyLook, 'legacy_look_warn');
      expect(lookResult.error).toBeNull();
      expect(warningCodes(lookResult.warnings)).not.toContain('LOOK_REMOVED');
      expect(warningCodes(lookResult.warnings)).not.toContain('CONFIG_REMOVED_KEY');

      const legacyCss = `---
config:
  themeCSS: '.node rect { fill: rgb(255, 0, 0); }'
---
flowchart TD
  A --> B`;
      const cssResult = await renderCapturingWarnings(legacyCss, 'legacy_css_warn');
      expect(cssResult.error).toBeNull();
      expect(warningCodes(cssResult.warnings)).not.toContain('LOOK_REMOVED');
      expect(warningCodes(cssResult.warnings)).not.toContain('CONFIG_REMOVED_KEY');
      expect(cssResult.svg).toContain('data-theme-css');

      const handDrawn = `---
config:
  handDrawn: true
  handDrawnSeed: 7
---
flowchart TD
  A --> B`;
      const handResult = await renderCapturingWarnings(handDrawn, 'hand_drawn_warn');
      expect(handResult.error).toBeNull();
      expect(warningCodes(handResult.warnings)).not.toContain('LOOK_REMOVED');
      expect(warningCodes(handResult.warnings)).not.toContain('CONFIG_REMOVED_KEY');
    });

    it('lets legacy look classic override a native active theme and keeps native baseTheme for non-legacy content', async () => {
      const initSpy = vi.spyOn(mermaid, 'initialize');
      try {
        initMermaid('light');
        const legacyLight = await renderDiagram(
          `---\nconfig:\n  look: classic\n---\nflowchart TD\n  A --> B`,
          'legacy_look_native_light',
          'mermaid-default'
        );
        expect(legacyLight.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('classic');

        const legacyNeoLight = await renderDiagram(
          `---\nconfig:\n  look: neo\n---\nflowchart TD\n  A --> B`,
          'legacy_look_native_neo_light',
          'mermaid-default'
        );
        expect(legacyNeoLight.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('neo');

        const controlLight = await renderDiagram(
          'flowchart TD\n  A --> B',
          'native_control_light',
          'mermaid-default'
        );
        expect(controlLight.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('default');

        initMermaid('dark');
        const legacyDark = await renderDiagram(
          `---\nconfig:\n  look: classic\n---\nflowchart TD\n  A --> B`,
          'legacy_look_native_dark',
          'mermaid-dark'
        );
        expect(legacyDark.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('classic-dark');

        const controlDark = await renderDiagram(
          'flowchart TD\n  A --> B',
          'native_control_dark',
          'mermaid-dark'
        );
        expect(controlDark.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('dark');
      } finally {
        initSpy.mockRestore();
        setDiagramTheme(null);
        initMermaid('light');
      }
    });

    it('WR-01: keeps explicit non-default active themes and uses the active theme polarity for legacy look', async () => {
      const initSpy = vi.spyOn(mermaid, 'initialize');
      const legacyLookContent = `---\nconfig:\n  look: classic\n---\nflowchart TD\n  A --> B`;
      try {
        initMermaid('light', 'base', null);

        initSpy.mockClear();
        const forest = await renderDiagram(
          legacyLookContent,
          'legacy_look_forest_theme',
          'mermaid-forest'
        );
        expect(forest.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('forest');

        initMermaid('light', 'base', null);
        initSpy.mockClear();
        const custom = await renderDiagram(
          legacyLookContent,
          'legacy_look_custom_theme',
          'dark-tech'
        );
        expect(custom.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('base');
        expect(initSpy.mock.calls.at(-1)?.[0]?.themeVariables).toBeDefined();

        // Dark active theme on a light UI keeps dark polarity for the look pair.
        initMermaid('light', 'base', null);
        initSpy.mockClear();
        const darkOnLightUi = await renderDiagram(
          legacyLookContent,
          'legacy_look_dark_on_light_ui',
          'mermaid-dark'
        );
        expect(darkOnLightUi.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('classic-dark');

        // Content @theme directive outranks the app/diagram theme selection.
        initMermaid('light', 'base', null);
        initSpy.mockClear();
        const contentTheme = await renderDiagram(
          `%% @theme mermaid-forest\n${legacyLookContent}`,
          'legacy_look_content_theme'
        );
        expect(contentTheme.error).toBeNull();
        expect(initSpy.mock.calls.at(-1)?.[0]?.theme).toBe('forest');
      } finally {
        initSpy.mockRestore();
        setDiagramTheme(null);
        initMermaid('light');
      }
    });

    it('draws sketch paths for handDrawn content with a deterministic seed', async () => {
      const handContent = (seed: number) => `---
config:
  handDrawn: true
  handDrawnSeed: ${seed}
---
flowchart TD
  A --> B`;

      const first = await renderDiagram(handContent(7), 'hand_drawn_seed_a');
      const second = await renderDiagram(handContent(7), 'hand_drawn_seed_a');
      const other = await renderDiagram(handContent(8), 'hand_drawn_seed_a');
      expect(first.error).toBeNull();
      expect(second.error).toBeNull();
      expect(other.error).toBeNull();

      const pathCount = (svg: string) =>
        new DOMParser().parseFromString(svg, 'text/html').querySelectorAll('path').length;
      expect(pathCount(first.svg)).toBeGreaterThan(2);

      // Same seed reproduces the same sketch geometry for the same render id.
      expect(first.svg).toBe(second.svg);

      const pathDs = (svg: string) =>
        Array.from(new DOMParser().parseFromString(svg, 'text/html').querySelectorAll('path')).map(
          path => path.getAttribute('d') ?? ''
        );
      expect(pathDs(other.svg)).not.toEqual(pathDs(first.svg));
    });

    it('renders sketch paths for legacy look handDrawn with no LOOK_REMOVED warning', async () => {
      initMermaid('light');
      const content = `---
config:
  look: handDrawn
---
flowchart TD
  A --> B`;
      const result = await renderCapturingWarnings(content, 'legacy_look_hand_drawn');
      expect(result.error).toBeNull();
      expect(warningCodes(result.warnings)).not.toContain('LOOK_REMOVED');
      const pathCount = new DOMParser()
        .parseFromString(result.svg, 'text/html')
        .querySelectorAll('path').length;
      expect(pathCount).toBeGreaterThan(2);
    });

    it('keeps the absolute error line after stripping a legacy frontmatter key', async () => {
      const withLook = `---
config:
  look: classic
---
flowchart TD
  A --> B
  B ---> ]Broken`;
      const control = withLook.replace('  look: classic', '  curve: basis');
      const withLookResult = await renderDiagram(withLook, 'line_offset_look');
      const controlResult = await renderDiagram(control, 'line_offset_control');

      expect(withLookResult.error).not.toBeNull();
      expect(controlResult.error).not.toBeNull();
      expect(withLookResult.error).toContain('line 7 (absolute)');
      expect(controlResult.error).toContain('line 7 (absolute)');
    });
  }
);

describe('swimlane native layout preservation (41-01 DIAG-03)', { timeout: 30000 }, () => {
  const GETBBOX_JSDOM_LIMITATION = /\bgetBBox\b[^\n]*\bnot a function\b/;

  it('pins swimlane.layout to swimlane alongside global layout:dagre and renders swimlane-beta cleanly', async () => {
    const initSpy = vi.spyOn(mermaid, 'initialize');
    try {
      initMermaid('dark');
      initMermaid('light');
      const cfg = initSpy.mock.calls.at(-1)?.[0];
      expect(cfg?.layout).toBe('dagre');
      expect(cfg?.swimlane?.layout).toBe('swimlane');
    } finally {
      initSpy.mockRestore();
    }

    const content = `swimlane-beta
  subgraph Intake
    A[Receive ticket]
  end
  subgraph Triage
    B[Assign owner]
  end
  A --> B`;
    const id = 'swimlane_native_layout_probe';
    const { svg, error } = await renderDiagram(content, id);
    try {
      if (error && !GETBBOX_JSDOM_LIMITATION.test(error)) {
        throw new Error(`Unexpected render error: ${error}`);
      }
      expect(svg).not.toBe('');
      expect(svg).toMatch(/swimlane/);
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

describe('v13 theme-driven fonts and explicit font selection (51-04)', { timeout: 30000 }, () => {
  const rootStyle = (svg: string): string => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    return doc.querySelector('svg')?.getAttribute('style') ?? '';
  };

  beforeEach(() => {
    initMermaid('light', 'base', null);
  });

  it('resolves classic theme fonts and 16px size from the v13 theme spec', async () => {
    const content = `---
config:
  theme: 'classic'
---
flowchart TD
  A[Start] --> B[End]`;
    const { svg, error } = await renderDiagram(content, 'font_theme_classic');
    expect(error).toBeNull();
    const style = rootStyle(svg);
    expect(style).toContain('--_ff:var(--mermaid-fontFamily,Arimo');
    expect(style).toContain('--_fs:var(--mermaid-fontSize,16px)');
  });

  it('resolves the redux-color Recursive stack and 14px size', async () => {
    const content = `---
config:
  theme: 'redux-color'
---
flowchart TD
  A[Start] --> B[End]`;
    const { svg, error } = await renderDiagram(content, 'font_theme_redux_color');
    expect(error).toBeNull();
    const style = rootStyle(svg);
    expect(style).toContain('--_ff:var(--mermaid-fontFamily,"Recursive Variable", Recursive');
    expect(style).toContain('--_fs:var(--mermaid-fontSize,14px)');
  });

  it('resolves the default Arimo stack and 14px size', async () => {
    const content = `---
config:
  theme: 'default'
---
flowchart TD
  A[Start] --> B[End]`;
    const { svg, error } = await renderDiagram(content, 'font_theme_default');
    expect(error).toBeNull();
    const style = rootStyle(svg);
    expect(style).toContain('--_ff:var(--mermaid-fontFamily,Arimo');
    expect(style).toContain('--_fs:var(--mermaid-fontSize,14px)');
  });

  it('keeps an explicit Inter themeVariables fontFamily through the custom font style', async () => {
    const content = `---
config:
  theme: base
  themeVariables:
    fontFamily: 'Inter, system-ui, sans-serif'
---
flowchart TD
  A[Start] --> B[End]`;
    const { svg, error } = await renderDiagram(content, 'font_theme_explicit_inter');
    expect(error).toBeNull();
    expect(svg).toContain('data-custom-font');
    expect(svg).toMatch(/font-family:\s*Inter, system-ui, sans-serif/);
  });
});

describe('v13 hand-drawn seed and gradient observables (51-05)', { timeout: 30000 }, () => {
  const pathDs = (svg: string) =>
    Array.from(new DOMParser().parseFromString(svg, 'text/html').querySelectorAll('path')).map(
      path => path.getAttribute('d') ?? ''
    );

  beforeEach(() => {
    initMermaid('light', 'base', null);
  });

  it('exposes handDrawnSeed only while hand-drawn is active and keeps seed output deterministic', async () => {
    const initSpy = vi.spyOn(mermaid, 'initialize');
    const configOf = () => (initSpy.mock.calls.at(-1)?.[0] ?? {}) as Record<string, unknown>;
    try {
      const handContent = (seed: number) => `---
config:
  handDrawn: true
  handDrawnSeed: ${seed}
---
flowchart TD
  A --> B`;

      const first = await renderDiagram(handContent(7), 'seed_obs_a');
      expect(first.error).toBeNull();
      expect(configOf().handDrawn).toBe(true);
      expect(configOf().handDrawnSeed).toBe(7);

      const second = await renderDiagram(handContent(7), 'seed_obs_a');
      expect(second.error).toBeNull();
      // Same seed and id reproduce an identical normalized SVG.
      expect(second.svg).toBe(first.svg);

      const other = await renderDiagram(handContent(8), 'seed_obs_a');
      expect(other.error).toBeNull();
      expect(configOf().handDrawnSeed).toBe(8);
      expect(pathDs(other.svg)).not.toEqual(pathDs(first.svg));

      const handNoSeed = await renderDiagram(
        `---\nconfig:\n  handDrawn: true\n---\nflowchart TD\n  A --> B`,
        'seed_obs_no_seed'
      );
      expect(handNoSeed.error).toBeNull();
      expect(configOf().handDrawn).toBe(true);
      expect('handDrawnSeed' in configOf()).toBe(false);

      const plain = await renderDiagram('flowchart TD\n  A --> B', 'seed_obs_plain');
      expect(plain.error).toBeNull();
      expect('handDrawn' in configOf()).toBe(false);
      expect('handDrawnSeed' in configOf()).toBe(false);
    } finally {
      initSpy.mockRestore();
    }
  });

  it('WR-08: omits handDrawnSeed from the initialize config while hand-drawn is inactive', async () => {
    const initSpy = vi.spyOn(mermaid, 'initialize');
    const configOf = () => (initSpy.mock.calls.at(-1)?.[0] ?? {}) as Record<string, unknown>;
    try {
      initMermaid('light', 'base', null);
      initSpy.mockClear();
      const plainSeed = await renderDiagram(
        `---\nconfig:\n  handDrawnSeed: 7\n---\nflowchart TD\n  A --> B`,
        'seed_without_handdrawn',
        'mermaid-forest'
      );
      expect(plainSeed.error).toBeNull();
      expect(initSpy).toHaveBeenCalled();
      expect(configOf().theme).toBe('forest');
      expect('handDrawn' in configOf()).toBe(false);
      expect('handDrawnSeed' in configOf()).toBe(false);

      initMermaid('light', 'base', null);
      initSpy.mockClear();
      const wardleySeed = await renderDiagram(
        `---\nconfig:\n  handDrawn: true\n  handDrawnSeed: 9\n---\nwardley-beta\n  component A [0.5, 0.5]`,
        'seed_wardley',
        'mermaid-neutral'
      );
      expect(wardleySeed.error).toBeNull();
      expect(initSpy).toHaveBeenCalled();
      expect(configOf().theme).toBe('neutral');
      expect('handDrawn' in configOf()).toBe(false);
      expect('handDrawnSeed' in configOf()).toBe(false);
    } finally {
      initSpy.mockRestore();
    }
  });

  it('honors useGradient true/false on default and classic renders', async () => {
    const gradientContent = (theme: 'default' | 'classic', useGradient: boolean) => `---
config:
  theme: ${theme}
  themeVariables:
    useGradient: ${useGradient}
---
flowchart TD
  A[Start] --> B{Check}
  B --> C[End]`;

    for (const theme of ['default', 'classic'] as const) {
      const on = await renderDiagram(gradientContent(theme, true), `gradient_${theme}_on`);
      expect(on.error, `${theme} useGradient=true render`).toBeNull();
      const onDoc = new DOMParser().parseFromString(on.svg, 'image/svg+xml');
      expect(
        onDoc.querySelectorAll('linearGradient').length,
        `${theme}: useGradient=true must emit a gradient definition`
      ).toBeGreaterThan(0);
      expect(
        (on.svg.match(/url\(#/g) ?? []).length,
        `${theme}: useGradient=true must reference the gradient`
      ).toBeGreaterThan(0);

      const off = await renderDiagram(gradientContent(theme, false), `gradient_${theme}_off`);
      expect(off.error, `${theme} useGradient=false render`).toBeNull();
      const offDoc = new DOMParser().parseFromString(off.svg, 'image/svg+xml');
      expect(
        offDoc.querySelectorAll('linearGradient').length,
        `${theme}: useGradient=false must not emit a gradient definition`
      ).toBe(0);
      expect(
        (off.svg.match(/url\(#/g) ?? []).length,
        `${theme}: useGradient=false must not reference a gradient`
      ).toBe(0);
    }
  });
});

describe('mermaid initialize security config (52-03 SAN-02)', { timeout: 30000 }, () => {
  it('passes securityLevel strict, imageLabels false and linkSchemes to initialize, never loose', async () => {
    const initSpy = vi.spyOn(mermaid, 'initialize');
    try {
      initMermaid('light');
      initSpy.mockClear();
      // A native dark theme changes the init signature, so renderDiagram calls
      // doInit -> mermaid.initialize again inside the spy window.
      const { error } = await renderDiagram(
        'flowchart TD\n  A --> B',
        'security_config_render',
        'mermaid-dark'
      );
      expect(error).toBeNull();
      expect(initSpy).toHaveBeenCalled();
      for (const call of initSpy.mock.calls) {
        const config = call[0] as unknown as Record<string, unknown>;
        expect(config.securityLevel).toBe('strict');
        expect(config.securityLevel).not.toBe('loose');
        expect(config.imageLabels).toBe(false);
        expect(config.linkSchemes).toEqual(['http', 'https', 'mailto']);
      }
    } finally {
      initSpy.mockRestore();
      setDiagramTheme(null);
      initMermaid('light');
    }
  });
});

describe('v13 label behavior under strict + imageLabels false (52-03)', { timeout: 30000 }, () => {
  const PNG_DATA_URI =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  beforeEach(() => {
    initMermaid('light', 'base', null);
  });

  const warningCodes = (warnings: unknown): string[] =>
    (Array.isArray(warnings) ? warnings : []).map(warning =>
      String((warning as { code?: string })?.code ?? warning)
    );

  async function renderCapturingWarnings(content: string, id: string) {
    type RawRender = (
      id: string,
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
      const out = await renderDiagram(content, id);
      return { ...out, warnings };
    } finally {
      spy.mockRestore();
    }
  }

  it('renders HTML tag labels as escaped text tspans with an HTML_NOT_RENDERED warning', async () => {
    const id = 'html_tag_label_v13';
    const { svg, error, warnings } = await renderCapturingWarnings(
      `flowchart TD\n  A["<span style='color:red'>hi</span>"] --> B`,
      id
    );
    try {
      expect(error).toBeNull();
      expect(warningCodes(warnings)).toContain('HTML_NOT_RENDERED');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const label = doc.querySelector('g.node[data-id="A"] text');
      expect(label).not.toBeNull();
      expect(label!.querySelectorAll('tspan').length).toBe(2);
      expect(label!.textContent).toContain('<span');
      expect(label!.textContent).toContain('hi');
      // Escaped text only: never a real HTML element.
      expect(label!.querySelector('span')).toBeNull();
      expect(svg).not.toContain('<span');
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('splits a br tag label into two tspans', async () => {
    const id = 'br_label_v13';
    const { svg, error, warnings } = await renderCapturingWarnings(
      'flowchart TD\n  A["Line1<br/>Line2"] --> B',
      id
    );
    try {
      expect(error).toBeNull();
      expect(warningCodes(warnings)).not.toContain('HTML_NOT_RENDERED');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const tspans = Array.from(doc.querySelectorAll('g.node[data-id="A"] text tspan'));
      expect(tspans.length).toBe(2);
      expect(tspans.map(t => t.textContent)).toEqual(['Line1', 'Line2']);
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('does not load a markdown image label as an image element', async () => {
    const id = 'md_image_label_v13';
    const { svg, error } = await renderCapturingWarnings(
      'flowchart TD\n  A["![alt](https://example.com/pic.png)"] --> B',
      id
    );
    try {
      expect(error).toBeNull();
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.querySelectorAll('image').length).toBe(0);
      expect(doc.querySelectorAll('img').length).toBe(0);
      const label = doc.querySelector('g.node[data-id="A"] text');
      expect(label?.textContent).toContain('![alt]');
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });

  it('still emits an image element for an img shape node under imageLabels false', async () => {
    const id = 'img_shape_label_v13';
    const { svg, error } = await renderCapturingWarnings(
      `flowchart TD\n  A@{ img: "${PNG_DATA_URI}" } --> B`,
      id
    );
    try {
      expect(error).toBeNull();
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const image = doc.querySelector('g.node[data-id="A"] image');
      expect(image).not.toBeNull();
      expect(image?.getAttribute('href')).toContain('data:image/png;base64');
    } finally {
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
  });
});

describe('renderDiagramAscii and supportsAsciiFormat (53-02 FEAT-01)', { timeout: 30000 }, () => {
  const ASCII_CHARSET_FIXTURE = `---
config:
  ascii:
    charset: ascii
---
flowchart TD
  A[Alpha] --> B[Beta]`;

  const GRID_JSON_FIXTURE = `---
config:
  layout: grid
---
json
{
  "name": "api",
  "nested": {
    "port": 8080
  }
}`;

  it('rejects invalid content before rendering', async () => {
    const result = await renderDiagramAscii(
      'flowchart TD\n  A --> B\n  C --> D<script>alert("xss")</script>'
    );
    expect(result.text).toBe('');
    expect(result.warnings).toEqual([]);
    expect(result.error).not.toBeNull();
    expect(result.error).toContain('malicious');
  });

  it('renders a flowchart with its node labels in text', async () => {
    const result = await renderDiagramAscii('flowchart TD\n  A[Alpha] --> B{Beta}');
    expect(result.error).toBeNull();
    expect(Array.isArray(result.warnings)).toBe(true);
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.text).toContain('Alpha');
    expect(result.text).toContain('Beta');
  });

  it('renders json and yaml content as non-empty text', async () => {
    const json = await renderDiagramAscii('json\n{\n  "name": "api",\n  "port": 8080\n}');
    expect(json.error).toBeNull();
    expect(json.text).toContain('name');
    expect(json.text).toContain('api');

    const yaml = await renderDiagramAscii('yaml\nservice: api\nport: 8080');
    expect(yaml.error).toBeNull();
    expect(yaml.text).toContain('service');
    expect(yaml.text).toContain('api');
  });

  it('honors authored frontmatter ascii.charset ascii and emits only ASCII glyphs', async () => {
    const result = await renderDiagramAscii(ASCII_CHARSET_FIXTURE);
    expect(result.error).toBeNull();
    expect(result.text).toContain('Alpha');
    expect(result.text).toContain('+');
    expect(result.text).toContain('-');
    expect(Array.from(result.text).every(ch => ch.charCodeAt(0) < 0x80)).toBe(true);
  });

  it('returns text plus an ASCII_DROPPED warning for a JSON grid layout', async () => {
    const result = await renderDiagramAscii(GRID_JSON_FIXTURE);
    expect(result.error).toBeNull();
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.text).toContain('api');
    expect(result.warnings.some(w => w.code === 'ASCII_DROPPED')).toBe(true);
    expect(
      result.warnings.every(w => typeof w.code === 'string' && typeof w.message === 'string')
    ).toBe(true);
  });

  it('returns a non-null error for unknown content', async () => {
    const result = await renderDiagramAscii('not a diagram at all');
    expect(result.text).toBe('');
    expect(result.error).not.toBeNull();
  });

  it('reports ascii support for every non-unknown DiagramType and false for unknown', async () => {
    // Registration of the optional plugins must have happened before the
    // synchronous matrix runs (as it does after the first render in the app).
    await renderDiagramAscii('flowchart TD\n  A --> B');
    const allTypes: DiagramType[] = [
      'flowchart',
      'sequence',
      'classDiagram',
      'stateDiagram',
      'erDiagram',
      'gantt',
      'pie',
      'mindmap',
      'gitGraph',
      'journey',
      'quadrantChart',
      'requirementDiagram',
      'timeline',
      'sankey',
      'xyChart',
      'packetDiagram',
      'kanban',
      'architectureDiagram',
      'usecaseDiagram',
      'zenuml',
      'blockDiagram',
      'c4',
      'ishikawa',
      'radar',
      'treemap',
      'eventmodeling',
      'venn',
      'treeView',
      'wardley',
      'cynefin',
      'railroad',
      'swimlane',
      'agentflow',
      'json',
      'yaml',
    ];
    expect(allTypes).toHaveLength(35);
    for (const type of allTypes) {
      expect(supportsAsciiFormat(type), `expected ascii support for ${type}`).toBe(true);
    }
    expect(supportsAsciiFormat('unknown')).toBe(false);
    for (const legacy of [
      'json',
      'yaml',
      'erDiagram',
      'requirementDiagram',
      'xyChart',
      'packetDiagram',
      'architectureDiagram',
      'usecaseDiagram',
      'blockDiagram',
    ] as DiagramType[]) {
      expect(supportsAsciiFormat(legacy), `expected ascii support for ${legacy}`).toBe(true);
    }
  });
});

describe('data-ast emission from doInit (53-02 FEAT-02)', { timeout: 30000 }, () => {
  it('emits decoded data-ast ids on flowchart nodes and edges after sanitization', async () => {
    initMermaid('light', 'base', null);
    const { svg, error } = await renderDiagram(
      'flowchart TD\n  A[Alpha] --> B{Beta}',
      'data_ast_flowchart'
    );
    expect(error).toBeNull();
    expect(svg).toContain('data-ast=');
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const astValues = Array.from(doc.querySelectorAll('[data-ast]')).map(el =>
      el.getAttribute('data-ast')
    );
    expect(astValues.length).toBeGreaterThan(0);
    expect(astValues).toContain('n:A');
    expect(astValues).toContain('e:A>B');
  });
});

describe('embedded diagrams (53-05 FEAT-04)', { timeout: 30000 }, () => {
  const EMBEDDED_SEQUENCE_HOST = `flowchart TD
  req[User Request] --> seq
  mermaid seq["Request Flow"] {
    sequenceDiagram
      participant U as User
      participant A as API
      U->>A: GET /orders
      A-->>U: 200 OK
  }
  seq --> done[Response Sent]`;

  const EMBEDDED_PIE_STATE_HOST = `stateDiagram-v2
  [*] --> Idle
  Idle --> chart
  mermaid chart["Traffic Share"] {
    pie title Traffic
      "Web" : 60
      "API" : 30
      "Cache" : 10
  }
  chart --> [*]`;

  const EMBEDDED_DEPTH_2 = `flowchart TD
  mermaid outer["Outer Layer"] {
    flowchart LR
      start[Start] --> inner
      mermaid inner["Inner Layer"] {
        flowchart TD
          X[Alpha] --> Y[Beta]
      }
  }`;

  const EMBEDDED_DEPTH_5 = `flowchart TD
  mermaid b1["Level 1"] {
    flowchart TD
    mermaid b2["Level 2"] {
      flowchart TD
      mermaid b3["Level 3"] {
        flowchart TD
        mermaid b4["Level 4"] {
          flowchart TD
          mermaid b5["Level 5"] {
            flowchart TD
              A --> B
          }
        }
      }
    }
  }`;

  const EMBEDDED_SECTION_CONFIG = `flowchart TD
  A --> seq
  mermaid seq["Request Flow"] {
    ---
    config:
      sequence:
        mirrorActors: false
    ---
    sequenceDiagram
      participant U as User
      participant A as API
      U->>A: GET /orders
      A-->>U: 200 OK
  }`;

  const EMBEDDED_NON_SECTION_CONFIG = `flowchart TD
  A --> seq
  mermaid seq["Request Flow"] {
    ---
    config:
      theme: dark
    ---
    sequenceDiagram
      U->>A: ping
  }`;

  const nestedSvgCount = (svg: string) => (svg.match(/<svg[\s>]/g) ?? []).length;

  beforeAll(() => {
    initMermaid('light', 'base', null);
  });

  it('renders a flowchart host with an embedded sequence and keeps nested svg plus data-ast after sanitization', async () => {
    const { svg, error } = await renderDiagram(EMBEDDED_SEQUENCE_HOST, 'embedded_flowchart');
    try {
      expect(error).toBeNull();
      expect(svg).not.toBe('');
      expect(nestedSvgCount(svg)).toBeGreaterThanOrEqual(2);
      expect(svg).toContain('data-ast="n:seq"');
    } finally {
      document.getElementById('embedded_flowchart')?.remove();
      document.getElementById('dembedded_flowchart')?.remove();
    }
  });

  it('includes the embedded diagram content in renderDiagramAscii output', async () => {
    const result = await renderDiagramAscii(EMBEDDED_SEQUENCE_HOST);
    expect(result.error).toBeNull();
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.text).toContain('User');
    expect(result.text).toContain('API');
  });

  it('renders a state host with an embedded pie block', async () => {
    const { svg, error } = await renderDiagram(EMBEDDED_PIE_STATE_HOST, 'embedded_state');
    try {
      expect(error).toBeNull();
      expect(svg).not.toBe('');
      expect(nestedSvgCount(svg)).toBeGreaterThanOrEqual(2);
      expect(svg).toMatch(/data-ast="n:chart(?:@\d+)?"/);
    } finally {
      document.getElementById('embedded_state')?.remove();
      document.getElementById('dembedded_state')?.remove();
    }
  });

  it('renders a depth-2 embedded host', async () => {
    const { svg, error } = await renderDiagram(EMBEDDED_DEPTH_2, 'embedded_depth_2');
    try {
      expect(error).toBeNull();
      expect(svg).not.toBe('');
      expect(nestedSvgCount(svg)).toBeGreaterThanOrEqual(3);
    } finally {
      document.getElementById('embedded_depth_2')?.remove();
      document.getElementById('dembedded_depth_2')?.remove();
    }
  });

  it('rejects a depth-5 nested fixture with nested more than 4 deep and a line suffix', async () => {
    const { svg, error } = await renderDiagram(EMBEDDED_DEPTH_5, 'embedded_depth_5');
    expect(svg).toBe('');
    expect(error).not.toBeNull();
    expect(error).toContain('nested more than 4 deep');
    expect(error).toMatch(/\(line \d+\)/);
    expect(error).not.toMatch(/column/i);
  });

  it('renders a block carrying its own section config', async () => {
    const { svg, error } = await renderDiagram(EMBEDDED_SECTION_CONFIG, 'embedded_section_config');
    try {
      expect(error).toBeNull();
      expect(svg).toContain('data-ast="n:seq"');
    } finally {
      document.getElementById('embedded_section_config')?.remove();
      document.getElementById('dembedded_section_config')?.remove();
    }
  });

  it('renders a block carrying a non-section key without failing', async () => {
    const { svg, error } = await renderDiagram(
      EMBEDDED_NON_SECTION_CONFIG,
      'embedded_non_section_config'
    );
    try {
      expect(error).toBeNull();
      expect(svg).toContain('data-ast="n:seq"');
    } finally {
      document.getElementById('embedded_non_section_config')?.remove();
      document.getElementById('dembedded_non_section_config')?.remove();
    }
  });
});

describe('user-guide label behavior documentation (52 WR-03)', () => {
  const doc = readFileSync(resolve(__dirname, '../../../../docs/user-guide/README.md'), 'utf8');

  it('describes browser html-label rendering and the image-label policy consistently', () => {
    expect(doc).toContain('the html-labels plugin renders label HTML');
    expect(doc).toContain('HTML_NOT_RENDERED');
    expect(doc).toContain('declined by the html-labels image policy');
    // The pre-fix contradiction claimed HTML tags are never rendered as HTML
    // while also saying the browser plugin sanitizes mounted label HTML.
    expect(doc).not.toContain('HTML or markdown image labels never load');
  });
});
