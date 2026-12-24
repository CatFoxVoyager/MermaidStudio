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

type MountHtmlLabels = (typeof import('@mermaid-js/plugin-html-labels'))['mountHtmlLabels'];
type HtmlLabelsPlugin = (typeof import('@mermaid-js/plugin-html-labels'))['htmlLabels'];

/** Label markup the html-labels plugin would turn into a loading/mounted `<img>`. */
const RE_IMAGE_LABEL_TAG = /<img(?=[\s/>])/i;

function imageLabelsEnabled(config: unknown): boolean {
  return (
    typeof config === 'object' &&
    config !== null &&
    (config as { imageLabels?: unknown }).imageLabels === true
  );
}

/**
 * SAN-03: the html-labels plugin does not read the core `imageLabels` option.
 * Its `resources.missing` preloads every label `<img src>` (document
 * `createElement('img'); img.src = url`) and its `label.box` mounts the tag as
 * HTML. Wrap the extension so that, unless `imageLabels` is explicitly true,
 * image labels are declined (core draws them as escaped SVG text) and no
 * image resource is ever preloaded. Non-image HTML labels keep the browser
 * parity the plugin provides.
 */
export function guardHtmlLabelsImagePolicy(plugin: HtmlLabelsPlugin): HtmlLabelsPlugin {
  const { resources, label } = plugin;
  const guardedResources = resources
    ? {
        ...resources,
        missing: ((parse, request) => {
          const needed = resources.missing(parse, request);
          return imageLabelsEnabled(request.config)
            ? needed
            : needed.filter(resource => resource.kind !== 'image');
        }) satisfies NonNullable<HtmlLabelsPlugin['resources']>['missing'],
      }
    : resources;
  const guardedLabel = label
    ? {
        ...label,
        box: ((raw, request, ctx) => {
          if (!imageLabelsEnabled(ctx.config) && RE_IMAGE_LABEL_TAG.test(raw)) {
            return undefined;
          }
          return label.box(raw, request, ctx);
        }) satisfies NonNullable<HtmlLabelsPlugin['label']>['box'],
      }
    : label;
  return { ...plugin, resources: guardedResources, label: guardedLabel };
}

let registration: Promise<void> | null = null;
// Set once the html-labels plugin is registered; stays null under jsdom.
let mountHtmlLabelsFn: MountHtmlLabels | null = null;

export function ensureMermaidPlugins(mermaidLike: MermaidLike): Promise<void> {
  if (!registration) {
    registration = (async () => {
      const [
        { htmlLabels, mountHtmlLabels },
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
        ...(isJsdom ? [] : [guardHtmlLabelsImagePolicy(htmlLabels)]),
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
      if (!isJsdom) mountHtmlLabelsFn = mountHtmlLabels;
    })().catch(error => {
      // A rejected registration must be retried by the next render: drop the
      // cached promise and the mount helper so nothing looks registered.
      registration = null;
      mountHtmlLabelsFn = null;
      throw error;
    });
  }
  return registration;
}

/**
 * Swap the html-labels placeholders under `root` for the label HTML and return
 * how many were swapped (0 when the plugin is not registered).
 *
 * `root` must be in the live document: the plugin reads the computed fill of
 * each placeholder. The result is new markup, so the caller sanitises it.
 */
export function mountRenderedHtmlLabels(root: Element): number {
  return mountHtmlLabelsFn ? mountHtmlLabelsFn(root) : 0;
}

/** Test-only: reset the session registration cache. */
export function __resetMermaidPluginsForTests(): void {
  registration = null;
  mountHtmlLabelsFn = null;
}
