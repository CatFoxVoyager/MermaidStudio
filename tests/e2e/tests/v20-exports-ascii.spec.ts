// v2.0 (Mermaid 13): Export ASCII and Copy ASCII through the engine's text
// renderer — on the desktop toolbar modal and in the mobile bottom sheet.
//
// Nothing is mocked: the download is read from disk through Playwright's
// `download` event and, on Chromium, the clipboard text is read back with
// `navigator.clipboard.readText()` after a real permission grant. Firefox
// rejects Playwright's clipboard permission names, so there the done state is
// asserted without a clipboard read (the write itself still runs).
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

const TWO_NODE = 'flowchart TD\n  A[Alpha] --> B[Beta]';

const dialog = (page: Page) => page.getByTestId('modal');

async function editorCode(page: Page): Promise<string> {
  return page.locator('[data-testid="code-editor"]').evaluate(el => {
    const view = (
      el.querySelector('.cm-editor') as
        (HTMLElement & { cmView?: { state: { doc: { toString: () => string } } } }) | null
    )?.cmView;
    return view?.state.doc.toString() ?? '';
  });
}

/**
 * Create a fresh tab and wait until its editor really holds the new diagram's
 * seed content — `newDiagram()` resolves when the naming dialog closes, which
 * is before the active tab (and the editor document) has switched.
 */
async function createFreshDiagram(page: Page, app: AppLayoutPage) {
  const activeTabId = () =>
    page.locator('[data-testid="tab"][data-active="true"]').first().getAttribute('data-tab-id');
  const previous = await activeTabId();
  await app.newDiagram();
  await expect.poll(activeTabId, { timeout: 15_000 }).not.toBe(previous);
  await expect.poll(() => editorCode(page), { timeout: 15_000 }).toContain('A --> B');
}

async function setCode(page: Page, code: string) {
  await page.locator('[data-testid="code-editor"]').evaluate((el, next) => {
    const editor = el.querySelector('.cm-editor') as
      | (HTMLElement & {
          cmView?: { state: { doc: { length: number } }; dispatch: (tr: unknown) => void };
        })
      | null;
    const view = editor?.cmView;
    if (!view) throw new Error('CodeMirror view is not mounted');
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
  }, code);
}

/** Wait until the preview draws the flowchart carrying both labels. */
async function waitPreview(page: Page) {
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      if (!svg) return false;
      const text = svg.textContent ?? '';
      return text.includes('Alpha') && text.includes('Beta');
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(300);
}

const asciiRow = (page: Page, name: 'Export ASCII' | 'Copy ASCII') =>
  dialog(page).locator('button').filter({ hasText: name }).first();

/** The engine ASCII text, via the real download event; also proves the done state. */
async function downloadAscii(page: Page, expectedFile: string): Promise<string> {
  const row = asciiRow(page, 'Export ASCII');
  await expect(row).toBeVisible();
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await row.click();
  const download = await downloadPromise;
  // Same 2 s done window as every other export option: assert it immediately.
  await expect(row.locator('svg.lucide-check')).toBeVisible({ timeout: 10_000 });
  expect(download.suggestedFilename()).toBe(expectedFile);
  const filePath = await download.path();
  if (!filePath) throw new Error('ASCII download produced no file on disk');
  const text = await readFile(filePath, 'utf8');
  expect(text.length).toBeGreaterThan(0);
  expect(text).toContain('Alpha');
  expect(text).toContain('Beta');
  await expect(dialog(page).locator('[role="alert"]')).toHaveCount(0);
  return text;
}

/** Copy ASCII through the real clipboard; `readBack` only on Chromium. */
async function copyAscii(
  page: Page,
  context: { grantPermissions: (permissions: string[]) => Promise<void> },
  readBack: boolean
) {
  if (readBack) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const row = asciiRow(page, 'Copy ASCII');
  await expect(row).toBeVisible();
  await row.click();
  await expect(row.locator('svg.lucide-check')).toBeVisible({ timeout: 30_000 });
  await expect(dialog(page).locator('[role="alert"]')).toHaveCount(0);
  if (readBack) {
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard.length).toBeGreaterThan(0);
    expect(clipboard).toContain('Alpha');
    expect(clipboard).toContain('Beta');
  }
}

