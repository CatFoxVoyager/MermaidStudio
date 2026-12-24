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

/** Section paths the hand-drawn plugin registers `look` aliases for. */
const KNOWN_LOOK_SECTIONS = new Set([
  'flowchart',
  'swimlane',
  'agentflow',
  'sequence',
  'gantt',
  'journey',
  'timeline',
  'class',
  'state',
  'er',
  'pie',
  'quadrantChart',
  'xyChart',
  'requirement',
  'architecture',
  'mindmap',
  'ishikawa',
  'treemap',
  'kanban',
  'gitGraph',
  'c4',
  'c4beta',
  'sankey',
  'packet',
  'block',
  'eventmodeling',
  'treeView',
  'radar',
  'usecase',
  'venn',
  'wardley-beta',
  'cynefin',
  'railroad',
]);

export interface RenderNormalizationOptions {
  isDark: boolean;
  diagramType?: DiagramType;
  /** When false, legacy look classic/neo never overrides an explicit active theme. */
  allowLegacyLookOverride?: boolean;
  /** Polarity used for the legacy look theme pair; defaults to isDark. */
  lookDark?: boolean;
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

function asBoolean(value: string): boolean {
  return value.trim().toLowerCase() === 'true';
}

function parseSeedValue(value: number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  const n = typeof value === 'number' ? value : Number(value.trim());
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return undefined;
  return n;
}

function isLookEntry(path: string[], key: string): boolean {
  if (key !== 'look') return false;
  if (path.length === 1) return true;
  if (path.length === 2 && path[0] === 'config') return true;
  if (path.length === 3 && path[0] === 'config' && KNOWN_LOOK_SECTIONS.has(path[1])) return true;
  return false;
}

function isRootLookEntry(path: string[]): boolean {
  return (
    (path.length === 1 && path[0] === 'look') ||
    (path.length === 2 && path[0] === 'config' && path[1] === 'look')
  );
}

function isRootConfigEntry(path: string[], key: string): boolean {
  return (
    (path.length === 1 && path[0] === key) ||
    (path.length === 2 && path[0] === 'config' && path[1] === key)
  );
}

interface InitPropertyRecord {
  path: string[];
  key: string;
  stringValue?: string;
  booleanValue?: boolean;
  numberValue?: number;
  start: number;
  end: number;
}

/** Tolerant JSON-like parser for the object inside `%%{init: ...}%%`. */
class InitDirectiveParser {
  props: InitPropertyRecord[] = [];
  private pos = 0;

  constructor(private readonly text: string) {}

  parse(): boolean {
    this.skipWs();
    if (this.text[this.pos] !== '{') return false;
    return this.parseObject([]);
  }

  private skipWs(): void {
    while (this.pos < this.text.length && /\s/.test(this.text[this.pos])) this.pos++;
  }

  private parseObject(path: string[]): boolean {
    if (this.text[this.pos] !== '{') return false;
    this.pos++;
    this.skipWs();
    if (this.text[this.pos] === '}') {
      this.pos++;
      return true;
    }
    while (this.pos < this.text.length) {
      this.skipWs();
      if (this.pos >= this.text.length) return false;
      if (this.text[this.pos] === '}') {
        this.pos++;
        return true;
      }
      const keyStart = this.pos;
      let key: string;
      const ch = this.text[this.pos];
      if (ch === "'" || ch === '"') {
        const quoted = this.parseQuotedString();
        if (!quoted.ok) return false;
        key = quoted.value;
      } else {
        key = this.parseBareToken();
        if (!key) return false;
      }
      this.skipWs();
      if (this.text[this.pos] !== ':') return false;
      this.pos++;
      this.skipWs();
      const info = this.parseValue(path.concat(key));
      if (!info) return false;
      const valueEnd = this.pos;
      this.props.push({
        path: path.concat(key),
        key,
        stringValue: info.stringValue,
        booleanValue: info.booleanValue,
        numberValue: info.numberValue,
        start: keyStart,
        end: valueEnd,
      });
      this.skipWs();
      if (this.text[this.pos] === ',') {
        this.pos++;
        continue;
      }
      if (this.text[this.pos] === '}') {
        this.pos++;
        return true;
      }
      return false;
    }
    return false;
  }

