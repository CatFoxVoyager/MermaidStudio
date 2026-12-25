// v2.0 (Mermaid 13): every EdgeStylePanel option, driven through the panel on
// the live preview and checked against the written code AND the rendered SVG.
// Pins the Mermaid 13 regressions: inline-label links (`A -- go --> B`) were
// mis-parsed by every edge mutator, SMIL edge animation was stripped by the
// sanitizer, and the Animate preset wrote a CSS classDef Mermaid 13 drops.
import { test, expect, type Page } from '@playwright/test';
import { AppLayoutPage } from '../support/page-objects/AppLayoutPage';

const PLAIN = 'flowchart TD\n  A --> B\n  A --> C\n  B --> D\n  C --> D';
const INLINE = 'flowchart TD\n  A -- go --> B\n  A --> C\n  B --> D\n  C --> D';

async function setCode(page: Page, code: string) {
  await page.locator('[data-testid="code-editor"]').evaluate((el, next) => {
    const view = (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: any }) | null)?.cmView;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
  }, code);
}

async function getCode(page: Page): Promise<string> {
  return page.locator('[data-testid="code-editor"]').evaluate(el =>
    (el.querySelector('.cm-editor') as (HTMLElement & { cmView?: any }) | null)?.cmView?.state.doc.toString() ?? '');
}

/** Wait until the preview shows an SVG rendered from the current code. */
async function waitRender(page: Page, mustContain?: string) {
  await page.waitForFunction(needle => {
    const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
    if (!svg || svg.querySelectorAll('g.flowchart-link').length === 0) return false;
    return !needle || (svg.textContent ?? '').includes(needle);
  }, mustContain ?? null, { timeout: 20_000 });
  await page.waitForTimeout(400);
}

async function openEdge(page: Page, index = 0) {
  const open = page.locator('.style-panel');
  if (await open.count()) {
    await open.first().getByRole('button', { name: /close|fermer/i }).first().click().catch(() => {});
    await open.first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  }
  await page.waitForSelector(`[data-edge-overlay] [data-edge-index="${index}"]`, { state: 'attached', timeout: 15_000 });
  await page.evaluate(i => {
    document.querySelector(`[data-edge-overlay] [data-edge-index="${i}"]`)
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, index);
  await panel(page).waitFor({ state: 'visible', timeout: 5000 });
}

const panel = (page: Page) => page.locator('.style-panel').first();

async function load(page: Page, code: string) {
  await setCode(page, code);
  await waitRender(page);
  await openEdge(page);
}

/** Facts about the first rendered edge (A → B) and the preview error state. */
async function firstEdge(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector('[data-shadow-host]')?.shadowRoot?.querySelector('svg');
    const g = svg?.querySelector('g.flowchart-link');
    const path = g?.querySelector('path') as SVGPathElement | null;
    const cs = path ? getComputedStyle(path) : null;
    return {
      error: document.querySelector('[data-testid="error-message"]')?.textContent ?? null,
      nodeCount: svg?.querySelectorAll('g.node').length ?? 0,
      labels: Array.from(svg?.querySelectorAll('g.edgeLabel') ?? []).map(l => (l.textContent ?? '').trim()).filter(Boolean),
      dashAnimate: g?.querySelector('animate[attributeName="stroke-dashoffset"]')?.getAttribute('dur') ?? null,
      stepDot: !!g?.querySelector('.edge-step-dot animateMotion'),
      stroke: cs?.stroke ?? null,
      strokeWidth: cs?.strokeWidth ?? null,
      dash: cs?.strokeDasharray ?? null,
    };
  });
}

test.use({ viewport: { width: 1400, height: 900 } });

