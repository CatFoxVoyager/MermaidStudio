/**
 * Mermaid 13 optional plugin/layout registration (Phase 49).
 *
 * Every optional feature in v13 lives in its own package and must be
 * registered in code. Registration is done once per session, behind dynamic
 * imports, so the packages stay out of the eager boot graph (PERF-01).
 *
 * Registration shapes verified by the Phase 48 spike:
 * - five feature plugins export named objects ({ htmlLabels }, { math }, ...)
 * - @mermaid-js/layout-elk exports `elkLayouts` (9 loaders)
 * - @mermaid-js/layout-grid default-exports its loader array
 * - @mermaid-js/layout-tidy-tree default-exports its loader array + `tidyTreeExtension`
 */
import type mermaid from 'mermaid';
import { registerFaIconPacks } from './iconPacks';

type MermaidLike = Pick<typeof mermaid, 'registerPlugins' | 'registerIconPacks'>;
type PluginEntries = Parameters<MermaidLike['registerPlugins']>[0];

let registration: Promise<void> | null = null;

export function ensureMermaidPlugins(mermaidLike: MermaidLike): Promise<void> {
  if (!registration) {
    registration = (async () => {
      const [
        { htmlLabels },
        { math },
        { icons },
        { handDrawn },
        { interactions },
        { elkLayouts },
        gridModule,
        tidyModule,
      ] = await Promise.all([
        import('@mermaid-js/plugin-html-labels'),
        import('@mermaid-js/plugin-math'),
        import('@mermaid-js/plugin-icons'),
        import('@mermaid-js/plugin-hand-drawn'),
        import('@mermaid-js/plugin-interactions'),
        import('@mermaid-js/layout-elk'),
        import('@mermaid-js/layout-grid'),
        import('@mermaid-js/layout-tidy-tree'),
      ]);

      // jsdom cannot measure the HTML label boxes: v13's provider silently
      // drops edge labels without a real layout engine. Keep htmlLabels on the
      // browser path (and cover it via E2E); tests use the SVG-label path.
      const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

      // Runtime shapes are the ones the Phase 48 spike exercised; the cast only
      // reconciles the loader-array literals with mermaid's internal entry type.
      const plugins = [
        ...(isJsdom ? [] : [htmlLabels]),
        math,
        icons,
        handDrawn,
        interactions,
        ...elkLayouts,
        ...(gridModule.default ?? []),
        ...(tidyModule.default ?? []),
        tidyModule.tidyTreeExtension,
      ] as unknown as PluginEntries;

      await mermaidLike.registerPlugins(plugins);
      registerFaIconPacks(mermaidLike);
    })();
  }
  return registration;
}

/** Test-only: reset the session registration cache. */
export function __resetMermaidPluginsForTests(): void {
  registration = null;
}
