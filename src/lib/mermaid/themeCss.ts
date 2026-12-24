/**
 * Authored theme CSS support for Mermaid 13.
 *
 * Mermaid 13 removed `themeCSS` (the engine emits no author stylesheet) and
 * `look`. This module owns the pure render-input normalization (extracting
 * authored CSS and legacy keys from frontmatter/init directives) plus the
 * sanitizer and DOM post-sanitize injector that scopes every rule to the SVG
 * root id.
 *
 * This module must stay independent of `mermaid` and `themeDerivation`.
 */
import { sanitizeCssValue } from '@/utils/sanitization';
import type { DiagramType, MermaidBuiltinTheme } from '@/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface RenderNormalizationOptions {
  isDark: boolean;
  diagramType?: DiagramType;
}

export interface NormalizedRenderInput {
  cleanContent: string;
  css: string;
  handDrawn: boolean;
  handDrawnSeed: number | undefined;
  themeOverride: MermaidBuiltinTheme | null;
}

interface FrontmatterEntry {
  path: string[];
  value: string;
  line: number;
}

interface FrontmatterScan {
  entries: FrontmatterEntry[];
  lines: string[];
  /** Line indexes (full-line indexes into `lines`) that must be commented out. */
  strippedLines: Set<number>;
  /** Normalized lines with stripped entries replaced by YAML comments. */
  cleanedLines: string[];
}

function splitContentLines(content: string): string[] {
  return content.split('\n');
}

function findFrontmatterRange(lines: string[]): { open: number; close: number } | null {
  if (lines.length === 0) return null;
  if (!/^---[ \t]*\r?$/.test(lines[0])) return null;
  for (let i = 1; i < lines.length; i++) {
    if (/^---[ \t]*\r?$/.test(lines[i])) {
      return { open: 0, close: i };
    }
  }
  return null;
}

function parseKeyLine(
  line: string
): { indent: number; key: string; rest: string } | null {
  const withoutCr = line.replace(/\r$/, '');
  const trimmed = withoutCr.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (trimmed.startsWith('- ') || trimmed === '---') return null;
  const indent = withoutCr.match(/^[ \t]*/)?.[0].length ?? 0;
  const match = trimmed.match(
    /^(?:'((?:''|[^'])*)'|"((?:\\.|[^"\\])*)"|([A-Za-z0-9_.-]+)):\s?(.*)$/
  );
  if (!match) return null;
  let key: string;
  if (match[1] !== undefined) {
    key = match[1].replace(/''/g, "'");
  } else if (match[2] !== undefined) {
    try {
      key = String(JSON.parse(`"${match[2]}"`));
    } catch {
      key = match[2];
    }
  } else {
    key = match[3];
  }
  return { indent, key, rest: match[4] ?? '' };
}

/**
 * Decode a YAML scalar the way `objectToYaml` writes it: single-quoted values
 * unescape `''` to `'`, and JSON double-quoted values (used for strings with
 * newlines) are decoded with JSON.parse with a quote-stripping fallback.
 */
function decodeYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Fall through to the raw outer-quote slice for non-JSON escapes.
    }
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function commentOutLine(line: string): string {
  const cr = line.endsWith('\r') ? '\r' : '';
  const indent = line.match(/^[ \t]*/)?.[0] ?? '';
  return `${indent}#${cr}`;
}

function scanFrontmatter(lines: string[], range: { open: number; close: number }): FrontmatterScan {
  const entries: FrontmatterEntry[] = [];
  const stack: Array<{ indent: number; key: string }> = [];

  for (let i = range.open + 1; i < range.close; i++) {
    const parsed = parseKeyLine(lines[i]);
    if (!parsed) continue;
    while (stack.length > 0 && stack[stack.length - 1].indent >= parsed.indent) {
      stack.pop();
    }
    const path = stack.map(item => item.key).concat(parsed.key);
    if (parsed.rest.trim() === '') {
      stack.push({ indent: parsed.indent, key: parsed.key });
      continue;
    }
    entries.push({ path, value: decodeYamlScalar(parsed.rest), line: i });
  }

  return {
    entries,
    lines,
    strippedLines: new Set<number>(),
    cleanedLines: [...lines],
  };
}

function firstNonEmpty(...values: Array<string | undefined>): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

function extractFrontmatterCss(scan: FrontmatterScan): {
  css: string;
  cleanContent: string;
} {
  let sibling: string | undefined;
  let legacy: string | undefined;

  for (const entry of scan.entries) {
    if (entry.path.length === 1 && entry.path[0] === 'themeCSS') {
      sibling = entry.value;
      scan.strippedLines.add(entry.line);
    } else if (
      entry.path.length === 2 &&
      entry.path[0] === 'config' &&
      entry.path[1] === 'themeCSS'
    ) {
      legacy = entry.value;
      scan.strippedLines.add(entry.line);
    }
  }

  for (const index of scan.strippedLines) {
    scan.cleanedLines[index] = commentOutLine(scan.lines[index]);
  }

  return { css: firstNonEmpty(sibling, legacy), cleanContent: scan.cleanedLines.join('\n') };
}

/**
 * Normalize diagram content before `mermaid.render`: extract authored CSS and
 * strip removed keys from the render copy while preserving the line count so
 * reported error line numbers still match the editor.
 */
export function normalizeRenderInput(
  content: string,
  _options: RenderNormalizationOptions
): NormalizedRenderInput {
  const lines = splitContentLines(content);
  const range = findFrontmatterRange(lines);
  let css = '';
  let cleanContent = content;

  if (range) {
    const scan = scanFrontmatter(lines, range);
    const result = extractFrontmatterCss(scan);
    css = result.css;
    cleanContent = result.cleanContent;
  }

  return {
    cleanContent,
    css,
    handDrawn: false,
    handDrawnSeed: undefined,
    themeOverride: null,
  };
}

/**
 * Sanitize authored CSS and scope every selector to the SVG root id.
 * Rejects the whole block when it contains a less-than character.
 */
export function sanitizeThemeCss(css: string, svgId: string): string {
  if (!css) return '';
  if (css.includes('<')) return '';
  const rootSelector = svgId ? `#${sanitizeCssValue(svgId)}` : 'svg';
  const rules: string[] = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = ruleRe.exec(css)) !== null) {
    const rawSelector = match[1].trim();
    const body = match[2].trim();
    if (!rawSelector) continue;
    const scopedSelectors = rawSelector
      .split(',')
      .map(selector => selector.trim())
      .filter(Boolean)
      .map(selector => `${rootSelector} ${selector}`);
    if (scopedSelectors.length === 0) continue;
    rules.push(`${scopedSelectors.join(', ')} { ${body} }`);
  }
  return rules.join('\n');
}

/**
 * Inject sanitized, root-scoped authored CSS into a rendered SVG using DOM
 * APIs as a `<style data-theme-css>` first child, then serialize. Runs after
 * every sanitize pass so the style survives in the final string.
 */
export function injectScopedThemeCss(svg: string, css: string): string {
  if (typeof document === 'undefined' || !css) return svg;
  const tpl = document.createElement('template');
  tpl.innerHTML = svg;
  const svgEl = tpl.content.querySelector('svg');
  if (!svgEl) return svg;
  const scoped = sanitizeThemeCss(css, svgEl.id ?? '');
  if (!scoped) return svg;
  const styleEl = document.createElementNS(SVG_NS, 'style');
  styleEl.setAttribute('data-theme-css', '');
  styleEl.textContent = scoped;
  svgEl.insertBefore(styleEl, svgEl.firstChild);
  return svgEl.outerHTML;
}
