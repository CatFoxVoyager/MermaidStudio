/**
 * Phase 50 / 50-01, Task 2 — the single registration module's contracts.
 *
 * The warning-code block runs a fresh `mermaid` module (vi.resetModules) with
 * nothing registered, then registers through a fresh `plugins` module. jsdom
 * deliberately excludes html-labels, so that plugin is asserted as absent.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ensureMermaidPlugins,
  guardHtmlLabelsImagePolicy,
  __resetMermaidPluginsForTests,
} from '../plugins';

type RegisterPlugins = (plugins: readonly unknown[], options?: unknown) => Promise<void>;
type RegisterIconPacks = (packs: readonly unknown[]) => void;

type FakeMermaid = {
  registerPlugins: ReturnType<typeof vi.fn<RegisterPlugins>>;
  registerIconPacks: ReturnType<typeof vi.fn<RegisterIconPacks>>;
};

function fakeMermaid(): FakeMermaid {
  return {
    registerPlugins: vi.fn<RegisterPlugins>(() => Promise.resolve()),
    registerIconPacks: vi.fn<RegisterIconPacks>(),
  };
}

const codesOf = (warnings: unknown): string[] =>
  (Array.isArray(warnings) ? warnings : []).map(warning =>
    String((warning as { code?: string })?.code ?? warning)
  );

const messagesOf = (warnings: unknown): string =>
  (Array.isArray(warnings) ? warnings : [])
    .map(warning => String((warning as { message?: string })?.message ?? ''))
    .join(' | ');

beforeEach(() => {
  __resetMermaidPluginsForTests();
});

describe('ensureMermaidPlugins: one registration per session', () => {
  it('registers once for sequential and concurrent callers', async () => {
    const fake = fakeMermaid();

    await ensureMermaidPlugins(fake);
    await ensureMermaidPlugins(fake);
    await Promise.all([ensureMermaidPlugins(fake), ensureMermaidPlugins(fake)]);

    expect(fake.registerPlugins).toHaveBeenCalledTimes(1);
  });

  it('registers the 13 layout/plugin entries and excludes htmlLabels under jsdom', async () => {
    const fake = fakeMermaid();
    await ensureMermaidPlugins(fake);

    const entries = fake.registerPlugins.mock.calls[0][0] as Array<{
      id?: string;
      name?: string;
    }>;
    const ids = entries.map(entry => entry?.id).filter(Boolean);
    const names = entries.map(entry => entry?.name).filter(Boolean);

    expect(ids).toEqual(expect.arrayContaining(['math', 'icons', 'hand-drawn', 'interactions']));
    expect(names).toEqual(expect.arrayContaining(['grid', 'tidy-tree']));
    expect(names.some(name => String(name).startsWith('elk'))).toBe(true);
    // jsdom cannot measure HTML labels; the provider is registered only in a
    // real browser (covered by the Playwright spec of this plan).
    expect(ids).not.toContain('html-labels');
    expect(entries.length).toBe(16);
  });

  it('retries after a rejected registration', async () => {
    const fake = fakeMermaid();
    fake.registerPlugins.mockRejectedValueOnce(new Error('offline'));

    await expect(ensureMermaidPlugins(fake)).rejects.toThrow('offline');
    await expect(ensureMermaidPlugins(fake)).resolves.toBeUndefined();

    expect(fake.registerPlugins).toHaveBeenCalledTimes(2);
  });
});

describe('SAN-03: html-labels image policy (52 CR-01)', () => {
  const IMAGE_LABEL = '<img src="https://example.invalid/pic.png" width="10" height="10">';
  interface PluginLike {
    id?: string;
    resources?: {
      missing(parse: unknown, request: unknown): readonly { kind: string; name?: string }[];
      load(resource: unknown): Promise<void>;
    };
    label?: { box(raw: string, request: unknown, ctx: unknown): unknown };
  }
  const requestFor = (imageLabels: boolean) => ({
    config: {
      imageLabels,
      html: { labels: true },
      securityLevel: 'strict',
      linkSchemes: ['http', 'https', 'mailto'],
    },
    format: 'svg',
    deterministic: false,
    labels: () => [IMAGE_LABEL],
  });

  it('declines <img> labels and reports no image preload when imageLabels is false', async () => {
    const { htmlLabels } = await import('@mermaid-js/plugin-html-labels');
    const guarded = guardHtmlLabelsImagePolicy(htmlLabels) as unknown as PluginLike;
    const off = requestFor(false);
    expect(
      guarded.label!.box(IMAGE_LABEL, off, { config: { imageLabels: false } })
    ).toBeUndefined();
    expect(guarded.resources!.missing({}, off)).toEqual([]);
  });

  it('keeps plugin image resources when imageLabels is explicitly true', async () => {
    const { htmlLabels } = await import('@mermaid-js/plugin-html-labels');
    const guarded = guardHtmlLabelsImagePolicy(htmlLabels) as unknown as PluginLike;
    const resources = guarded.resources!.missing({}, requestFor(true));
    expect(resources).toEqual([{ kind: 'image', name: 'https://example.invalid/pic.png' }]);
  });

  it('delegates non-image labels and resources unchanged', () => {
    const box = vi.fn(() => ({ kind: 'box' }));
    const missing = vi.fn((_parse: unknown, request: unknown) => {
      const cfg = (request as { config?: { imageLabels?: boolean } }).config;
      return cfg?.imageLabels
        ? [
            { kind: 'image', name: 'x' },
            { kind: 'iconPack', name: 'fa' },
          ]
        : [{ kind: 'iconPack', name: 'fa' }];
    });
    const plugin = {
      id: 'html-labels',
      resources: { provides: [], missing, load: () => Promise.resolve() },
      label: { box },
    };
    const guarded = guardHtmlLabelsImagePolicy(
      plugin as unknown as Parameters<typeof guardHtmlLabelsImagePolicy>[0]
    ) as unknown as PluginLike;
    expect(
      guarded.label!.box('plain <b>label</b>', requestFor(false), {
        config: { imageLabels: false },
      })
    ).toEqual({
      kind: 'box',
    });
    expect(box).toHaveBeenCalledTimes(1);
    expect(guarded.resources!.missing({}, requestFor(false))).toEqual([
      { kind: 'iconPack', name: 'fa' },
    ]);
  });

  it('registers the guarded html-labels plugin on the browser path', async () => {
    const originalUA = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
      configurable: true,
    });
    try {
      __resetMermaidPluginsForTests();
      const fake = fakeMermaid();
      await ensureMermaidPlugins(fake);
      const entries = fake.registerPlugins.mock.calls[0][0] as PluginLike[];
      const htmlEntry = entries.find(entry => entry?.id === 'html-labels');
      expect(htmlEntry).toBeDefined();
      expect(
        htmlEntry!.label!.box(IMAGE_LABEL, requestFor(false), { config: { imageLabels: false } })
      ).toBeUndefined();
      expect(htmlEntry!.resources!.missing({}, requestFor(false))).toEqual([]);
      expect(htmlEntry!.resources!.missing({}, requestFor(true))).toEqual([
        { kind: 'image', name: 'https://example.invalid/pic.png' },
      ]);
    } finally {
      Object.defineProperty(navigator, 'userAgent', { value: originalUA, configurable: true });
      __resetMermaidPluginsForTests();
    }
  });
});

describe('warning codes: unregistered, then registered', () => {
  it('reports the six plugin codes, then goes quiet after registration', async () => {
    vi.resetModules();
    const [{ default: fresh }, { ensureMermaidPlugins: ensureFresh }] = await Promise.all([
      import('mermaid'),
      import('../plugins'),
    ]);
    fresh.initialize({ startOnLoad: false });

    const render = (id: string, source: string, config?: Record<string, unknown>) =>
      fresh.render(id, source, config ? { config } : undefined);

    const callbackBeforeWarnings = (
      await render('w_cb', 'flowchart LR\n  A --> B\n  click A call foo()')
    ).warnings;
    const before = {
      elk: codesOf((await render('w_elk', 'flowchart LR\n  A --> B', { layout: 'elk' })).warnings),
      grid: codesOf(
        (await render('w_grid', 'flowchart LR\n  A --> B', { layout: 'grid' })).warnings
      ),
      tidy: codesOf(
        (await render('w_tidy', 'mindmap\n  root((R))\n    A', { layout: 'tidy-tree' })).warnings
      ),
      look: codesOf(
        (await render('w_look', 'flowchart LR\n  A --> B', { look: 'handDrawn' })).warnings
      ),
      math: codesOf((await render('w_math', 'flowchart LR\n  A["$$x^2$$"] --> B')).warnings),
      icon: codesOf(
        (await render('w_icon', 'flowchart LR\n  A@{ icon: "fa:user" } --> B')).warnings
      ),
      callback: messagesOf(callbackBeforeWarnings),
      callbackCodes: codesOf(callbackBeforeWarnings),
    };

    expect(before.elk).toContain('ELK_NOT_INSTALLED');
    expect(before.grid).toContain('GRID_NOT_INSTALLED');
    expect(before.tidy).toContain('TIDY_TREE_NOT_INSTALLED');
    expect(before.look).toContain('LOOK_REMOVED');
    expect(before.math).toContain('MATH_NOT_RENDERED');
    expect(before.icon).toContain('ICON_NOT_RENDERED');
    expect(before.callback.toLowerCase()).toContain('install');
    expect(before.callbackCodes).toContain('CALLBACK_IGNORED');

    await ensureFresh(fresh);

    const callbackAfterWarnings = (
      await render('a_cb', 'flowchart LR\n  A --> B\n  click A call foo()')
    ).warnings;
    const after = {
      elk: codesOf((await render('a_elk', 'flowchart LR\n  A --> B', { layout: 'elk' })).warnings),
      grid: codesOf(
        (await render('a_grid', 'flowchart LR\n  A --> B', { layout: 'grid' })).warnings
      ),
      tidy: codesOf(
        (await render('a_tidy', 'mindmap\n  root((R))\n    A', { layout: 'tidy-tree' })).warnings
      ),
      look: codesOf(
        (await render('a_look', 'flowchart LR\n  A --> B', { look: 'handDrawn' })).warnings
      ),
      math: codesOf((await render('a_math', 'flowchart LR\n  A["$$x^2$$"] --> B')).warnings),
      icon: codesOf(
        (await render('a_icon', 'flowchart LR\n  A@{ icon: "fa:user" } --> B')).warnings
      ),
      callback: messagesOf(callbackAfterWarnings),
      callbackCodes: codesOf(callbackAfterWarnings),
    };

    for (const code of [
      'ELK_NOT_INSTALLED',
      'GRID_NOT_INSTALLED',
      'TIDY_TREE_NOT_INSTALLED',
      'MATH_NOT_RENDERED',
      'ICON_NOT_RENDERED',
      'LOOK_REMOVED',
    ]) {
      expect(
        after.elk.concat(after.grid, after.tidy, after.look, after.math, after.icon)
      ).not.toContain(code);
    }
    // Strict security level is unchanged: the message now explains that
    // callbacks need securityLevel 'loose' instead of asking to install.
    expect(after.callback.toLowerCase()).toContain('securitylevel');
    expect(after.callback.toLowerCase()).not.toContain('install');
    expect(after.callbackCodes).toContain('CALLBACK_IGNORED');
  }, 90_000);
});
