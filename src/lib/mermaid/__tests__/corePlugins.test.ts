/**
 * Contracts between renderDiagram and the plugin module (50-01).
 *
 * The html-labels plugin is not registered under jsdom, so `../plugins` is
 * mocked and mermaid.render is replaced by a string holding the placeholder
 * the plugin really emits: a `g.mermaid-html-label` with the label HTML as
 * escaped text in a <desc>. The browser proof is the Playwright spec
 * v20-mermaid13-plugins.spec.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mermaid from 'mermaid';
import type { RenderResult } from 'mermaid';
import { sanitizeMermaidSVG } from '@/utils/sanitization';
import { postProcessDiagramSvg } from '@/utils/svgPostProcessing';
import { parseDiagram } from '../codeUtils';
import { renderDiagram } from '../core';

const plugins = vi.hoisted(() => ({
  ensureMermaidPlugins: vi.fn(() => Promise.resolve()),
  mountRenderedHtmlLabels: vi.fn((_root: Element) => 0),
}));

vi.mock('../plugins', () => plugins);

const SVG_NS = 'http://www.w3.org/2000/svg';
const DIAGRAM = 'flowchart TD\n  A[Label]';

/** What mermaid.render returns for one HTML label, plus a hostile attribute. */
const ENGINE_SVG =
  `<svg xmlns="${SVG_NS}" id="d1" viewBox="0 0 100 40" onload="window.__pwned = 1">` +
  '<g class="mermaid-html-label"><rect width="80" height="20" fill="#333333"></rect>' +
  '<desc>&lt;b&gt;Label&lt;/b&gt;</desc></g></svg>';

/** Stands in for the plugin: swaps the placeholder for a foreignObject holding `html`. */
function swapPlaceholderFor(html: string) {
  return (root: Element): number => {
    const label = root.querySelector('g.mermaid-html-label');
    if (!label) return 0;
    const foreignObject = document.createElementNS(SVG_NS, 'foreignObject');
    foreignObject.setAttribute('width', '80');
    foreignObject.setAttribute('height', '20');
    const div = document.createElement('div');
    div.innerHTML = html;
    foreignObject.appendChild(div);
    label.replaceChildren(foreignObject);
    return 1;
  };
}

beforeEach(() => {
  plugins.ensureMermaidPlugins.mockReset().mockResolvedValue(undefined);
  plugins.mountRenderedHtmlLabels.mockReset().mockReturnValue(0);
  vi.spyOn(mermaid, 'render').mockResolvedValue({
    svg: ENGINE_SVG,
    diagramType: 'flowchart',
  } as unknown as RenderResult);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('renderDiagram: HTML labels are mounted, then sanitised', () => {
  it('sanitises again what the mount helper added', async () => {
    plugins.mountRenderedHtmlLabels.mockImplementation(
      swapPlaceholderFor(
        '<b>Label</b><img src="x" onerror="window.__pwned = 1"><script>window.__pwned = 1</script>'
      )
    );

    const { svg, error } = await renderDiagram(DIAGRAM, 'd1');

    expect(error).toBeNull();
    expect(plugins.mountRenderedHtmlLabels).toHaveBeenCalledTimes(1);
    expect(svg).toContain('<foreignObject');
    expect(svg).toContain('Label');
    expect(svg).not.toContain('onerror');
    expect(svg).not.toContain('script');
  });

  it('hands the helper an already sanitised svg, inside the live document', async () => {
    let seen = { connected: false, html: '' };
    plugins.mountRenderedHtmlLabels.mockImplementation(root => {
      seen = { connected: root.isConnected, html: root.innerHTML };
      return 0;
    });

    await renderDiagram(DIAGRAM, 'd1');

    expect(seen.connected).toBe(true);
    expect(seen.html).toContain('mermaid-html-label');
    expect(seen.html).not.toContain('onload');
  });

  it('gives the exports well-formed XML when a label holds a line break', async () => {
    plugins.mountRenderedHtmlLabels.mockImplementation(swapPlaceholderFor('one<br>two'));

    const { svg } = await renderDiagram(DIAGRAM, 'd1');

    const exported = postProcessDiagramSvg(svg, parseDiagram(DIAGRAM));
    const parsed = new DOMParser().parseFromString(exported, 'image/svg+xml');
    expect(parsed.querySelector('parsererror')).toBeNull();
    expect(parsed.querySelector('foreignObject')?.textContent).toBe('onetwo');
  });

  it('returns the sanitised original when no label was swapped', async () => {
    const { svg, error } = await renderDiagram(DIAGRAM, 'd1');

    expect(error).toBeNull();
    expect(plugins.mountRenderedHtmlLabels).toHaveBeenCalledTimes(1);
    expect(svg).toBe(sanitizeMermaidSVG(ENGINE_SVG));
  });

  it('renders without plugins and retries when registration rejects', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    plugins.ensureMermaidPlugins.mockRejectedValueOnce(new Error('offline'));

    const first = await renderDiagram(DIAGRAM, 'd1');

    expect(first.error).toBeNull();
    expect(first.svg).toContain('<svg');
    expect(plugins.ensureMermaidPlugins).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();

    const second = await renderDiagram(DIAGRAM, 'd2');

    expect(second.error).toBeNull();
    expect(plugins.ensureMermaidPlugins).toHaveBeenCalledTimes(2);
  });
});
