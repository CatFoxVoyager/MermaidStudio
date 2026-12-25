import mermaid from 'mermaid';
import { LIMITS, validateDiagramContent } from '@/utils/validation';
import {
  deriveThemeVariables,
  deriveThemeVariablesForDiagramType,
  extractThemeIdFromContent,
} from '@/constants/themeDerivation';
import { getThemeById } from '@/constants/themes';
import { sanitizeCssValue, sanitizeMermaidSVG } from '@/utils/sanitization';
import { ensureGoogleFontsForFamily } from '@/utils/fontInjection';
import { detectDiagramType } from './diagramType';
import { ensureMermaidPlugins, mountRenderedHtmlLabels } from './plugins';
import { injectScopedThemeCss, normalizeRenderInput } from './themeCss';
import { log } from '@/utils/logger';
import {
  collectFlowchartEdgePaths,
  extractPathIdSuffix,
  resolveEdgeDataId,
} from '@/utils/svgEdgeMatching';
import type { DiagramLook, DiagramType, MermaidBuiltinTheme, MermaidTheme } from '@/types';

// The html-labels plugin aliases v12's `htmlLabels` key at runtime (its config
// fragment owns `html.labels`), but the published InitializeConfig type does not
// surface it. Keep the alias typed locally instead of casting at the call site.
type MermaidInitConfig = Parameters<typeof mermaid.initialize>[0] & {
  htmlLabels?: boolean;
  imageLabels?: boolean;
  handDrawn?: boolean;
  handDrawnSeed?: number;
};

export type { MermaidBuiltinTheme };

const FAMILY_SCOPED_THEME_TYPES: ReadonlySet<DiagramType> = new Set<DiagramType>([
  'ishikawa',
  'radar',
  'treemap',
  'eventmodeling',
  'venn',
  'treeView',
  'wardley',
  'cynefin',
  'railroad',
  'swimlane',
  'agentflow',
  'xyChart',
]);

let currentTheme: 'dark' | 'light' = 'light';
let currentMermaidTheme: MermaidBuiltinTheme = 'base';
let currentDefaultLook: DiagramLook = 'neo';
let defaultTheme: MermaidTheme | null = null;
let diagramTheme: MermaidTheme | null = null;
let lastInitSignature: string | null = null;

// The first post-successful-registration initialize must bypass the signature
// cache so the plugin config fragments (htmlLabels alias, layouts) actually apply.
let pluginConfigApplied = false;

// bindFunctions returned by mermaid.render must run after the sanitized SVG is
// inserted into the DOM (html-labels/interaction plugins). The registry keys by
// the root SVG id; bindRenderedSvgIn is called by the preview after insertion.
const bindFunctionsBySvgId = new Map<string, (element: Element) => void>();

export function bindRenderedSvgIn(root: ParentNode): void {
  root.querySelectorAll<SVGSVGElement>('svg[id]').forEach(svg => {
    const bind = bindFunctionsBySvgId.get(svg.id);
    if (!bind) return;
    bindFunctionsBySvgId.delete(svg.id);
    try {
      bind(svg.parentElement ?? svg);
    } catch {
      // Best-effort: rendering and sanitisation already succeeded.
    }
  });
}