test.describe('Edge style panel on Mermaid 13', () => {
  test.beforeEach(async ({ page }) => {
    const app = new AppLayoutPage(page);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    if ((await app.tabBar.tabs.count()) === 0) await app.newDiagram();
    await page.locator('[data-testid="code-editor"] .cm-editor').waitFor({ state: 'visible' });
  });

  test('every arrow type writes its token and renders', async ({ page }) => {
    test.setTimeout(180_000);
    await load(page, PLAIN);
    const values = await panel(page).locator('select').first().locator('option:not([disabled])')
      .evaluateAll(o => o.map(x => (x as HTMLOptionElement).value));
    expect(values).toHaveLength(16);
    for (const value of values) {
      await load(page, PLAIN);
      await panel(page).locator('select').first().selectOption(value);
      await waitRender(page);
      const first = (await getCode(page)).split('\n')[1].trim();
      // o-- / x-- emit their family minimum (`o---`, `x---`)
      expect(first.startsWith(`A ${value}`) || first.startsWith(`A ${value}-`), `${value}: ${first}`).toBe(true);
      expect((await firstEdge(page)).error, value).toBeNull();
    }
  });

  test('inline-label link: arrow, label and id edits keep one labelled link', async ({ page }) => {
    await load(page, INLINE);
    await expect(panel(page).locator('input[type="text"]').first()).toHaveValue('go');

    await panel(page).locator('select').first().selectOption('-.->');
    await waitRender(page, 'go');
    expect((await getCode(page)).split('\n')[1]).toBe('  A -.->|go| B');
    let facts = await firstEdge(page);
    expect(facts.error).toBeNull();
    expect(facts.nodeCount).toBe(4);
    expect(facts.labels).toEqual(['go']);

    await load(page, INLINE);
    await panel(page).locator('input[type="text"]').first().fill('Hello');
    await waitRender(page, 'Hello');
    expect((await getCode(page)).split('\n')[1]).toBe('  A -->|Hello| B');
    facts = await firstEdge(page);
    expect(facts.error).toBeNull();
    expect(facts.labels).toEqual(['Hello']);

    await load(page, INLINE);
    await panel(page).locator('[data-edge-id-input]').fill('e9');
    await panel(page).locator('[data-edge-id-input]').press('Enter');
    await waitRender(page, 'go');
    expect((await getCode(page)).split('\n')[1]).toBe('  A e9@-->|go| B');
    facts = await firstEdge(page);
    expect(facts.error).toBeNull();
    expect(facts.labels).toEqual(['go']);
  });

  test('animate toggle, speed and preset play the Mermaid 13 dash animation', async ({ page }) => {
    await load(page, PLAIN);
    // the switch input is sr-only: click its visible label like a user
    await panel(page).locator('label').filter({ has: page.getByRole('checkbox', { name: /animate|anim/i }) }).click();
    await waitRender(page);
    expect(await getCode(page)).toContain('e1@{ animate: true }');
    expect((await firstEdge(page)).dashAnimate).not.toBeNull();

    await openEdge(page);
    await panel(page).locator('[data-edge-speed="slow"]').click();
    await waitRender(page);
    expect(await getCode(page)).toContain('e1@{ animate: true, animation: slow }');
    const slow = (await firstEdge(page)).dashAnimate;

    await openEdge(page);
    await panel(page).locator('[data-edge-speed="fast"]').click();
    await waitRender(page);
    expect(await getCode(page)).toContain('animation: fast');
    expect((await firstEdge(page)).dashAnimate).not.toBe(slow);

    await load(page, INLINE);
    await panel(page).locator('[data-edge-animate-preset]').click();
    await waitRender(page, 'go');
    const code = await getCode(page);
    expect(code).toContain('  A e1@-->|go| B\n  e1@{ animate: true }');
    expect(code).not.toContain('classDef');
    const facts = await firstEdge(page);
    expect(facts.dashAnimate).not.toBeNull();
    expect(facts.labels).toEqual(['go']);
  });

  test('step plays the step dot; curve offers the Mermaid 13 curves', async ({ page }) => {
    await load(page, PLAIN);
    await panel(page).locator('[data-edge-step-input]').fill('2');
    await waitRender(page);
    expect(await getCode(page)).toContain('e1@{ step: 2 }');
    expect((await firstEdge(page)).stepDot).toBe(true);

    await openEdge(page);
    const curves = await panel(page).locator('[data-edge-curve-select] option')
      .evaluateAll(o => o.map(x => (x as HTMLOptionElement).value));
    expect(curves).toEqual(['', 'basis', 'linear', 'rounded', 'step', 'stepBefore', 'stepAfter']);
    for (const curve of curves.filter(Boolean)) {
      await openEdge(page);
      await panel(page).locator('[data-edge-curve-select]').selectOption(curve);
      await waitRender(page);
      expect(await getCode(page)).toContain(`e1@{ step: 2, curve: ${curve} }`);
      expect((await firstEdge(page)).error, curve).toBeNull();
    }
  });

  test('stroke width and dash style render on the edge', async ({ page }) => {
    await load(page, PLAIN);
    await panel(page).locator('input[type="range"]').fill('4');
    await waitRender(page);
    await openEdge(page);
    await panel(page).getByRole('button', { name: /dashed|tirets/i }).click();
    await waitRender(page);
    expect(await getCode(page)).toMatch(/linkStyle 0 .*stroke-width:4(\.0)?px/);
    const facts = await firstEdge(page);
    expect(facts.strokeWidth).toBe('4px');
    expect(facts.dash).not.toBe('none');
  });
});
