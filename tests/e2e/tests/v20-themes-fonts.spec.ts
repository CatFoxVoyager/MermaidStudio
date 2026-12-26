// v2.0 (Mermaid 13) — desktop browser contracts for the audited native themes,
// their root font stacks and sizes (phase 51 THM-04/THM-05), deterministic
// hand-drawn rendering (THM-02), label containment in every preview surface,
// the narrow-canvas read-only banner (phase 53 FEAT-03/04, FR + EN) and the
// fullscreen preview. Replaces the superseded v1.9 v12 parity spec.
//
// Facts are read from the live surface:
//   preview    — the open shadow root of `[data-shadow-host]`
//   visual     — `[data-testid="visual-editor-canvas"] .mermaid-canvas-svg svg`
//   fullscreen — `.mermaid-canvas-svg svg` inside the fullscreen overlay
// Mermaid 13 publishes the theme's font family/size as the root custom
// properties `--_ff` / `--_fs` on the rendered <svg>.
import { test, expect, type ConsoleMessage, type Page } from '@playwright/test';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

const LONG_LABEL_NODE_ID = 'A';
const LONG_LABEL_FLOWCHART =
  'flowchart TD\n  A[Alpha beta gamma delta epsilon zeta eta theta] --> B{Decision}\n  B --> C[Short]';

// Canonical frontmatter shape from core.test.ts (config.handDrawn +
// config.handDrawnSeed); the removed `look` key is deliberately absent.
const HAND_DRAWN_FLOWCHART = `---
config:
  handDrawn: true
  handDrawnSeed: 42
---
${LONG_LABEL_FLOWCHART}`;

interface ThemeRow {
  /** Native base theme id written to frontmatter by the Design Theme select. */
  id: string;
  family: 'Arimo' | 'Recursive';
  fontSize: '14px' | '16px';
}

// Phase 51 native audit table: Arimo for the non-redux families, Recursive for
// the redux ones; 16px only for the classic family.
const THEME_MATRIX: ThemeRow[] = [
  { id: 'classic', family: 'Arimo', fontSize: '16px' },
  { id: 'default', family: 'Arimo', fontSize: '14px' },
  { id: 'dark', family: 'Arimo', fontSize: '14px' },
  { id: 'redux-color', family: 'Recursive', fontSize: '14px' },
];

const JSON_DIAGRAM = 'json\n{\n  "id": "ord_1042",\n  "status": "shipped"\n}';
const EMBEDDED_DIAGRAM =
  'flowchart TD\n  A --> seq\n  mermaid seq["Request Flow"] {\n    sequenceDiagram\n      U->>A: ping\n  }';

const READ_ONLY_COPY = {
  en: {
    jsonYaml: 'Read-only — JSON/YAML diagrams cannot be edited visually',
    embedded: 'Read-only — diagrams with embedded blocks cannot be edited visually',
  },
  fr: {
    jsonYaml: 'Lecture seule — les diagrammes JSON/YAML ne peuvent pas être modifiés visuellement',
    embedded:
      'Lecture seule — les diagrammes avec blocs imbriqués ne peuvent pas être modifiés visuellement',
  },
} as const;

type Surface = 'preview' | 'visual' | 'fullscreen';

async function setCode(page: Page, code: string) {
  await page.locator('[data-testid="code-editor"]').evaluate((el, next) => {
    const view = (
      el.querySelector('.cm-editor') as
        | (HTMLElement & {
            cmView?: {
              state: { doc: { length: number } };
              dispatch: (spec: { changes: { from: number; to: number; insert: string } }) => void;
            };
          })
        | null
    )?.cmView;
    if (!view) throw new Error('CodeMirror view is not mounted');
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
  }, code);
}

async function getCode(page: Page): Promise<string> {
  return page
    .locator('[data-testid="code-editor"]')
    .evaluate(
      el =>
        (
          el.querySelector('.cm-editor') as
            (HTMLElement & { cmView?: { state: { doc: { toString(): string } } } }) | null
        )?.cmView?.state.doc.toString() ?? ''
    );
}

/** Wait until the preview shows an SVG rendered from the current code, then settle. */
async function waitRender(page: Page) {
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      if (!svg) return false;
      return (
        svg.querySelectorAll('g.node').length > 0 ||
        svg.querySelectorAll('g.flowchart-link').length > 0
      );
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(500);
}