const YAML_EDGE_LABEL_BG_RE = /edgeLabelBackground:\s*['"]?([^'"\n]+)/;
const INIT_EDGE_LABEL_BG_RE = /'edgeLabelBackground'\s*:\s*'([^']+)'/;
const YAML_FRONTMATTER_BLOCK_RE = /^---[\t ]*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const YAML_EXPLICIT_THEME_RE = /(?:^|\n)\s*theme\s*:/;
const YAML_THEME_VARS_SECTION_RE = /(?:^|\n)(\s*)themeVariables\s*:\s*(?:\r?\n|$)/;
const YAML_STEP_NUMBERS_TRUE_RE = /(?:^|\n)\s*stepNumbers\s*:\s*true\b/;
const YAML_FONT_FAMILY_RE = /(?:^|\n)\s*fontFamily\s*:\s*(?:'([^'\n]+)'|"([^"\n]+)"|([^\r\n#]+))/;
const INIT_HAS_THEME_RE = /['"]?(?:theme|themeVariables)['"]?\s*:/;
const INIT_FONT_FAMILY_RE = /['"]?fontFamily['"]?\s*:\s*(?:'([^']+)'|"([^"]+)")/;
const NON_COLOR_TV_KEYS = new Set([
  'fontFamily',
  'fontSize',
  'useGradient',
  'gradientStart',
  'gradientStop',
]);
const SVG_NS = 'http://www.w3.org/2000/svg';

function yamlHasColorThemeVariables(fmBody: string): boolean {
  const m = fmBody.match(YAML_THEME_VARS_SECTION_RE);
  if (!m || m.index === undefined) return false;
  const baseIndent = m[1].length;
  const after = fmBody.slice(m.index + m[0].length).split(/\r?\n/);
  for (const line of after) {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith('#')) continue;
    const indent = line.match(/^\s*/)?.[0].length ?? 0;
    if (indent <= baseIndent) break;
    const keyMatch = trimmedLine.match(/^['"]?([A-Za-z0-9_.-]+)['"]?\s*:/);
    if (keyMatch && !NON_COLOR_TV_KEYS.has(keyMatch[1])) {
      return true;
    }
  }
  return false;
}

function contentDefinesCustomTheme(trimmed: string): boolean {
  if (trimmed.startsWith('---')) {
    const fm = trimmed.match(YAML_FRONTMATTER_BLOCK_RE);
    if (!fm) return false;
    return YAML_EXPLICIT_THEME_RE.test(fm[1]) || yamlHasColorThemeVariables(fm[1]);
  }
  if (trimmed.startsWith('%%{init:')) {
    const endIdx = trimmed.indexOf('}%%');
    const block = endIdx !== -1 ? trimmed.slice(0, endIdx) : trimmed;
    return INIT_HAS_THEME_RE.test(block);
  }
  return false;
}

function extractCustomFontFamily(trimmed: string): string | null {
  if (trimmed.startsWith('---')) {
    const fm = trimmed.match(YAML_FRONTMATTER_BLOCK_RE);
    if (!fm) return null;
    const m = fm[1].match(YAML_FONT_FAMILY_RE);
    const raw = (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
    return raw.length > 0 ? raw : null;
  }
  if (trimmed.startsWith('%%{init:')) {
    const endIdx = trimmed.indexOf('}%%');
    const block = endIdx !== -1 ? trimmed.slice(0, endIdx) : trimmed;
    const m = block.match(INIT_FONT_FAMILY_RE);
    const raw = (m?.[1] ?? m?.[2] ?? '').trim();
    return raw.length > 0 ? raw : null;
  }
  return null;
}

function injectCustomFontIntoSvg(svgStr: string, fontFamily: string): string {
  const safeFont = sanitizeCssValue(fontFamily).trim();
  if (!safeFont || typeof document === 'undefined') return svgStr;
  const isRecursive = /\brecursive\b/i.test(safeFont);
  const variationRule = isRecursive ? ' font-variation-settings: "CASL" 1, "CRSV" 1;' : '';
  const tpl = document.createElement('template');
  tpl.innerHTML = svgStr;
  const svgEl = tpl.content.querySelector('svg');
  if (!svgEl) return svgStr;
  const styleEl = document.createElementNS(SVG_NS, 'style');
  styleEl.setAttribute('data-custom-font', '');
  const idSel = svgEl.id ? `#${sanitizeCssValue(svgEl.id)}` : 'svg';
  styleEl.textContent = `${idSel}, ${idSel} *, ${idSel} foreignObject div, ${idSel} foreignObject span, ${idSel} foreignObject p, ${idSel} text, ${idSel} tspan { font-family: ${safeFont} !important;${variationRule} }`;
  svgEl.insertBefore(styleEl, svgEl.firstChild);
  return svgEl.outerHTML;
}

function contentRequestsStepNumbers(trimmed: string): boolean {
  if (!trimmed.startsWith('---')) return false;
  const fm = trimmed.match(YAML_FRONTMATTER_BLOCK_RE);
  return fm ? YAML_STEP_NUMBERS_TRUE_RE.test(fm[1]) : false;
}

function samplePointAlongSvgPath(
  pathEl: SVGPathElement,
  fraction: number
): { x: number; y: number } | null {
  try {
    if (
      typeof pathEl.getTotalLength === 'function' &&
      typeof pathEl.getPointAtLength === 'function'
    ) {
      const len = pathEl.getTotalLength();
      if (Number.isFinite(len) && len > 0) {
        const pt = pathEl.getPointAtLength(len * fraction);
        if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
          return { x: pt.x, y: pt.y };
        }
      }
    }
  } catch {
    // Fallback to `d` coordinate parsing below (e.g. non-layout / jsdom environments)
  }
  const d = pathEl.getAttribute('d') ?? '';
  const nums = Array.from(d.matchAll(/-?\d+(?:\.\d+)?/g), m => Number(m[0]));
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) {
      pts.push({ x: nums[i], y: nums[i + 1] });
    }
  }
  if (pts.length === 0) return null;
  if (pts.length === 1) return pts[0];
  const targetIdx = Math.min(pts.length - 2, Math.max(0, Math.floor((pts.length - 1) * fraction)));
  const localT = (pts.length - 1) * fraction - targetIdx;
  const a = pts[targetIdx];
  const b = pts[targetIdx + 1];
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

function injectAutoStepBadges(svgStr: string, isDark: boolean): string {
  if (typeof document === 'undefined' || !svgStr.includes('flowchart-link')) {
    return svgStr;
  }
  const tpl = document.createElement('template');
  tpl.innerHTML = svgStr;
  const svgEl = tpl.content.querySelector('svg');
  if (!svgEl) return svgStr;

  // Respect native Mermaid step badges whenever edges explicitly declare `step: N`
  if (svgEl.querySelector('.edge-step-badge')) {
    return svgStr;
  }

  const paths = collectFlowchartEdgePaths(svgEl);
  if (paths.length === 0) return svgStr;

  // Detect which edges carry a non-empty label so badges avoid midpoint label collisions.
  // v13 emits labels only for labelled edges (sparse, keyed by data-id): a
  // positional index would attach a labelled edge's fraction to another edge.
  const labelEls = Array.from(svgEl.querySelectorAll('.edgeLabels .edgeLabel'));
  const labelsHaveDataIds = labelEls.some(el =>
    Boolean(el.getAttribute('data-id') || resolveEdgeDataId(el))
  );
  const labeledIndices = new Set<number>();
  const labeledDataIds = new Set<string>();
  labelEls.forEach((el, idx) => {
    if ((el.textContent ?? '').trim().length === 0) return;
    const dataId = el.getAttribute('data-id') || resolveEdgeDataId(el);
    if (dataId) {
      labeledDataIds.add(dataId);
    } else {
      labeledIndices.add(idx);
    }
  });
  const isLabeledEdge = (pathEl: Element, idx: number): boolean => {
    if (!labelsHaveDataIds) return labeledIndices.has(idx);
    const dataId = resolveEdgeDataId(pathEl);
    if (!dataId) return false;
    if (labeledDataIds.has(dataId)) return true;
    const suffix = extractPathIdSuffix(dataId);
    return suffix !== null && labeledDataIds.has(suffix);
  };

  const rootGroup = svgEl.querySelector('g.root') ?? svgEl;
  const layer = document.createElementNS(SVG_NS, 'g');
  layer.setAttribute('class', 'edge-step-badges');

  const badgeFill = isDark ? '#0f766e' : '#0d7377';
  const badgeStroke = isDark ? '#111827' : '#ffffff';

  let added = 0;
  paths.forEach((pathEl, idx) => {
    // Place at 22% along the path when the edge carries a midpoint label, else at 50%
    const fraction = isLabeledEdge(pathEl, idx) ? 0.22 : 0.5;
    const pos = samplePointAlongSvgPath(pathEl as SVGPathElement, fraction);
    if (!pos) return;

    const stepNum = idx + 1;
    const radius = stepNum >= 100 ? 12 : stepNum >= 10 ? 10.5 : 9.5;
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'edge-step-badge');
    g.setAttribute('transform', `translate(${pos.x.toFixed(1)},${pos.y.toFixed(1)})`);
    g.setAttribute('pointer-events', 'none');
    g.setAttribute('data-step', String(stepNum));

    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('r', String(radius));
    circle.setAttribute('fill', badgeFill);
    circle.setAttribute('stroke', badgeStroke);
    circle.setAttribute('stroke-width', '1.5');

    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('font-size', '10');
    text.setAttribute('font-weight', '700');
    text.setAttribute('font-family', 'Inter, system-ui, sans-serif');
    text.setAttribute('fill', '#ffffff');
    text.textContent = String(stepNum);

    g.appendChild(circle);
    g.appendChild(text);
    layer.appendChild(g);
    added++;
  });

  if (added === 0) return svgStr;
  rootGroup.appendChild(layer);
  return svgEl.outerHTML;
}

function doInit(
  theme: 'dark' | 'light',
  useBase: boolean,
  mermaidTheme?: MermaidBuiltinTheme,
  diagramType?: DiagramType,
  maxTextSize?: number,
  force = false,
  handDrawn = false,
  handDrawnSeed?: number,
  themeOverride: MermaidBuiltinTheme | null = null
) {
  const isDark = theme === 'dark';

  const activeTheme = diagramTheme ?? defaultTheme;
  const isNative = Boolean(!useBase && activeTheme?.isNativeMermaidTheme && activeTheme.baseTheme);
  const resolvedMermaidTheme: MermaidBuiltinTheme =
    themeOverride ??
    (isNative
      ? activeTheme!.baseTheme!
      : (mermaidTheme ?? (useBase ? 'base' : isDark ? 'dark' : 'default')));

  // Mermaid Wardley maps do not support handDrawn look; gracefully fall back to 'neo'.
  const effectiveLook: DiagramLook =
    diagramType === 'wardley' && currentDefaultLook === 'handDrawn' ? 'neo' : currentDefaultLook;

  const resolvedMaxTextSize = maxTextSize ?? LIMITS.MAX_DIAGRAM_SIZE;
  const useCustomThemeVars = Boolean(!useBase && activeTheme && !isNative);
  const themeFamilyKey =
    useCustomThemeVars && diagramType && FAMILY_SCOPED_THEME_TYPES.has(diagramType)
      ? diagramType
      : '';
  const coreColorsKey =
    useCustomThemeVars && activeTheme ? JSON.stringify(activeTheme.coreColors) : '';

  const initSignature = `${isDark ? 1 : 0}|${resolvedMermaidTheme}|${effectiveLook}|${resolvedMaxTextSize}|${useCustomThemeVars ? 1 : 0}|${themeFamilyKey}|${coreColorsKey}|${handDrawn ? 1 : 0}|${handDrawnSeed ?? ''}`;
  if (!force && initSignature === lastInitSignature) {
    return;
  }

  let themeVars: Record<string, unknown> | undefined;
  if (useCustomThemeVars && activeTheme) {
    // Use family-scoped derivation (preserving nested objects & contrast-safe
    // overrides) for the 10 new families + radar/xyChart while keeping the
    // legacy 8 theme-matrix families bound directly to deriveThemeVariables.
    themeVars =
      diagramType && FAMILY_SCOPED_THEME_TYPES.has(diagramType)
        ? deriveThemeVariablesForDiagramType(activeTheme.coreColors, isDark, diagramType)
        : deriveThemeVariables(activeTheme.coreColors, isDark);
  } else if (!useBase) {
    // Fallback / native Mermaid theme: let Mermaid's built-in theme stylesheet paint natively
    themeVars = undefined;
  }
  // When useBase is true, don't pass themeVariables (frontmatter controls theming)

  const initConfig: MermaidInitConfig = {
    startOnLoad: false,
    theme: resolvedMermaidTheme,
    layout: 'dagre', // v11-default pin — kept valid in v13 (probe: no warning)
    darkMode: isDark,
    // SAN-02 (52-03): strict is the only security level the app ever passes;
    // diagram text cannot override integrator-only options (linkSchemes).
    securityLevel: 'strict',
    linkSchemes: ['http', 'https', 'mailto'],
    // SAN-03 (52-03): imageLabels is off by default — markdown/HTML image
    // labels do not load. The html-labels plugin ignores this core option, so
    // plugins.ts wraps it (guardHtmlLabelsImagePolicy) to decline image labels
    // and their preloads before measurement. `img` shape nodes still emit their
    // own <image> element from their explicit data URI, so image shapes keep
    // working.
    imageLabels: false,
    limits: { maxSourceLength: resolvedMaxTextSize },
    // FEAT-02 (53-02): drawn elements carry `data-ast` for preview click-to-source.
    // sanitizeMermaidSVG preserves data attributes (DOMPurify default) and
    // MERMAID_FORBIDDEN_ATTRS does not list `data-ast`. The option is a constant
    // `true`, so it deliberately does not enter initSignature.
    output: { dataAst: true },
    // v13 theme specs own the default font family and size (Arimo stack for
    // classic/indigo/neo, Recursive for redux; 16px classic family vs 14px).
    // Inter remains available as an explicit themeVariables fontFamily choice.
    flowchart: { curve: 'basis', padding: 20, useMaxWidth: false, wrappingWidth: 200 }, // v11-default pin — v12 lowers wrappingWidth to 120, freezing node width so bigger fonts grow node height instead of width
    sequence: { useMaxWidth: true, actorMargin: 50 },
    swimlane: { layout: 'swimlane' },
    ...(handDrawn ? { handDrawn: true } : {}),
    ...(handDrawn && handDrawnSeed !== undefined ? { handDrawnSeed } : {}),
    ...(themeVars && { themeVariables: themeVars }),
  };
  mermaid.initialize(initConfig);
  lastInitSignature = initSignature;
}

export function setDefaultLook(look: DiagramLook): void {
  currentDefaultLook = look;
  doInit(currentTheme, false, currentMermaidTheme, undefined, undefined, true);
}

export function getDefaultLook(): DiagramLook {
  return currentDefaultLook;
}

export function initMermaid(
  theme: 'dark' | 'light',
  mermaidTheme?: MermaidBuiltinTheme,
  appDefaultTheme?: MermaidTheme | null
) {
  currentTheme = theme;
  if (mermaidTheme) {
    currentMermaidTheme = mermaidTheme;
  }
  if (appDefaultTheme !== undefined) {
    defaultTheme = appDefaultTheme;
  }
  doInit(theme, false, currentMermaidTheme, undefined, undefined, true);
}

export function setDefaultTheme(theme: MermaidTheme | null) {
  defaultTheme = theme;
  doInit(currentTheme, false, currentMermaidTheme, undefined, undefined, true);
}

export function getDefaultTheme(): MermaidTheme | null {
  return defaultTheme;
}

/**
 * Set a diagram-specific theme for render-time theming.
 * This allows diagrams to have their own theme preference without
 * injecting YAML frontmatter into content.
 */
export function setDiagramTheme(themeId: string | null): void {
  // getThemeById is typed `| undefined` for an unknown id; normalize so the
  // module-level cache keeps its declared `MermaidTheme | null` shape.
  diagramTheme = themeId ? (getThemeById(themeId) ?? null) : null;
}

/**
 * Get the current diagram-specific theme.
 */
export function getDiagramTheme(): MermaidTheme | null {
  return diagramTheme;
}

function extractEdgeLabelTextColor(content: string): string | null {
  if (!content.includes('edgeLabelBackground')) {
    return null;
  }

  // Try YAML frontmatter format first, then fall back to old init directive format
  const yamlMatch = content.match(YAML_EDGE_LABEL_BG_RE);
  const bg = yamlMatch ? yamlMatch[1].trim() : (content.match(INIT_EDGE_LABEL_BG_RE)?.[1] ?? null);
  if (!bg) {
    return null;
  }

  const r = parseInt(bg.slice(1, 3), 16);
  const g = parseInt(bg.slice(3, 5), 16);
  const b = parseInt(bg.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.5 ? '#000000' : '#ffffff';
}

function hasExplicitAncestorColor(el: Element): boolean {
  let curr: Element | null = el;
  while (curr) {
    if ((curr as HTMLElement).style?.color) {
      return true;
    }
    if (curr.classList.contains('edgeLabel')) {
      return false;
    }
    curr = curr.parentElement;
  }
  return false;
}

function fixEdgeLabelTextColor(svgStr: string, textColor: string): string {
  if (!svgStr.includes('edgeLabel')) {
    return svgStr;
  }

  let svgEl: Element | null = null;
  if (typeof document !== 'undefined') {
    const tpl = document.createElement('template');
    tpl.innerHTML = svgStr;
    svgEl = tpl.content.querySelector('svg');
  } else {
    const parser = new DOMParser();
    svgEl = parser.parseFromString(svgStr, 'text/html').querySelector('svg');
  }
  if (!svgEl) {
    return svgStr;
  }

  const labels = svgEl.querySelectorAll(
    'g.edgeLabel text, .edgeLabel span, .edgeLabel p, .html-label.edgeLabel'
  );
  if (labels.length === 0) {
    return svgStr;
  }

  let mutated = false;
  for (let i = 0; i < labels.length; i++) {
    const el = labels[i];
    if (el.tagName.toLowerCase() === 'text') {
      // v13 SVG labels carry the contrast variable on <text fill>; explicit
      // linkStyle colors are literal fills and must survive unchanged.
      const currentFill = (el.getAttribute('fill') || '').trim();
      if (!currentFill || currentFill.startsWith('var(--')) {
        el.setAttribute('fill', textColor);
        mutated = true;
      }
      continue;
    }
    // Preserve per-edge or default `linkStyle ... color:...` set by Mermaid on `.labelBkg` / `.label`
    if (!hasExplicitAncestorColor(el)) {
      (el as HTMLElement).style.color = textColor;
      mutated = true;
    }
  }

  return mutated ? svgEl.outerHTML : svgStr;
}

/** Class of the placeholder that plugin-html-labels leaves in the svg string. */
const HTML_LABEL_PLACEHOLDER_CLASS = 'mermaid-html-label';

/**
 * v13's html-labels plugin returns each label as escaped text in a placeholder,
 * which shows as an empty box until it is mounted in a document. Mount the
 * labels here, once, so that every consumer of the svg string (preview, visual
 * editor, exports, thumbnails) gets visible labels.
 *
 * `svg` must already be sanitised: it is inserted into the live document. The
 * mounted labels are new markup, so the result is sanitised again. That pass
 * writes HTML (`<br>`, not `<br/>`), like every string returned here: the
 * exports get valid XML from postProcessDiagramSvg.
 */
function mountHtmlLabelsInSvg(svg: string, sandbox: HTMLElement): string {
  if (!svg.includes(HTML_LABEL_PLACEHOLDER_CLASS)) return svg;
  sandbox.innerHTML = svg;
  if (mountRenderedHtmlLabels(sandbox) === 0) return svg;
  const mounted = sandbox.querySelector('svg');
  return mounted ? sanitizeMermaidSVG(new XMLSerializer().serializeToString(mounted)) : svg;
}

export async function renderDiagram(
  content: string,
  id: string,
  themeId?: string
): Promise<{ svg: string; error: string | null }> {
  // Validate input before processing
  const validation = validateDiagramContent(content);
  if (!validation.valid) {
    return { svg: '', error: validation.error ?? 'Invalid content' };
  }

  const trimmed = content.trimStart();
  const hasCustomTheme = contentDefinesCustomTheme(trimmed);

  // Set diagram theme: content @theme directive takes priority, then provided themeId
  const contentThemeId = extractThemeIdFromContent(content);
  const effectiveThemeId = contentThemeId ?? themeId;
  if (effectiveThemeId !== undefined) {
    setDiagramTheme(effectiveThemeId);
  } else {
    setDiagramTheme(null);
  }

  const diagramType = detectDiagramType(content);
  const activeTheme = diagramTheme ?? defaultTheme;
  const activeThemeAllowsLegacyLook =
    !activeTheme ||
    (Boolean(activeTheme.isNativeMermaidTheme) &&
      (activeTheme.baseTheme === 'default' || activeTheme.baseTheme === 'dark'));
  const activeThemeIsDark =
    activeTheme?.baseTheme !== undefined
      ? /(?:^|-)dark(?:-|$)/.test(activeTheme.baseTheme)
      : currentTheme === 'dark';
  const {
    cleanContent,
    css: themeCss,
    handDrawn,
    handDrawnSeed,
    themeOverride,
  } = normalizeRenderInput(trimmed, {
    isDark: currentTheme === 'dark',
    diagramType,
    allowLegacyLookOverride: activeThemeAllowsLegacyLook,
    lookDark: activeTheme ? activeThemeIsDark : currentTheme === 'dark',
  });
  const customFontFamily = extractCustomFontFamily(trimmed);
  if (customFontFamily && typeof document !== 'undefined') {
    ensureGoogleFontsForFamily(customFontFamily);
  }
  const requiredMaxTextSize = Math.max(LIMITS.MAX_DIAGRAM_SIZE, trimmed.length + 1024);
  // v13 plugin registration precedes initialize(): plugin config fragments
  // (the htmlLabels alias, layouts) only merge into a config set after the
  // plugin is registered. A rejected registration must not lose the diagram:
  // render without the optional plugins, log once, and let the next render
  // retry (ensureMermaidPlugins clears its cache on failure).
  let pluginsAvailable = false;
  try {
    await ensureMermaidPlugins(mermaid);
    pluginsAvailable = true;
  } catch (error) {
    log.error(
      '[Mermaid Core] Optional plugin registration failed; rendering without plugins',
      error instanceof Error ? error : undefined
    );
  }
  doInit(
    currentTheme,
    hasCustomTheme,
    currentMermaidTheme,
    diagramType,
    requiredMaxTextSize,
    pluginsAvailable && !pluginConfigApplied,
    handDrawn,
    handDrawnSeed,
    themeOverride
  );
  if (pluginsAvailable) pluginConfigApplied = true;

  const safeId = id.replace(/[^a-zA-Z0-9_]/g, '_');
  const sandbox =
    typeof document !== 'undefined' && document.body ? document.createElement('div') : undefined;
  if (sandbox) {
    sandbox.className = 'mermaid-render-sandbox';
    sandbox.setAttribute('aria-hidden', 'true');
    document.body.appendChild(sandbox);
  }
  try {
    // Leading whitespace defeats mermaid's frontmatter detection (it needs
    // column 0): an indented `---` is lexed as an edge token and the render
    // dies with "got LINK" (critique iter-9 P1 — the stored seed shipped
    // with 18 leading spaces). Trim is render-only; the stored content and
    // the code pane keep their original bytes.
    const renderResult = sandbox
      ? await mermaid.render(safeId, cleanContent, sandbox)
      : await mermaid.render(safeId, cleanContent);
    let { svg } = renderResult;
    const { bindFunctions } = renderResult;

    svg = sanitizeMermaidSVG(svg);
    if (sandbox) {
      svg = mountHtmlLabelsInSvg(svg, sandbox);
    }

    if (customFontFamily) {
      svg = injectCustomFontIntoSvg(svg, customFontFamily);
    }

    svg = injectScopedThemeCss(svg, themeCss);

    if (hasCustomTheme) {
      const textColor = extractEdgeLabelTextColor(content);
      if (textColor) {
        svg = fixEdgeLabelTextColor(svg, textColor);
      }
    }

    if (diagramType === 'flowchart' && contentRequestsStepNumbers(trimmed)) {
      svg = injectAutoStepBadges(svg, currentTheme === 'dark');
    }

    if (bindFunctions) {
      bindFunctionsBySvgId.set(safeId, bindFunctions);
    }
    return { svg, error: null };
  } catch (e) {
    // mermaid 12 leaves BOTH the error svg ({safeId}) and its d-prefixed container
    // div (d{safeId}) in the document after a failed render — its internal
    // temp-element cleanup runs only on the success path. Render surfaces pass
    // unique per-render ids (preview_*/export_* + timestamp), so the library's
    // same-id pre-clean never fires across renders; removing both here closes
    // the one-error-svg-plus-empty-div-per-failed-render accumulation observed
    // under v11 and v12 alike (locked by core.test.ts D9/D10 non-remnance tests).
    const el = document.getElementById(safeId);
    if (el) el.remove();
    const container = document.getElementById(`d${safeId}`);
    if (container) container.remove();

    // v13 MermaidError carries a single-line shortMessage on top of the
    // multi-line formatted `message` code frame; prefer the concise form.
    const conciseError =
      e instanceof Error
        ? 'shortMessage' in e && typeof e.shortMessage === 'string'
          ? e.shortMessage
          : e.message
        : String(e);
    // v13 MermaidError exposes line/column as structured fields while the
    // concise message often omits them; append the position so the editor
    // offset logic below keeps working (and the UI shows a line number).
    const errorLine =
      e instanceof Error && 'line' in e && typeof e.line === 'number' ? e.line : null;
    const errorLineSuffix =
      errorLine !== null && trimmed.startsWith('---')
        ? `(line ${errorLine} (absolute))`
        : `(line ${errorLine})`;
    const originalError =
      errorLine !== null && !/(?:line|Line)\s*:?\s*\d+/.test(conciseError)
        ? `${conciseError} ${errorLineSuffix}`
        : conciseError;

    // Adjust line numbers if frontmatter is present
    // Mermaid often starts counting lines after the frontmatter block
    // v13 structured `line` values are already absolute (1-based in the source);
    // only legacy message-embedded line numbers need the frontmatter offset.
    if (errorLine === null && trimmed.startsWith('---')) {
      const lines = content.split('\n');
      let frontmatterEndLine = -1;
      let dashCount = 0;

      for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim() === '---') {
          dashCount++;
          if (dashCount === 2) {
            frontmatterEndLine = i + 1;
            break;
          }
        }
      }

      if (frontmatterEndLine !== -1) {
        // Find "line X" or "line:X" patterns and adjust them
        // Mermaid reports line numbers relative to the start of the diagram body (after frontmatter)
        // We add the frontmatter line count to get the absolute line in the editor
        const adjustedError = originalError.replace(
          /(?:line|Line)\s*:?\s*(\d+)/g,
          (match, lineNum) => {
            const absoluteLine = parseInt(lineNum, 10) + frontmatterEndLine;
            return `line ${absoluteLine} (absolute)`;
          }
        );

        console.debug('[Mermaid Core] Adjusted error lines:', {
          original: originalError,
          adjusted: adjustedError,
          offset: frontmatterEndLine,
        });
        return { svg: '', error: adjustedError };
      }
    }

    return { svg: '', error: originalError };
  } finally {
    sandbox?.remove();
  }
}

export interface AsciiRenderResult {
  text: string;
  warnings: Array<{ code?: string; message?: string }>;
  error: string | null;
}

// App DiagramType names that differ from the Mermaid engine id
// (FEAT-01, 53-02). Any other non-unknown member is passed through as-is.
const ENGINE_DIAGRAM_TYPE: Partial<Record<DiagramType, string>> = {
  erDiagram: 'er',
  requirementDiagram: 'requirement',
  xyChart: 'xychart',
  packetDiagram: 'packet',
  architectureDiagram: 'architecture',
  usecaseDiagram: 'usecase',
  blockDiagram: 'block',
};

let asciiExportCounter = 0;

/**
 * Synchronous ASCII support check used by ExportModal to decide whether the
 * ASCII action rows are rendered (FEAT-01).
 */
export function supportsAsciiFormat(diagramType: DiagramType): boolean {
  if (diagramType === 'unknown') return false;
  return mermaid.supportsFormat(ENGINE_DIAGRAM_TYPE[diagramType] ?? diagramType, 'ascii');
}

/**
 * Render diagram content as plain text through the same validated, normalized
 * and initialized funnel as renderDiagram (FEAT-01). ASCII is produced only by
 * the engine's `format: 'ascii'` text renderer; the app never draws boxes.
 */
export async function renderDiagramAscii(content: string): Promise<AsciiRenderResult> {
  const validation = validateDiagramContent(content);
  if (!validation.valid) {
    return { text: '', warnings: [], error: validation.error ?? 'Invalid content' };
  }

  const trimmed = content.trimStart();
  const diagramType = detectDiagramType(content);
  const { cleanContent, handDrawn, handDrawnSeed, themeOverride } = normalizeRenderInput(trimmed, {
    isDark: currentTheme === 'dark',
    diagramType,
    allowLegacyLookOverride: true,
    lookDark: currentTheme === 'dark',
  });
  const requiredMaxTextSize = Math.max(LIMITS.MAX_DIAGRAM_SIZE, trimmed.length + 1024);
  // Same plugin-before-initialize ordering as renderDiagram: a failed
  // registration must not lose the text render.
  let pluginsAvailable = false;
  try {
    await ensureMermaidPlugins(mermaid);
    pluginsAvailable = true;
  } catch (error) {
    log.error(
      '[Mermaid Core] Optional plugin registration failed; rendering ASCII without plugins',
      error instanceof Error ? error : undefined
    );
  }
  doInit(
    currentTheme,
    false,
    currentMermaidTheme,
    diagramType,
    requiredMaxTextSize,
    pluginsAvailable && !pluginConfigApplied,
    handDrawn,
    handDrawnSeed,
    themeOverride
  );
  if (pluginsAvailable) pluginConfigApplied = true;

  const safeId = `export_ascii_${Date.now()}_${++asciiExportCounter}`;
  try {
    const result = await mermaid.render(safeId, cleanContent, { format: 'ascii' });
    return {
      text: result.text ?? '',
      warnings: (result.warnings ?? []).map(w => ({ code: w.code, message: w.message })),
      error: null,
    };
  } catch (e) {
    if (typeof document !== 'undefined') {
      const el = document.getElementById(safeId);
      if (el) el.remove();
      const container = document.getElementById(`d${safeId}`);
      if (container) container.remove();
    }
    // v13 MermaidError carries a concise single-line shortMessage.
    const conciseError =
      e instanceof Error
        ? 'shortMessage' in e && typeof e.shortMessage === 'string'
          ? e.shortMessage
          : e.message
        : String(e);
    return { text: '', warnings: [], error: conciseError };
  }
}

export interface AstRange {
  start: number;
  end: number;
}

interface AstNodeLike {
  id?: unknown;
  range?: { start?: unknown; end?: unknown };
  children?: unknown;
}

// Opener of an embedded diagram block (`mermaid seq {` or
// `mermaid seq["Title"] {`). Recognizes the AST node that owns the block so
// its base id — the id the renderer emits on the embed frame — can override
// an earlier mention of the same id.
const EMBEDDED_BLOCK_OPENING_RE = /^\s*mermaid\s+[^\s{[]+(?:\s*\[[^\n\]]*\])?\s*\{/;

/**
 * Build the AST id -> source UTF-16 range map from `mermaid.prepare`
 * (FEAT-02). Returns null on validation failure, prepare rejection, a missing
 * AST or an empty map; callers fall back silently and never surface UI.
 *
 * Ranges index the ORIGINAL content with line endings LF-normalized — never
 * `normalizeRenderInput` output, which rewrites/trims frontmatter lines and
 * would shift every offset. LF normalization is required because
 * `mermaid.prepare` counts `\r` characters in its input while CodeMirror's
 * editor document is LF-normalized (WR-03); parsing the normalized source
 * keeps every range in the editor coordinate space. The walk is iterative so
 * adversarial AST depth cannot overflow the stack, and it accepts only string
 * ids with finite in-bounds half-open ranges (first occurrence wins on
 * duplicate ids; an embedded-block node additionally maps its base id to the
 * block range, because the renderer emits the base id on the embed frame even
 * when the host mentioned the id earlier — CR-01).
 */
export async function prepareAstMap(content: string): Promise<Map<string, AstRange> | null> {
  if (content.trim().length === 0) return null;
  if (!validateDiagramContent(content).valid) return null;
  const normalized = content.replace(/\r\n?/g, '\n');
  try {
    const prepared = await mermaid.prepare(normalized);
    const ast: AstNodeLike | undefined = prepared.parse?.ast;
    if (!ast) return null;
    const map = new Map<string, AstRange>();
    const stack: AstNodeLike[] = [ast];
    while (stack.length > 0) {
      const node = stack.pop() as AstNodeLike;
      const { id, range } = node;
      if (
        typeof id === 'string' &&
        id.length > 0 &&
        range !== undefined &&
        typeof range.start === 'number' &&
        typeof range.end === 'number' &&
        Number.isFinite(range.start) &&
        Number.isFinite(range.end) &&
        range.start >= 0 &&
        range.end >= range.start &&
        range.end <= normalized.length
      ) {
        const entry = { start: range.start, end: range.end };
        if (EMBEDDED_BLOCK_OPENING_RE.test(normalized.slice(range.start, range.end))) {
          // The renderer emits the embedded frame under the base id (e.g.
          // n:seq), which mermaid's AST may instead assign to an earlier
          // mention of that id; the block range must win.
          map.set(id.replace(/@\d+$/, ''), entry);
        }
        if (!map.has(id)) {
          map.set(id, entry);
        }
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) {
          if (child !== null && typeof child === 'object') {
            stack.push(child as AstNodeLike);
          }
        }
      }
    }
    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

// detectDiagramType moved to ./diagramType (29-02, PERF-01): the pure
// parser must stay importable without the mermaid runtime. Re-exported
// here so lazy-path consumers (PreviewPanel, DiagramColorsPanel) keep
// compiling unchanged.
export { detectDiagramType } from './diagramType';
