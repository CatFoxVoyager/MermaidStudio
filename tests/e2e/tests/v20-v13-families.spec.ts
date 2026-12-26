// v2.0 (Mermaid 13): JSON/YAML families across themes, grid layout geometry on
// the grid-capable families, and the depth-5 embedded error card.
//
// The engine exposes layout warnings through its render result, not the
// console, so the grid contract is asserted the way it is observable: a real
// re-render, no error card, no collected layout warning code, and node
// geometry that follows the authored column count (the browser counterpart of
// the phase 50 jsdom geometry check).
import { test, expect, type Page } from '@playwright/test';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

const JSON_DOC =
  'json\n{\n  "name": "MermaidStudio",\n  "nested": { "alpha": 1, "beta": "two" },\n  "items": ["one", "two"]\n}';
const YAML_DOC =
  'yaml\nservice: web-app\nnested:\n  host: db.internal\n  port: 5432\nitems:\n  - first\n  - second';
const FLOWLAND_GRID = 'flowchart TD\n  A[S]-->B{C}\n  B-->D[E]\n  B-->F[G]';
const DEPTH5 = `flowchart TD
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

const OPEN_IN_CODE = 'Open in Code';

interface CmView {
  state: { doc: { length: number } };
  dispatch: (tr: unknown) => void;
}

async function setCode(page: Page, code: string) {
  await page.locator('[data-testid="code-editor"]').evaluate((el, next) => {
    const view = (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: unknown }) | null)
      ?.cmView as CmView | undefined;
    view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
  }, code);
}

async function getCode(page: Page): Promise<string> {
  return page.locator('[data-testid="code-editor"]').evaluate(el => {
    const view = (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: unknown }) | null)
      ?.cmView as { state: { doc: { toString: () => string } } } | undefined;
    return view?.state.doc.toString() ?? '';
  });
}

async function svgHtml(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')?.outerHTML ??
      ''
  );
}

async function svgText(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg')?.textContent ??
      ''
  );
}

async function waitSvg(page: Page, needle?: string) {
  await page.waitForFunction(
    expected => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      if (!svg || svg.outerHTML.length < 300) return false;
      return !expected || (svg.textContent ?? '').includes(expected);
    },
    needle ?? null,
    { timeout: 25_000 }
  );
}

/** Wait for a re-render that replaced `previous` (svg ids change every render). */
async function waitForNewRender(page: Page, previous: string) {
  await page.waitForFunction(
    prev => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      return Boolean(svg && svg.outerHTML.length > 300 && svg.outerHTML !== prev);
    },
    previous,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(300);
}

async function openAdvancedStyle(page: Page) {
  await page.locator('button[title="Advanced Styling"]').first().click();
  await page
    .locator('select[aria-label="Layout Engine"]')
    .waitFor({ state: 'visible', timeout: 10_000 });
}

async function closeAdvancedStyle(page: Page) {
  await page.locator('button[title="Advanced Styling"]').first().click();
  await page.waitForTimeout(250);
}

/** Parsed x/translate anchor of every node element, family-agnostic. */
async function nodeGeometry(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
    if (!svg) return [];
    let nodes = [...svg.querySelectorAll('g.node[data-id][transform]')];
    if (nodes.length === 0) nodes = [...svg.querySelectorAll('[data-id][transform]')];
    return nodes.map(el => {
      const match = /translate\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/.exec(
        el.getAttribute('transform') ?? ''
      );
      return match ? `${match[1]},${match[2]}` : '';
    });
  });
}

async function bootstrap(page: Page) {
  const app = new AppLayoutPage(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  if ((await app.tabBar.tabs.count()) === 0) await app.newDiagram();
  await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
}

test.describe('JSON and YAML across themes', () => {
  test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  test.describe.configure({ timeout: 120_000 });

  const families = [
    { name: 'JSON', source: JSON_DOC, key: 'name' },
    { name: 'YAML', source: YAML_DOC, key: 'service' },
  ] as const;

  for (const family of families) {
    test(`${family.name} renders in light and dark with its keys in the SVG`, async ({ page }) => {
      await bootstrap(page);
      await setCode(page, family.source);
      await waitSvg(page, family.key);
      await openAdvancedStyle(page);

      const themeSelect = page.locator('select[aria-label="Design Theme"]');
      for (const theme of ['default', 'dark'] as const) {
        const previous = await svgHtml(page);
        await themeSelect.selectOption(theme);
        await expect
          .poll(() => getCode(page), { timeout: 15_000 })
          .toMatch(new RegExp(`theme:\\s*['"]?${theme}['"]?`));
        await waitForNewRender(page, previous);
        await expect(page.getByTestId('error-message')).toHaveCount(0);
        expect(await svgText(page)).toContain(family.key);
      }
    });
  }
});