async function waitForVisualCanvas(page: Page) {
  await page
    .locator('[data-testid="visual-editor-canvas"]')
    .waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(
    () => {
      const svg = document.querySelector(
        '[data-testid="visual-editor-canvas"] .mermaid-canvas-svg svg'
      );
      return Boolean(svg && svg.querySelectorAll('g.node').length > 0);
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(400);
}

async function waitForFullscreenSvg(page: Page) {
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('.mermaid-canvas-svg svg');
      return Boolean(svg && svg.querySelectorAll('g.node').length > 0);
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(300);
}

/** Resolve the rendered SVG for a surface without falling back to the outer document. */
async function readThemeFacts(page: Page, surface: Surface) {
  return page.evaluate(surfaceName => {
    const svg =
      surfaceName === 'preview'
        ? document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')
        : surfaceName === 'visual'
          ? document.querySelector('[data-testid="visual-editor-canvas"] .mermaid-canvas-svg svg')
          : document.querySelector('.mermaid-canvas-svg svg');
    if (!svg) return null;
    const style = getComputedStyle(svg);
    return {
      fontFamily: style.getPropertyValue('--_ff').trim(),
      fontSize: style.getPropertyValue('--_fs').trim(),
      error: document.querySelector('[data-testid="error-message"]')?.textContent ?? null,
    };
  }, surface);
}

/** Bounding boxes of the long-label node's shape and of its label element(s). */
async function readLongLabelRects(page: Page, surface: Surface) {
  return page.evaluate(
    ({ surfaceName, nodeId }) => {
      const svg =
        surfaceName === 'preview'
          ? document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')
          : surfaceName === 'visual'
            ? document.querySelector('[data-testid="visual-editor-canvas"] .mermaid-canvas-svg svg')
            : document.querySelector('.mermaid-canvas-svg svg');
      const node = svg?.querySelector(`g.node[data-id="${nodeId}"]`);
      const shape = node?.querySelector('rect, path, polygon, circle, ellipse');
      if (!svg || !node || !shape) return null;
      const box = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      };
      return {
        shape: box(shape),
        labels: Array.from(node.querySelectorAll('.nodeLabel')).map(box),
      };
    },
    { surfaceName: surface, nodeId: LONG_LABEL_NODE_ID }
  );
}

function expectThemeFacts(
  surface: Surface,
  facts: { fontFamily: string; fontSize: string; error: string | null } | null,
  theme: ThemeRow
) {
  const context = `${surface} surface, theme "${theme.id}"`;
  if (facts === null) throw new Error(`${context}: the rendered SVG was not found`);
  expect(facts.error, `${context}: an error card is shown`).toBeNull();
  if (theme.family === 'Arimo') {
    expect(facts.fontFamily, `${context}: --_ff`).toMatch(/^Arimo\b/);
    expect(facts.fontFamily, `${context}: --_ff must not be the Recursive stack`).not.toContain(
      'Recursive'
    );
  } else {
    expect(facts.fontFamily, `${context}: --_ff`).toMatch(/^"Recursive Variable", Recursive\b/);
  }
  expect(facts.fontSize, `${context}: --_fs`).toBe(theme.fontSize);
}

async function expectLongLabelInsideNode(page: Page, surface: Surface) {
  const rects = await readLongLabelRects(page, surface);
  if (rects === null) throw new Error(`${surface}: long-label node was not rendered`);
  expect(rects.labels.length, `${surface}: node label is missing`).toBeGreaterThan(0);
  for (const label of rects.labels) {
    expect(label.left, `${surface}: label escapes the node on the left`).toBeGreaterThanOrEqual(
      rects.shape.left - 1
    );
    expect(label.top, `${surface}: label escapes the node on top`).toBeGreaterThanOrEqual(
      rects.shape.top - 1
    );
    expect(label.right, `${surface}: label escapes the node on the right`).toBeLessThanOrEqual(
      rects.shape.right + 1
    );
    expect(label.bottom, `${surface}: label escapes the node at the bottom`).toBeLessThanOrEqual(
      rects.shape.bottom + 1
    );
  }
}

/** Drive the Design Theme select of the Advanced Styling pane, then close the pane. */
async function selectDesignTheme(page: Page, themeId: string) {
  await page
    .getByTitle(/advanced styling|style avancé/i)
    .first()
    .click();
  const select = page.getByLabel(/design theme|thème de design/i).first();
  await select.waitFor({ state: 'visible', timeout: 20_000 });
  await select.selectOption(themeId);
  await page.waitForTimeout(300);
  await page.locator('button[aria-label="Close"]').first().click();
  await select.waitFor({ state: 'detached', timeout: 10_000 });
}

async function openFullscreen(page: Page) {
  await page.locator('[data-testid="fullscreen-button"]').click();
  await page
    .locator('.mermaid-canvas-svg svg')
    .first()
    .waitFor({ state: 'visible', timeout: 20_000 });
  await waitForFullscreenSvg(page);
}

async function closeFullscreen(page: Page) {
  await page.locator('button[aria-label="Close"]').first().click();
  await page
    .locator('.mermaid-canvas-svg svg')
    .first()
    .waitFor({ state: 'detached', timeout: 10_000 });
}

async function surfacePathDs(page: Page, surface: 'preview' | 'visual' | 'fullscreen') {
  return page.evaluate(surfaceName => {
    const svg =
      surfaceName === 'preview'
        ? document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')
        : surfaceName === 'visual'
          ? document.querySelector('[data-testid="visual-editor-canvas"] .mermaid-canvas-svg svg')
          : document.querySelector('.mermaid-canvas-svg svg');
    return Array.from(svg?.querySelectorAll('path') ?? []).map(
      path => path.getAttribute('d') ?? ''
    );
  }, surface);
}

async function boot(page: Page) {
  const app = new AppLayoutPage(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  if ((await app.tabBar.tabs.count()) === 0) await app.newDiagram();
  await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
}

test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });

