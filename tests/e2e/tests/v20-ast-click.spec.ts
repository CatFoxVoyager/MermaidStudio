// v2.0 (Mermaid 13): preview click-to-source — AST range selection into
// CodeMirror, the temporary range highlight, the data-id line fallback and the
// embedded-only read-only pill.
//
// Ranges come from the engine AST map built by `prepareAstMap`; the flowchart
// fixture is the same one `astMap.test.ts` pins: node A maps to `A[Alpha]` at
// UTF-16 offsets 15..23 of `flowchart TD\n  A[Alpha] --> B{Beta}`.
import { test, expect, type Page } from '@playwright/test';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

const FLOW = 'flowchart TD\n  A[Alpha] --> B{Beta}';
const PLAIN = 'flowchart TD\n  A[Alpha] --> B[Beta]';
const JSON_DOC = 'json\n{\n  "a": 1,\n  "nested": {\n    "b": 2\n  }\n}';
const YAML_DOC =
  'yaml\nservice: web-app\nnested:\n  host: db.internal\n  port: 5432\nitems:\n  - first\n  - second';
const EMBEDDED_HOST = `flowchart TD
  A[Start] --> B[End]
  mermaid seq["Title"] {
    sequenceDiagram
      Alice->>Bob: Hi
  }`;
// The embedded sequence reuses the host's node ids, so the data-id fallback
// (`onNodeSelect('A')`) resolves to the host line `A[Start] --> B[End]`.
const EMBEDDED_ACTOR_HOST = `flowchart TD
  A[Start] --> B[End]
  mermaid seq["Title"] {
    sequenceDiagram
      A->>B: Hi
  }`;
const READ_ONLY_EMBEDDED = 'Read-only — diagrams with embedded blocks cannot be edited visually';

interface CmView {
  state: {
    doc: { length: number; toString: () => string };
    selection: { main: { from: number; to: number } };
    sliceDoc: (from: number, to: number) => string;
  };
  dispatch: (tr: unknown) => void;
}

async function setCode(page: Page, code: string) {
  await page.locator('[data-testid="code-editor"]').evaluate((el, next) => {
    const view = (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: unknown }) | null)
      ?.cmView as CmView | undefined;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
  }, code);
}

async function waitRender(page: Page, needle?: string) {
  await page.waitForFunction(
    expected => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      if (!svg || svg.outerHTML.length < 300) return false;
      return !expected || (svg.textContent ?? '').includes(expected);
    },
    needle ?? null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(400);
}

/** Wait until the AST pipeline emitted data-ast and had time to resolve its map. */
async function waitAstReady(page: Page) {
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      return Boolean(svg?.querySelector('[data-ast]'));
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(1200);
}

async function clickPreviewTarget(page: Page, selector: string): Promise<boolean> {
  return page.evaluate(sel => {
    const target = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector(sel);
    if (!target) return false;
    // Composed so the click crosses the shadow boundary into the canvas handler.
    target.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, cancelable: true })
    );
    return true;
  }, selector);
}

async function readSelection(page: Page) {
  return page.locator('[data-testid="code-editor"]').evaluate(el => {
    const view = (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: unknown }) | null)
      ?.cmView as CmView | undefined;
    if (!view) return null;
    const range = view.state.selection.main;
    const activeElement = document.activeElement;
    return {
      from: range.from,
      to: range.to,
      slice: view.state.sliceDoc(range.from, range.to),
      highlight: Boolean(document.querySelector('.cm-source-range-highlight')),
      lineHighlight: Boolean(document.querySelector('.cm-active-line-highlight')),
      editorFocused: Boolean(activeElement && el.contains(activeElement)),
      contentFocused: Boolean(document.querySelector('.cm-content') === activeElement),
    };
  });
}