test.describe('Grid layout across families', () => {
  test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  test.describe.configure({ timeout: 180_000 });

  let consoleMessages: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleMessages = [];
    page.on('console', message => {
      if (message.type() === 'warning' || message.type() === 'error') {
        consoleMessages.push(message.text());
      }
    });
    await bootstrap(page);
  });

  const families = [
    { name: 'JSON', source: JSON_DOC },
    { name: 'YAML', source: YAML_DOC },
    { name: 'flowchart', source: FLOWLAND_GRID },
  ] as const;

  async function gridAt(page: Page, columns: number): Promise<string[]> {
    await openAdvancedStyle(page);
    const layoutSelect = page.locator('select[aria-label="Layout Engine"]');
    let previous = await svgHtml(page);
    if ((await layoutSelect.inputValue()) !== 'grid') {
      await layoutSelect.selectOption('grid');
      await expect(layoutSelect).toHaveValue('grid');
      await waitForNewRender(page, previous);
    }

    const columnInput = page.locator('input[aria-label="Columns"]');
    await columnInput.waitFor({ state: 'visible', timeout: 10_000 });
    const priorColumns = await columnInput.inputValue();
    previous = await svgHtml(page);
    await columnInput.fill(String(columns));
    await expect
      .poll(() => getCode(page), { timeout: 15_000 })
      .toMatch(new RegExp(`columns:\\s*${columns}\\b`));
    if (priorColumns !== String(columns)) await waitForNewRender(page, previous);
    await expect(page.getByTestId('error-message')).toHaveCount(0);
    const geometry = await nodeGeometry(page);
    await closeAdvancedStyle(page);
    return geometry;
  }

  for (const family of families) {
    test(`${family.name} grid follows the authored column count without layout warnings`, async ({
      page,
    }) => {
      await setCode(page, family.source);
      await waitSvg(page);

      const oneColumn = await gridAt(page, 1);
      const threeColumns = await gridAt(page, 3);

      expect(oneColumn.length).toBeGreaterThan(0);
      expect(threeColumns.length).toBeGreaterThan(0);
      expect(threeColumns).not.toEqual(oneColumn);
      expect(await getCode(page)).toMatch(/config:\s*\n\s{2}layout:\s*['"]?grid['"]?/);
      const layoutWarnings = consoleMessages.filter(
        message => message.includes('GRID_NOT_INSTALLED') || message.includes('LAYOUT_UNKNOWN')
      );
      expect(layoutWarnings).toEqual([]);
    });
  }
});

test.describe('Depth-5 embedded error card', () => {
  test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  test.describe.configure({ timeout: 120_000 });

  test('the engine message, the line suffix and role=alert reach the card', async ({ page }) => {
    await bootstrap(page);
    await setCode(page, DEPTH5);
    const card = page.getByTestId('error-message');
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card).toHaveAttribute('role', 'alert');
    const text = (await card.textContent()) ?? '';
    expect(text).toContain('nested more than 4 deep');
    expect(text).toMatch(/\(line \d+\)/);
  });
});

test.describe('Depth-5 error card in the mobile workspace', () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    locale: 'en-US',
  });
  test.describe.configure({ timeout: 120_000 });

  test('the card carries the nesting message, the line suffix and the open-in-code control', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('mobile-layout-root')).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-testid="mobile-workspace-tab-code"]').click();
    await page
      .locator('[data-testid="code-editor"] .cm-editor')
      .waitFor({ state: 'visible', timeout: 15_000 });
    await setCode(page, DEPTH5);
    await page.locator('[data-testid="mobile-workspace-tab-visual"]').click();

    const card = page.getByTestId('error-message');
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card).toHaveAttribute('role', 'alert');
    const text = (await card.textContent()) ?? '';
    expect(text).toContain('nested more than 4 deep');
    expect(text).toMatch(/\(line \d+\)/);
    // Only the mobile host can switch panes, so it is the host that renders
    // the recovery control for this card.
    await expect(card.getByRole('button', { name: OPEN_IN_CODE })).toBeVisible();
  });
});
