// v2.0 (Mermaid 13) — mobile browser contracts at 375×812.
//
// The mobile Visual tab renders PreviewPanel, so it carries the same theme
// font facts as desktop: Mermaid 13 publishes the theme font family/size as
// the root custom properties `--_ff` / `--_fs` on the rendered <svg>. The
// read-only banner belongs to the desktop VisualEditorCanvas and is proven in
// v20-themes-fonts.spec.ts, not here.
//
// Mobile is not a separate Playwright project: the config only declares
// chromium/firefox/webkit, so this spec runs inside the chromium project with
// a mobile device context, exactly as the v1.9 mobile parity spec did.
import { test, expect, type Page } from '@playwright/test';

const LONG_LABEL_FLOWCHART =
  'flowchart TD\n  A[Alpha beta gamma delta epsilon zeta eta theta] --> B{Decision}\n  B --> C[Short]';

interface ThemeRow {
  /** Native base theme id written to frontmatter by the Design Theme select. */
  id: string;
  family: 'Arimo' | 'Recursive';
  fontSize: '14px' | '16px';
}

const THEME_MATRIX: ThemeRow[] = [
  { id: 'classic', family: 'Arimo', fontSize: '16px' },
  { id: 'default', family: 'Arimo', fontSize: '14px' },
  { id: 'dark', family: 'Arimo', fontSize: '14px' },
  { id: 'redux-color', family: 'Recursive', fontSize: '14px' },
];

async function setMobileCode(page: Page, code: string) {
  await page.locator('[data-testid="mobile-workspace-tab-code"]').click();
  await page
    .locator('[data-testid="code-editor"] .cm-editor')
    .waitFor({ state: 'visible', timeout: 15_000 });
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

/** Open the Advanced Styling drawer through Menu → Commands, as a user does. */
async function openAdvancedStylingDrawer(page: Page) {
  await page.locator('[data-testid="mobile-topbar-overflow"]').click();
  await page.locator('[data-testid="mobile-menu-item-commands"]').click();
  const paletteInput = page.locator('[role="dialog"] input').first();
  await paletteInput.waitFor({ state: 'visible', timeout: 10_000 });
  await paletteInput.fill('Advanced Styling');
  await page
    .locator('[role="dialog"] button')
    .filter({ hasText: /Advanced Styling/i })
    .first()
    .click();
}

async function waitForMobilePreview(page: Page) {
  await page.locator('[data-testid="mobile-workspace-tab-visual"]').click();
  await page.waitForFunction(
    () => {
      const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
      return Boolean(svg && svg.querySelectorAll('g.node').length > 0);
    },
    null,
    { timeout: 25_000 }
  );
  await page.waitForTimeout(500);
}

async function readMobileThemeFacts(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
    if (!svg) return null;
    const style = getComputedStyle(svg);
    return {
      // Mermaid 13 root custom properties carry the theme font.
      fontFamily: style.getPropertyValue('--_ff').trim(),
      fontSize: style.getPropertyValue('--_fs').trim(),
      error: document.querySelector('[data-testid="error-message"]')?.textContent ?? null,
      documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

function expectMobileThemeFacts(
  facts: {
    fontFamily: string;
    fontSize: string;
    error: string | null;
    documentOverflow: number;
  } | null,
  theme: ThemeRow
) {
  const context = `mobile theme "${theme.id}"`;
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
  expect(facts.documentOverflow, `${context}: document overflows horizontally`).toBeLessThanOrEqual(
    1
  );
}

test.use({
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  isMobile: true,
  locale: 'en-US',
});

test.describe('Milestone v2.0: mobile theme fonts and no horizontal overflow', () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page
      .locator('[data-testid="mobile-layout-root"]')
      .waitFor({ state: 'visible', timeout: 15_000 });
  });

  test('every audited theme renders in the mobile Visual tab without overflow', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    // The Code tab only authors the content; every fact is read from the Visual tab.
    await setMobileCode(page, LONG_LABEL_FLOWCHART);

    for (const theme of THEME_MATRIX) {
      await openAdvancedStylingDrawer(page);
      const select = page.getByLabel(/design theme|thème de design/i).first();
      await select.waitFor({ state: 'visible', timeout: 20_000 });
      await select.selectOption(theme.id);
      await page.waitForTimeout(300);
      await page.locator('[data-testid="modal"] button[aria-label="Close"]').first().click();
      await page.locator('[data-testid="modal"]').waitFor({ state: 'detached', timeout: 10_000 });

      await waitForMobilePreview(page);
      expectMobileThemeFacts(await readMobileThemeFacts(page), theme);
    }

    // The mobile Visual tab stays a PreviewPanel surface: the desktop
    // VisualEditorCanvas (and its read-only banner) is never mounted here.
    await expect(page.locator('[data-testid="visual-editor-canvas"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="visual-editor-readonly"]')).toHaveCount(0);
  });
});