test.describe('Desktop export modal', () => {
  test.use({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  test.describe.configure({ timeout: 180_000 });

  test.beforeEach(async ({ page }) => {
    const app = new AppLayoutPage(page);
    // Readiness is proven by the explicit waits below. `networkidle` is not a
    // gate: Vite's HMR socket reconnects under load and never goes idle, which
    // turned this beforeEach into a 180 s timeout on Firefox.
    await page.goto('/');
    await createFreshDiagram(page, app);
    await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
    await setCode(page, TWO_NODE);
    await waitPreview(page);
    await page.locator('[data-testid="preview-panel"] button[aria-label="Export"]').first().click();
    // The export modal is a lazy chunk; its first fetch under parallel load
    // outlasts the 5 s default.
    await expect(dialog(page)).toBeVisible({ timeout: 15_000 });
  });

  test('Export ASCII downloads the engine text under the diagram title', async ({ page }) => {
    const title = (
      (await page.locator('[data-testid="tab"][data-active="true"]').first().textContent()) ?? ''
    ).trim();
    expect(title.length).toBeGreaterThan(0);
    await downloadAscii(page, `${title.replace(/\s+/g, '_')}.txt`);
  });

  test('Copy ASCII shows its done state and lands the engine text on the clipboard', async ({
    page,
    context,
    browserName,
  }) => {
    await copyAscii(page, context, browserName === 'chromium');
  });
});

test.describe('Mobile bottom-sheet export', () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    locale: 'en-US',
  });
  test.describe.configure({ timeout: 180_000 });

  test.beforeEach(async ({ page }) => {
    // Readiness is proven by `mobile-layout-root` + the editor wait below;
    // `networkidle` never settles on Firefox under load (see the desktop hook).
    await page.goto('/');
    await expect(page.getByTestId('mobile-layout-root')).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-testid="mobile-workspace-tab-code"]').click();
    await page
      .locator('[data-testid="code-editor"] .cm-editor')
      .waitFor({ state: 'visible', timeout: 15_000 });
    await setCode(page, TWO_NODE);
    // The sheet exports the active tab's content, which the editor's change
    // lands one render later: prove the diagram picked the code up by reading
    // the rendered preview before opening the sheet, or the export races the
    // sync and writes the previous diagram's text.
    await page.locator('[data-testid="mobile-workspace-tab-visual"]').click();
    await waitPreview(page);
    await page.getByTestId('mobile-topbar-export').click();
    await expect(dialog(page)).toBeVisible({ timeout: 15_000 });
  });

  /** The sheet title comes from the active tab; mobile has no tab bar. */
  async function sheetTitle(page: Page): Promise<string> {
    return (
      (await page.locator('[data-testid="modal"] #modal-title + p').textContent()) ?? ''
    ).trim();
  }

  async function expectBottomAnchored(page: Page) {
    const box = await dialog(page).boundingBox();
    if (!box) throw new Error('export sheet has no bounding box');
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('mobile viewport size unavailable');
    expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(16);
    await expect(asciiRow(page, 'Export ASCII')).toBeVisible();
    await expect(asciiRow(page, 'Copy ASCII')).toBeVisible();
  }

  test('the sheet is bottom-anchored and both ASCII rows download', async ({ page }) => {
    await expectBottomAnchored(page);
    const title = await sheetTitle(page);
    expect(title.length).toBeGreaterThan(0);
    await downloadAscii(page, `${title.replace(/\s+/g, '_')}.txt`);
  });

  test('the sheet copies the engine text and shows its done state', async ({
    page,
    context,
    browserName,
  }) => {
    await expectBottomAnchored(page);
    await copyAscii(page, context, browserName === 'chromium');
  });
});