  private parseValue(path: string[]): {
    stringValue?: string;
    booleanValue?: boolean;
    numberValue?: number;
  } | null {
    this.skipWs();
    const ch = this.text[this.pos];
    if (ch === undefined) return null;
    if (ch === '{') return this.parseObject(path) ? {} : null;
    if (ch === '[') return this.parseArray(path) ? {} : null;
    if (ch === "'" || ch === '"') {
      const quoted = this.parseQuotedString();
      return quoted.ok ? { stringValue: quoted.value } : null;
    }
    const bare = this.parseBareToken();
    if (!bare) return null;
    if (bare === 'true' || bare === 'false') {
      return { booleanValue: bare === 'true', stringValue: bare };
    }
    const num = Number(bare);
    if (Number.isFinite(num)) return { numberValue: num, stringValue: bare };
    return { stringValue: bare };
  }

  private parseArray(path: string[]): boolean {
    this.pos++;
    this.skipWs();
    if (this.text[this.pos] === ']') {
      this.pos++;
      return true;
    }
    while (this.pos < this.text.length) {
      if (!this.parseValue(path)) return false;
      this.skipWs();
      if (this.text[this.pos] === ',') {
        this.pos++;
        this.skipWs();
        continue;
      }
      if (this.text[this.pos] === ']') {
        this.pos++;
        return true;
      }
      return false;
    }
    return false;
  }

  private parseQuotedString(): { value: string; ok: boolean } {
    const quote = this.text[this.pos];
    this.pos++;
    let value = '';
    while (this.pos < this.text.length) {
      const ch = this.text[this.pos];
      if (ch === '\\') {
        const next = this.text[this.pos + 1];
        if (next === undefined) return { value, ok: false };
        const escapes: Record<string, string> = {
          n: '\n',
          r: '\r',
          t: '\t',
          '\\': '\\',
          "'": "'",
          '"': '"',
        };
        value += escapes[next] ?? next;
        this.pos += 2;
        continue;
      }
      if (ch === quote) {
        this.pos++;
        return { value, ok: true };
      }
      value += ch;
      this.pos++;
    }
    return { value, ok: false };
  }

