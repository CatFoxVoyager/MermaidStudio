/**
 * Lazy tidy-tree registration for Mermaid 13 (`@mermaid-js/layout-tidy-tree`).
 *
 * v13 replaced the v12 `registerLayoutLoaders` loader-definition contract with
 * `registerPlugins([...loaders, extension])`; the package default-exports its
 * loader array and additionally exports `tidyTreeExtension`.
 *
 * PERF-01 contract: the package is reached only through the dynamic import
 * below — no static import exists anywhere in `src/`.
 */
import type mermaid from 'mermaid';

type MermaidLike = Pick<typeof mermaid, 'registerPlugins'>;
type PluginEntries = Parameters<MermaidLike['registerPlugins']>[0];

let registration: Promise<void> | null = null;

export function registerTidyTreeLayout(mermaidLike: MermaidLike): Promise<void> {
  if (!registration) {
    registration = (async () => {
      const module = await import('@mermaid-js/layout-tidy-tree');
      // Runtime shape verified by the Phase 48 spike (array + extension object);
      // the cast reconciles that literal with mermaid's internal entry type.
      const plugins = [
        ...(module.default ?? []),
        ...(module.tidyTreeExtension ? [module.tidyTreeExtension] : []),
      ] as unknown as PluginEntries;
      await mermaidLike.registerPlugins(plugins);
    })();
  }
  return registration;
}

/** Test-only: reset the session registration cache. */
export function __resetTidyTreeLayoutForTests(): void {
  registration = null;
}