test.describe('Milestone v2.0: native theme fonts, sizes and label containment', () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test('each audited theme resolves its root font and size on preview, visual editor and fullscreen', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await setCode(page, LONG_LABEL_FLOWCHART);
    await waitRender(page);

    for (const theme of THEME_MATRIX) {
      await selectDesignTheme(page, theme.id);
      expect(
        await getCode(page),
        `${theme.id}: the Design Theme select must write frontmatter`
      ).toMatch(new RegExp(`theme:\\s*'?${theme.id}'?`));
      await waitRender(page);

      const preview = await readThemeFacts(page, 'preview');
      expectThemeFacts('preview', preview, theme);
      await expectLongLabelInsideNode(page, 'preview');

      await page.locator('[data-testid="workspace-view-visual"]').click();
      await waitForVisualCanvas(page);
      const visual = await readThemeFacts(page, 'visual');
      expectThemeFacts('visual', visual, theme);
      expect(visual?.fontFamily, `${theme.id}: visual editor --_ff must equal preview`).toBe(
        preview?.fontFamily
      );
      expect(visual?.fontSize, `${theme.id}: visual editor --_fs must equal preview`).toBe(
        preview?.fontSize
      );
      await expectLongLabelInsideNode(page, 'visual');

      await page.locator('[data-testid="workspace-view-split"]').click();
      await waitRender(page);
      await openFullscreen(page);
      const fullscreen = await readThemeFacts(page, 'fullscreen');
      expectThemeFacts('fullscreen', fullscreen, theme);
      expect(fullscreen?.fontFamily, `${theme.id}: fullscreen --_ff must equal preview`).toBe(
        preview?.fontFamily
      );
      expect(fullscreen?.fontSize, `${theme.id}: fullscreen --_fs must equal preview`).toBe(
        preview?.fontSize
      );
      await expectLongLabelInsideNode(page, 'fullscreen');
      await closeFullscreen(page);
    }
  });
});

