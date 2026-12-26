import { test, expect, type Page } from '@playwright/test';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

/**
 * Milestone v2.0 (PKG-02): browser proof of the five Mermaid 13 plugins.
 *
 * Unit tests cannot cover this: `plugin-html-labels` is not registered under
 * jsdom, and without a layout engine nothing shows whether a label is visible.
 * Every check reads the svg the preview really shows, inside the open shadow
 * root of `[data-shadow-host]`.
 *
 * A plain two-node flowchart draws exactly two <path> elements (the edge and
 * its arrow head), so "more than two" means a plugin drew something.
 */
const PLAIN_FLOWCHART_PATHS = 2;

/** Start of the fa6-solid `user` glyph. */
const FA_USER_PATH_START = 'M224 256a128 128';

test.describe('Milestone v2.0: Mermaid 13 plugins', () => {
  test.beforeEach(async ({ page }) => {
    const appLayout = new AppLayoutPage(page);
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const editor = page.locator('[data-testid="code-editor"] .cm-editor');
    if ((await appLayout.tabBar.tabs.count()) === 0) {
      await appLayout.newDiagram();
    }
    await editor.waitFor({ state: 'visible', timeout: 15000 });
  });

  /** Types `code` and waits until the preview shows the diagram holding `marker`. */
  async function renderInPreview(page: Page, code: string, marker: string): Promise<void> {
    await new AppLayoutPage(page).workspace.editor.setCode(code);
    await page.waitForFunction(
      expected => {
        const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
        return Boolean(svg?.outerHTML.includes(expected));
      },
      marker,
      { timeout: 25000 }
    );
  }

  function countPaths(page: Page): Promise<number> {
    return page.evaluate(
      () =>
        document
          .querySelector('[data-shadow-host]')
          ?.shadowRoot?.querySelector('svg')
          ?.querySelectorAll('path').length ?? 0
    );
  }

  test('html labels: node labels are visible, with inline bold and a line break', async ({
    page,
  }) => {
    await renderInPreview(
      page,
      'flowchart LR\n  A[HtmlAlpha] --> B["Beta <b>bold</b> word<br/>second line"]',
      'HtmlAlpha'
    );

    const labels = await page.evaluate(() => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      const bold = svg?.querySelector('foreignObject b') ?? null;
      return {
        placeholders: svg?.querySelectorAll('g.mermaid-html-label > desc').length ?? -1,
        foreignObjects: svg?.querySelectorAll('foreignObject').length ?? -1,
        widths: Array.from(svg?.querySelectorAll('.html-label') ?? []).map(
          el => el.getBoundingClientRect().width
        ),
        boldDisplay: bold ? getComputedStyle(bold).display : null,
        boldParentDisplay: bold?.parentElement
          ? getComputedStyle(bold.parentElement).display
          : null,
      };
    });

    expect(labels.placeholders).toBe(0);
    expect(labels.foreignObjects).toBe(2);
    expect(labels.widths).toHaveLength(2);
    for (const width of labels.widths) expect(width).toBeGreaterThan(0);
    expect(labels.boldDisplay).toBe('inline');
    expect(labels.boldParentDisplay).not.toBeNull();
    expect(labels.boldParentDisplay).not.toBe('flex');

    // The labels must survive the fullscreen surface: FullscreenPreview
    // re-injects the same sanitized svg outside the shadow root.
    await page.locator('[data-testid="fullscreen-button"]').click();
    const fullscreenSvg = page.locator('.mermaid-canvas-svg svg');
    await fullscreenSvg.first().waitFor({ state: 'visible', timeout: 20_000 });

    const fullscreen = await page.evaluate(() => {
      const svg = document.querySelector('.mermaid-canvas-svg svg');
      return {
        foreignObjects: svg?.querySelectorAll('foreignObject').length ?? -1,
        widths: Array.from(svg?.querySelectorAll('.html-label') ?? []).map(
          el => el.getBoundingClientRect().width
        ),
        text: (svg?.textContent ?? '').replace(/\s+/g, ' '),
      };
    });

    expect(fullscreen.foreignObjects).toBeGreaterThanOrEqual(2);
    expect(fullscreen.widths.length).toBeGreaterThanOrEqual(2);
    for (const width of fullscreen.widths) expect(width).toBeGreaterThan(0);
    expect(fullscreen.text).toContain('HtmlAlpha');
    expect(fullscreen.text).toContain('Beta');
    expect(fullscreen.text).toContain('bold');

    await page.locator('button[aria-label="Close"]').first().click();
    await fullscreenSvg.first().waitFor({ state: 'detached', timeout: 10_000 });
  });

  test('math: a formula is drawn instead of its source', async ({ page }) => {
    await renderInPreview(
      page,
      'flowchart LR\n  A["$$x^2 + y^2$$"] --> B[MathMarker]',
      'MathMarker'
    );

    const text = await page.evaluate(
      () =>
        document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')
          ?.textContent ?? ''
    );
    expect(text).toContain('MathMarker');
    expect(text).not.toContain('$$');
    expect(await countPaths(page)).toBeGreaterThan(PLAIN_FLOWCHART_PATHS);
  });

  test('icons: fa:user draws the Font Awesome glyph', async ({ page }) => {
    await renderInPreview(
      page,
      'flowchart LR\n  A@{ icon: "fa:user", form: "square", label: "IconMarker" } --> B[Plain]',
      'IconMarker'
    );

    const pathStarts = await page.evaluate(
      length =>
        Array.from(
          document
            .querySelector('[data-shadow-host]')
            ?.shadowRoot?.querySelector('svg')
            ?.querySelectorAll('path') ?? []
        ).map(path => (path.getAttribute('d') ?? '').slice(0, length)),
      FA_USER_PATH_START.length
    );
    expect(pathStarts).toContain(FA_USER_PATH_START);
  });

  test('hand drawn: look handDrawn draws the shapes as sketched paths', async ({ page }) => {
    await renderInPreview(
      page,
      '---\nconfig:\n  look: handDrawn\n---\nflowchart LR\n  A[SketchMarker] --> B[Plain]',
      'SketchMarker'
    );

    expect(await countPaths(page)).toBeGreaterThan(PLAIN_FLOWCHART_PATHS);
  });

  test('interactions: links and tooltips work, authored callbacks never run', async ({ page }) => {
    await page.evaluate(() => {
      const w = window as unknown as { __callbackRuns: number; authoredCallback: () => void };
      w.__callbackRuns = 0;
      w.authoredCallback = () => {
        w.__callbackRuns += 1;
      };
    });

    await renderInPreview(
      page,
      [
        'flowchart LR',
        '  A[LinkMarker] --> B[CallbackNode]',
        '  click A href "https://example.com" "TooltipMarker"',
        '  click B call authoredCallback()',
      ].join('\n'),
      'LinkMarker'
    );

    const result = await page.evaluate(() => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      const nodeB = svg?.querySelector('[data-id="B"]') ?? null;
      nodeB?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, composed: true })
      );
      return {
        links: Array.from(svg?.querySelectorAll('a') ?? []).map(
          a => a.getAttribute('href') ?? a.getAttribute('xlink:href')
        ),
        svgSource: svg?.outerHTML ?? '',
        clickedNodeB: nodeB !== null,
        callbackRuns: (window as unknown as { __callbackRuns: number }).__callbackRuns,
      };
    });

    expect(result.links).toHaveLength(1);
    expect(result.links[0]).toMatch(/^https:\/\/example\.com\/?$/);
    expect(result.svgSource).toContain('TooltipMarker');
    expect(result.clickedNodeB).toBe(true);
    expect(result.callbackRuns).toBe(0);
  });
});