async function bootstrap(page: Page) {
  const app = new AppLayoutPage(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  if ((await app.tabBar.tabs.count()) === 0) await app.newDiagram();
  await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
}

test.describe('Preview click-to-source', () => {
  test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await bootstrap(page);
  });

  test('a flowchart node selects its exact source range, highlights it, then clears without stealing focus', async ({
    page,
  }) => {
    await setCode(page, FLOW);
    await waitRender(page, 'Alpha');

    expect(await clickPreviewTarget(page, 'g.node[data-id="A"] rect')).toBe(true);
    const selection = await readSelection(page);
    if (!selection) throw new Error('CodeMirror view missing');
    expect(selection.slice).toBe('A[Alpha]');
    expect(selection.from).toBe(15);
    expect(selection.to).toBe(23);
    expect(selection.highlight).toBe(true);
    expect(selection.editorFocused).toBe(false);
    expect(selection.contentFocused).toBe(false);

    // selectSourceRange clears its mark after 2 s.
    await expect
      .poll(
        () => page.evaluate(() => Boolean(document.querySelector('.cm-source-range-highlight'))),
        {
          timeout: 3000,
          intervals: [100, 200, 500],
        }
      )
      .toBe(false);
  });

  test('a data-id-only embedded band falls back to the line-highlight path', async ({ page }) => {
    await setCode(page, EMBEDDED_ACTOR_HOST);
    await waitRender(page, 'End');
    await waitAstReady(page);

    // The inner sequence actor carries no data-ast: Mermaid 13 emits
    // data-ast on nodes, edges and clusters, but the embedded actor band is
    // data-id-only (the 53 item-4 fallback path).
    expect(await clickPreviewTarget(page, 'g[data-id="A"]:not([data-ast])')).toBe(true);
    const selection = await readSelection(page);
    if (!selection) throw new Error('CodeMirror view missing');
    expect(selection.lineHighlight).toBe(true);
    expect(selection.highlight).toBe(false);
    await expect(page.getByTestId('error-message')).toHaveCount(0);
  });

  test('a JSON element with data-ast selects a substring of the document', async ({ page }) => {
    await setCode(page, JSON_DOC);
    await waitRender(page);
    await waitAstReady(page);

    const ids = await page.evaluate(() =>
      [
        ...(document
          .querySelector('[data-shadow-host]')
          ?.shadowRoot?.querySelectorAll('svg [data-ast]') ?? []),
      ].map(el => el.getAttribute('data-ast') ?? '')
    );
    expect(ids).toContain('nested.b');
    expect(await clickPreviewTarget(page, 'g[data-ast="nested.b"]')).toBe(true);

    const selection = await readSelection(page);
    if (!selection) throw new Error('CodeMirror view missing');
    expect(selection.slice.length).toBeGreaterThan(0);
    expect(JSON_DOC.includes(selection.slice)).toBe(true);
    expect(selection.highlight).toBe(true);
  });

  test('a YAML element with data-ast selects a substring of the document', async ({ page }) => {
    await setCode(page, YAML_DOC);
    await waitRender(page);
    await waitAstReady(page);

    const ids = await page.evaluate(() =>
      [
        ...(document
          .querySelector('[data-shadow-host]')
          ?.shadowRoot?.querySelectorAll('svg [data-ast]') ?? []),
      ].map(el => el.getAttribute('data-ast') ?? '')
    );
    expect(ids.length).toBeGreaterThan(0);
    const picked = ids.includes('service') ? 'service' : ids.find(id => id !== '$');
    expect(picked, 'YAML exposes no usable data-ast id').toBeTruthy();
    expect(await clickPreviewTarget(page, `g[data-ast="${picked}"]`)).toBe(true);

    const selection = await readSelection(page);
    if (!selection) throw new Error('CodeMirror view missing');
    expect(selection.slice.length).toBeGreaterThan(0);
    expect(YAML_DOC.includes(selection.slice)).toBe(true);
    await expect(page.getByTestId('error-message')).toHaveCount(0);
  });

  test('the read-only pill is embedded-only and carries the localized embedded title', async ({
    page,
  }) => {
    await setCode(page, EMBEDDED_HOST);
    await waitRender(page, 'End');
    const pill = page.getByTestId('preview-readonly-badge');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute('title', READ_ONLY_EMBEDDED);

    await setCode(page, PLAIN);
    await waitRender(page, 'Alpha');
    await expect(page.getByTestId('preview-readonly-badge')).toHaveCount(0);
  });
});

test.describe('Read-only pill at narrow width', () => {
  test.use({ viewport: { width: 800, height: 700 }, locale: 'en-US' });
  test.describe.configure({ timeout: 120_000 });

  test('the pill stays contained inside the preview panel at 800px', async ({ page }) => {
    await bootstrap(page);
    await setCode(page, EMBEDDED_HOST);
    await waitRender(page, 'End');

    const geometry = await page.evaluate(() => {
      const pill = document.querySelector(
        '[data-testid="preview-readonly-badge"]'
      ) as HTMLElement | null;
      const panel = document
        .querySelector('[data-testid="preview-panel"]')
        ?.getBoundingClientRect();
      if (!pill || !panel) return null;
      const rect = pill.getBoundingClientRect();
      return {
        pill: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        panel: { left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom },
        scrollWidth: pill.scrollWidth,
        clientWidth: pill.clientWidth,
      };
    });
    if (!geometry) throw new Error('read-only pill or preview panel missing');
    expect(geometry.pill.right - geometry.pill.left).toBeGreaterThan(0);
    expect(geometry.pill.left).toBeGreaterThanOrEqual(geometry.panel.left - 1);
    expect(geometry.pill.right).toBeLessThanOrEqual(geometry.panel.right + 1);
    expect(geometry.pill.top).toBeGreaterThanOrEqual(geometry.panel.top - 1);
    expect(geometry.pill.bottom).toBeLessThanOrEqual(geometry.panel.bottom + 1);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
  });
});