test.describe('Milestone v2.0: hand-drawn rendering with a fixed seed', () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test('draws the same sketch geometry on every render in preview, visual editor and fullscreen, without removed-key warnings', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const consoleMessages: string[] = [];
    const collect = (message: ConsoleMessage) => consoleMessages.push(message.text());
    page.on('console', collect);

    try {
      await setCode(page, LONG_LABEL_FLOWCHART);
      await waitRender(page);
      const baseline = (await surfacePathDs(page, 'preview')).length;
      expect(baseline, 'plain flowchart baseline').toBeGreaterThanOrEqual(2);

      await setCode(page, HAND_DRAWN_FLOWCHART);
      await waitRender(page);
      const firstPreviewDs = await surfacePathDs(page, 'preview');
      expect(
        firstPreviewDs.length,
        'hand-drawn preview draws more paths than the plain diagram'
      ).toBeGreaterThan(baseline);
      await expect(page.locator('[data-testid="error-message"]')).toHaveCount(0);

      await page.locator('[data-testid="workspace-view-visual"]').click();
      await waitForVisualCanvas(page);
      const visualDs = await surfacePathDs(page, 'visual');
      expect(
        visualDs.length,
        'hand-drawn visual editor draws more paths than the plain diagram'
      ).toBeGreaterThan(baseline);
      const visualText = await page.locator('[data-testid="visual-editor-canvas"]').innerText();
      expect(visualText, 'visual editor shows a parse error').not.toContain('Parse Error');

      await page.locator('[data-testid="workspace-view-split"]').click();
      await waitRender(page);
      await openFullscreen(page);
      const fullscreenDs = await surfacePathDs(page, 'fullscreen');
      expect(
        fullscreenDs.length,
        'hand-drawn fullscreen draws more paths than the plain diagram'
      ).toBeGreaterThan(baseline);
      await closeFullscreen(page);

      // Re-render through a placeholder: the same seed must reproduce the
      // same ordered path geometry (render ids differ, sketch geometry not).
      await setCode(page, 'flowchart TD\n  A --> B');
      await waitRender(page);
      await setCode(page, HAND_DRAWN_FLOWCHART);
      await waitRender(page);
      const secondPreviewDs = await surfacePathDs(page, 'preview');
      expect(secondPreviewDs, 'same seed must reproduce the same ordered path geometry').toEqual(
        firstPreviewDs
      );

      const removedKeyWarnings = consoleMessages.filter(message =>
        /LOOK_REMOVED|CONFIG_REMOVED_KEY/.test(message)
      );
      expect(removedKeyWarnings, `removed-key warnings: ${removedKeyWarnings.join(' | ')}`).toEqual(
        []
      );
    } finally {
      page.off('console', collect);
    }
  });
});