  private parseBareToken(): string {
    const start = this.pos;
    while (this.pos < this.text.length && !/[\s,:{}[\]]/.test(this.text[this.pos])) {
      this.pos++;
    }
    return this.text.slice(start, this.pos);
  }
}

interface InitDirectiveFindings {
  output: string;
  css: string;
  rootLook?: string;
  nestedLooks: string[];
  explicitTheme: boolean;
  handDrawn: boolean;
  handDrawnSeed?: number;
}

/** Strip `look`/`themeCSS` properties from init directives without moving lines. */
function processInitDirectives(content: string): InitDirectiveFindings {
  const findings: InitDirectiveFindings = {
    output: content,
    css: '',
    nestedLooks: [],
    explicitTheme: false,
    handDrawn: false,
    handDrawnSeed: undefined,
  };
  const edits: Array<{ start: number; end: number; replacement: string }> = [];
  const directiveRe = /%%\{\s*init\s*:/gi;
  let match: RegExpExecArray | null;

  while ((match = directiveRe.exec(content)) !== null) {
    const innerStart = match.index + match[0].length;
    const closeIndex = content.indexOf('}%%', innerStart);
    if (closeIndex === -1) break;
    const inner = content.slice(innerStart, closeIndex);
    const parser = new InitDirectiveParser(inner);
    if (parser.parse()) {
      const spans: Array<{ start: number; end: number }> = [];
      for (const prop of parser.props) {
        let remove = false;
        if (prop.key === 'look') {
          remove = true;
          if (prop.stringValue !== undefined) {
            const look = prop.stringValue.trim();
            if (prop.path.length === 1) {
              if (findings.rootLook === undefined) findings.rootLook = look;
            } else {
              findings.nestedLooks.push(look);
            }
          }
        } else if (prop.key === 'themeCSS') {
          remove = true;
          if (prop.stringValue !== undefined && findings.css === '') {
            findings.css = prop.stringValue;
          }
        } else if (prop.path.length === 1) {
          if (
            prop.key === 'theme' &&
            prop.stringValue !== undefined &&
            prop.stringValue.trim() !== ''
          ) {
            findings.explicitTheme = true;
          } else if (prop.key === 'handDrawn') {
            if (
              prop.booleanValue === true ||
              (prop.stringValue ?? '').trim().toLowerCase() === 'true'
            ) {
              findings.handDrawn = true;
            }
          } else if (prop.key === 'handDrawnSeed') {
            const seed = parseSeedValue(prop.numberValue ?? prop.stringValue);
            if (seed !== undefined && findings.handDrawnSeed === undefined) {
              findings.handDrawnSeed = seed;
            }
          }
        }
        if (!remove) continue;
        let start = prop.start;
        let end = prop.end;
        let right = end;
        while (right < inner.length && /\s/.test(inner[right])) right++;
        if (inner[right] === ',') {
          end = right + 1;
        } else {
          let left = start - 1;
          while (left >= 0 && /\s/.test(inner[left])) left--;
          if (inner[left] === ',') start = left;
        }
        spans.push({ start, end });
      }

      if (spans.length > 0) {
        const chars = inner.split('');
        for (const span of spans) {
          for (let i = span.start; i < span.end && i < chars.length; i++) {
            if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
          }
        }
        edits.push({ start: innerStart, end: closeIndex, replacement: chars.join('') });
      }
    }
    directiveRe.lastIndex = closeIndex + 3;
  }

  if (edits.length > 0) {
    let output = content;
    for (let i = edits.length - 1; i >= 0; i--) {
      const edit = edits[i];
      output = output.slice(0, edit.start) + edit.replacement + output.slice(edit.end);
    }
    findings.output = output;
  }
  return findings;
}

/**
 * Normalize diagram content before `mermaid.render`: extract authored CSS,
 * map legacy `look` to hand-drawn/theme-family state, and strip removed keys
 * from the render copy while preserving the line count so reported error line
 * numbers still match the editor.
 */
export function normalizeRenderInput(
  content: string,
  options: RenderNormalizationOptions
): NormalizedRenderInput {
  const lines = splitContentLines(content);
  const range = findFrontmatterRange(lines);
  let cleanContent = content;

  let siblingCss: string | undefined;
  let legacyCss: string | undefined;
  let rootLook: string | undefined;
  const sectionLooks: string[] = [];
  let explicitTheme = false;
  let handDrawn = false;
  let handDrawnSeed: number | undefined;

  if (range) {
    const scan = scanFrontmatter(lines, range);
    for (const entry of scan.entries) {
      const path = entry.path;
      const key = path[path.length - 1];
      if (key === 'themeCSS') {
        if (path.length === 1) siblingCss = entry.value;
        else if (path.length === 2 && path[0] === 'config') legacyCss = entry.value;
        else legacyCss = legacyCss ?? entry.value;
        scan.strippedLines.add(entry.line);
        continue;
      }
      if (isLookEntry(path, key)) {
        if (isRootLookEntry(path)) {
          if (rootLook === undefined) rootLook = entry.value.trim();
        } else {
          sectionLooks.push(entry.value.trim());
        }
        scan.strippedLines.add(entry.line);
        continue;
      }
      if (path.length === 2 && path[0] === 'config' && path[1] === 'theme') {
        if (entry.value.trim() !== '') explicitTheme = true;
        continue;
      }
      if (isRootConfigEntry(path, 'handDrawn')) {
        if (asBoolean(entry.value)) handDrawn = true;
        continue;
      }
      if (isRootConfigEntry(path, 'handDrawnSeed')) {
        const seed = parseSeedValue(entry.value);
        if (seed !== undefined) handDrawnSeed = seed;
      }
    }
    for (const index of scan.strippedLines) {
      scan.cleanedLines[index] = commentOutLine(scan.lines[index]);
    }
    cleanContent = scan.cleanedLines.join('\n');
  }

  const init = processInitDirectives(cleanContent);
  cleanContent = init.output;

  const css = firstNonEmpty(siblingCss, legacyCss, init.css);
  const looks = [rootLook, init.rootLook, ...sectionLooks, ...init.nestedLooks].filter(
    (value): value is string => typeof value === 'string' && value.length > 0
  );
  const primaryLook = looks[0];

  let resolvedHandDrawn =
    handDrawn || init.handDrawn || looks.some(look => look === 'handDrawn');
  if (options.diagramType === 'wardley') {
    resolvedHandDrawn = false;
  }

  let themeOverride: MermaidBuiltinTheme | null = null;
  if (!explicitTheme && !init.explicitTheme && options.allowLegacyLookOverride !== false) {
    const darkLook = options.lookDark ?? options.isDark;
    if (primaryLook === 'classic') themeOverride = darkLook ? 'classic-dark' : 'classic';
    else if (primaryLook === 'neo') themeOverride = darkLook ? 'neo-dark' : 'neo';
  }

  return {
    cleanContent,
    css,
    handDrawn: resolvedHandDrawn,
    handDrawnSeed: resolvedHandDrawn ? (handDrawnSeed ?? init.handDrawnSeed) : undefined,
    themeOverride,
  };
}

const EXACT_ROOT_SELECTOR_RE =
  /^(?::root|html|body|svg)((?:::[A-Za-z-]+|:[A-Za-z-]+)(?:\([^()]*\))?)*$/;
const SAFE_DATA_TOKEN_RE = /(?:^|[^a-z0-9_-])data\s*:/i;

/** True when the text carries a NUL or a control character other than tab/LF/CR. */
function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13) continue;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function skipString(text: string, start: number): number {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i + 1;
    i++;
  }
  return text.length;
}