test.describe('Milestone v2.0: read-only banner on a narrow canvas', () => {
  test.describe.configure({ timeout: 120_000 });
  test.use({ viewport: { width: 800, height: 700 }, locale: 'en-US' });

  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  /** Facts about the banner, its canvas and its natural single-line width. */
  async function readBannerFacts(page: Page) {
    return page.evaluate(() => {
      const banner = document.querySelector(
        '[data-testid="visual-editor-readonly"]'
      ) as HTMLElement | null;
      const canvas = document.querySelector(
        '[data-testid="visual-editor-canvas"]'
      ) as HTMLElement | null;
      if (!banner || !canvas) return null;
      const bannerBox = banner.getBoundingClientRect();
      const canvasBox = canvas.getBoundingClientRect();
      const previous = banner.style.whiteSpace;
      banner.style.whiteSpace = 'nowrap';
      const singleLine = banner.getBoundingClientRect();
      banner.style.whiteSpace = previous;
      return {
        text: (banner.textContent ?? '').trim(),
        reason: banner.getAttribute('data-readonly-reason'),
        whiteSpace: getComputedStyle(banner).whiteSpace,
        scrollWidth: banner.scrollWidth,
        clientWidth: banner.clientWidth,
        naturalWidth: singleLine.width,
        singleLineHeight: singleLine.height,
        banner: {
          left: bannerBox.left,
          top: bannerBox.top,
          right: bannerBox.right,
          bottom: bannerBox.bottom,
          height: bannerBox.height,
        },
        canvas: {
          left: canvasBox.left,
          top: canvasBox.top,
          right: canvasBox.right,
          bottom: canvasBox.bottom,
          width: canvasBox.width,
        },
        documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
  }

  /** Switch to split, author `content`, then open the visual editor and wait for the banner. */
  async function showReadOnlyBanner(page: Page, content: string) {
    await page.locator('[data-testid="workspace-view-split"]').click();
    await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
    await setCode(page, content);
    await page.waitForTimeout(500);
    await page.locator('[data-testid="workspace-view-visual"]').click();
    await page
      .locator('[data-testid="visual-editor-canvas"]')
      .waitFor({ state: 'visible', timeout: 20_000 });
    await page
      .locator('[data-testid="visual-editor-readonly"]')
      .waitFor({ state: 'visible', timeout: 20_000 });
  }

  async function expectReadOnlyBanner(page: Page, reason: string, copy: string) {
    const facts = await readBannerFacts(page);
    if (facts === null) throw new Error(`${reason}: banner or canvas is missing`);
    expect(facts.reason, `${reason}: data-readonly-reason`).toBe(reason);
    expect(facts.text, `${reason}: banner copy`).toBe(copy);
    expect(facts.whiteSpace, `${reason}: banner must wrap by default`).toBe('normal');
    expect(facts.scrollWidth, `${reason}: banner overflows horizontally`).toBeLessThanOrEqual(
      facts.clientWidth + 1
    );
    expect(
      facts.banner.left,
      `${reason}: banner escapes the canvas on the left`
    ).toBeGreaterThanOrEqual(facts.canvas.left - 1);
    expect(facts.banner.top, `${reason}: banner escapes the canvas on top`).toBeGreaterThanOrEqual(
      facts.canvas.top - 1
    );
    expect(
      facts.banner.right,
      `${reason}: banner escapes the canvas on the right`
    ).toBeLessThanOrEqual(facts.canvas.right + 1);
    expect(
      facts.banner.bottom,
      `${reason}: banner escapes the canvas at the bottom`
    ).toBeLessThanOrEqual(facts.canvas.bottom + 1);
    expect(
      facts.documentOverflow,
      `${reason}: document overflows horizontally`
    ).toBeLessThanOrEqual(1);
    if (facts.naturalWidth > facts.canvas.width) {
      expect(
        facts.banner.height,
        `${reason}: a banner wider than its canvas must wrap past one line`
      ).toBeGreaterThan(facts.singleLineHeight + 1);
    }
    return facts;
  }

  async function switchLocale(page: Page, language: 'English' | 'Français') {
    await page.locator('button:has(svg.lucide-globe)').first().click();
    await page.locator(`button:has-text("${language}")`).first().click();
    await page.waitForTimeout(800);
  }

  test('names its reason and fits the canvas in EN and FR', async ({ page }) => {
    test.setTimeout(240_000);

    await showReadOnlyBanner(page, JSON_DIAGRAM);
    await expectReadOnlyBanner(page, 'json-yaml', READ_ONLY_COPY.en.jsonYaml);

    await showReadOnlyBanner(page, EMBEDDED_DIAGRAM);
    await expectReadOnlyBanner(page, 'embedded', READ_ONLY_COPY.en.embedded);

    await switchLocale(page, 'Français');
    await showReadOnlyBanner(page, JSON_DIAGRAM);
    await expectReadOnlyBanner(page, 'json-yaml', READ_ONLY_COPY.fr.jsonYaml);

    await showReadOnlyBanner(page, EMBEDDED_DIAGRAM);
    const wide = await expectReadOnlyBanner(page, 'embedded', READ_ONLY_COPY.fr.embedded);

    // A side panel narrows the visual canvas below the banner's natural
    // single-line width; the wrap branch must then be observable.
    await page.locator('[data-testid="ai-button"]').first().click();
    await page.waitForFunction(
      previousWidth => {
        const canvas = document.querySelector('[data-testid="visual-editor-canvas"]');
        return Boolean(canvas && canvas.getBoundingClientRect().width < previousWidth - 100);
      },
      wide.canvas.width,
      { timeout: 15_000 }
    );
    const narrowed = await expectReadOnlyBanner(page, 'embedded', READ_ONLY_COPY.fr.embedded);
    expect(narrowed.canvas.width, 'the side panel must narrow the canvas').toBeLessThan(
      wide.canvas.width - 100
    );
    await page.locator('[data-testid="ai-button"]').first().click();

    await switchLocale(page, 'English');
    await showReadOnlyBanner(page, EMBEDDED_DIAGRAM);
    await expectReadOnlyBanner(page, 'embedded', READ_ONLY_COPY.en.embedded);
  });
});