function findMatchingBrace(text: string, openIndex: number): number {
  let depth = 0;
  let i = openIndex;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return -1;
      i = end + 2;
      continue;
    }
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function hasUnsafeDeclaration(body: string): boolean {
  const lower = body.toLowerCase();
  if (/expression\s*\(/i.test(lower)) return true;
  if (/(?:^|[^a-z0-9_-])javascript\s*:/i.test(lower)) return true;
  if (/(?:^|[^a-z0-9_-])vbscript\s*:/i.test(lower)) return true;
  if (/(?:^|[^a-z0-9_-])behavior\s*:/i.test(lower)) return true;
  if (/-moz-binding/.test(lower)) return true;
  if (SAFE_DATA_TOKEN_RE.test(lower)) return true;
  // CSS Images 4 functions accept bare URL strings without a `url(` token.
  if (/(?:^|[^a-z0-9_-])(?:-webkit-)?image-set\s*\(/i.test(lower)) return true;
  if (/(?:^|[^a-z0-9_-])image\s*\(/i.test(lower)) return true;

  const urlRe = /url\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRe.exec(body)) !== null) {
    const start = match.index + match[0].length;
    const close = body.indexOf(')', start);
    if (close === -1) return true;
    let inner = body.slice(start, close).trim();
    if (
      inner.length >= 2 &&
      ((inner.startsWith('"') && inner.endsWith('"')) ||
        (inner.startsWith("'") && inner.endsWith("'")))
    ) {
      inner = inner.slice(1, -1).trim();
    }
    if (!inner.startsWith('#')) return true;
    urlRe.lastIndex = close + 1;
  }
  return false;
}

function splitSelectorList(selectorList: string): string[] {
  const parts: string[] = [];
  let current = '';
  let parens = 0;
  let brackets = 0;
  let quote: string | null = null;
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (quote) {
      current += ch;
      if (ch === '\\' && i + 1 < selectorList.length) {
        current += selectorList[++i];
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') parens++;
    else if (ch === ')') parens = Math.max(0, parens - 1);
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets = Math.max(0, brackets - 1);
    if (ch === ',' && parens === 0 && brackets === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map(part => part.trim()).filter(Boolean);
}

function scopeSingleSelector(selector: string, rootSelector: string): string {
  const trimmed = selector.trim();
  const rootMatch = trimmed.match(EXACT_ROOT_SELECTOR_RE);
  if (rootMatch) return `${rootSelector}${rootMatch[1] ?? ''}`;
  return `${rootSelector} ${trimmed}`;
}

function scopeSelectorList(selectorList: string, rootSelector: string): string {
  return splitSelectorList(selectorList)
    .map(selector => scopeSingleSelector(selector, rootSelector))
    .join(', ');
}

function scanCssRules(text: string, rootSelector: string): string[] | null {
  const rules: string[] = [];
  const length = text.length;
  let i = 0;

  while (i < length) {
    while (i < length && /\s/.test(text[i])) i++;
    if (i >= length) break;
    if (text[i] === '}') return null;
    if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return null;
      i = end + 2;
      continue;
    }

    if (text[i] === '@') {
      const start = i;
      let j = i;
      while (j < length && text[j] !== '{' && text[j] !== ';' && text[j] !== '}') {
        if (text[j] === '"' || text[j] === "'") {
          j = skipString(text, j);
          continue;
        }
        if (text[j] === '/' && text[j + 1] === '*') {
          const end = text.indexOf('*/', j + 2);
          if (end === -1) return null;
          j = end + 2;
          continue;
        }
        j++;
      }
      if (j >= length || text[j] === '}') return null;
      const prelude = text.slice(start, j).trim();
      if (text[j] === ';') {
        // Statement at-rules (@import, @charset, @namespace, ...) are dropped.
        i = j + 1;
        continue;
      }
      const close = findMatchingBrace(text, j);
      if (close === -1) return null;
      const body = text.slice(j + 1, close);
      i = close + 1;
      if (/^@media\b/i.test(prelude)) {
        const inner = scanCssRules(body, rootSelector);
        if (inner === null) return null;
        if (inner.length > 0) {
          rules.push(`${prelude} { ${inner.join(' ')} }`);
        }
      }
      // Every at-rule other than @media is dropped with its block.
      continue;
    }

    let j = i;
    while (j < length && text[j] !== '{' && text[j] !== '}') {
      if (text[j] === '"' || text[j] === "'") {
        j = skipString(text, j);
        continue;
      }
      if (text[j] === '/' && text[j + 1] === '*') {
        const end = text.indexOf('*/', j + 2);
        if (end === -1) return null;
        j = end + 2;
        continue;
      }
      j++;
    }
    if (j >= length || text[j] === '}') return null;
    const prelude = text.slice(i, j).trim();
    const close = findMatchingBrace(text, j);
    if (close === -1) return null;
    const body = text.slice(j + 1, close).trim();
    i = close + 1;
    if (!prelude) continue;
    if (hasUnsafeDeclaration(body)) continue;
    const scoped = scopeSelectorList(prelude, rootSelector);
    if (!scoped) continue;
    rules.push(`${scoped} { ${body} }`);
  }

  return rules;
}

/**
 * Sanitize authored CSS and scope every selector to the SVG root id.
 * Deterministic scanner over the accepted subset: plain rule blocks and
 * `@media` blocks (recursively scoped). Rejects the whole block on `<` or a
 * control character, drops unsafe declarations/at-rules and unbalanced input.
 */
export function sanitizeThemeCss(css: string, svgId: string): string {
  if (!css) return '';
  if (!svgId) return '';
  if (css.includes('<')) return '';
  // CSS escapes decode inside the browser tokenizer and can spell denied
  // tokens (`u\\72l(`, `j\\61vascript:`) past the literal deny-list. Fail closed
  // on any backslash rather than trying to decode the whole escape grammar.
  if (css.includes('\\')) return '';
  if (hasControlChar(css)) return '';
  const rootSelector = `#${sanitizeCssValue(svgId)}`;
  const rules = scanCssRules(css, rootSelector);
  if (rules === null || rules.length === 0) return '';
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
  if (!svgEl || !svgEl.id) return svg;
  const scoped = sanitizeThemeCss(css, svgEl.id);
  if (!scoped) return svg;
  const styleEl = document.createElementNS(SVG_NS, 'style');
  styleEl.setAttribute('data-theme-css', '');
  styleEl.textContent = scoped;
  svgEl.insertBefore(styleEl, svgEl.firstChild);
  return svgEl.outerHTML;
}
