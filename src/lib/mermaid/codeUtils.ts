// 38-06: the plan-02 migration window is CLOSED — the union is EXACTLY the
// 53 canonical shortNames (the shapes.ts SSOT vocabulary, in dist
// declaration order). The 14 legacy members (10 delimiter keys + 4 alias
// keys) are deleted; every PARSE resolves to canonical through
// directiveShapeKey (toDirectiveShapeName), and every directive EMISSION
// routes through the same choke point, so a legacy key never reaches an
// emitted @{ shape: ... } span (mermaid 12 throws on round / rhombus /
// parallelogram / parallelogram-alt / trapezoid-alt / asymmetric there —
// probe-verified). Legacy keys survive only as registry lookup inputs
// (ALIAS_TO_CANONICAL) and authoredShape string values. The
// codeUtils.test.ts correspondence pin asserts union === registry 53.
export type NodeShape =
  | 'rect'
  | 'rounded'
  | 'stadium'
  | 'fr-rect'
  | 'cyl'
  | 'datastore'
  | 'folder'
  | 'bucket'
  | 'console'
  | 'browser'
  | 'person'
  | 'circle'
  | 'bang'
  | 'cloud'
  | 'diam'
  | 'hex'
  | 'lean-r'
  | 'lean-l'
  | 'trap-b'
  | 'trap-t'
  | 'dbl-circ'
  | 'text'
  | 'notch-rect'
  | 'lin-rect'
  | 'sm-circ'
  | 'fr-circ'
  | 'fork'
  | 'hourglass'
  | 'brace'
  | 'brace-r'
  | 'braces'
  | 'bolt'
  | 'doc'
  | 'delay'
  | 'h-cyl'
  | 'lin-cyl'
  | 'curv-trap'
  | 'div-rect'
  | 'tri'
  | 'win-pane'
  | 'f-circ'
  | 'notch-pent'
  | 'flip-tri'
  | 'sl-rect'
  | 'docs'
  | 'st-rect'
  | 'bow-rect'
  | 'cross-circ'
  | 'tag-doc'
  | 'tag-rect'
  | 'flag'
  | 'odd'
  | 'lin-doc';

// 38-01/38-02: codeUtils' first import. shapes.ts is core-free (PERF-01,
// locked in bundlePerf PARSER_ONLY_FILES), so this stays parser-only.
import { toDirectiveShapeName, CANONICAL_SHAPES, CANONICAL_SHORT_NAMES } from './shapes';

export interface ParsedSubgraph {
  id: string;
  label: string;
  parentSubgraphId: string | null;
  /**
   * 40-04 (EDGE-05): typed view linked from the pass-2 `linkedDirectives`
   * registry (the standalone `SG@{ view: collapsed }` line). Absent means
   * expanded by convention — the directive is only ever emitted for the
   * non-default state; writes route through `updateSubgraphView`.
   */
  view?: 'collapsed' | 'expanded';
  /**
   * 40-04 (EDGE-05): verbatim unconsumed param slices from the subgraph's
   * directive line(s) — an unknown `view` value or an unknown sibling key
   * lands here and fences the subgraph against view mutation (D6).
   */
  unknownViewParams?: string[];
}

export interface ParsedNode {
  id: string;
  label: string;
  shape: NodeShape;
  raw: string;
  parentSubgraphId?: string | null;
  icon?: IconConfig;
  /** 39-01 (ICON-01): typed img params when the node's span carries a well-formed `img:` key. */
  img?: ImgConfig;
  /** Full original at-brace span, verbatim, when the node was defined by one. */
  directiveRaw?: string;
  /** Verbatim unknown key/value slices from the span, in original order. */
  unknownParams?: string[];
  /**
   * 38-02 (SHP-02): the verbatim user-authored shape token when it is not
   * already a canonical shortName — alias tokens (card), legacy keys
   * (asymmetric), and unresolvable tokens (RECT) keep their authored form
   * here instead of being silently discarded into rect. Undefined for
   * canonical tokens; populated by the directive parse paths only.
   */
  authoredShape?: string;
}

/**
 * 39-01 (ICON-01): completed to the mermaid 12.3 icon param set. The pre-38
 * extras (`squircle`, `l`/`r`/`c`) are MIGRATED OFF the type, not kept
 * alongside — the directive parser contract is the canonical set; spans
 * carrying the legacy spellings parse as unparsed params and fence (never a
 * silent rewrite). Fence reality (39-REVIEW WR-05): a media span with any
 * unknown param is NOT editable (directiveSpanEditable), so an icon-attached
 * legacy span fences the whole document and NO UI mutator — including the
 * 39-04 re-pick — can run on it; its migration is a manual source edit.
 * Only media-ORPHAN legacy params (form/pos/w/h/constraint beside no typed
 * icon/img) stay editable and heal through a re-pick.
 */
export interface IconConfig {
  icon: string;
  form?: 'square' | 'circle' | 'rounded';
  label?: string;
  pos?: 't' | 'b';
  w?: number;
  h?: number;
}

/**
 * 39-01 (ICON-01): the mermaid 12.3 img param set. `img` is the image src
 * (local compressed `data:image/*` URI or HTTPS URL); `constraint: on`
 * keeps the image's aspect ratio inside the node bounds.
 */
export interface ImgConfig {
  img: string;
  pos?: 't' | 'b';
  w?: number;
  h?: number;
  constraint?: 'on' | 'off';
  label?: string;
}

/**
 * 40-01 (EDGE-02): the typed edge-metadata config carried by a standalone
 * `e1@{ ... }` directive line. The four mermaid 12.3 edge params type here;
 * every other key rides `unknownParams` verbatim (in original order) and
 * fences the span against mutation — nothing the parser cannot fully
 * consume is ever rewritten (D6). `curve` stays a verbatim string: mermaid
 * tolerates unknown curve values at parse, so the app never silently
 * rewrites one.
 */
export interface EdgeMetadata {
  animate?: boolean;
  animation?: 'fast' | 'slow';
  step?: number;
  curve?: string;
  unknownParams?: string[];
}

export interface ParsedEdge {
  source: string;
  target: string;
  /** Family canonical single-length token (`---->` parses to `-->`). */
  arrowType: string;
  label: string;
  raw: string;
  /**
   * 40-02 (EDGE-01): user-facing link length 1..10 — omitted at 1 (the plain
   * token). An authored `---->` reports arrowType `-->` + length 4; the
   * authored spelling survives re-emission unless a mutation touches the hop.
   */
  length?: number;
  /** Bare 12.3 edge id attached before this hop's arrow (`e1@-->`), when present. */
  edgeId?: string;
  /**
   * 40-01 (EDGE-02): typed metadata linked from the pass-2 `linkedDirectives`
   * registry (the standalone `edgeId@{...}` line). The registry line stays
   * verbatim — this typed view is read-only interpretation; writes route
   * through `updateEdgeMetadata`.
   */
  metadata?: EdgeMetadata;
}

export interface NodeStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: string;
  color?: string;
  strokeDasharray?: string; // e.g., "5 5" for dashed
  fontWeight?: string; // e.g., "bold", "normal"
  fontSize?: string; // e.g., "16px", "14px"
  fontFamily?: string; // e.g., "Arial", "Courier"
  rx?: string; // e.g., "10"
  ry?: string; // e.g., "10"
  opacity?: string; // e.g., "0.5"
}

export interface EdgeStyle {
  stroke?: string;
  strokeWidth?: string;
  strokeDasharray?: string; // e.g., "5 5" for dashed
  opacity?: string; // e.g., "0.5"
  fontSize?: string; // e.g., "14px"
  fontWeight?: string; // e.g., "bold"
  fill?: string; // Label background color
  fillOpacity?: string; // Label background opacity
  color?: string; // Label text color
}

export interface ParsedDiagram {
  nodes: ParsedNode[];
  edges: ParsedEdge[];
  styles: Map<string, NodeStyle>;
  classDefs: Map<string, NodeStyle>;
  nodeClasses: Map<string, string[]>;
  linkStyles: Map<number | 'default', EdgeStyle>;
  subgraphs: ParsedSubgraph[];
  /**
   * 38-03 (SHP-06): standalone `id@{...}` lines that do NOT define a node —
   * edge-id metadata lines (`e1@{ animate: true }`) and subgraph directive
   * lines (`SG@{ view: collapsed }`) — linked to their entity id for cascade
   * deletion. The lines are stored VERBATIM and their contents are never
   * interpreted here (the P6 blind spot stays uninterpreted; Phase 40 /
   * EDGE-05 owns interpretation). Deletion mutators consult this registry so
   * removing an entity removes its own directive footprint and nothing else.
   */
  linkedDirectives: Map<string, string[]>;
}

const SHAPE_PATTERNS: Array<{ shape: NodeShape; open: string; close: string; regex: RegExp }> = [
  // 38-02: quoted variants sit IMMEDIATELY BEFORE their plain family entry —
  // behind it they were dead code (the plain lazy regex matched first with
  // the quote characters inside the label), and the canonical sweep's
  // "re-emits re-parsing identical" contract needs quoted re-emissions to
  // parse back to the bare label. All quoted forms are the COMPACT spellings
  // — the spaced [[ "x" ]] / [( "x" )] forms are REJECTED by mermaid 12.3
  // flow.jison (probe-verified, 38-02); the compact quoted slant forms
  // (lean/trap families, new in 38-02) probe PARSE OK. Delimiters and plain
  // regexes are byte-unchanged from the pre-38-02 table.
  { shape: 'stadium', open: '(["', close: '"])', regex: /^\(\["(.+?)"\]\)$/ },
  { shape: 'stadium', open: '([', close: '])', regex: /^\(\[(.+?)\]\)$/ },
  // P7 (38-02): the quoted fr-rect entry with a regex DISTINCT from the
  // quoted rect entry it used to byte-duplicate (rect won first and this
  // entry was unreachable — rect's quoted entry now sits behind every other
  // family, fr-rect's quoted form claims [[ "x" ]] first).
  { shape: 'fr-rect', open: '[["', close: '"]]', regex: /^\[\["(.+?)"\]\]$/ },
  { shape: 'fr-rect', open: '[[', close: ']]', regex: /^\[\[(.+?)\]\]$/ },
  { shape: 'cyl', open: '[("', close: '")]', regex: /^\[\("(.+?)"\)\]$/ },
  { shape: 'cyl', open: '[(', close: ')]', regex: /^\[\((.+?)\)\]$/ },
  // Phase 26: double-circle legacy triple-paren wrap. Quoted variant FIRST
  // (so quote chars never leak into the label), and BOTH entries above the
  // circle entry below — circle's greedy two-paren regex otherwise steals
  // every triple-paren input and the outer parens end up inside the label.
  { shape: 'dbl-circ', open: '((("', close: '")))', regex: /^\(\(\("(.+?)"\)\)\)$/ },
  { shape: 'dbl-circ', open: '(((', close: ')))', regex: /^\(\(\((.+?)\)\)\)$/ },
  { shape: 'circle', open: '(("', close: '"))', regex: /^\(\("(.+?)"\)\)$/ },
  { shape: 'circle', open: '((', close: '))', regex: /^\(\((.+?)\)\)$/ },
  // 38-02 re-key: shape values are canonical shortNames — the parse side
  // speaks the registry vocabulary (rhombus→diam, round→rounded,
  // asymmetric→odd, parallelogram→lean-r, parallelogram-alt→lean-l,
  // trapezoid→trap-b, trapezoid-alt→trap-t, hexagon→hex).
  { shape: 'hex', open: '{{"', close: '"}}', regex: /^\{\{"(.+?)"\}\}$/ },
  { shape: 'hex', open: '{{', close: '}}', regex: /^\{\{(.+?)\}\}$/ },
  { shape: 'diam', open: '{"', close: '"}', regex: /^\{"(.+?)"\}$/ },
  { shape: 'diam', open: '{', close: '}', regex: /^\{(.+?)\}$/ },
  { shape: 'rounded', open: '("', close: '")', regex: /^\("(.+?)"\)$/ },
  { shape: 'rounded', open: '(', close: ')', regex: /^\((.+?)\)$/ },
  { shape: 'odd', open: '>"', close: '"]', regex: /^>"(.+?)"\]$/ },
  { shape: 'odd', open: '>', close: ']', regex: /^>(.+?)\]$/ },
  { shape: 'lean-r', open: '[/"', close: '/"]', regex: /^\[\/"(.+?)"\/\]$/ },
  { shape: 'lean-r', open: '[/', close: '/]', regex: /^\[\/(.+?)\/\]$/ },
  { shape: 'lean-l', open: '[\\"', close: '\\"]', regex: /^\[\\"(.+?)"\\\]$/ },
  { shape: 'lean-l', open: '[\\', close: '\\]', regex: /^\[\\(.+?)\\\]$/ },
  { shape: 'trap-b', open: '[/"', close: '\\"]', regex: /^\[\/"(.+?)"\\\]$/ },
  { shape: 'trap-b', open: '[/', close: '\\]', regex: /^\[\/(.+?)\\\]$/ },
  { shape: 'trap-t', open: '[\\"', close: '/"]', regex: /^\[\\"(.+?)"\/\]$/ },
  { shape: 'trap-t', open: '[\\', close: '/]', regex: /^\[\\(.+?)\/\]$/ },
  // rect's quoted variant stays LAST (its ["x"] shape is the loosest quoted
  // form — every other family must claim its input first, the same ordering
  // discipline the plain table always had).
  { shape: 'rect', open: '["', close: '"]', regex: /^\["(.+?)"\]$/ },
  { shape: 'rect', open: '[', close: ']', regex: /^\[(.+?)\]$/ },
];

/** Canonical shapes carrying a SHAPE_PATTERNS bracket form (derived, not hand-listed). */
const SHAPE_PATTERNS_KEYS: ReadonlySet<string> = new Set(SHAPE_PATTERNS.map(p => p.shape));

// 38-06: the v11 @{...} allowlist, re-expressed as a closed-union subset.
// The four legacy alias members (manual-file, manual-input, procs,
// paper-tape) left with the migration window: on the directive path their
// tokens resolve through directiveShapeKey before any membership matters
// (manual-file → flip-tri, manual-input → sl-rect, procs → st-rect,
// paper-tape → flag), so only canonical keys can ever be stored on a node.
// Every member is pinned as a registry subset by the codeUtils.test.ts
// correspondence battery (union === registry 53 ⊇ this set).
const V11_SHAPES: ReadonlySet<NodeShape> = new Set<NodeShape>([
  'doc',
  'docs',
  'dbl-circ',
  'cross-circ',
  'bow-rect',
  'flip-tri',
  'curv-trap',
  'person',
  'delay',
  'sl-rect',
  'div-rect',
  'folder',
  'datastore',
  'cloud',
  'browser',
  'bolt',
  'tri',
  'hourglass',
]);

// ===== Phase 27: at-brace directive parser =====
// The `id@{ shape: "key", label: "..." }` metadata form is the only syntax
// the high-value shapes have. This section turns a raw at-brace span into
// typed data; parseDiagram routes spans here (the standalone branch and the
// arrow branch's shape-raw captures).

/**
 * 38-02: every directive shape token resolves through the shapes.ts SSOT —
 * canonical passthrough first, then the alias/legacy catalog (the SSOT runs
 * FIRST: legacy union members would otherwise short-circuit into the
 * mermaid-12 crash keys, the 38-01 lesson). A token the registry cannot
 * resolve is returned VERBATIM as the sentinel shape: callers pair it with
 * `authoredShape` so the authored token survives (rect remains only the
 * render approximation, never the stored truth) — the historical all-rect
 * fallback with token discard is deleted.
 */
function directiveShapeKey(token: string): NodeShape {
  return toDirectiveShapeName(token) ?? (token as NodeShape);
}

/**
 * 38-02 (SHP-02): the verbatim authored token whenever it is not already a
 * canonical shortName — aliases (card → notch-rect), legacy keys
 * (asymmetric → odd), and unresolvable tokens (RECT) all differ from their
 * resolution and are preserved; canonical tokens return undefined.
 */
function authoredShapeFor(token: string): string | undefined {
  return CANONICAL_SHORT_NAMES.has(token) ? undefined : token;
}

/**
 * 38-02: the emit key for a LABEL edit on an existing directive span.
 * Canonical tokens pass through; mermaid-safe dist aliases (card, procs,
 * subroutine — probe-verified to parse inside @{ shape: ... }) keep the
 * authored token verbatim so authoredShape survives the edit; the net-new
 * legacy keys (round, asymmetric et al., which crash mermaid 12 in a
 * directive span) translate to their canonical targets and never enter an
 * emitted span; unresolvable tokens keep their authored spelling rather
 * than being silently re-cased or canonicalized.
 */
function emitKeyForLabelEdit(token: string): string {
  const resolved = toDirectiveShapeName(token);
  if (resolved === null || resolved === token) {
    return token;
  }
  return CANONICAL_SHAPES.some(s => s.aliases.includes(token)) ? token : resolved;
}

/**
 * Shapes whose directive-origin re-emission is the directive wrap — derived
 * from the registry (38-02, not hand-listed): every canonical shape without
 * a SHAPE_PATTERNS bracket form, plus `odd` (dual-form: the legacy `>`
 * bracket family AND directive-authored spans). The four migration-window
 * alias members left with the window close (38-06) — their tokens resolve
 * to their canonical targets through the SSOT before this table matters.
 */
const DIRECTIVE_EMISSION_SHAPES: NodeShape[] = [
  ...CANONICAL_SHAPES.map(s => s.shortName).filter(name => !SHAPE_PATTERNS_KEYS.has(name)),
  'odd',
];

export interface ParsedAtDirective {
  shape: string;
  /** Null when the span carries no label key — callers default to the node id. */
  label: string | null;
  unknownParams: string[];
  /**
   * 39-01 (ICON-01): typed media configs when the span carries well-formed
   * `icon:` / `img:` params. Malformed or out-of-enum media params stay in
   * `unknownParams` verbatim and keep the span fenced.
   */
  icon?: IconConfig;
  img?: ImgConfig;
  /**
   * True when the span carried NO shape key (the bare `@{ icon: ... }` /
   * `@{ img: ... }` form): `shape` is the rect render approximation and
   * re-emission must keep the bare media form (no `shape:` key inserted).
   */
  mediaOnly?: boolean;
}

/**
 * Split a directive span body on commas that sit OUTSIDE quote state. A
 * linear character scan: labels may contain commas and closing braces
 * (both render fine in mermaid when quoted), so a naive split or a
 * non-greedy span would corrupt them.
 */
function splitDirectiveParams(body: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"' && !inSingle) {
      // A backslash-escaped quote does not toggle double-quote state.
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && body[j] === '\\'; j--) {
        backslashes++;
      }
      if (backslashes % 2 === 0) {
        inDouble = !inDouble;
      }
      current += ch;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === ',' && !inDouble && !inSingle) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

/** Resolve one directive value token: quoted forms unwrap, escapes unescape. */
function parseDirectiveValue(raw: string): string | null {
  if (raw.startsWith('"')) {
    if (raw.length < 2 || !raw.endsWith('"')) {
      return null;
    }
    // CR-01: unescape symmetrically with directiveWrap — `\\` -> `\` and
    // `\"` -> `"`. Sequences the writer never emits (a lone `\` before any
    // other char) are preserved verbatim so hand-written Windows-style
    // paths (`C:\new folder`) are not corrupted on read.
    return raw.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  if (raw.startsWith("'")) {
    if (raw.length < 2 || !raw.endsWith("'")) {
      return null;
    }
    return raw.slice(1, -1);
  }
  return raw;
}

/**
 * WR-03 helper: does `}` appear outside quote state in a greedy span body?
 * Quote tracking mirrors splitDirectiveParams (backslash-run counting for
 * double quotes, plain toggle for single quotes).
 */
function hasUnquotedCloseBrace(body: string): boolean {
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"' && !inSingle) {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && body[j] === '\\'; j--) {
        backslashes++;
      }
      if (backslashes % 2 === 0) {
        inDouble = !inDouble;
      }
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '}' && !inDouble && !inSingle) {
      return true;
    }
  }
  return false;
}

/**
 * Parse a raw at-brace span (`@{ ... }`) into typed directive data, or null
 * when the span is not fully consumable — unclosed, an empty/ malformed
 * pair, or no shape key (the bare view/icon forms). Unknown keys are kept
 * as verbatim source slices in original order so write-back can preserve
 * them byte-identically. Single greedy-to-line-end span match plus a linear
 * quote-state scan: no nested quantifiers, no backtracking amplifier.
 */
/**
 * Shared directive-body parser. Strict path (parseAtDirective) additionally
 * requires a `shape` key — the NODE directive form. The LOOSE path accepts
 * shape-less bodies so 12.3 EDGE directives (`e1@{ step: 1 }`) count as
 * consumed by the fence: their params parse cleanly and nothing writes back
 * to them.
 */
/**
 * 39-01 (ICON-01) media-param typing rules. The mermaid 12.3 enums are
 * EXACT-CASE: `Square` is not `square`, `T` is not `t` — an out-of-enum
 * value stays in unknownParams verbatim and fences the span (never silently
 * typed, never rewritten in source). w/h accept plain integer/decimal
 * literals only (`12`, `12.5`) so the numeric value round-trips without
 * precision loss or coercion; anything else (`1e3`, `.5`, negatives) is an
 * unparsed param.
 */
const ICON_FORM_VALUES = new Set(['square', 'circle', 'rounded']);
const MEDIA_POS_VALUES = new Set(['t', 'b']);
const IMG_CONSTRAINT_VALUES = new Set(['on', 'off']);
const DIRECTIVE_NUMERIC_RE = /^\d+(?:\.\d+)?$/;

interface DirectiveBodyParse {
  shape: string | null;
  label: string | null;
  unknownParams: string[];
  icon?: IconConfig;
  img?: ImgConfig;
  /**
   * 40-01 (EDGE-02): typed edge-family params (`animate` / `animation` /
   * `step` / `curve`) when the body is a shape-less, media-less EDGE
   * directive span. Built by the same consume-or-decline rules as the media
   * configs — a param that fails its checks stays unconsumed and lands back
   * in `unknownParams` verbatim.
   */
  edge?: EdgeMetadata;
  /**
   * 40-04 (EDGE-05): the typed SUBGRAPH-family param. `view` consumes ONLY
   * when its value is exactly `collapsed` or `expanded` (quoted or bare) —
   * any other value stays unconsumed, lands in `unknownParams` verbatim, and
   * fences the span (the media-param rule, mirrored).
   */
  view?: 'collapsed' | 'expanded';
}

/** One directive param pair, in source order, with its media-typing state. */
interface DirectiveParamEntry {
  pair: string;
  key: string;
  value: string;
  consumed: boolean;
}

/**
 * Type one enum field for a media config: the key's pairs must be exactly
 * one unconsumed entry whose value is in the exact-case enum — otherwise
 * the entries stay unparsed (unknownParams) verbatim.
 */
function applyEnumField(
  entries: DirectiveParamEntry[],
  key: string,
  allowed: Set<string>,
  set: (value: string) => void
): void {
  const unconsumed = entries.filter(e => e.key === key && !e.consumed);
  if (unconsumed.length === 0) {
    return;
  }
  if (unconsumed.length === 1 && allowed.has(unconsumed[0].value)) {
    unconsumed[0].consumed = true;
    set(unconsumed[0].value);
  }
}

/** Numeric counterpart of applyEnumField (plain integer/decimal literals only). */
function applyNumericField(
  entries: DirectiveParamEntry[],
  key: string,
  set: (value: number) => void
): void {
  const unconsumed = entries.filter(e => e.key === key && !e.consumed);
  if (unconsumed.length === 0) {
    return;
  }
  if (unconsumed.length === 1 && DIRECTIVE_NUMERIC_RE.test(unconsumed[0].value)) {
    unconsumed[0].consumed = true;
    set(Number(unconsumed[0].value));
  }
}

/**
 * Build the typed IconConfig from the ordered entries (icon key present and
 * non-empty), consuming the well-formed form/pos/w/h pairs. With BOTH media
 * keys present, icon consumes first — hand-authored dual-media spans are a
 * degenerate form the mutators never emit.
 */
function buildTypedIcon(entries: DirectiveParamEntry[]): IconConfig | undefined {
  const iconEntry = entries.find(e => e.key === 'icon' && !e.consumed && e.value !== '');
  if (!iconEntry) {
    return undefined;
  }
  iconEntry.consumed = true;
  const icon: IconConfig = { icon: iconEntry.value };
  applyEnumField(entries, 'form', ICON_FORM_VALUES, v => {
    icon.form = v as IconConfig['form'];
  });
  applyEnumField(entries, 'pos', MEDIA_POS_VALUES, v => {
    icon.pos = v as IconConfig['pos'];
  });
  applyNumericField(entries, 'w', v => {
    icon.w = v;
  });
  applyNumericField(entries, 'h', v => {
    icon.h = v;
  });
  return icon;
}

function buildTypedImg(entries: DirectiveParamEntry[]): ImgConfig | undefined {
  const imgEntry = entries.find(e => e.key === 'img' && !e.consumed && e.value !== '');
  if (!imgEntry) {
    return undefined;
  }
  imgEntry.consumed = true;
  const img: ImgConfig = { img: imgEntry.value };
  applyEnumField(entries, 'pos', MEDIA_POS_VALUES, v => {
    img.pos = v as ImgConfig['pos'];
  });
  applyNumericField(entries, 'w', v => {
    img.w = v;
  });
  applyNumericField(entries, 'h', v => {
    img.h = v;
  });
  applyEnumField(entries, 'constraint', IMG_CONSTRAINT_VALUES, v => {
    img.constraint = v as ImgConfig['constraint'];
  });
  return img;
}

/**
 * 40-01 (EDGE-02) typing rules for the edge param family. Exact-case enums:
 * `animation` accepts only the bare lowercase tokens `fast` / `slow`
 * (`turbo` stays unparsed — the app fences mutation rather than silently
 * keeping or retyping it); `step` accepts only positive integer literals
 * (`0`, `2.5`, `1e3` all decline); `animate` accepts only the bare
 * `true` / `false` tokens; `curve` is never interpreted — any non-empty
 * value types verbatim because mermaid owns its meaning (an unknown curve
 * value parses fine upstream and must survive re-emission byte-identically).
 */
const EDGE_ANIMATION_VALUES = new Set(['fast', 'slow']);
const EDGE_STEP_RE = /^\d+$/;

function applyEdgeStepField(
  entries: DirectiveParamEntry[],
  key: string,
  set: (value: number) => void
): void {
  const unconsumed = entries.filter(e => e.key === key && !e.consumed);
  if (unconsumed.length === 0) {
    return;
  }
  if (
    unconsumed.length === 1 &&
    EDGE_STEP_RE.test(unconsumed[0].value) &&
    Number(unconsumed[0].value) > 0
  ) {
    unconsumed[0].consumed = true;
    set(Number(unconsumed[0].value));
  }
}

/**
 * Build the typed EdgeMetadata from the ordered entries when at least one
 * edge-family key is present. Params that fail their checks (out-of-enum
 * animation, non-positive-integer step, non-boolean animate, empty curve)
 * stay unconsumed and fall back to unknownParams — the fence fires on them
 * unchanged (T-40-02: bounded formatters only, never raw interpolation).
 */
function buildTypedEdge(entries: DirectiveParamEntry[]): EdgeMetadata | undefined {
  const hasEdgeKey = entries.some(
    e =>
      !e.consumed &&
      (e.key === 'animate' || e.key === 'animation' || e.key === 'step' || e.key === 'curve')
  );
  if (!hasEdgeKey) {
    return undefined;
  }
  const meta: EdgeMetadata = {};
  const unconsumed = (key: string): DirectiveParamEntry[] =>
    entries.filter(e => e.key === key && !e.consumed);
  const animateEntries = unconsumed('animate');
  if (
    animateEntries.length === 1 &&
    (animateEntries[0].value === 'true' || animateEntries[0].value === 'false')
  ) {
    animateEntries[0].consumed = true;
    meta.animate = animateEntries[0].value === 'true';
  }
  applyEnumField(entries, 'animation', EDGE_ANIMATION_VALUES, v => {
    meta.animation = v as EdgeMetadata['animation'];
  });
  applyEdgeStepField(entries, 'step', v => {
    meta.step = v;
  });
  const curveEntries = unconsumed('curve');
  if (curveEntries.length === 1 && curveEntries[0].value !== '') {
    curveEntries[0].consumed = true;
    meta.curve = curveEntries[0].value;
  }
  return meta;
}

/**
 * 40-04 (EDGE-05): type the SUBGRAPH-family `view` param. Consumes ONLY an
 * exactly-one unconsumed `view:` entry whose value is exactly `collapsed` or
 * `expanded` (parseDirectiveValue already unwrapped quotes) — any other
 * value (or a duplicate key) stays unconsumed so it lands back in
 * unknownParams verbatim and fences the span. No parallel parser: the SAME
 * parseDirectiveBody pair walk feeds this builder, the media builders, and
 * buildTypedEdge.
 */
const SUBGRAPH_VIEW_VALUES = new Set(['collapsed', 'expanded']);

function buildTypedSubgraphView(
  entries: DirectiveParamEntry[]
): 'collapsed' | 'expanded' | undefined {
  const viewEntries = entries.filter(e => !e.consumed && e.key === 'view');
  if (viewEntries.length === 1 && SUBGRAPH_VIEW_VALUES.has(viewEntries[0].value)) {
    viewEntries[0].consumed = true;
    return viewEntries[0].value as 'collapsed' | 'expanded';
  }
  return undefined;
}

function parseDirectiveBody(body: string): DirectiveBodyParse | null {
  // WR-03: the greedy capture runs to the LAST `}` — an unquoted `}` before
  // it means the real span closed earlier and the rest is residual line
  // text (e.g. `A@{ shape: person } @{ shape: doc }`). Such a body is never
  // a single directive: refuse it so the fence keeps the doc read-only.
  if (hasUnquotedCloseBrace(body)) {
    return null;
  }
  let shape: string | null = null;
  let label: string | null = null;
  const unknownParams: string[] = [];
  // 39-01 (ICON-01): icon/img params become TYPED fields instead of
  // unknownParams slices — but only when they pass their enum/shape checks.
  // Every non-shape/label pair is tracked IN SOURCE ORDER with a consumed
  // flag: pairs that fail (an out-of-enum form/pos, a non-numeric w/h, an
  // empty or duplicate icon/img value) or that no media consumed land back
  // in unknownParams VERBATIM, in their original position, so the fence
  // fires on them unchanged and nothing the parser cannot fully consume is
  // ever dropped, reordered, or normalized in source (T-39-01).
  const paramEntries: DirectiveParamEntry[] = [];
  for (const pair of splitDirectiveParams(body)) {
    const trimmedPair = pair.trim();
    if (!trimmedPair) {
      return null;
    }
    const colonIdx = trimmedPair.indexOf(':');
    if (colonIdx === -1) {
      return null;
    }
    const key = trimmedPair.slice(0, colonIdx).trim();
    if (!/^[A-Za-z_][\w-]*$/.test(key)) {
      return null;
    }
    const valueToken = trimmedPair.slice(colonIdx + 1).trim();
    const value = parseDirectiveValue(valueToken);
    if (value === null) {
      return null;
    }
    // WR-03: an unquoted shape value must be a bare token — junk like
    // `person } @{ shape: doc` is never a shape key. Quoted values pass
    // through so unknown shape tokens stay preserved verbatim.
    if (
      key === 'shape' &&
      !valueToken.startsWith('"') &&
      !valueToken.startsWith("'") &&
      !/^[A-Za-z_][\w-]*$/.test(value)
    ) {
      return null;
    }
    if (key === 'shape') {
      shape = value;
    } else if (key === 'label') {
      label = value;
    } else {
      paramEntries.push({ pair: trimmedPair, key, value, consumed: false });
    }
  }
  const icon = buildTypedIcon(paramEntries);
  const img = buildTypedImg(paramEntries);
  // 40-01 (EDGE-02): the edge family types ONLY on a shape-less, media-less
  // body — the `e1@{ animate: ... }` edge-directive form. The same key on a
  // NODE span (`A@{ shape: person, animate: true }`) is not an edge param:
  // it stays unconsumed so it lands in unknownParams and fences the span,
  // never silently vanishing through a re-emission that cannot speak it.
  const edge = shape === null && !icon && !img ? buildTypedEdge(paramEntries) : undefined;
  // 40-04 (EDGE-05): the subgraph view family types on ANY body — `view` is
  // mermaid's own subgraph-metadata key (flowDb gate `metadata?.view ===
  // "collapsed"`), so a span typed by another family keeps its view while
  // the whole span stays foreign to the view MUTATOR (decline-don't-rewrite).
  const view = buildTypedSubgraphView(paramEntries);
  // unknownParams reassemble in ORIGINAL pair order — typed pairs leave,
  // everything else (plain unknowns and unparsed media-adjacent pairs
  // alike) keeps its position.
  for (const entry of paramEntries) {
    if (!entry.consumed) {
      unknownParams.push(entry.pair);
    }
  }
  // Bare-form label: with NO shape key the label param is a MEDIA param
  // (canonical icon/img order), so it rides the typed config for re-emission
  // (present-but-empty keeps mermaid's empty-label semantics); shaped spans
  // keep the label at span level (directiveWrap's label slot).
  if (shape === null && label !== null) {
    if (icon) {
      icon.label = label;
    } else if (img) {
      img.label = label;
    }
  }
  return {
    shape,
    label,
    unknownParams,
    ...(icon ? { icon } : {}),
    ...(img ? { img } : {}),
    ...(edge ? { edge } : {}),
    ...(view ? { view } : {}),
  };
}

/** LOOSE parse: shape-less (edge + bare media) directive spans stay parseable. */
function parseAtDirectiveLoose(raw: string): DirectiveBodyParse | null {
  const spanMatch = raw.match(/^@\{(.*)\}\s*$/);
  if (!spanMatch) {
    return null;
  }
  const body = spanMatch[1].trim();
  if (!body) {
    return null;
  }
  return parseDirectiveBody(body);
}

/**
 * STRICT parse: node directive spans. A span needs a shape key OR typed
 * media (the bare `@{ icon: ... }` / `@{ img: ... }` form, 39-01) to count
 * as a node definition; shape-less non-media spans (edge directives) stay
 * rejected here — the LOOSE path owns them.
 */
export function parseAtDirective(raw: string): ParsedAtDirective | null {
  const spanMatch = raw.match(/^@\{(.*)\}\s*$/);
  if (!spanMatch) {
    return null;
  }
  const body = spanMatch[1].trim();
  if (!body) {
    return null;
  }
  const parsed = parseDirectiveBody(body);
  if (!parsed || (!parsed.shape && !parsed.icon && !parsed.img)) {
    return null;
  }
  return {
    shape: parsed.shape ?? 'rect',
    label: parsed.label,
    unknownParams: parsed.unknownParams,
    ...(parsed.icon ? { icon: parsed.icon } : {}),
    ...(parsed.img ? { img: parsed.img } : {}),
    ...(!parsed.shape ? { mediaOnly: true } : {}),
  };
}

/**
 * 40-01 (EDGE-02): typed parse of an EDGE directive span (`@{ animate: true }`).
 * The PROMOTED 39-01 span grammar — no parallel edge parser: the same
 * `parseDirectiveBody` beneath `parseAtDirective` does the parsing, and the
 * edge param family types through its consume-or-decline rules. Null when
 * the span is not an edge directive at all (a node/media span, a body
 * carrying `shape:`/`label:` keys, no edge-family key, or a malformed body).
 * Unknown keys ride `unknownParams` verbatim in original order (mirrors the
 * node span contract) so the mutator can decline them (D6).
 */
export function parseEdgeDirectiveSpan(span: string): EdgeMetadata | null {
  const spanMatch = span.match(/^@\{(.*)\}\s*$/);
  if (!spanMatch) {
    return null;
  }
  const body = spanMatch[1].trim();
  if (!body) {
    return null;
  }
  const parsed = parseDirectiveBody(body);
  if (!parsed || parsed.shape !== null || parsed.label !== null) {
    return null;
  }
  if (!parsed.edge) {
    return null;
  }
  // 40-04 (EDGE-05) cross-family guard: a span the SUBGRAPH view family
  // typed is not a pure edge-metadata span — buildEdgeMetadataSpan cannot
  // speak `view`, so re-emission would silently drop it. The span fences
  // (the mutator declines) exactly like an unknownParams span.
  if (parsed.view !== undefined) {
    return null;
  }
  return parsed.unknownParams.length > 0
    ? { ...parsed.edge, unknownParams: [...parsed.unknownParams] }
    : { ...parsed.edge };
}

/**
 * 40-04 (EDGE-05): typed parse of a SUBGRAPH view directive span (`@{ view:
 * collapsed }`). The PROMOTED span grammar — the same `parseDirectiveBody`
 * the node/media/edge families use, with the subgraph view builder as the
 * interpreter (no parallel parser). Returns the typed view when exactly one
 * `view:` param carried `collapsed`/`expanded`; every unconsumed param
 * (an unknown view value, an unknown sibling key) rides `unknownViewParams`
 * verbatim; a span another family typed (node shape/label, media, edge
 * params) reports `foreignFamily` so the view MUTATOR can decline it while
 * parseDiagram still types mermaid's own `metadata.view` reading.
 * Null when the span is not a directive at all (malformed or empty body).
 */
export interface SubgraphViewParse {
  view?: 'collapsed' | 'expanded';
  unknownViewParams: string[];
  foreignFamily: boolean;
}

export function parseSubgraphViewSpan(span: string): SubgraphViewParse | null {
  const spanMatch = span.match(/^@\{(.*)\}\s*$/);
  if (!spanMatch) {
    return null;
  }
  const body = spanMatch[1].trim();
  if (!body) {
    return null;
  }
  const parsed = parseDirectiveBody(body);
  if (!parsed) {
    return null;
  }
  return {
    ...(parsed.view ? { view: parsed.view } : {}),
    unknownViewParams: [...parsed.unknownParams],
    foreignFamily:
      parsed.shape !== null ||
      parsed.label !== null ||
      parsed.icon !== undefined ||
      parsed.img !== undefined ||
      parsed.edge !== undefined,
  };
}

/**
 * Parse a node shape-raw that may carry an at-brace span. Directive spans
 * route to parseAtDirective (label defaults to the node id — mermaid's own
 * vertex.text = id semantics); every other raw keeps parseNodeLabel.
 */
function parseNodeRawDirective(
  raw: string,
  nodeId: string
): {
  label: string;
  shape: NodeShape;
  directiveRaw?: string;
  unknownParams?: string[];
  authoredShape?: string;
  icon?: IconConfig;
  img?: ImgConfig;
} {
  const trimmed = raw.trim();
  if (trimmed.startsWith('@{')) {
    // WR-04: the directive form attaches directly to its id (`A@{...}`) —
    // the space-separated form (`A @{...}`) is invalid mermaid 12.1.0 and is
    // declined on the edge path exactly like the standalone rule: no
    // directive interpretation, no silent normalization of the spacing.
    if (!raw.startsWith('@{')) {
      return parseNodeLabel(trimmed);
    }
    const parsed = parseAtDirective(trimmed);
    if (parsed) {
      return {
        label: parsed.label ?? nodeId,
        shape: directiveShapeKey(parsed.shape),
        directiveRaw: trimmed,
        unknownParams: parsed.unknownParams,
        authoredShape: authoredShapeFor(parsed.shape),
        ...(parsed.icon ? { icon: parsed.icon } : {}),
        ...(parsed.img ? { img: parsed.img } : {}),
      };
    }
  }
  return parseNodeLabel(trimmed);
}

/**
 * 39-01 (ICON-01): the bracket-path icon span regex, shared by both
 * parseNodeLabel sites so the two icon parse paths carry ONE typed
 * contract — the completed 12.3 enums (square/circle/rounded, t/b) with
 * exact-case matching, plus the w param; w/h accept integer or decimal
 * literals. The regex matches only well-formed spans: an out-of-enum
 * form/pos fails the whole match and the span stays untyped (bracket-
 * embedded spans are fenced read-only by the D6 line-completeness rule,
 * so no silent typing can occur there either).
 */
const ICON_SPAN_RE =
  /^@\{\s*icon:\s*["']([^"']+)["']\s*(?:,\s*form:\s*["']?(square|circle|rounded)["']?)?\s*(?:,\s*label:\s*["']([^"']*)["'])?\s*(?:,\s*pos:\s*["']?([tb])["']?)?\s*(?:,\s*w:\s*(\d+(?:\.\d+)?))?\s*(?:,\s*h:\s*(\d+(?:\.\d+)?))?\s*\}/;

function iconConfigFromMatch(m: RegExpMatchArray): IconConfig {
  return {
    icon: m[1],
    ...(m[2] ? { form: m[2] as IconConfig['form'] } : {}),
    ...(m[3] ? { label: m[3] } : {}),
    ...(m[4] ? { pos: m[4] as IconConfig['pos'] } : {}),
    ...(m[5] ? { w: Number(m[5]) } : {}),
    ...(m[6] ? { h: Number(m[6]) } : {}),
  };
}

const V11_SHAPE_RE = /^@\{\s*shape:\s*["']?(\w[\w-]*)["']?\s*(?:,\s*label:\s*["']([^"']*)["'])?/;

const EMPTY_SHAPES_MAP: ReadonlyMap<string, NodeShape> = new Map<string, NodeShape>([
  ['([])', 'stadium'],
  ['[[]]', 'fr-rect'],
  ['[()]', 'cyl'],
  ['((()))', 'dbl-circ'],
  ['(())', 'circle'],
  ['{{}}', 'hex'],
  ['{}', 'diam'],
  ['()', 'rounded'],
  ['>]', 'odd'],
  ['[//]', 'lean-r'],
  ['[\\\\]', 'lean-l'],
  ['[/\\]', 'trap-b'],
  ['[\\/]', 'trap-t'],
  ['[]', 'rect'],
]);

interface CompiledShapePattern {
  shape: NodeShape;
  quoted: boolean;
  regex: RegExp;
}

const toCompiledShapePattern = (p: (typeof SHAPE_PATTERNS)[number]): CompiledShapePattern => ({
  shape: p.shape,
  quoted: p.open.startsWith('"') || p.open.endsWith('"'),
  regex: p.regex,
});

const SHAPE_PATTERNS_SQUARE: CompiledShapePattern[] = SHAPE_PATTERNS.filter(
  p => p.open.charCodeAt(0) === 91
).map(toCompiledShapePattern);
const SHAPE_PATTERNS_PAREN: CompiledShapePattern[] = SHAPE_PATTERNS.filter(
  p => p.open.charCodeAt(0) === 40
).map(toCompiledShapePattern);
const SHAPE_PATTERNS_BRACE: CompiledShapePattern[] = SHAPE_PATTERNS.filter(
  p => p.open.charCodeAt(0) === 123
).map(toCompiledShapePattern);
const SHAPE_PATTERNS_ANGLE: CompiledShapePattern[] = SHAPE_PATTERNS.filter(
  p => p.open.charCodeAt(0) === 62
).map(toCompiledShapePattern);

function finalizeParsedNodeLabel(
  rawLabel: string,
  shape: NodeShape,
  quoted: boolean
): { label: string; shape: NodeShape; quoted: boolean; icon?: IconConfig } {
  let label = rawLabel;
  // Strip markdown backticks from single-line label
  if (
    label.length >= 3 &&
    label.charCodeAt(0) === 96 &&
    label.charCodeAt(label.length - 1) === 96
  ) {
    label = label.slice(1, -1);
  }
  // Check if label contains @{ icon: ... } or @{ shape: ... } syntax
  if (label.length >= 2 && label.charCodeAt(0) === 64 && label.charCodeAt(1) === 123) {
    const innerV11 = label.match(V11_SHAPE_RE);
    if (innerV11) {
      const shapeName = innerV11[1];
      const v11Label = innerV11[2] ?? shapeName;
      if (V11_SHAPES.has(shapeName as NodeShape)) {
        return { label: v11Label, shape: shapeName as NodeShape, quoted: true };
      }
    }
    const innerIcon = label.match(ICON_SPAN_RE);
    if (innerIcon) {
      return {
        label: innerIcon[3] ?? innerIcon[1],
        shape,
        quoted,
        icon: iconConfigFromMatch(innerIcon),
      };
    }
  }
  return { label, shape, quoted };
}

function parseNodeLabel(raw: string): {
  label: string;
  shape: NodeShape;
  quoted: boolean;
  icon?: IconConfig;
} {
  const trimmed = raw.trim();
  const len = trimmed.length;
  if (len === 0) {
    return { label: '', shape: 'rect', quoted: false };
  }

  const c0 = trimmed.charCodeAt(0);

  // Check for v11 @{ shape: "...", label: "..." } and @{ icon: ... } syntax first
  if (c0 === 64 && len >= 2 && trimmed.charCodeAt(1) === 123) {
    const v11Match = trimmed.match(V11_SHAPE_RE);
    if (v11Match) {
      const shapeName = v11Match[1];
      const label = v11Match[2] ?? shapeName;
      if (V11_SHAPES.has(shapeName as NodeShape)) {
        return { label, shape: shapeName as NodeShape, quoted: true };
      }
    }

    const iconMatch = trimmed.match(ICON_SPAN_RE);
    if (iconMatch) {
      return {
        label: iconMatch[3] ?? iconMatch[1],
        shape: 'rect',
        quoted: false,
        icon: iconConfigFromMatch(iconMatch),
      };
    }
  }

  // Check for empty brackets (e.g. [], (), {}, [[]], (()), etc.) — 38-02:
  // shape values re-keyed to canonical like SHAPE_PATTERNS above.
  if (len <= 6) {
    const emptyShape = EMPTY_SHAPES_MAP.get(trimmed);
    if (emptyShape !== undefined) {
      return { label: '', shape: emptyShape, quoted: false };
    }
  }

  // Fast path for plain/quoted [rect] labels before bracket-bucket regex loop
  if (c0 === 91) {
    if (len >= 3 && trimmed.charCodeAt(len - 1) === 93) {
      const c1 = trimmed.charCodeAt(1);
      if (
        c1 !== 91 &&
        c1 !== 40 &&
        c1 !== 47 &&
        c1 !== 92 &&
        !trimmed.includes('\n') &&
        !trimmed.includes('\r')
      ) {
        if (len >= 5 && c1 === 34 && trimmed.charCodeAt(len - 2) === 34) {
          return finalizeParsedNodeLabel(trimmed.slice(2, -2), 'rect', true);
        }
        return finalizeParsedNodeLabel(trimmed.slice(1, -1), 'rect', false);
      }
    }
    for (const pat of SHAPE_PATTERNS_SQUARE) {
      const m = trimmed.match(pat.regex);
      if (m) {
        return finalizeParsedNodeLabel(m[1], pat.shape, pat.quoted);
      }
    }
    return { label: trimmed, shape: 'rect', quoted: false };
  }

  let bucket: CompiledShapePattern[] | null = null;
  if (c0 === 40) {
    bucket = SHAPE_PATTERNS_PAREN;
  } else if (c0 === 123) {
    bucket = SHAPE_PATTERNS_BRACE;
  } else if (c0 === 62) {
    bucket = SHAPE_PATTERNS_ANGLE;
  }

  if (bucket) {
    for (const pat of bucket) {
      const m = trimmed.match(pat.regex);
      if (m) {
        return finalizeParsedNodeLabel(m[1], pat.shape, pat.quoted);
      }
    }
  }
  return { label: trimmed, shape: 'rect', quoted: false };
}

// Phase 27: directive emission — always-quoted, and the label is escaped
// (CR-01: backslashes FIRST, then double quotes — a lone `\` emitted before
// the closing quote would read as an escaped quote on re-parse, quote state
// would never close, the span would stop parsing, the node would vanish and
// the document would fence read-only). Unknown params are re-emitted
// verbatim, in their original order, right after the label. 39-01 (ICON-01):
// typed icon/img params re-emit through the same choke point, in canonical
// order, BEFORE the unknown params — the media emitters below reuse the
// CR-01 escape rules so a crafted label or data URI cannot break span
// quote-state (T-39-02).

/** CR-01 escape order, shared by every directive-value emission. */
function escapeDirectiveValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replaceAll('"', '\\"');
}

/**
 * Canonical icon param serialization (ICON-01): icon, form, label?, pos,
 * w, h — values quoted, w/h bare numbers, undefined params omitted (no
 * `w: undefined` junk). The label slot is filled only when the config
 * carries one; shaped spans keep the label at span level, so the directive
 * parse leaves `label` undefined there and no duplicate param can emit.
 */
function serializeIconParams(icon: IconConfig): string[] {
  const parts: string[] = [`icon: "${escapeDirectiveValue(icon.icon)}"`];
  if (icon.form !== undefined) {
    parts.push(`form: "${icon.form}"`);
  }
  if (icon.label !== undefined) {
    parts.push(`label: "${escapeDirectiveValue(icon.label)}"`);
  }
  if (icon.pos !== undefined) {
    parts.push(`pos: "${icon.pos}"`);
  }
  if (icon.w !== undefined) {
    parts.push(`w: ${icon.w}`);
  }
  if (icon.h !== undefined) {
    parts.push(`h: ${icon.h}`);
  }
  return parts;
}

/** Canonical img param serialization (ICON-01): img, pos, w, h, constraint, label?. */
function serializeImgParams(img: ImgConfig): string[] {
  const parts: string[] = [`img: "${escapeDirectiveValue(img.img)}"`];
  if (img.pos !== undefined) {
    parts.push(`pos: "${img.pos}"`);
  }
  if (img.w !== undefined) {
    parts.push(`w: ${img.w}`);
  }
  if (img.h !== undefined) {
    parts.push(`h: ${img.h}`);
  }
  if (img.constraint !== undefined) {
    parts.push(`constraint: "${img.constraint}"`);
  }
  if (img.label !== undefined) {
    parts.push(`label: "${escapeDirectiveValue(img.label)}"`);
  }
  return parts;
}

function directiveWrap(
  shapeKey: string,
  label: string,
  unknownParams?: string[],
  media?: { icon?: IconConfig; img?: ImgConfig }
): string {
  const escaped = escapeDirectiveValue(label);
  const extras = [
    ...(media?.icon ? serializeIconParams(media.icon) : []),
    ...(media?.img ? serializeImgParams(media.img) : []),
    ...(unknownParams ?? []),
  ];
  const extraText = extras.length > 0 ? `, ${extras.join(', ')}` : '';
  return `@{ shape: "${shapeKey}", label: "${escaped}"${extraText} }`;
}

/**
 * Bare-media emission (ICON-01): re-emit a span that carried NO shape key
 * without inserting one. The label rides the first media config's canonical
 * label slot — included when the original span carried a label param or the
 * new label differs from the span's effective default, preserving the
 * absent-label fallback semantics otherwise. Unknown params re-emit
 * verbatim after the typed params.
 */
function bareMediaWrap(parsed: ParsedAtDirective, nodeId: string, newLabel: string): string {
  const hadLabelParam = parsed.label !== null;
  const effectiveOld = parsed.label ?? nodeId;
  const labelOut = hadLabelParam || newLabel !== effectiveOld ? newLabel : null;
  const parts: string[] = [];
  if (parsed.icon) {
    const withLabel = labelOut !== null ? { ...parsed.icon, label: labelOut } : parsed.icon;
    parts.push(...serializeIconParams(withLabel));
  } else if (parsed.img) {
    const withLabel = labelOut !== null ? { ...parsed.img, label: labelOut } : parsed.img;
    parts.push(...serializeImgParams(withLabel));
  }
  parts.push(...parsed.unknownParams);
  return `@{ ${parts.join(', ')} }`;
}

/**
 * Span rebuild routing (ICON-01): a media-only span keeps its bare form, a
 * shaped span rebuilds through directiveWrap with its typed media re-emitted
 * ahead of the unknown params. The single helper every label-edit rebuild
 * site uses, so no writer path can silently drop the icon/img config (A5).
 */
function rebuildDirectiveSpan(
  parsed: ParsedAtDirective,
  nodeId: string,
  shapeKey: string,
  newLabel: string
): string {
  if (parsed.mediaOnly) {
    return bareMediaWrap(parsed, nodeId, newLabel);
  }
  return directiveWrap(shapeKey, newLabel, parsed.unknownParams, {
    icon: parsed.icon,
    img: parsed.img,
  });
}

function shouldForceBracketQuotes(label: string): boolean {
  return /[[\](){}<>/\\"|;]/.test(label);
}

function shapeWrap(
  label: string,
  shape: NodeShape,
  quoted = false,
  unknownParams?: string[]
): string {
  // Add quotes when explicitly requested (quoted=true), when label contains Mermaid
  // shape/delimiter characters that break unquoted bracket parsing, OR when label
  // contains non-identifier characters and quoted was not explicitly false.
  const needsQuotes =
    shouldForceBracketQuotes(label) ||
    (quoted === false ? false : quoted || /[^a-zA-Z0-9_-]/.test(label));
  const q = '"';
  const safeLabel = needsQuotes ? label.replace(/"/g, '#quot;') : label;
  const l = needsQuotes ? `${q}${safeLabel}${q}` : label;
  // 38-02: the directive-emission choke point — every directiveWrap route
  // resolves its shape key through toDirectiveShapeName FIRST, so an alias
  // or legacy member (manual-file → flip-tri, manual-input → sl-rect,
  // procs → st-rect, paper-tape → flag, …) emits its canonical shortName
  // and a crash key can never enter an emitted span. Unresolvable keys
  // (authored-sentinel shapes) emit verbatim rather than being rewritten.
  const directive = (key: NodeShape): string =>
    directiveWrap(toDirectiveShapeName(key) ?? key, label, unknownParams);

  switch (shape) {
    // Canonical bracket families — the keys parseDiagram resolves since the
    // 38-02 re-key. Delimiter emissions byte-identical to the legacy cases.
    case 'rect':
      return `[${l}]`;
    case 'rounded':
      return `(${l})`;
    case 'stadium':
      return `([${l}])`;
    case 'fr-rect':
      return `[[${l}]]`;
    case 'cyl':
      return `[(${l})]`;
    case 'circle':
      return `((${l}))`;
    case 'diam':
      return `{${l}}`;
    case 'hex':
      return `{{${l}}}`;
    // `odd` is dual-form: a directive-origin caller carries unknownParams
    // (extras !== undefined) and re-emits the canonical directive span; a
    // bracket-origin caller (the legacy `>` family) keeps the delimiters —
    // the legacy family's byte-identity contract.
    case 'odd':
      return unknownParams !== undefined ? directive('odd') : `>${l}]`;
    case 'lean-r':
      return `[/${l}/]`;
    case 'lean-l':
      return `[\\${l}\\]`;
    case 'trap-b':
      return `[/${l}\\]`;
    case 'trap-t':
      return `[\\${l}/]`;
    // v11 + Phase 27 directive shapes — all route through the choke point
    // (escaped always-quoted emission, unknown params re-emitted verbatim
    // after the label). Phase 27 (27-01): the raw-label interpolation the
    // v11 cases carried before is gone — every directive-emitting case now
    // escapes labels and carries extras through rename/shape-change.
    case 'doc':
      return directive('doc');
    case 'docs':
      return directive('docs');
    // Phase 26: legacy triple-paren wrap (quote-aware label var, mirroring
    // the circle case). An at-brace metadata emission here would flip the
    // visual editor read-only via the D6 presence gate on the next autosave.
    case 'dbl-circ':
      return `(((${l})))`;
    case 'cross-circ':
      return directive('cross-circ');
    case 'bow-rect':
      return directive('bow-rect');
    case 'flip-tri':
      return directive('flip-tri');
    case 'curv-trap':
      return directive('curv-trap');
    case 'div-rect':
      return directive('div-rect');
    case 'person':
      return directive('person');
    // Phase 27 (27-02): the remaining toolbar targets join person — same
    // escaped always-quoted emission, unknown params re-emitted verbatim.
    case 'delay':
      return directive('delay');
    case 'sl-rect':
      return directive('sl-rect');
    case 'folder':
      return directive('folder');
    case 'datastore':
      return directive('datastore');
    case 'cloud':
      return directive('cloud');
    case 'browser':
      return directive('browser');
    case 'bolt':
      return directive('bolt');
    case 'tri':
      return directive('tri');
    case 'hourglass':
      return directive('hourglass');
    // 38-02: the directive-only canonical shapes grown with the union —
    // every case emits through the choke point.
    case 'bucket':
      return directive('bucket');
    case 'console':
      return directive('console');
    case 'bang':
      return directive('bang');
    case 'text':
      return directive('text');
    case 'notch-rect':
      return directive('notch-rect');
    case 'lin-rect':
      return directive('lin-rect');
    case 'sm-circ':
      return directive('sm-circ');
    case 'fr-circ':
      return directive('fr-circ');
    case 'fork':
      return directive('fork');
    case 'brace':
      return directive('brace');
    case 'brace-r':
      return directive('brace-r');
    case 'braces':
      return directive('braces');
    case 'h-cyl':
      return directive('h-cyl');
    case 'lin-cyl':
      return directive('lin-cyl');
    case 'win-pane':
      return directive('win-pane');
    case 'f-circ':
      return directive('f-circ');
    case 'notch-pent':
      return directive('notch-pent');
    case 'tag-doc':
      return directive('tag-doc');
    case 'tag-rect':
      return directive('tag-rect');
    case 'st-rect':
      return directive('st-rect');
    case 'flag':
      return directive('flag');
    case 'lin-doc':
      return directive('lin-doc');
    // 38-02: migration-window alias members emit their canonical targets
    // (flip-tri / sl-rect / st-rect / flag) — never the alias literal.
    // 38-06: the migration-window alias cases (manual-file, manual-input,
    // procs, paper-tape) left with the union — their canonical targets
    // (flip-tri, sl-rect, st-rect, flag) carry the identical directive()
    // emissions above, and the union no longer admits the alias keys.
    default:
      return `[${l}]`;
  }
}

const EDGE_HEAD_ID_RE = /^([A-Za-z_][A-Za-z0-9_-]*)/;
const WS_RE = /\s/;
const TRAILING_BARE_EDGE_ID_RE = /(?:^|\s)([A-Za-z_][A-Za-z0-9_-]*)@$/;

function isWsCode(c: number, s: string, i: number): boolean {
  if (c === 32 || (c >= 9 && c <= 13)) {
    return true;
  }
  return c > 127 && WS_RE.test(s[i]);
}

function isIdStartCode(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
}

function isIdCharCode(c: number): boolean {
  return (
    (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95 || c === 45
  );
}

function isStandaloneId(s: string): boolean {
  const len = s.length;
  if (len === 0 || !isIdStartCode(s.charCodeAt(0))) {
    return false;
  }
  for (let i = 1; i < len; i++) {
    if (!isIdCharCode(s.charCodeAt(i))) {
      return false;
    }
  }
  return true;
}

/**
 * 40-02 (EDGE-01): the probed-valid Flowchart arrow grammar as a length-aware
 * FAMILY table. The matrix is the planning probe record (40-probe-grammar.cjs
 * rounds 1-2 + the executor's 40-probe-glue.cjs at mermaid@12.3.0) — every
 * family below is probe-verified VALID at its minimum length and scales to
 * length 10. The drifted enumeration this table replaces carried the
 * Sequence-invalid flag-arrow tokens (probe: ERR) and matched no longer spelling;
 * `o--` / `x--` are INVALID at their bare 2-dash spelling in every form
 * (spaced, glued, labeled — probe ERR) and VALID from 3 dashes, so their
 * length-1 emitted forms are `o---` / `x---` (the mutator can never emit the
 * invalid spelling; the picker's separate `minimumLength: 2` flag on those
 * two option entries drives the link-length input's min attribute, not this
 * clamp).
 *
 * DoS (T-40-03): every matcher is a bounded-length sticky regex tried at one
 * position — the walk stays linear in line length on the per-keystroke
 * fence/parse path (the WR-02 lesson; pinned by a scale fixture in
 * arrow-grammar.test.ts).
 *
 * Glue rule (probe 40-probe-glue.cjs): an `o`/`x` glued DIRECTLY after a
 * `>`-terminated token merges into an invalid lexeme (`-->o B`, `-..->o B`,
 * `==>o B` all ERR) — arrowFinal families refuse such a match — while every
 * other glued id char is a legal zero-space target (`-->B`, `---B`,
 * `----oB`, `o==oB` all PARSE OK).
 *
 * Order matters at one position: suffix-carrying families precede the bare
 * runs of the same start character so `---o` is a circle end to B, never the
 * old engine's mis-split of an open line to a target named `o`.
 */
interface ArrowFamily {
  id: string;
  /** Sticky full-token matcher anchored at the candidate position. */
  re: RegExp;
  /** Single-length token — the picker's family identity. */
  canonical: string;
  /** User-facing minimum length — emission clamps up to it (1 everywhere). */
  minLength: number;
  /** True when the token ends in `>` (the glue rule applies). */
  arrowFinal: boolean;
  emit: (length: number) => string;
  /** User-facing length (1..10) from a matched span. */
  lengthOf: (span: string) => number;
}

const ARROW_FAMILIES: ArrowFamily[] = [
  {
    id: 'arrow',
    re: /-{2,11}>/y,
    canonical: '-->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `${'-'.repeat(n + 1)}>`,
    lengthOf: s => s.length - 2,
  },
  {
    id: 'circleEnd',
    re: /-{2,11}o/y,
    canonical: '--o',
    minLength: 1,
    arrowFinal: false,
    emit: n => `${'-'.repeat(n + 1)}o`,
    lengthOf: s => s.length - 2,
  },
  {
    id: 'crossEnd',
    re: /-{2,11}x/y,
    canonical: '--x',
    minLength: 1,
    arrowFinal: false,
    emit: n => `${'-'.repeat(n + 1)}x`,
    lengthOf: s => s.length - 2,
  },
  {
    id: 'dottedArrow',
    re: /-\.{1,10}->/y,
    canonical: '-.->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `-${'.'.repeat(n)}->`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'dottedOpen',
    re: /-\.[.-]{0,9}-/y,
    canonical: '-.-',
    minLength: 1,
    arrowFinal: false,
    emit: n => `-${'.'.repeat(n)}-`,
    lengthOf: s => s.length - 2,
  },
  {
    id: 'openLine',
    re: /-{3,12}/y,
    canonical: '---',
    minLength: 1,
    arrowFinal: false,
    emit: n => '-'.repeat(n + 2),
    lengthOf: s => s.length - 2,
  },
  {
    id: 'thickArrow',
    re: /={2,11}>/y,
    canonical: '==>',
    minLength: 1,
    arrowFinal: true,
    emit: n => `${'='.repeat(n + 1)}>`,
    lengthOf: s => s.length - 2,
  },
  {
    id: 'thickOpen',
    re: /={3,12}/y,
    canonical: '===',
    minLength: 1,
    arrowFinal: false,
    emit: n => '='.repeat(n + 2),
    lengthOf: s => s.length - 2,
  },
  {
    id: 'bidiArrow',
    re: /<-{2,11}>/y,
    canonical: '<-->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `<${'-'.repeat(n + 1)}>`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'bidiDotted',
    re: /<-\.{1,10}->/y,
    canonical: '<-.->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `<-${'.'.repeat(n)}->`,
    lengthOf: s => s.length - 4,
  },
  {
    id: 'bidiThick',
    re: /<={2,11}>/y,
    canonical: '<==>',
    minLength: 1,
    arrowFinal: true,
    emit: n => `<${'='.repeat(n + 1)}>`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'invisible',
    re: /~{3,12}/y,
    canonical: '~~~',
    minLength: 1,
    arrowFinal: false,
    emit: n => '~'.repeat(n + 2),
    lengthOf: s => s.length - 2,
  },
  {
    id: 'circleBoth',
    re: /o-{2,11}o/y,
    canonical: 'o--o',
    minLength: 1,
    arrowFinal: false,
    emit: n => `o${'-'.repeat(n + 1)}o`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'dottedCircleBoth',
    re: /o-\.[.-]{0,9}-o/y,
    canonical: 'o-.-o',
    minLength: 1,
    arrowFinal: false,
    emit: n => `o-${'.'.repeat(n)}-o`,
    lengthOf: s => s.length - 4,
  },
  {
    id: 'dottedCircleArrow',
    re: /o-\.{1,10}->/y,
    canonical: 'o-.->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `o-${'.'.repeat(n)}->`,
    lengthOf: s => s.length - 4,
  },
  {
    id: 'thickCircleBoth',
    re: /o={2,11}o/y,
    canonical: 'o==o',
    minLength: 1,
    arrowFinal: false,
    emit: n => `o${'='.repeat(n + 1)}o`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'thickCircleArrow',
    re: /o={2,11}>/y,
    canonical: 'o==>',
    minLength: 1,
    arrowFinal: true,
    emit: n => `o${'='.repeat(n + 1)}>`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'circleStart',
    re: /o-{3,12}/y,
    canonical: 'o--',
    minLength: 1,
    arrowFinal: false,
    emit: n => `o${'-'.repeat(n + 2)}`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'crossBoth',
    re: /x-{2,11}x/y,
    canonical: 'x--x',
    minLength: 1,
    arrowFinal: false,
    emit: n => `x${'-'.repeat(n + 1)}x`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'dottedCrossBoth',
    re: /x-\.[.-]{0,9}-x/y,
    canonical: 'x-.-x',
    minLength: 1,
    arrowFinal: false,
    emit: n => `x-${'.'.repeat(n)}-x`,
    lengthOf: s => s.length - 4,
  },
  {
    id: 'dottedCrossArrow',
    re: /x-\.{1,10}->/y,
    canonical: 'x-.->',
    minLength: 1,
    arrowFinal: true,
    emit: n => `x-${'.'.repeat(n)}->`,
    lengthOf: s => s.length - 4,
  },
  {
    id: 'thickCrossBoth',
    re: /x={2,11}x/y,
    canonical: 'x==x',
    minLength: 1,
    arrowFinal: false,
    emit: n => `x${'='.repeat(n + 1)}x`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'thickCrossArrow',
    re: /x={2,11}>/y,
    canonical: 'x==>',
    minLength: 1,
    arrowFinal: true,
    emit: n => `x${'='.repeat(n + 1)}>`,
    lengthOf: s => s.length - 3,
  },
  {
    id: 'crossStart',
    re: /x-{3,12}/y,
    canonical: 'x--',
    minLength: 1,
    arrowFinal: false,
    emit: n => `x${'-'.repeat(n + 2)}`,
    lengthOf: s => s.length - 3,
  },
  // Legacy leading-dot dotted arrow (probe PARSE OK) — parse-and-round-trip
  // only, never emitted by the picker (the 16-token core set excludes it).
  {
    id: 'leadingDotArrow',
    re: /\.->/y,
    canonical: '.->',
    minLength: 1,
    arrowFinal: true,
    emit: () => '.->',
    lengthOf: () => 1,
  },
];

/** The grammar gate: any family token at any legal length. */
const ARROW_RE = new RegExp(ARROW_FAMILIES.map(f => f.re.source).join('|'));

/** Family alternation source for composite regexes (updateNodeLabel's
 * arrow-line branch — built from the SAME table so no second drifted copy
 * of the token set can exist). */
const ARROW_FAMILIES_RE_SOURCE = ARROW_FAMILIES.map(f => f.re.source).join('|');

/** Edge-line capture shape for updateNodeLabel's rename path: the SAME
 * group layout the old inline regex carried (id, sourceRaw, arrow, label,
 * targetId, tail) with the family-table alternation. */
const EDGE_LINE_ARROW_RE = new RegExp(
  `^\\s*([A-Za-z_][A-Za-z0-9_-]*)([^\\n]*?)\\s*(${ARROW_FAMILIES_RE_SOURCE})\\s*(?:\\|([^|]*)\\|)?\\s*([A-Za-z_][A-Za-z0-9_-]*)([^\\n]*)$`
);

/** Bounded emission: the mutators never write beyond the probed grammar. */
const MAX_ARROW_LENGTH = 10;

/** First-character partitioned buckets of ARROW_FAMILIES preserving exact relative order. */
const ARROW_FAMILIES_DASH: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 45
);
const ARROW_FAMILIES_EQ: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 61
);
const ARROW_FAMILIES_LT: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 60
);
const ARROW_FAMILIES_TILDE: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 126
);
const ARROW_FAMILIES_O: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 111
);
const ARROW_FAMILIES_X: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 120
);
const ARROW_FAMILIES_DOT: ArrowFamily[] = ARROW_FAMILIES.filter(
  f => f.canonical.charCodeAt(0) === 46
);

/** Fast O(1) substring prefilter before ARROW_RE.test: every arrow family contains at least one of these 5 literals. */
function hasArrowToken(s: string): boolean {
  if (
    !s.includes('--') &&
    !s.includes('-.') &&
    !s.includes('==') &&
    !s.includes('~~') &&
    !s.includes('.->')
  ) {
    return false;
  }
  return ARROW_RE.test(s);
}

/** Try the family table at one position; null when no family matches (or the
 * glue rule rejects the match). Bounded patterns keep this linear. */
function matchArrowToken(s: string, i: number): { family: ArrowFamily; span: string } | null {
  if (i + 2 >= s.length) {
    return null;
  }
  const c0 = s.charCodeAt(i);
  const c1 = s.charCodeAt(i + 1);
  let bucket: ArrowFamily[];
  switch (c0) {
    case 45: // '-'
      if (c1 !== 45 && c1 !== 46) {
        return null;
      }
      bucket = ARROW_FAMILIES_DASH;
      break;
    case 61: // '='
      if (c1 !== 61) {
        return null;
      }
      bucket = ARROW_FAMILIES_EQ;
      break;
    case 60: // '<'
      if (c1 !== 45 && c1 !== 61) {
        return null;
      }
      bucket = ARROW_FAMILIES_LT;
      break;
    case 126: // '~'
      if (c1 !== 126) {
        return null;
      }
      bucket = ARROW_FAMILIES_TILDE;
      break;
    case 111: // 'o'
      if (c1 !== 45 && c1 !== 61) {
        return null;
      }
      bucket = ARROW_FAMILIES_O;
      break;
    case 120: // 'x'
      if (c1 !== 45 && c1 !== 61) {
        return null;
      }
      bucket = ARROW_FAMILIES_X;
      break;
    case 46: // '.'
      if (c1 !== 45 || s.charCodeAt(i + 2) !== 62) {
        return null;
      }
      bucket = ARROW_FAMILIES_DOT;
      break;
    default:
      return null;
  }
  for (let b = 0; b < bucket.length; b++) {
    const family = bucket[b];
    family.re.lastIndex = i;
    const m = family.re.exec(s);
    if (!m) {
      continue;
    }
    const span = m[0];
    if (family.arrowFinal) {
      const next = s[i + span.length];
      if (next === 'o' || next === 'x') {
        continue;
      }
    }
    return { family, span };
  }
  return null;
}

/** Resolve a picker family token + length to its emitted spelling. The
 * per-family minimum is honored (`o--` at length 1 emits `o---` — probe:
 * `o--` INVALID, `o---` PARSE OK); length clamps to the probed 1..10 band.
 * Null for a token outside the family table (the mutator declines). */
function emitArrowToken(familyToken: string, length: number): string | null {
  const family = ARROW_FAMILIES.find(f => f.canonical === familyToken);
  if (!family) {
    return null;
  }
  const n = Math.min(MAX_ARROW_LENGTH, Math.max(family.minLength, Math.trunc(length) || 1));
  return family.emit(n);
}

/**
 * Full arrow-line structure (id + optional shape raw + arrow + optional edge
 * label + target id + optional target raw). Shared by parseDiagram's edge
 * branch and the D6 fence so their verdicts on a line cannot drift.
 *
 * WR-02: this replaces the single ARROW_LINE_RE regex, whose two lazy
 * quantifiers paired with the 14-alternative arrow group backtracked
 * quadratically on long `@{`-bearing lines (measured x4 per size doubling,
 * seconds at 16 KB on this per-keystroke fence/parse path). The replacement
 * walks candidate arrow positions left-to-right, trying the alternatives in
 * the same per-position order as the old engine, and takes the first
 * candidate whose anchored tail continues — the winning split is the same,
 * the work is linear. Arrow-tail characters that are also id characters
 * (`-`, `o`, `x`) are handled by capping the id capture at the candidate
 * position. The id capture is the longest id-char prefix at or before the
 * arrow: the old lazy capture truncated multi-char ids to their first
 * letter (`node1 --> node2` parsed as node `n` labeled "ode1").
 */
/**
 * 40-01 (EDGE-02 markdown survival): depth/quote/backtick scan state shared
 * by the edge-line scanners. `(`, `[`, `{` open depth; straight single and
 * double quotes AND backtick-delimited Markdown-string spans are quote
 * state — an arrow-like token inside any of them never opens a hop. The
 * backtick channel is independent of the straight-quote channel (mermaid
 * Markdown strings are backtick-delimited INSIDE straight quotes, so a `"`
 * met while the straight quote is open stays content, and a `"` met inside
 * a backtick span stays content too).
 */
interface EdgeScanState {
  depth: number;
  quote: number; // 0 = none, 34 = '"', 39 = "'"
  inBackticks: boolean;
}

/** True when an arrow tested at the current position may open a hop. */
function edgeScanAtHopLevel(st: EdgeScanState): boolean {
  return st.depth === 0 && st.quote === 0 && !st.inBackticks;
}

/** Consume one character code into the scanner state (order: backtick, quote, depth). */
function edgeScanUpdate(st: EdgeScanState, c: number): void {
  if (st.inBackticks) {
    if (c === 96) {
      st.inBackticks = false;
    }
    return;
  }
  if (st.quote !== 0) {
    if (c === st.quote) {
      st.quote = 0;
    }
    return;
  }
  if (c === 96) {
    st.inBackticks = true;
    return;
  }
  if (c === 34 || c === 39) {
    st.quote = c;
    return;
  }
  if (c === 40 || c === 91 || c === 123) {
    st.depth++;
    return;
  }
  if (c === 41 || c === 93 || c === 125) {
    if (st.depth > 0) {
      st.depth--;
    }
  }
}

/**
 * The first-hop arrow-line match (40-02: typed, family-resolved — the old
 * fake-RegExpMatchArray layout is gone with the enumeration it mirrored).
 */
interface ArrowLineMatch {
  id: string;
  /** Slice between the head id and the arrow (may carry ` & B` amp text). */
  sourceRaw: string;
  /** AUTHORED matched spelling — re-emitted verbatim when untouched. */
  arrowSpan: string;
  /** Family canonical single-length token (`---->` parses to `-->`). */
  arrowType: string;
  /** User-facing length 1..10. */
  arrowLength: number;
  /** Absolute index of the arrow span within the trimmed line. */
  arrowIndex: number;
  edgeLabel?: string;
  targetId: string;
  targetRaw: string;
}

function matchArrowLine(trimmed: string): ArrowLineMatch | null {
  const len = trimmed.length;
  if (len === 0 || !isIdStartCode(trimmed.charCodeAt(0))) {
    return null;
  }
  let leadingIdLen = 1;
  while (leadingIdLen < len && isIdCharCode(trimmed.charCodeAt(leadingIdLen))) {
    leadingIdLen++;
  }
  // 40-01 (EDGE-02 markdown survival): the candidate walk carries the same
  // depth/quote state findNextHopArrow has — an arrow-like token inside a
  // bracket label (`A["x --> y"]`) or a quoted/backtick Markdown span never
  // wins the first-hop split. The state is inert on lines with no nesting,
  // so the winning split for plain lines stays the flat engine's (same walk
  // start at 1, same first continuing-tail win).
  const st: EdgeScanState = { depth: 0, quote: 0, inBackticks: false };
  for (let i = 1; i < len; i++) {
    if (edgeScanAtHopLevel(st)) {
      const token = matchArrowToken(trimmed, i);
      if (token) {
        const tail = matchEdgeTail(trimmed, i + token.span.length);
        if (tail) {
          const idLen = Math.min(leadingIdLen, i);
          return {
            id: trimmed.slice(0, idLen),
            sourceRaw: trimmed.slice(idLen, i),
            arrowSpan: token.span,
            arrowType: token.family.canonical,
            arrowLength: token.family.lengthOf(token.span),
            arrowIndex: i,
            edgeLabel: tail[0],
            targetId: tail[1],
            targetRaw: tail[2],
          };
        }
      }
    }
    edgeScanUpdate(st, trimmed.charCodeAt(i));
  }
  return null;
}

/**
 * Linear, allocation-light tail scan for `\s*(?:\|label\|)?\s*<target-id>`
 * starting at `from`. Deliberately NOT a regex: the equivalent
 * `^\s*(?:\|([^|]*)\|)?\s*(id)` pattern backtracks quadratically inside a
 * long whitespace run (for every position its first `\s*` gives back, the
 * second `\s*` rescans the rest of the run). Returns
 * [edgeLabel, targetId, targetRaw] with edgeLabel undefined when no
 * `|...|` is present, mirroring a non-participating group; null when no
 * target id continues the arrow.
 */
function matchEdgeTail(s: string, from: number): [string | undefined, string, string] | null {
  const len = s.length;
  let i = from;
  while (i < len && isWsCode(s.charCodeAt(i), s, i)) {
    i++;
  }
  let label: string | undefined;
  if (i < len && s.charCodeAt(i) === 124) {
    const close = s.indexOf('|', i + 1);
    if (close !== -1) {
      label = s.slice(i + 1, close);
      i = close + 1;
    }
  }
  while (i < len && isWsCode(s.charCodeAt(i), s, i)) {
    i++;
  }
  if (i >= len || !isIdStartCode(s.charCodeAt(i))) {
    return null;
  }
  let j = i + 1;
  while (j < len && isIdCharCode(s.charCodeAt(j))) {
    j++;
  }
  // `[^\n]*$` on the remainder always matches (callers pass single lines).
  return [label, s.slice(i, j), s.slice(j)];
}

/**
 * Strip a trailing bare 12.3 edge id (` e1@`) from a source/target span.
 * The id must be a standalone word ending the span; shape spans whose label
 * merely ends in `@` (inside quotes/braces) never match because the closer
 * trails the id. Returns the span without the id and the id itself (''
 * when the span carries none).
 */
function extractTrailingBareEdgeId(raw: string): { span: string; edgeId: string } {
  if (!raw.includes('@')) {
    return { span: raw, edgeId: '' };
  }
  const trim = raw.trim();
  const m = trim.match(TRAILING_BARE_EDGE_ID_RE);
  if (!m || m.index === undefined) {
    return { span: raw, edgeId: '' };
  }
  return { span: trim.slice(0, m.index).trimEnd(), edgeId: m[1] };
}

/**
 * Mermaid's inline-text link form: `A -- text --> B`, `A -. text .-> B`,
 * `A == text ==> B`, optionally with a `<` / `o` / `x` head on the opener
 * (`A <-- text --> B`). The family table only matches the CLOSING token, so
 * without this the opener and the label text were read as part of the
 * source/target span: the panel showed no label and every edge mutation
 * spliced at the closer (`A -- go -.-> B`, `A -- go e1@--> B`).
 */
interface InlineLabelOpener {
  /** Opener start (head included) within the scanned string. */
  start: number;
  /** Raw label text between the opener and the closing token. */
  text: string;
  /** The combined link spelled as one token (`-. x .->` → `-.->`). */
  arrowSpan: string;
  arrowType: string;
  arrowLength: number;
}

const INLINE_OPENER_BODIES: Record<string, true> = { '--': true, '==': true, '-.': true };

/**
 * Find the last top-level inline-label opener in `s[from, closerIndex)`.
 * `allowGluedId` accepts an opener glued to a preceding id character
 * (`A-- text -->B`, the first hop only — a glued head letter stays part of
 * the id there). The opener must be followed by whitespace and non-empty
 * text, and the combined link must be a known arrow family.
 */
function findInlineLabelOpener(
  s: string,
  from: number,
  closerIndex: number,
  closerSpan: string,
  allowGluedId: boolean
): InlineLabelOpener | null {
  const st: EdgeScanState = { depth: 0, quote: 0, inBackticks: false };
  let found: { start: number; end: number; head: string; body: string } | null = null;
  for (let i = 0; i < closerIndex; i++) {
    if (i >= from && edgeScanAtHopLevel(st)) {
      const prev = i === 0 ? ' ' : s[i - 1];
      const separated = /[\s@\])}"']/.test(prev);
      const head = /[<ox]/.test(s[i]) && separated ? s[i] : '';
      const bodyAt = i + head.length;
      const body = s.slice(bodyAt, bodyAt + 2);
      const after = s[bodyAt + 2] ?? '';
      if (
        INLINE_OPENER_BODIES[body] &&
        /\s/.test(after) &&
        (separated || head !== '' || (allowGluedId && isIdCharCode(prev.charCodeAt(0))))
      ) {
        found = { start: i, end: bodyAt + 2, head, body };
      }
    }
    edgeScanUpdate(st, s.charCodeAt(i));
  }
  if (!found) {
    return null;
  }
  const text = s.slice(found.end, closerIndex).trim();
  if (!text) {
    return null;
  }
  // `-. x .->` closes with the leading-dot token; spell the whole link the
  // way the family table knows it (`-.->`), head included (`<-- x -->` → `<-->`).
  const closer = found.body === '-.' && closerSpan.startsWith('.') ? `-${closerSpan}` : closerSpan;
  const combined = `${found.head}${closer}`;
  const token = matchArrowToken(`${combined}  `, 0);
  if (!token || token.span !== combined) {
    return null;
  }
  return {
    start: found.start,
    text,
    arrowSpan: combined,
    arrowType: token.family.canonical,
    arrowLength: token.family.lengthOf(combined),
  };
}

type NextHopArrow = {
  span: string;
  canonical: string;
  length: number;
  index: number;
  tail: [string | undefined, string, string];
};

function splitHopTailInternal(rest: string): {
  targetSpan: string;
  hopPrefix: string;
  next: NextHopArrow | null;
} {
  if (rest.length === 0) {
    return { targetSpan: '', hopPrefix: '', next: null };
  }
  const next = findNextHopArrow(rest);
  if (!next) {
    return { targetSpan: rest, hopPrefix: '', next: null };
  }
  const span = rest.slice(0, next.index);
  const { span: cleanSpan, edgeId } = extractTrailingBareEdgeId(span);
  if (edgeId) {
    return {
      targetSpan: cleanSpan,
      hopPrefix: `${span.slice(0, span.length - span.trimEnd().length).trimEnd()} ${edgeId}@`,
      next,
    };
  }
  return { targetSpan: span, hopPrefix: '', next };
}

/**
 * Split the text following a hop's target id into what the target node owns
 * and what belongs to the NEXT hop. The tail starts at the next top-level
 * hop arrow (depth/quote aware via findNextHopArrow); a bare `ident@`
 * immediately before that arrow is the next hop's edge id (mermaid 12.3
 * `A --> B e2@--> C`), not the target's shape. `hopPrefix` re-emits that id
 * verbatim before the tail.
 */
function splitHopTail(rest: string): { targetSpan: string; hopPrefix: string; tail: string } {
  const { targetSpan, hopPrefix, next } = splitHopTailInternal(rest);
  return { targetSpan, hopPrefix, tail: next ? rest.slice(next.index) : '' };
}

/**
 * Depth- and quote-aware scan for the NEXT edge arrow inside a hop remainder
 * (the text following a hop's target id). Mermaid chains hops on one line
 * (`A --> B --> C`), and a hop's target may carry a shape span whose label
 * contains arrow-like text (`B{text --> more}`, `B["-->"]`) — an arrow only
 * opens a new hop when it sits outside those spans AND a valid edge tail
 * (optional `|label|`, then a target id) continues it. Returns the arrow
 * alternative, its index in `s`, and the matched tail; null when the
 * remainder holds no further hop.
 */
function findNextHopArrow(s: string): NextHopArrow | null {
  // 40-01: the state machine moved to the shared EdgeScanState helpers —
  // identical depth/quote semantics, plus the backtick Markdown-string
  // channel (`` ` ``-delimited spans inside straight quotes). 40-02: the
  // family table resolves canonical + length per hop the same way.
  const len = s.length;
  const st: EdgeScanState = { depth: 0, quote: 0, inBackticks: false };
  for (let i = 0; i < len; i++) {
    if (edgeScanAtHopLevel(st)) {
      const token = matchArrowToken(s, i);
      if (token) {
        const tail = matchEdgeTail(s, i + token.span.length);
        if (tail) {
          return {
            span: token.span,
            canonical: token.family.canonical,
            length: token.family.lengthOf(token.span),
            index: i,
            tail,
          };
        }
      }
    }
    edgeScanUpdate(st, s.charCodeAt(i));
  }
  return null;
}

/**
 * All edge hops on one arrow line. Mermaid chains hops (`A --> B --> C`,
 * optionally with per-hop labels/arrows and shape spans on intermediate
 * targets); matchArrowLine only ever reports the FIRST hop and silently
 * discarded the rest — the visual model then lost every trailing node, and
 * a visual edit rewrote the line without them. The first hop is matched by
 * matchArrowLine; later hops are found by findNextHopArrow in the previous
 * hop's remainder, with each hop's target shape raw sliced to the text
 * before the next arrow.
 *
 * 40-02 (EDGE-01): each hop carries the AUTHORED arrow span (re-emitted
 * verbatim when no mutation touches it), the family canonical + user-facing
 * length, and the absolute arrow index the surgical mutators splice at. An
 * `&` group on either side (`A & B --> C & D`) expands to pairs at parse
 * time (one ParsedEdge per source-target combination); single-hop amp lines
 * stay mutable (member drops rebuild the group), amp + multi-hop fences.
 */
interface EdgeHop {
  /** AUTHORED matched spelling (`---->`) — verbatim on untouched re-emits. */
  arrowSpan: string;
  /** Family canonical single-length token (`-->`). */
  arrowType: string;
  /** User-facing length 1..10 (1 = plain token). */
  arrowLength: number;
  /** Absolute index of the arrow span within the trimmed line (the CLOSING
   * token for an inline-text link). */
  arrowIndex: number;
  /** Inline-text link (`-- text -->`): absolute [start, end) of the whole
   * link — opener, text and closer. Mutators canonicalize it to the pipe
   * form first (canonicalizeInlineHop). */
  inlineSpan?: { start: number; end: number };
  /** Bare 12.3 edge id attached directly before this hop's arrow (`e1@-->`). */
  edgeId: string;
  /** Trimmed label content ('' when none). */
  label: string;
  /** UNTRIMMED label span content between the pipes (surgery-exact). */
  labelRaw: string;
  targetId: string;
  /** UNTRIMMED slice the target node owns (bare next-hop id stripped). */
  targetShapeRaw: string;
  /** `--> B & C` — every target member; ≥2 entries only when grouped. */
  targetGroup?: { id: string; shapeRaw: string }[];
}

interface EdgeChain {
  sourceId: string;
  /** UNTRIMMED slice between the source id and the first arrow. */
  sourceShapeRaw: string;
  /** Bare edge id attached before the first hop's arrow, '' when none. */
  sourceEdgeId: string;
  hops: EdgeHop[];
  /** `A & B -->` — every source member; ≥2 entries only when grouped. */
  sourceGroup?: { id: string; shapeRaw: string }[];
  /** True when any `&` group exists on the line (sources or hop targets). */
  isAmp: boolean;
}

/**
 * Split a pre-arrow / post-target slice on TOP-LEVEL `&` separators (40-02
 * EDGE-01 amp chains). Depth/quote/backtick aware via the shared scanner —
 * an `&` inside a bracket label or quoted Markdown span never splits.
 * Returns null when the slice carries no top-level `&` (the non-amp shape)
 * or any `&`-side member lacks an id. Each member keeps its raw id + shape
 * span slice.
 */
function splitAmpGroup(
  headId: string,
  groupText: string
): { id: string; shapeRaw: string }[] | null {
  if (!groupText.includes('&')) {
    return null;
  }
  const full = `${headId}${groupText}`;
  const st: EdgeScanState = { depth: 0, quote: 0, inBackticks: false };
  const cuts: number[] = [];
  for (let i = 0; i < full.length; i++) {
    const c = full.charCodeAt(i);
    if (edgeScanAtHopLevel(st) && c === 38) {
      cuts.push(i);
    }
    edgeScanUpdate(st, c);
  }
  if (cuts.length === 0) {
    return null;
  }
  const parts: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    parts.push(full.slice(prev, cut));
    prev = cut + 1;
  }
  parts.push(full.slice(prev));
  const members = parts.map(p => {
    const t = p.trim();
    const id = t.match(EDGE_HEAD_ID_RE)?.[0] ?? '';
    return { id, shapeRaw: t.slice(id.length) };
  });
  if (members.some(m => !m.id)) {
    return null;
  }
  return members;
}

function unwrapPipeEdgeLabel(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    return t.slice(1, -1).replace(/#quot;/g, '"');
  }
  return t;
}

function formatPipeEdgeLabel(newLabel: string, previousRaw: string): string {
  if (!newLabel) return '';
  const prevTrimmed = previousRaw.trim();
  const wasQuoted =
    prevTrimmed.length >= 2 && prevTrimmed.startsWith('"') && prevTrimmed.endsWith('"');
  const needsQuotes = wasQuoted || /["[\]{}()<>]/.test(newLabel);
  if (needsQuotes) {
    return `|"${newLabel.replace(/"/g, '#quot;')}"|`;
  }
  return `|${newLabel}|`;
}

/** Exported for the EDGE-01 grammar battery (arrow-grammar.test.ts) — the
 * same matcher parseDiagram and every edge mutator run, pinned directly. */
export function matchEdgeChain(trimmed: string): EdgeChain | null {
  const first = matchArrowLine(trimmed);
  if (!first) {
    return null;
  }
  // Inline-text link (`A -- text --> B`): the opener and the text sit before
  // the closer the arrow walk matched — peel them off the source span (and
  // off a glued source id: `A-- text -->B`).
  const inline0 =
    first.edgeLabel === undefined
      ? findInlineLabelOpener(trimmed, 1, first.arrowIndex, first.arrowSpan, true)
      : null;
  const sourceId =
    inline0 && inline0.start < first.id.length ? trimmed.slice(0, inline0.start) : first.id;
  const sourceRawAll = inline0 ? trimmed.slice(sourceId.length, inline0.start) : first.sourceRaw;
  const extractedEdgeId = extractTrailingBareEdgeId(sourceRawAll);
  let sourceEdgeId = extractedEdgeId.edgeId;
  let sourceShapeRaw = sourceEdgeId ? extractedEdgeId.span : sourceRawAll;
  // 38-03: the ATTACHED line-start form (`e1@--> A`) has no source token
  // before the marker — the whole pre-arrow slice is the bare `id@` lexeme
  // (12.3 edge-id syntax with the source elided). The id is then BOTH the
  // source vertex (as before) and the edge's id, so its `id@{ ... }`
  // metadata line links to the edge for cascade deletion; re-emitting the
  // slice as a shape raw was the mangled `e1@` ghost-node defect.
  if (!sourceEdgeId && sourceRawAll.trim() === '@') {
    sourceEdgeId = sourceId;
    sourceShapeRaw = '';
  }
  // 40-02: the amp group splits AFTER the trailing edge id is stripped —
  // `A & B e1@--> C` carries the id on the shared hop0, not on member B.
  const sourceGroup = splitAmpGroup(sourceId, sourceEdgeId ? extractedEdgeId.span : sourceRawAll);
  const hops: EdgeHop[] = [];
  let arrowSpan = inline0?.arrowSpan ?? first.arrowSpan;
  let arrowType = inline0?.arrowType ?? first.arrowType;
  let arrowLength = inline0?.arrowLength ?? first.arrowLength;
  let arrowIndex = first.arrowIndex;
  let inlineSpan: EdgeHop['inlineSpan'] = inline0
    ? { start: inline0.start, end: first.arrowIndex + first.arrowSpan.length }
    : undefined;
  let edgeId = '';
  let labelRaw = inline0 ? inline0.text : (first.edgeLabel ?? '');
  let label = unwrapPipeEdgeLabel(labelRaw);
  let targetId = first.targetId;
  // text after the current hop's target id (a suffix of the trimmed line —
  // absolute offsets always derive as trimmed.length - rest.length).
  let rest = first.targetRaw;
  for (;;) {
    let targetSpan: string;
    let nextArrow: NextHopArrow | null = null;
    let nextEdgeId = '';
    let nextInline: InlineLabelOpener | null = null;
    if (rest.length === 0) {
      targetSpan = '';
    } else {
      const split = splitHopTailInternal(rest);
      targetSpan = split.targetSpan;
      nextArrow = split.next;
      if (split.hopPrefix) {
        nextEdgeId = split.hopPrefix.trim().replace(/@$/, '');
      }
      // Inline-text next hop (`--> B -- text --> C`): the opener + text are
      // not the target's shape; a bare id before the opener is the hop's id.
      if (nextArrow && nextArrow.tail[0] === undefined) {
        nextInline = findInlineLabelOpener(rest, 0, nextArrow.index, nextArrow.span, false);
        if (nextInline) {
          const pre = extractTrailingBareEdgeId(rest.slice(0, nextInline.start));
          targetSpan = pre.edgeId ? pre.span : rest.slice(0, nextInline.start);
          nextEdgeId = pre.edgeId;
        }
      }
    }
    // 40-02: the hop's target group splits on the span BEFORE the next hop
    // arrow (`--> B & C e2@--> D` — the `e2@` prefix belongs to hop 1).
    const group = splitAmpGroup(targetId, targetSpan);
    hops.push({
      arrowSpan,
      arrowType,
      arrowLength,
      arrowIndex,
      ...(inlineSpan ? { inlineSpan } : {}),
      edgeId,
      label,
      labelRaw,
      targetId,
      // A grouped hop's member-0 raw slice rides the group entry; the flat
      // slice stays for the ungrouped emit path.
      targetShapeRaw: group ? group[0].shapeRaw : targetSpan,
      ...(group && group.length > 1 ? { targetGroup: group } : {}),
    });
    if (!nextArrow) {
      break;
    }
    const [nextLabel, nextId, nextRaw] = nextArrow.tail;
    // rest is a suffix of the trimmed line; nextArrow.index is relative to
    // rest — the sum is the absolute arrow position.
    const restOffset = trimmed.length - rest.length;
    arrowSpan = nextInline?.arrowSpan ?? nextArrow.span;
    arrowType = nextInline?.arrowType ?? nextArrow.canonical;
    arrowLength = nextInline?.arrowLength ?? nextArrow.length;
    arrowIndex = restOffset + nextArrow.index;
    inlineSpan = nextInline
      ? { start: restOffset + nextInline.start, end: arrowIndex + nextArrow.span.length }
      : undefined;
    edgeId = nextEdgeId;
    labelRaw = nextInline ? nextInline.text : (nextLabel ?? '');
    label = unwrapPipeEdgeLabel(labelRaw);
    targetId = nextId;
    rest = nextRaw;
  }
  // Unify: the id before hop0's arrow is hop0's edge id (`A e1@--> B`).
  if (hops.length > 0) {
    hops[0].edgeId = sourceEdgeId;
  }
  const isAmp = (sourceGroup?.length ?? 0) > 1 || hops.some(h => (h.targetGroup?.length ?? 0) > 1);
  return {
    sourceId,
    sourceShapeRaw,
    sourceEdgeId,
    hops,
    ...(sourceGroup && sourceGroup.length > 1 ? { sourceGroup } : {}),
    isAmp,
  };
}

/**
 * Emit one hop in normalized single-space form, preserving its bare edge-id
 * prefix, authored arrow span, label, target and shape span (40-02: group
 * aware — a `&` target group re-emits every member).
 */
function emitHop(hop: EdgeHop): string {
  const labelSpan = hop.labelRaw
    ? `|${hop.labelRaw}|`
    : hop.label
      ? formatPipeEdgeLabel(hop.label, '')
      : '';
  const arrowPart = ` ${hop.edgeId ? `${hop.edgeId}@` : ''}${hop.arrowSpan}${labelSpan}`;
  if (hop.targetGroup) {
    return `${arrowPart} ${hop.targetGroup.map(m => `${m.id}${m.shapeRaw.trim()}`).join(' & ')}`;
  }
  return `${arrowPart} ${hop.targetId}${hop.targetShapeRaw}`;
}

/** Emit the chain lead: the `&`-joined source group, or the flat source. */
function emitChainLead(chain: EdgeChain): string {
  if (chain.sourceGroup) {
    return chain.sourceGroup.map(m => `${m.id}${m.shapeRaw.trim()}`).join(' & ');
  }
  return `${chain.sourceId}${chain.sourceShapeRaw.trim()}`;
}

/**
 * Rebuild a chain line after dropping hop `skip` (0-based). The lead node of
 * the surviving chain is the skipped hop's target (with its shape span), or
 * the original source when a later hop was removed. Null when no hop
 * remains (the caller deletes the line). Used by the chain-aware mutation
 * writers (removeEdge, removeNode). Amp + multi-hop chains never reach this
 * writer (fenced upstream); a grouped lead fails closed.
 */
function rebuildChainWithoutHop(chain: EdgeChain, skip: number, indent: string): string | null {
  const kept = chain.hops.filter((_, i) => i !== skip);
  if (kept.length === 0) {
    return null;
  }
  if (skip === 0) {
    // The skipped hop's target becomes the surviving chain's lead node —
    // every kept hop (starting with the first one) then re-emits fully.
    const lead = chain.hops[0];
    if (lead.targetGroup) {
      return null;
    }
    return `${indent}${lead.targetId}${lead.targetShapeRaw.trim()}${kept.map(emitHop).join('')}`;
  }
  return `${indent}${emitChainLead(chain)}${kept.map(emitHop).join('')}`;
}

/**
 * Locate the hop index connecting srcId to tgtId (40-02: amp aware — a pair
 * may name a source-group member on hop 0 or a target-group member).
 */
function findHopIndex(chain: EdgeChain, srcId: string, tgtId: string): number {
  return chain.hops.findIndex((h, idx) => {
    const srcMatch =
      idx === 0
        ? chain.sourceId === srcId || (chain.sourceGroup?.some(m => m.id === srcId) ?? false)
        : chain.hops[idx - 1].targetId === srcId;
    const tgtMatch = h.targetId === tgtId || (h.targetGroup?.some(m => m.id === tgtId) ?? false);
    return srcMatch && tgtMatch;
  });
}

const TRAILING_SEMI_RE = /;+\s*$/;

/**
 * Split a CSS declaration list from `style` / `classDef` / `linkStyle` directives.
 * Strips trailing semicolons before picking `;` vs `,` as the delimiter, and respects
 * parentheses (`rgb(...)`) and quotes so commas inside values stay intact.
 */
function splitCssDeclarations(val: string): string[] {
  const trimmedVal = val.trim();
  const cleaned = trimmedVal.endsWith(';') ? trimmedVal.replace(TRAILING_SEMI_RE, '') : trimmedVal;
  if (!cleaned) {
    return [];
  }

  const len = cleaned.length;
  let hasTopLevelSemi = false;
  if (cleaned.includes(';')) {
    let parenDepth = 0;
    let quote = 0;
    for (let i = 0; i < len; i++) {
      const c = cleaned.charCodeAt(i);
      if (quote !== 0) {
        if (c === quote) {
          quote = 0;
        }
        continue;
      }
      if (c === 34 || c === 39) {
        quote = c;
      } else if (c === 40) {
        parenDepth++;
      } else if (c === 41) {
        if (parenDepth > 0) {
          parenDepth--;
        }
      } else if (c === 59 && parenDepth === 0) {
        hasTopLevelSemi = true;
        break;
      }
    }
  }

  const delimCode = hasTopLevelSemi ? 59 : 44; // ';' : ','
  const parts: string[] = [];
  let start = 0;
  let parenDepth = 0;
  let quote = 0;
  for (let i = 0; i < len; i++) {
    const c = cleaned.charCodeAt(i);
    if (quote !== 0) {
      if (c === quote) {
        quote = 0;
      }
      continue;
    }
    if (c === 34 || c === 39) {
      quote = c;
    } else if (c === 92) {
      // 40-01 (EDGE-02): a backslash-escaped byte is LITERAL — keep BOTH
      // bytes in the value and never let the escaped char split (`5\,5`
      // stays one declaration). Applies to any escaped byte, so a lone
      // trailing backslash still passes through verbatim.
      if (i + 1 < len) {
        i++;
      }
    } else if (c === 40) {
      parenDepth++;
    } else if (c === 41) {
      if (parenDepth > 0) {
        parenDepth--;
      }
    } else if (c === delimCode && parenDepth === 0) {
      const slice = cleaned.slice(start, i).trim();
      if (slice) {
        parts.push(slice);
      }
      start = i + 1;
    }
  }
  const tail = cleaned.slice(start).trim();
  if (tail) {
    parts.push(tail);
  }
  return parts;
}

/**
 * 40-01 (EDGE-02): the `\,` style-value escape. Parse side: unescape to a
 * real comma in the stored value. Emit side: re-escape every UNQUOTED
 * comma (a comma inside quotes already re-parses as a literal, and escaping
 * it would change the authored bytes — decline-don't-normalize). Every other
 * byte passes through verbatim in both directions, so backslash-containing
 * values that never use the escape round-trip byte-identically.
 */
function unescapeCssCommas(v: string): string {
  return v.includes('\\,') ? v.replace(/\\,/g, ',') : v;
}

function escapeCssCommas(v: string): string {
  let out = '';
  let quote: string | null = null;
  for (const ch of v) {
    if (quote) {
      out += ch;
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === ',') {
      out += '\\,';
      continue;
    }
    out += ch;
  }
  return out;
}

function splitCssKeyValue(declaration: string): [string, string] | null {
  const colonIdx = declaration.indexOf(':');
  if (colonIdx === -1) {
    return null;
  }
  const k = declaration.slice(0, colonIdx).trim();
  const v = declaration.slice(colonIdx + 1).trim();
  if (!k || !v) {
    return null;
  }
  return [k, v];
}

export function parseStyleValue(val: string): NodeStyle {
  const style: NodeStyle = {};
  for (const part of splitCssDeclarations(val)) {
    const kv = splitCssKeyValue(part);
    if (!kv) {
      continue;
    }
    const [k, vRaw] = kv;
    const v = unescapeCssCommas(vRaw);
    if (k === 'fill') {
      style.fill = v;
    } else if (k === 'stroke') {
      style.stroke = v;
    } else if (k === 'stroke-width') {
      style.strokeWidth = v;
    } else if (k === 'stroke-dasharray') {
      style.strokeDasharray = v;
    } else if (k === 'color') {
      style.color = v;
    } else if (k === 'font-weight') {
      style.fontWeight = v;
    } else if (k === 'font-size') {
      style.fontSize = v;
    } else if (k === 'font-family') {
      style.fontFamily = v;
    } else if (k === 'rx') {
      style.rx = v;
    } else if (k === 'ry') {
      style.ry = v;
    } else if (k === 'opacity') {
      style.opacity = v;
    }
  }
  return style;
}

export function styleToString(style: NodeStyle): string {
  const parts: string[] = [];
  if (style.fill !== undefined) {
    parts.push(`fill:${escapeCssCommas(style.fill)}`);
  }
  if (style.stroke !== undefined) {
    parts.push(`stroke:${escapeCssCommas(style.stroke)}`);
  }
  if (style.strokeWidth !== undefined) {
    parts.push(`stroke-width:${escapeCssCommas(style.strokeWidth)}`);
  }
  if (style.strokeDasharray !== undefined) {
    parts.push(`stroke-dasharray:${escapeCssCommas(style.strokeDasharray)}`);
  }
  if (style.color !== undefined) {
    parts.push(`color:${escapeCssCommas(style.color)}`);
  }
  if (style.fontWeight !== undefined) {
    parts.push(`font-weight:${escapeCssCommas(style.fontWeight)}`);
  }
  if (style.fontSize !== undefined) {
    parts.push(`font-size:${escapeCssCommas(style.fontSize)}`);
  }
  if (style.fontFamily !== undefined) {
    parts.push(`font-family:${escapeCssCommas(style.fontFamily)}`);
  }
  if (style.rx !== undefined) {
    parts.push(`rx:${escapeCssCommas(style.rx)}`);
  }
  if (style.ry !== undefined) {
    parts.push(`ry:${escapeCssCommas(style.ry)}`);
  }
  if (style.opacity !== undefined) {
    parts.push(`opacity:${escapeCssCommas(style.opacity)}`);
  }
  return parts.join(',');
}

const LINK_STYLE_RE = /^linkStyle\s+(\d+(?:\s*,\s*\d+)*|default)\s+(.+)$/;

function parseLinkStyleLine(
  trimmed: string,
  linkStyles: Map<number | 'default', EdgeStyle>
): boolean {
  if (!trimmed.startsWith('linkStyle')) {
    return false;
  }
  const match = trimmed.match(LINK_STYLE_RE);
  if (!match) {
    return false;
  }
  const indexStr = match[1];
  const styleStr = match[2];
  const parsedStyle = parseEdgeStyleValue(styleStr);
  if (indexStr === 'default') {
    linkStyles.set('default', { ...linkStyles.get('default'), ...parsedStyle });
  } else {
    for (const rawIdx of indexStr.split(',')) {
      const idx = parseInt(rawIdx.trim(), 10);
      if (!Number.isNaN(idx)) {
        linkStyles.set(idx, { ...linkStyles.get(idx), ...parsedStyle });
      }
    }
  }
  return true;
}

export function parseLinkStyles(source: string): Map<number | 'default', EdgeStyle> {
  const linkStyles = new Map<number | 'default', EdgeStyle>();
  if (!source.includes('linkStyle')) {
    return linkStyles;
  }

  const len = source.length;
  let lineStart = 0;
  while (lineStart <= len) {
    const nlIdx = source.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? len : nlIdx;
    const trimmed = source.slice(lineStart, lineEnd).trim();
    if (trimmed.length > 9 && trimmed.charCodeAt(0) === 108) {
      parseLinkStyleLine(trimmed, linkStyles);
    }
    if (nlIdx === -1) {
      break;
    }
    lineStart = nlIdx + 1;
  }

  return linkStyles;
}

function parseEdgeStyleValue(val: string): EdgeStyle {
  const style: EdgeStyle = {};
  for (const part of splitCssDeclarations(val)) {
    const kv = splitCssKeyValue(part);
    if (!kv) {
      continue;
    }
    const [k, vRaw] = kv;
    const v = unescapeCssCommas(vRaw);
    // Support both camelCase and kebab-case property names
    if (k === 'stroke') {
      style.stroke = v;
    } else if (k === 'stroke-width' || k === 'strokeWidth') {
      style.strokeWidth = v;
    } else if (k === 'stroke-dasharray' || k === 'strokeDasharray') {
      style.strokeDasharray = v;
    } else if (k === 'opacity') {
      style.opacity = v;
    } else if (k === 'font-size' || k === 'fontSize') {
      style.fontSize = v;
    } else if (k === 'font-weight' || k === 'fontWeight') {
      style.fontWeight = v;
    } else if (k === 'fill') {
      style.fill = v;
    } else if (k === 'fill-opacity' || k === 'fillOpacity') {
      style.fillOpacity = v;
    } else if (k === 'color') {
      style.color = v;
    }
  }
  return style;
}

export function edgeStyleToString(style: EdgeStyle): string {
  const parts: string[] = [];
  if (style.stroke !== undefined) {
    parts.push(`stroke:${escapeCssCommas(style.stroke)}`);
  }
  if (style.strokeWidth !== undefined) {
    parts.push(`stroke-width:${escapeCssCommas(style.strokeWidth)}`);
  }
  if (style.strokeDasharray !== undefined) {
    parts.push(`stroke-dasharray:${escapeCssCommas(style.strokeDasharray)}`);
  }
  if (style.opacity !== undefined) {
    parts.push(`opacity:${escapeCssCommas(style.opacity)}`);
  }
  if (style.fontSize !== undefined) {
    parts.push(`font-size:${escapeCssCommas(style.fontSize)}`);
  }
  if (style.fontWeight !== undefined) {
    parts.push(`font-weight:${escapeCssCommas(style.fontWeight)}`);
  }
  // Include fill, fillOpacity, and color in linkStyle syntax so they persist during UI updates.
  // Mermaid incorrectly applies fill to edge paths, so we fix this in SVG post-processing.
  if (style.fill !== undefined) {
    parts.push(`fill:${escapeCssCommas(style.fill)}`);
  }
  if (style.fillOpacity !== undefined) {
    parts.push(`fill-opacity:${escapeCssCommas(style.fillOpacity)}`);
  }
  if (style.color !== undefined) {
    parts.push(`color:${escapeCssCommas(style.color)}`);
  }
  return parts.join(',');
}

export function updateLinkStyle(
  source: string,
  edgeIndex: number | 'default',
  style: EdgeStyle
): string {
  const lines = source.split('\n');
  const styleStr = edgeStyleToString(style);

  const existingIdx = lines.findIndex(l => {
    const t = l.trim();
    return t.match(new RegExp(`^linkStyle\\s+${edgeIndex}\\s+`));
  });

  const styleLine = `linkStyle ${edgeIndex} ${styleStr}`;

  if (existingIdx !== -1) {
    if (styleStr) {
      lines[existingIdx] = styleLine;
    } else {
      lines.splice(existingIdx, 1);
    }
  } else if (styleStr) {
    // Append after the last linkStyle line or at the end
    let insertIdx = lines.length;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim().startsWith('linkStyle')) {
        insertIdx = i + 1;
        break;
      }
    }
    lines.splice(insertIdx, 0, styleLine);
  }

  return lines.join('\n');
}

export function removeLinkStyles(source: string, indices: number[]): string {
  const indicesToRemove = new Set(indices);
  const lines = source.split('\n');
  const filtered = lines.filter(line => {
    const trimmed = line.trim();
    const match = trimmed.match(/^linkStyle\s+(\d+)/);
    if (match) {
      const idx = parseInt(match[1], 10);
      return !indicesToRemove.has(idx);
    }
    return true;
  });
  const result = filtered.join('\n').replace(/\n{3,}/g, '\n\n');
  if (source.endsWith('\n')) {
    return result.trimEnd() + '\n';
  }
  return result.trimEnd();
}

/**
 * Remove the edge line connecting srcId -> tgtId (as written in the code).
 * The removed edge's linkStyle line is dropped and subsequent linkStyle
 * indices are decremented, so edge styles stay attached to the right edges.
 */
/**
 * 38-03 (SHP-06): drop the linked `id@{...}` metadata lines of every dead id
 * from a rebuilt line list. The registry comes from parseDiagram on the
 * ORIGINAL source; matching is verbatim (trimmed) and the cascade only ever
 * DELETES — it never rewrites a line (decline-don't-normalize). Linked lines
 * of surviving entities are never touched and never reordered.
 */
function stripLinkedDirectiveLines(
  outLines: string[],
  source: string,
  deadIds: Iterable<string>
): string {
  const linked = parseDiagram(source).linkedDirectives;
  const doomed = new Set<string>();
  for (const id of deadIds) {
    for (const linkedLine of linked.get(id) ?? []) {
      doomed.add(linkedLine);
    }
  }
  if (doomed.size === 0) {
    return outLines.join('\n');
  }
  return outLines.filter(line => !doomed.has(line.trim())).join('\n');
}

/**
 * Rewrite an inline-text hop (`-- text -->`) in place to the canonical pipe
 * form (`-->|text|`) — same link, same label — so the surgical mutators can
 * splice the arrow, the label or a new `id@` exactly as for any other hop.
 */
function canonicalizeInlineHop(line: string, hop: EdgeHop): string {
  if (!hop.inlineSpan) {
    return line;
  }
  const indent = line.match(/^\s*/)?.[0] ?? '';
  const start = indent.length + hop.inlineSpan.start;
  const end = indent.length + hop.inlineSpan.end;
  return `${line.slice(0, start)}${hop.arrowSpan}${formatPipeEdgeLabel(hop.label, hop.labelRaw)}${line.slice(end)}`;
}

/** Every inline-text hop of an edge line in the pipe form (last hop first,
 * so earlier offsets stay valid). Lines with no inline hop come back as is. */
function canonicalizeInlineLine(line: string): string {
  const chain = matchEdgeChain(line.trim());
  if (!chain) {
    return line;
  }
  let out = line;
  for (let h = chain.hops.length - 1; h >= 0; h--) {
    out = canonicalizeInlineHop(out, chain.hops[h]);
  }
  return out;
}

/**
 * Locate a target hop in `lines`, supporting optional `edgeIndex` disambiguation
 * for parallel edges sharing `(srcId, tgtId)` (e.g. MCLAG / redundant links).
 * Falls back to the first `(srcId, tgtId)` match when `edgeIndex` is omitted.
 * An inline-text hop is canonicalized in `lines` first (callers mutate the
 * returned line), so every splice offset refers to the pipe form.
 */
function locateEdgeHopInLines(
  lines: string[],
  srcId?: string,
  tgtId?: string,
  edgeIndex?: number
): { lineIndex: number; chain: EdgeChain; hopIdx: number } | null {
  const found = findEdgeHopInLines(lines, srcId, tgtId, edgeIndex);
  if (!found || !found.chain.hops[found.hopIdx].inlineSpan) {
    return found;
  }
  lines[found.lineIndex] = canonicalizeInlineHop(
    lines[found.lineIndex],
    found.chain.hops[found.hopIdx]
  );
  const chain = matchEdgeChain(lines[found.lineIndex].trim());
  return chain ? { ...found, chain } : null;
}

function findEdgeHopInLines(
  lines: string[],
  srcId?: string,
  tgtId?: string,
  edgeIndex?: number
): { lineIndex: number; chain: EdgeChain; hopIdx: number } | null {
  if (edgeIndex !== undefined && edgeIndex >= 0) {
    let inFrontmatter = false;
    let fmClosed = false;
    let cursor = 0;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (i === 0 && trimmed === '---') {
        inFrontmatter = true;
        continue;
      }
      if (inFrontmatter && !fmClosed) {
        if (trimmed === '---') fmClosed = true;
        continue;
      }
      if (!trimmed || trimmed.startsWith('%%')) continue;
      if (
        /^(flowchart|graph|style|class|classDef|linkStyle|click|subgraph|direction|end)\b/i.test(
          trimmed
        )
      )
        continue;
      if (!hasArrowToken(trimmed)) continue;
      const chain = matchEdgeChain(trimmed);
      if (!chain) continue;

      const sourceCount = chain.sourceGroup ? chain.sourceGroup.length : 1;
      for (let hIdx = 0; hIdx < chain.hops.length; hIdx++) {
        const hop = chain.hops[hIdx];
        const hopSrcCount = hIdx === 0 ? sourceCount : 1;
        const hopTgtCount = hop.targetGroup ? hop.targetGroup.length : 1;
        const count = hopSrcCount * hopTgtCount;
        if (edgeIndex >= cursor && edgeIndex < cursor + count) {
          if (!srcId || !tgtId) {
            return { lineIndex: i, chain, hopIdx: hIdx };
          }
          const srcMatch =
            hIdx === 0
              ? chain.sourceId === srcId || (chain.sourceGroup?.some(m => m.id === srcId) ?? false)
              : chain.hops[hIdx - 1].targetId === srcId;
          const tgtMatch =
            hop.targetId === tgtId || (hop.targetGroup?.some(m => m.id === tgtId) ?? false);
          if (srcMatch && tgtMatch) {
            return { lineIndex: i, chain, hopIdx: hIdx };
          }
        }
        cursor += count;
      }
    }
  }

  if (!srcId || !tgtId) return null;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith(srcId) && !ARROW_RE.test(trimmed)) continue;
    const chain = matchEdgeChain(trimmed);
    if (!chain) continue;
    const hopIdx = findHopIndex(chain, srcId, tgtId);
    if (hopIdx !== -1) {
      return { lineIndex: i, chain, hopIdx };
    }
  }
  return null;
}

export function removeEdge(
  source: string,
  srcId: string,
  tgtId: string,
  edgeIndex?: number
): string {
  const lines = source.split('\n');
  const located = locateEdgeHopInLines(lines, srcId, tgtId, edgeIndex);
  if (!located) {
    return source;
  }
  const { lineIndex: edgeIdx, chain, hopIdx } = located;
  // 38-03 (SHP-06): the dead hop's 12.3 edge id cascades its linked
  // `id@{...}` metadata lines (generic by id — orphaned `e1@{ animate: true }`
  // ghost lines die with their edge).
  const deadEdgeId = chain.hops[hopIdx]?.edgeId ?? '';

  // 40-02 (EDGE-01): an amp line drops the PAIR's member from its group and
  // rebuilds — `A & B --> C & D` minus (A,C) re-emits `B --> C & D`; a
  // singleton group drops the `&`. Multi-hop amp lines are fenced (decline —
  // the D6 pill guards them read-only upstream).
  if (chain.isAmp) {
    if (chain.hops.length > 1) {
      return source;
    }
    const hop = chain.hops[hopIdx];
    let sources = chain.sourceGroup ?? [{ id: chain.sourceId, shapeRaw: chain.sourceShapeRaw }];
    let targets = hop.targetGroup ?? [{ id: hop.targetId, shapeRaw: hop.targetShapeRaw }];
    // ONE member drops per removed pair: the source member when srcId is a
    // source-group member, otherwise the target member — a cross-product
    // line cannot express a single missing pair, and dropping BOTH sides
    // would take out two edges (the plan's coarse one-member disposition).
    const srcIsMember = chain.sourceGroup?.some(m => m.id === srcId) ?? false;
    const tgtIsMember = hop.targetGroup?.some(m => m.id === tgtId) ?? false;
    if (srcIsMember) {
      sources = sources.filter(m => m.id !== srcId);
    } else if (tgtIsMember) {
      targets = targets.filter(m => m.id !== tgtId);
    }
    // A member drop that empties either side kills the whole hop → the
    // single-hop line dies entirely (with its cascade).
    if (sources.length === 0 || targets.length === 0) {
      const filtered = lines.filter((_, i) => i !== edgeIdx);
      return stripLinkedDirectiveLines(filtered, source, deadEdgeId ? [deadEdgeId] : []);
    }
    const indent = lines[edgeIdx].match(/^\s*/)?.[0] ?? '';
    const srcPart = sources.map(m => `${m.id}${m.shapeRaw.trim()}`).join(' & ');
    const hopOut: EdgeHop = {
      ...hop,
      targetId: targets[0].id,
      targetShapeRaw: targets[0].shapeRaw,
      // A collapsed group must NOT inherit the spread hop's old group —
      // emitHop keys on the group's presence, so a singleton override is
      // load-bearing (a stale `[B, C]` here re-emits the removed member).
      ...(targets.length > 1 ? { targetGroup: targets } : { targetGroup: undefined }),
    };
    lines[edgeIdx] = `${indent}${srcPart}${emitHop(hopOut)}`;
    return stripLinkedDirectiveLines(lines, source, []);
  }

  if (chain.hops.length > 1) {
    lines[edgeIdx] =
      rebuildChainWithoutHop(chain, hopIdx, lines[edgeIdx].match(/^\s*/)?.[0] ?? '') ?? '';
    return stripLinkedDirectiveLines(lines, source, deadEdgeId ? [deadEdgeId] : []);
  }

  // linkStyle indices count edge lines in code order — same numbering mermaid uses
  const isEdgeLine = (line: string): boolean => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('%%')) {
      return false;
    }
    if (
      /^(flowchart|graph|style|class|classDef|linkStyle|click|subgraph|direction|end)\b/i.test(
        trimmed
      )
    ) {
      return false;
    }
    return matchEdgeChain(trimmed) !== null;
  };
  const ordinal = lines.slice(0, edgeIdx).filter(isEdgeLine).length;

  const filtered = lines.flatMap((line, i) => {
    if (i === edgeIdx) {
      return [];
    }
    const m = line.trim().match(/^linkStyle\s+(\d+)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n === ordinal) {
        return [];
      }
      if (n > ordinal) {
        return [line.replace(/^(linkStyle\s+)(\d+)/, `$1${n - 1}`)];
      }
    }
    return [line];
  });
  // 38-03: linked metadata lines of the dead edge id cascade with it. They
  // are not edge lines (no arrow), so the linkStyle ordinal math above never
  // counted them and removing them keeps every remaining index valid.
  return stripLinkedDirectiveLines(filtered, source, deadEdgeId ? [deadEdgeId] : []);
}

/**
 * Remove the `subgraph <id>` block and its matching `end` while KEEPING the
 * lines in between — child nodes de-nest to the root, nested subgraph blocks
 * survive untouched. The subgraph's own `direction` and `style`/`class` lines
 * are removed with it.
 */
export function removeSubgraph(source: string, subgraphId: string): string {
  const lines = source.split('\n');
  const openRe = new RegExp(`^subgraph\\s+${escapeRegex(subgraphId)}\\b`);
  const startIdx = lines.findIndex(line => openRe.test(line.trim()));
  if (startIdx === -1) {
    return source;
  }

  // Find the matching end, counting nested subgraph opens
  let depth = 1;
  let endIdx = -1;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^subgraph\s+\S/.test(trimmed)) {
      depth++;
    } else if (trimmed === 'end') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) {
    // One-line inline form: `subgraph id[label] N1[x] end` (user paste). The
    // multi-line scan finds no isolated `end` and would silently no-op.
    // Strip the wrapper keywords from the line, keeping the content.
    if (/(^|\s)subgraph\s+\S/.test(lines[startIdx]) && /\bend\s*$/.test(lines[startIdx])) {
      lines[startIdx] = lines[startIdx]
        .replace(/^\s*subgraph\s+\S+/, '')
        .replace(/\s*\bend\s*$/, '');
      const kept = lines.filter(line => {
        const trimmed = line.trim();
        if (
          trimmed.startsWith(`style ${subgraphId} `) ||
          trimmed.startsWith(`style ${subgraphId}\t`)
        ) {
          return false;
        }
        if (trimmed.startsWith(`class ${subgraphId} `)) {
          return false;
        }
        return true;
      });
      // 38-03: the subgraph's linked directive lines (`SG@{ view: collapsed }`)
      // cascade with it (generic by id).
      return stripLinkedDirectiveLines(kept, source, [subgraphId]);
    }
    return source;
  }

  const kept = lines
    .filter((line, i) => {
      if (i === startIdx || i === endIdx) {
        return false;
      }
      // drop the block's own direction lines; children between the braces stay
      if (i > startIdx && i < endIdx && line.trim().startsWith('direction ')) {
        return false;
      }
      return true;
    })
    .filter(line => {
      const trimmed = line.trim();
      if (
        trimmed.startsWith(`style ${subgraphId} `) ||
        trimmed.startsWith(`style ${subgraphId}\t`)
      ) {
        return false;
      }
      if (trimmed.startsWith(`class ${subgraphId} `)) {
        return false;
      }
      return true;
    });
  // 38-03: the subgraph's linked directive lines cascade with it.
  return stripLinkedDirectiveLines(kept, source, [subgraphId]);
}

/**
 * 40-02 (EDGE-01): retarget ONE pair's arrow via the length-aware family
 * table. The signature grows the user-facing length (default 1) and the
 * write is SURGICAL — only the hop's arrow span is spliced, so every other
 * byte of the line (spacing, sibling hops' authored spellings, shapes,
 * labels) survives verbatim. Per-family minimums are honored (`o--` at
 * length 1 emits `o---`) and emission clamps to the probed 1..10 band.
 * Tokens outside the family table decline (return source unchanged), and an
 * amp + multi-hop line declines (fenced upstream by the D6 pill).
 */
export function updateEdgeArrowType(
  source: string,
  srcId: string,
  tgtId: string,
  newType: string,
  length = 1,
  edgeIndex?: number
): string {
  const emitted = emitArrowToken(newType, length);
  if (emitted === null) {
    return source;
  }
  const lines = source.split('\n');
  const located = locateEdgeHopInLines(lines, srcId, tgtId, edgeIndex);
  if (!located) {
    return source;
  }
  const { lineIndex: i, chain, hopIdx } = located;
  if (chain.isAmp && chain.hops.length > 1) {
    return source;
  }
  const hop = chain.hops[hopIdx];
  const indent = lines[i].match(/^\s*/)?.[0] ?? '';
  const at = indent.length + hop.arrowIndex;
  lines[i] = lines[i].slice(0, at) + emitted + lines[i].slice(at + hop.arrowSpan.length);
  return lines.join('\n');
}

/**
 * 40-02: relabel ONE pair's hop with the same surgical splice contract as
 * updateEdgeArrowType — the label span (authored, whitespace-exact via
 * labelRaw) is the only bytes touched; an empty newLabel removes the
 * `|...|` span entirely. Preserves or adds quotes when needed.
 */
export function updateEdgeLabel(
  source: string,
  srcId: string,
  tgtId: string,
  newLabel: string,
  edgeIndex?: number
): string {
  const lines = source.split('\n');
  const located = locateEdgeHopInLines(lines, srcId, tgtId, edgeIndex);
  if (!located) {
    return source;
  }
  const { lineIndex: i, chain, hopIdx } = located;
  if (chain.isAmp && chain.hops.length > 1) {
    return source;
  }
  const hop = chain.hops[hopIdx];
  const indent = lines[i].match(/^\s*/)?.[0] ?? '';
  const arrowEnd = indent.length + hop.arrowIndex + hop.arrowSpan.length;
  // Detect whether `|...|` is physically present right after the arrow (incl. empty `||`)
  const afterArrow = lines[i].slice(arrowEnd);
  const pipeMatch = afterArrow.match(/^(\s*)\|([^|]*)\|/);
  const labelOut = formatPipeEdgeLabel(newLabel, hop.labelRaw);
  if (pipeMatch) {
    lines[i] =
      lines[i].slice(0, arrowEnd) +
      pipeMatch[1] +
      labelOut +
      lines[i].slice(arrowEnd + pipeMatch[0].length);
  } else {
    lines[i] = lines[i].slice(0, arrowEnd) + labelOut + lines[i].slice(arrowEnd);
  }
  return lines.join('\n');
}

/**
 * 40-02 (EDGE-03, T-40-04): rename (or relocate) one edge's bare 12.3 id.
 * The `oldId@` token on the edge line is rewritten to `newId@` — the token
 * abuts its hop arrow, so the splice position derives from the hop's arrow
 * index — AND every whole-token reference inside `class` id lists and the
 * `classDef` name position follows. A crafted id cannot splice extra class
 * members: newId validates the mermaid-id charset and the class-list rewrite
 * matches whole comma-split tokens only. Declines (returns source) on an
 * invalid id, an unknown oldId, or the fenced amp + multi-hop shape.
 */
export function updateEdgeId(source: string, oldId: string, newId: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(newId)) {
    return source;
  }
  if (oldId === newId) {
    return source;
  }
  const lines = source.split('\n');
  let renamed = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith(oldId) && !ARROW_RE.test(trimmed)) {
      continue;
    }
    const chain = matchEdgeChain(trimmed);
    if (!chain || !chainCarriesEdgeId(chain, oldId)) {
      continue;
    }
    if (chain.isAmp && chain.hops.length > 1) {
      return source;
    }
    // locate the hop carrying the id and its token position
    const hopIdx = chain.sourceEdgeId === oldId ? 0 : chain.hops.findIndex(h => h.edgeId === oldId);
    if (hopIdx === -1) {
      continue;
    }
    const hop = chain.hops[hopIdx];
    const indent = lines[i].match(/^\s*/)?.[0] ?? '';
    // An inline-text hop carries its id before the opener (`A e1@-- x --> B`).
    const tokenStart =
      indent.length + (hop.inlineSpan?.start ?? hop.arrowIndex) - (oldId.length + 1);
    lines[i] =
      lines[i].slice(0, tokenStart) + `${newId}@` + lines[i].slice(tokenStart + oldId.length + 1);
    renamed = true;
    break;
  }
  if (!renamed) {
    return source;
  }
  // whole-token references in class id lists + the classDef name position —
  // AND the standalone `oldId@{...}` metadata lines cascade with the rename
  // (a rename that orphaned them would silently detach the edge's motion
  // settings — the same ghost-footprint rule the 38-03 delete cascade fixed).
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const metaMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_-]*)(@\{.*\})$/);
    if (metaMatch && metaMatch[1] === oldId) {
      const indent = lines[i].match(/^\s*/)?.[0] ?? '';
      lines[i] = `${indent}${newId}${metaMatch[2]}`;
      continue;
    }
    const classMatch = trimmed.match(/^class\s+([A-Za-z0-9_,\s-]+?)\s+([^\s;]+)\s*(;?\s*)$/);
    if (classMatch) {
      const ids = classMatch[1].split(',').map(id => id.trim());
      if (ids.includes(oldId)) {
        const indent = lines[i].match(/^\s*/)?.[0] ?? '';
        const next = ids.map(id => (id === oldId ? newId : id)).join(',');
        lines[i] = `${indent}class ${next} ${classMatch[2]}${classMatch[3].trim()}`;
      }
      continue;
    }
    const defMatch = trimmed.match(/^classDef\s+([A-Za-z_][A-Za-z0-9_-]*)(\s+.*$)/);
    if (defMatch && defMatch[1] === oldId) {
      const indent = lines[i].match(/^\s*/)?.[0] ?? '';
      lines[i] = `${indent}classDef ${newId}${defMatch[2]}`;
    }
  }
  return lines.join('\n');
}

/**
 * 40-02 (EDGE-03): the lowest free `e<n>` across the parsed edges' bare ids —
 * generateNodeId's naming idiom applied to the edge-id namespace.
 */
export function generateEdgeId(source: string): string {
  const taken = new Set<string>();
  for (const edge of parseDiagram(source).edges) {
    if (edge.edgeId) {
      taken.add(edge.edgeId);
    }
  }
  let i = 1;
  while (taken.has(`e${i}`)) {
    i++;
  }
  return `e${i}`;
}

/**
 * The 1-click animate preset. Mermaid 13 drops CSS `animation` from
 * classDef/linkStyle (STYLE_PROPERTY_DROPPED) and animates edges natively
 * from `animate: true` metadata (SMIL stroke-dashoffset on a 9,5 dash), so
 * the preset upserts that param — minting the next free edge id when the hop
 * carries none, keeping the edge's other typed params. Idempotent: an
 * already-animated edge returns the source unchanged. Declines on the
 * fenced amp + multi-hop shape and on metadata the parser cannot fully
 * consume (upsertEdgeMetadataAtIndex / updateEdgeMetadata D6 contract).
 */
export function applyEdgeAnimatePreset(
  source: string,
  srcId: string,
  tgtId: string,
  edgeIndex?: number
): string {
  const edges = parseDiagram(source).edges;
  const index =
    edgeIndex !== undefined && edgeIndex >= 0
      ? edgeIndex
      : edges.findIndex(e => e.source === srcId && e.target === tgtId);
  const edge = edges[index];
  if (!edge || edge.source !== srcId || edge.target !== tgtId) {
    return source;
  }
  if (edge.metadata?.animate === true) {
    return source;
  }
  const { unknownParams: _unknown, ...typed } = edge.metadata ?? {};
  return upsertEdgeMetadataAtIndex(source, index, { ...typed, animate: true }, srcId, tgtId);
}

/**
 * Assign a bare 12.3 edge id (`newId@`) onto an id-less hop at `edgeIndex`,
 * or rename the existing `edgeId` via `updateEdgeId`.
 */
export function assignOrUpdateEdgeId(
  source: string,
  edgeIndex: number,
  newId: string,
  srcId?: string,
  tgtId?: string
): string {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(newId)) {
    return source;
  }
  const parsed = parseDiagram(source);
  const existingEdge = parsed.edges[edgeIndex];
  if (existingEdge?.edgeId) {
    return updateEdgeId(source, existingEdge.edgeId, newId);
  }
  // Prevent collisions with existing node, subgraph, or edge ids
  if (
    parsed.nodes.some(n => n.id === newId) ||
    parsed.subgraphs.some(s => s.id === newId) ||
    parsed.edges.some(e => e.edgeId === newId)
  ) {
    return source;
  }
  const lines = source.split('\n');
  const located = locateEdgeHopInLines(
    lines,
    srcId ?? existingEdge?.source,
    tgtId ?? existingEdge?.target,
    edgeIndex
  );
  if (!located) {
    return source;
  }
  const { lineIndex: i, chain, hopIdx } = located;
  if (chain.isAmp && chain.hops.length > 1) {
    return source;
  }
  const hop = chain.hops[hopIdx];
  const indent = lines[i].match(/^\s*/)?.[0] ?? '';
  const at = indent.length + hop.arrowIndex;
  const pad = at > 0 && !WS_RE.test(lines[i][at - 1] ?? '') ? ' ' : '';
  lines[i] = lines[i].slice(0, at) + `${pad}${newId}@` + lines[i].slice(at);
  return lines.join('\n');
}

/**
 * Upsert or clear `EdgeMetadata` on the edge at `edgeIndex`, automatically
 * minting a fresh `e<n>@` id when an id-less edge receives non-empty metadata.
 */
export function upsertEdgeMetadataAtIndex(
  source: string,
  edgeIndex: number,
  metadata: EdgeMetadata | null,
  srcId?: string,
  tgtId?: string
): string {
  const parsed = parseDiagram(source);
  const existingEdge = parsed.edges[edgeIndex];
  if (existingEdge?.edgeId) {
    return updateEdgeMetadata(source, existingEdge.edgeId, metadata);
  }
  if (!metadata || buildEdgeMetadataSpan('e1', metadata) === null) {
    return source;
  }
  const mintedId = generateEdgeId(source);
  const withId = assignOrUpdateEdgeId(
    source,
    edgeIndex,
    mintedId,
    srcId ?? existingEdge?.source,
    tgtId ?? existingEdge?.target
  );
  if (withId === source) {
    return source;
  }
  return updateEdgeMetadata(withId, mintedId, metadata);
}

/**
 * Render the canonical `edgeId@{ ... }` span for typed metadata, or null
 * when the metadata carries no meaningful param (the clear case). Emission
 * is strictly bounded formatters (T-40-01/T-40-02): canonical param order
 * animate, animation, step, curve; absent params omitted; booleans and
 * numbers bare; `curve` re-emits as a bare token when it is one and a
 * double-quoted, re-escaped literal otherwise. `unknownParams` on the
 * payload is never emitted — unknown content cannot be re-spoken by the
 * mutator, only preserved verbatim in source (which the decline below
 * enforces).
 */
function buildEdgeMetadataSpan(edgeId: string, metadata: EdgeMetadata): string | null {
  const params: string[] = [];
  if (metadata.animate === true) {
    params.push('animate: true');
  }
  if (metadata.animation) {
    params.push(`animation: ${metadata.animation}`);
  }
  if (metadata.step !== undefined && Number.isInteger(metadata.step) && metadata.step > 0) {
    params.push(`step: ${metadata.step}`);
  }
  if (metadata.curve !== undefined && metadata.curve !== '') {
    params.push(
      /^[A-Za-z_][\w-]*$/.test(metadata.curve)
        ? `curve: ${metadata.curve}`
        : `curve: "${metadata.curve.replace(/(["\\])/g, '\\$1')}"`
    );
  }
  if (params.length === 0) {
    return null;
  }
  return `${edgeId}@{ ${params.join(', ')} }`;
}

/** Does a parsed chain carry the given bare edge id on any of its hops? */
function chainCarriesEdgeId(chain: EdgeChain, edgeId: string): boolean {
  if (chain.sourceEdgeId === edgeId) {
    return true;
  }
  return chain.hops.some(h => h.edgeId === edgeId);
}

/**
 * 40-01 (EDGE-02): emit / replace / remove the standalone `edgeId@{...}`
 * metadata line for one edge. Contract:
 * - `metadata: null` (or an object with no meaningful param — `animate:
 *   false` alone is the "off" case) removes the existing line(s).
 * - A populated metadata REPLACES the existing line IN PLACE (never appends
 *   a duplicate; degenerate duplicate typed lines collapse to one); with no
 *   existing line it INSERTS immediately AFTER the edge declaration line
 *   carrying `edgeId` (the last one) — never before, never inline.
 * - D6 decline: an existing line the parser cannot fully consume
 *   (malformed span, unknown/fenced params) is returned unchanged — nothing
 *   the parser cannot fully consume is ever rewritten. Same for an id-less
 *   request (no valid mermaid id, or no edge line carries the id and
 *   nothing exists to remove).
 */
export function updateEdgeMetadata(
  source: string,
  edgeId: string,
  metadata: EdgeMetadata | null
): string {
  // The id re-enters source text — only a valid mermaid id may (T-40-01).
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(edgeId)) {
    return source;
  }
  const lines = source.split('\n');
  const lineRe = new RegExp(`^${escapeRegex(edgeId)}(@\\{.*\\})$`);
  const existing: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lineRe.test(lines[i].trim())) {
      existing.push(i);
    }
  }
  // D6 decline: a line whose span is unparseable or carries unknownParams
  // is never rewritten (removal included) — its migration is a manual edit,
  // the same rule the 39-01 media spans landed.
  for (const idx of existing) {
    const m = lines[idx].trim().match(lineRe);
    const parsed = m ? parseEdgeDirectiveSpan(m[1]) : null;
    if (!parsed || (parsed.unknownParams?.length ?? 0) > 0) {
      return source;
    }
  }
  const emitted = metadata ? buildEdgeMetadataSpan(edgeId, metadata) : null;
  if (existing.length > 0) {
    const doomed = new Set(existing);
    if (!emitted) {
      return lines.filter((_, i) => !doomed.has(i)).join('\n');
    }
    // Replace the first line in place (indent preserved); collapse any
    // degenerate duplicates so exactly one metadata line survives.
    const indent = lines[existing[0]].match(/^\s*/)?.[0] ?? '';
    lines[existing[0]] = `${indent}${emitted}`;
    return lines.filter((_, i) => i === existing[0] || !doomed.has(i)).join('\n');
  }
  if (!emitted) {
    return source;
  }
  // Insert after the LAST edge declaration line that carries this edge id
  // (matchEdgeChain is the same matcher parseDiagram used to link the id).
  let anchor = -1;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      continue;
    }
    const chain = matchEdgeChain(trimmed);
    if (chain && chainCarriesEdgeId(chain, edgeId)) {
      anchor = i;
    }
  }
  if (anchor === -1) {
    return source;
  }
  const indent = lines[anchor].match(/^\s*/)?.[0] ?? '';
  lines.splice(anchor + 1, 0, `${indent}${emitted}`);
  return lines.join('\n');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 40-04 (EDGE-05): emit / replace / remove the standalone
 * `subgraphId@{ view: ... }` directive line for one subgraph. Contract:
 * - `view: 'collapsed'` emits `subgraphId@{ view: collapsed }` as its own
 *   line immediately AFTER the block's depth-matched `end` — NEVER inline
 *   on the `subgraph` header (the inline `subgraph id@{...}` form is a
 *   mermaid parse error, probe-verified). An existing fully-consumed
 *   directive line REPLACES in place (never a duplicate; degenerate
 *   duplicates collapse to one).
 * - `view: 'expanded' | null` on a subgraph with NO directive line returns
 *   source unchanged (the empty resolution — expanding an already-expanded
 *   subgraph emits nothing); an existing directive line is REMOVED
 *   (expand-to-default: absent = expanded).
 * - D6 decline: an existing line the subgraph family cannot fully consume
 *   (unknown view value, unknown sibling param, another family's keys,
 *   empty span) is returned unchanged — nothing the parser cannot fully
 *   consume is ever rewritten. Same for the inline ONE-LINE subgraph form
 *   (no isolated `end` to emit after), an unterminated block, an unknown
 *   id, or an id-less request (no valid mermaid id / no such block).
 */
export function updateSubgraphView(
  source: string,
  subgraphId: string,
  view: 'collapsed' | 'expanded' | null
): string {
  // The id re-enters source text — only a valid mermaid id may (T-40-01).
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(subgraphId)) {
    return source;
  }
  const lines = source.split('\n');
  const lineRe = new RegExp(`^${escapeRegex(subgraphId)}(@\\{.*\\})$`);
  const existing: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lineRe.test(lines[i].trim())) {
      existing.push(i);
    }
  }
  // D6 decline: a line is rewritten ONLY when the subgraph family fully
  // consumes it — a typed view and nothing else (removal included).
  for (const idx of existing) {
    const m = lines[idx].trim().match(lineRe);
    const parsed = m ? parseSubgraphViewSpan(m[1]) : null;
    if (
      !parsed ||
      parsed.view === undefined ||
      parsed.foreignFamily ||
      parsed.unknownViewParams.length > 0
    ) {
      return source;
    }
  }
  if (existing.length > 0) {
    if (view === 'collapsed') {
      // Replace the first line in place (indent preserved); collapse any
      // degenerate duplicates so exactly one directive line survives.
      const indent = lines[existing[0]].match(/^\s*/)?.[0] ?? '';
      lines[existing[0]] = `${indent}${subgraphId}@{ view: collapsed }`;
      const doomed = new Set(existing.slice(1));
      return lines.filter((_, i) => !doomed.has(i)).join('\n');
    }
    // expanded | null: expand-to-default REMOVES the line(s).
    const doomed = new Set(existing);
    return lines.filter((_, i) => !doomed.has(i)).join('\n');
  }
  if (view !== 'collapsed') {
    return source;
  }
  // Locate the subgraph block: the removeSubgraph open/end scan idiom,
  // depth-matched so a nested target emits after ITS OWN end.
  const openRe = new RegExp(`^subgraph\\s+${escapeRegex(subgraphId)}(?=$|[\\s\\[])`);
  const startIdx = lines.findIndex(line => openRe.test(line.trim()));
  if (startIdx === -1) {
    return source;
  }
  // Inline ONE-LINE form (`subgraph id[label] N1[x] end`): there is no
  // isolated end to emit after — decline mutation entirely.
  if (/\bend\s*$/.test(lines[startIdx].trim())) {
    return source;
  }
  let depth = 1;
  let endIdx = -1;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    // A one-line nested subgraph carries its own end on the same line — it
    // neither opens nor closes a depth level of the multi-line scan.
    if (/^subgraph\s+\S/.test(trimmed) && !/\bend\s*$/.test(trimmed)) {
      depth++;
    } else if (trimmed === 'end') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) {
    return source;
  }
  const indent = lines[startIdx].match(/^\s*/)?.[0] ?? '';
  lines.splice(endIdx + 1, 0, `${indent}${subgraphId}@{ view: collapsed }`);
  return lines.join('\n');
}

const FLOWCHART_HEADER_RE = /^(flowchart|graph)\s/i;
const SUBGRAPH_ID_RE = /^subgraph\s+([A-Za-z_][A-Za-z0-9_-]*)/;
const SUBGRAPH_BRACKET_RE = /\[(?:"([^"]*)"|'([^']*)'|([^\]]*))\]/;
const STANDALONE_DIRECTIVE_RE = /^([A-Za-z_][A-Za-z0-9_-]*)(@\{.*\})$/;
const STANDALONE_SHAPED_NODE_RE =
  /^([A-Za-z_][A-Za-z0-9_-]*)\s*((?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[).+)$/;
const STANDALONE_KEYWORDS = new Set(['TD', 'TB', 'BT', 'RL', 'LR', 'end', 'direction', 'subgraph']);

export function parseDiagram(source: string): ParsedDiagram {
  const nodes: ParsedNode[] = [];
  const edges: ParsedEdge[] = [];
  const styles = new Map<string, NodeStyle>();
  const classDefs = new Map<string, NodeStyle>();
  const nodeClasses = new Map<string, string[]>();
  const linkStyles = new Map<number | 'default', EdgeStyle>();
  const nodeById = new Map<string, ParsedNode>();
  const subgraphs: ParsedSubgraph[] = [];
  const subgraphIdSet = new Set<string>();
  const subgraphStack: string[] = []; // stack of subgraph IDs
  // 38-03 pass-1 residue: the trimmed standalone `id@{...}` lines that DID
  // define a node — pass 2 links every other standalone directive line
  // (edge-id metadata, subgraph directives) by entity id.
  const directiveNodeLines = new Set<string>();
  const hasAnyAtBrace = source.includes('@{');
  const atBraceLines: string[] = [];

  const currentParent = (): string | null =>
    subgraphStack.length > 0 ? subgraphStack[subgraphStack.length - 1] : null;

  const len = source.length;
  let lineStart = 0;
  while (lineStart <= len) {
    const nlIdx = source.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? len : nlIdx;
    const trimmed = source.slice(lineStart, lineEnd).trim();
    if (nlIdx === -1) {
      lineStart = len + 1;
    } else {
      lineStart = nlIdx + 1;
    }

    if (!trimmed || (trimmed.charCodeAt(0) === 37 && trimmed.charCodeAt(1) === 37)) {
      continue;
    }

    if (hasAnyAtBrace && trimmed.includes('@{')) {
      atBraceLines.push(trimmed);
    }

    if (FLOWCHART_HEADER_RE.test(trimmed)) {
      continue;
    }

    if (trimmed.startsWith('style ')) {
      const rest = trimmed.slice(6).trim();
      const spaceIdx = rest.search(WS_RE);
      if (spaceIdx !== -1) {
        const nodeId = rest.slice(0, spaceIdx);
        const styleStr = rest.slice(spaceIdx).trim();
        styles.set(nodeId, parseStyleValue(styleStr));
      }
      continue;
    }

    if (trimmed.startsWith('classDef ')) {
      const rest = trimmed.slice(9).trim();
      const spaceIdx = rest.search(WS_RE);
      if (spaceIdx !== -1) {
        const className = rest.slice(0, spaceIdx);
        const styleStr = rest.slice(spaceIdx).trim();
        classDefs.set(className, parseStyleValue(styleStr));
      }
      continue;
    }

    if (trimmed.startsWith('class ')) {
      const rest = trimmed.slice(6).replace(TRAILING_SEMI_RE, '').trim();
      const parts = rest.split(/\s+/);
      if (parts.length >= 2) {
        const ids = parts[0]
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        const cls = parts[1];
        for (let k = 0; k < ids.length; k++) {
          const id = ids[k];
          const existing = nodeClasses.get(id);
          if (existing) {
            if (!existing.includes(cls)) {
              existing.push(cls);
            }
          } else {
            nodeClasses.set(id, [cls]);
          }
        }
      }
      continue;
    }

    // Handle subgraph lines
    if (trimmed.startsWith('subgraph')) {
      const subgraphMatch = trimmed.match(SUBGRAPH_ID_RE);
      if (subgraphMatch) {
        const sgId = subgraphMatch[1];
        // Extract label from bracket format: id["label"] or id[label]
        const bracketLabel = trimmed.match(SUBGRAPH_BRACKET_RE);
        const sgLabel = bracketLabel
          ? (bracketLabel[1] ?? bracketLabel[2] ?? bracketLabel[3]?.trim() ?? sgId)
          : sgId;
        subgraphs.push({ id: sgId, label: sgLabel, parentSubgraphId: currentParent() });
        subgraphIdSet.add(sgId);
        subgraphStack.push(sgId);
      }
      continue;
    }

    if (trimmed === 'end') {
      if (subgraphStack.length > 0) {
        subgraphStack.pop();
      }
      continue;
    }

    // Parse linkStyle lines inline (single pass — eliminates second full-source scan)
    if (trimmed.charCodeAt(0) === 108 && parseLinkStyleLine(trimmed, linkStyles)) {
      continue;
    }

    // Skip click events
    if (trimmed.startsWith('click ')) {
      continue;
    }

    // Skip subgraph direction
    if (trimmed.startsWith('direction ')) {
      continue;
    }

    const parentId = currentParent();
    const hasArrow = hasArrowToken(trimmed);

    if (hasArrow) {
      const chain = matchEdgeChain(trimmed);
      if (chain) {
        const sourceId = chain.sourceId;

        // Ensure source nodes exist (unless they're subgraphs). 40-02: every
        // `&` group member creates its node — the flat path is the singleton
        // group, byte-identical to the pre-amp behavior.
        const sourceMembers = chain.sourceGroup ?? [
          { id: sourceId, shapeRaw: chain.sourceShapeRaw },
        ];
        for (const member of sourceMembers) {
          const memberRaw = member.shapeRaw.trim();
          if (!nodeById.has(member.id) && !subgraphIdSet.has(member.id)) {
            let node: ParsedNode;
            if (memberRaw) {
              // parseNodeRawDirective receives the UNTRIMMED slice: its WR-04
              // check keys on a leading space (` id @{...}` stays declined).
              const parsed = parseNodeRawDirective(member.shapeRaw, member.id);
              node = {
                id: member.id,
                label: parsed.label,
                shape: parsed.shape,
                raw: memberRaw,
                parentSubgraphId: parentId,
                ...(parsed.directiveRaw
                  ? {
                      directiveRaw: parsed.directiveRaw,
                      unknownParams: parsed.unknownParams,
                      authoredShape: parsed.authoredShape,
                    }
                  : {}),
                ...(parsed.icon ? { icon: parsed.icon } : {}),
                ...(parsed.img ? { img: parsed.img } : {}),
              };
            } else {
              node = {
                id: member.id,
                label: member.id,
                shape: 'rect',
                raw: member.id,
                parentSubgraphId: parentId,
              };
            }
            nodeById.set(node.id, node);
            nodes.push(node);
          }
        }
        // Per-hop target creation (chained lines contribute every hop, not
        // just the first — the model used to silently drop trailing nodes,
        // and a visual edit then rewrote the line without them). Bare hop
        // edge ids (`e2@`) are stripped from the shape slices so the target
        // keeps no ghost label. 40-02: every `&` target member creates its
        // node the same way.
        let prevId = sourceId;
        for (let hIdx = 0; hIdx < chain.hops.length; hIdx++) {
          const hop = chain.hops[hIdx];
          // 40-02: the amp source group expands hop 0 ONLY — a later hop's
          // source is the previous hop's target (the chain's own wiring).
          const hopSources = hIdx === 0 ? sourceMembers : [{ id: prevId, shapeRaw: '' }];
          const targetMembers = hop.targetGroup ?? [
            { id: hop.targetId, shapeRaw: hop.targetShapeRaw },
          ];
          for (const member of targetMembers) {
            const targetId = member.id;
            const targetShapeRaw = member.shapeRaw.trim();
            // Parse target label from shape (e.g. B{Is it working?}) — the
            // parse call keeps the untrimmed slice for the WR-04 space check.
            if (!nodeById.has(targetId) && !subgraphIdSet.has(targetId)) {
              let node: ParsedNode;
              if (targetShapeRaw) {
                const parsed = parseNodeRawDirective(member.shapeRaw, targetId);
                node = {
                  id: targetId,
                  label: parsed.label,
                  shape: parsed.shape,
                  raw: targetShapeRaw,
                  parentSubgraphId: parentId,
                  ...(parsed.directiveRaw
                    ? {
                        directiveRaw: parsed.directiveRaw,
                        unknownParams: parsed.unknownParams,
                        authoredShape: parsed.authoredShape,
                      }
                    : {}),
                  ...(parsed.icon ? { icon: parsed.icon } : {}),
                  ...(parsed.img ? { img: parsed.img } : {}),
                };
              } else {
                node = {
                  id: targetId,
                  label: targetId,
                  shape: 'rect',
                  raw: targetId,
                  parentSubgraphId: parentId,
                };
              }
              nodeById.set(targetId, node);
              nodes.push(node);
            } else if (targetShapeRaw && !subgraphIdSet.has(targetId)) {
              const existing = nodeById.get(targetId);
              if (existing && existing.label === existing.id) {
                const parsed = parseNodeRawDirective(member.shapeRaw, targetId);
                existing.label = parsed.label;
                existing.shape = parsed.shape;
                if (parsed.directiveRaw) {
                  existing.directiveRaw = parsed.directiveRaw;
                  existing.unknownParams = parsed.unknownParams;
                  existing.authoredShape = parsed.authoredShape;
                }
                if (parsed.icon) {
                  existing.icon = parsed.icon;
                }
                if (parsed.img) {
                  existing.img = parsed.img;
                }
              }
            }
          }
          // 40-02: ONE ParsedEdge per source-target combination — an amp hop
          // (`A & B --> C & D`) expands to four entries sharing the raw line;
          // the flat path is the 1x1 loop, byte-identical entries.
          for (const srcMember of hopSources) {
            for (const tgtMember of targetMembers) {
              edges.push({
                source: srcMember.id,
                target: tgtMember.id,
                arrowType: hop.arrowType,
                label: hop.label,
                raw: trimmed,
                ...(hop.arrowLength > 1 ? { length: hop.arrowLength } : {}),
                ...(hop.edgeId ? { edgeId: hop.edgeId } : {}),
              });
            }
          }
          prevId = hop.targetId;
        }
      }
      continue;
    }

    // Phase 27: standalone directive node `id@{ shape: ... }` — guarded on
    // !hasArrow above (a directive line whose label text contains an arrow
    // token is routed to the edge branch, where the D6 fence catches the
    // mangled capture). The at-brace must sit immediately after the id: the
    // space-separated form is invalid mermaid 12.1.0 and stays unparsed.
    if (hasAnyAtBrace && trimmed.includes('@{')) {
      const directiveLine = trimmed.match(STANDALONE_DIRECTIVE_RE);
      if (directiveLine) {
        const span = directiveLine[2];
        const parsed = parseAtDirective(span);
        if (parsed && !nodeById.has(directiveLine[1]) && !subgraphIdSet.has(directiveLine[1])) {
          directiveNodeLines.add(trimmed);
          const node: ParsedNode = {
            id: directiveLine[1],
            label: parsed.label ?? directiveLine[1],
            shape: directiveShapeKey(parsed.shape),
            raw: span,
            parentSubgraphId: parentId,
            directiveRaw: span,
            unknownParams: parsed.unknownParams,
            authoredShape: authoredShapeFor(parsed.shape),
            ...(parsed.icon ? { icon: parsed.icon } : {}),
            ...(parsed.img ? { img: parsed.img } : {}),
          };
          nodeById.set(node.id, node);
          nodes.push(node);
        }
        continue;
      }
    }

    const nodeMatch = trimmed.match(STANDALONE_SHAPED_NODE_RE);
    if (nodeMatch) {
      const id = nodeMatch[1];
      const rest = nodeMatch[2];
      const { label, shape, icon } = parseNodeLabel(rest);
      if (!nodeById.has(id)) {
        const node: ParsedNode = {
          id,
          label,
          shape,
          raw: rest,
          parentSubgraphId: parentId,
          ...(icon ? { icon } : {}),
        };
        nodeById.set(id, node);
        nodes.push(node);
      }
      continue;
    }

    if (isStandaloneId(trimmed)) {
      const id = trimmed;
      // Allow IDs that START with subgraph (like subgraph1) but NOT the bare keyword
      if (STANDALONE_KEYWORDS.has(id)) {
        continue;
      }
      if (!nodeById.has(id) && !subgraphIdSet.has(id)) {
        const node: ParsedNode = {
          id,
          label: id,
          shape: 'rect',
          raw: id,
          parentSubgraphId: parentId,
        };
        nodeById.set(id, node);
        nodes.push(node);
      } else if (parentId) {
        // Mermaid semantics: a later standalone reference inside a subgraph
        // places the node into it (moveNodeToSubgraph relies on this for
        // nodes first defined on an edge line).
        const existing = nodeById.get(id);
        if (existing && existing.parentSubgraphId !== parentId) {
          existing.parentSubgraphId = parentId;
        }
      }
    }
  }

  // 38-03 pass 2: link every standalone `id@{...}` line pass 1 did NOT turn
  // into a node — edge-id metadata lines (`e1@{ animate: true }`) and
  // subgraph directive lines (`SG@{ view: collapsed }`) — to its entity id,
  // verbatim and uninterpreted (parseDiagram stops silently dropping them;
  // interpretation is Phase 40 / EDGE-05). Order-independent: the
  // node-definition test reads pass 1's final nodeById, so a metadata line
  // placed before its edge line still links instead of minting a node.
  const linkedDirectives = new Map<string, string[]>();
  if (atBraceLines.length > 0) {
    for (const trimmed of atBraceLines) {
      if (hasArrowToken(trimmed) || directiveNodeLines.has(trimmed)) {
        continue;
      }
      const directiveLine = trimmed.match(STANDALONE_DIRECTIVE_RE);
      if (!directiveLine) {
        continue;
      }
      const linked = linkedDirectives.get(directiveLine[1]);
      if (linked) {
        linked.push(trimmed);
      } else {
        linkedDirectives.set(directiveLine[1], [trimmed]);
      }
    }
  }

  if (linkedDirectives.size > 0) {
    // 40-01 (EDGE-02): interpret the EDGE half of the registry — a linked
    // `id@{...}` line whose id equals an edge's edgeId parses into typed
    // EdgeMetadata on that edge (order-independent: the registry build above
    // already links metadata lines placed BEFORE their edge line). The
    // registry lines stay VERBATIM — this is read-only interpretation and the
    // registry remains the cascade source of truth; writes route through
    // updateEdgeMetadata.
    for (const edge of edges) {
      if (!edge.edgeId) {
        continue;
      }
      const linkedLines = linkedDirectives.get(edge.edgeId);
      if (!linkedLines) {
        continue;
      }
      for (const linkedLine of linkedLines) {
        const m = linkedLine.match(STANDALONE_DIRECTIVE_RE);
        if (!m) {
          continue;
        }
        const parsed = parseEdgeDirectiveSpan(m[2]);
        if (!parsed) {
          continue;
        }
        const existing = edge.metadata;
        if (!existing) {
          edge.metadata = parsed;
        } else {
          // Degenerate multi-line form: merge field-wise (later lines win) and
          // concatenate unknownParams — any unknown keeps the span fenced.
          edge.metadata = {
            ...existing,
            ...parsed,
            unknownParams: [...(existing.unknownParams ?? []), ...(parsed.unknownParams ?? [])],
          };
        }
      }
    }
    // 40-04 (EDGE-05): interpret the SUBGRAPH half of the registry — a linked
    // `id@{...}` line whose id equals a parsed subgraph id types `view` onto
    // that subgraph (absent directive = expanded by convention). Unknown view
    // values and unknown sibling params land verbatim in `unknownViewParams`
    // (the subgraph stays fenced against view mutation — D6); a span another
    // directive family typed leaves the view untouched here and stays
    // mutator-declined. The registry lines stay VERBATIM — read-only
    // interpretation; writes route through updateSubgraphView.
    for (const sg of subgraphs) {
      const linkedLines = linkedDirectives.get(sg.id);
      if (!linkedLines) {
        continue;
      }
      for (const linkedLine of linkedLines) {
        const m = linkedLine.match(STANDALONE_DIRECTIVE_RE);
        if (!m) {
          continue;
        }
        const parsed = parseSubgraphViewSpan(m[2]);
        if (!parsed) {
          continue;
        }
        if (parsed.view !== undefined) {
          sg.view = parsed.view;
        }
        if (parsed.unknownViewParams.length > 0) {
          sg.unknownViewParams = [...(sg.unknownViewParams ?? []), ...parsed.unknownViewParams];
        }
      }
    }
  }
  return { nodes, edges, styles, classDefs, nodeClasses, linkStyles, subgraphs, linkedDirectives };
}

export function updateNodeStyle(source: string, nodeId: string, newStyle: NodeStyle): string {
  const lines = source.split('\n');

  // Find existing direct style line for this node
  const existingIdx = lines.findIndex(
    l => l.trim().startsWith(`style ${nodeId} `) || l.trim().startsWith(`style ${nodeId}\t`)
  );

  // Get existing style to merge with new style
  let mergedStyle: NodeStyle = {};
  if (existingIdx !== -1) {
    const line = lines[existingIdx];
    const match = line.match(/^style\s+\S+\s+(.+)$/);
    if (match) {
      mergedStyle = parseStyleValue(match[1]);
    }
  }

  // If newStyle is explicitly empty {}, it means we want to CLEAR the style
  if (Object.keys(newStyle).length === 0 && Object.getPrototypeOf(newStyle) === Object.prototype) {
    mergedStyle = {};
  } else {
    // Merge NEW styles into existing
    Object.assign(mergedStyle, newStyle);

    // Remove keys that are explicitly set to undefined or empty string in newStyle
    for (const [key, value] of Object.entries(newStyle)) {
      if (value === undefined || value === '') {
        delete (mergedStyle as any)[key];
      }
    }
  }

  const styleStr = styleToString(mergedStyle);
  const styleLine = `style ${nodeId} ${styleStr}`;

  if (existingIdx !== -1) {
    if (styleStr) {
      lines[existingIdx] = styleLine;
    } else {
      lines.splice(existingIdx, 1);
    }
  } else if (styleStr) {
    lines.push(styleLine);
  }

  return lines.join('\n');
}

export function updateNodeLabel(source: string, nodeId: string, newLabel: string): string {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // First try: standalone node definition (nodeId at start of line, no arrow on the line)
    // Matches both A[label] and A["label"] style definitions
    if (!ARROW_RE.test(line)) {
      // Phase 27: directive definition — rebuild through the directive
      // writer, keeping the span's shape key and unknown params verbatim
      // (only the label changes).
      const directiveMatch = line.match(/^(\s*)([A-Za-z_][A-Za-z0-9_-]*)(@\{.*\})\s*$/);
      if (directiveMatch && directiveMatch[2] === nodeId) {
        const parsed = parseAtDirective(directiveMatch[3]);
        if (parsed) {
          // 38-02: the emit key goes through the label-edit rule — canonical
          // and mermaid-safe alias tokens keep the authored spelling
          // (authoredShape survives), legacy crash keys translate.
          // 39-01 (ICON-01): typed media params re-emit through the choke
          // point — a rename can no longer silently lose the icon/img
          // config (the pre-narrowing A5 concern the fence used to mask).
          lines[i] =
            `${directiveMatch[1]}${nodeId}${rebuildDirectiveSpan(parsed, nodeId, emitKeyForLabelEdit(parsed.shape), newLabel)}`;
          return lines.join('\n');
        }
      }
      const nodeMatch = line.match(
        /^(\s*)([A-Za-z_][A-Za-z0-9_-]*)(\s*)((?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[|\(\[")["']?[^\n]+)/
      );
      if (nodeMatch && nodeMatch[2] === nodeId) {
        const { shape, quoted } = parseNodeLabel(nodeMatch[4].trim());
        lines[i] = `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${shapeWrap(newLabel, shape, quoted)}`;
        return lines.join('\n');
      }
    }
    // Second try: node defined on an edge line (e.g. A([Start]) --> B{Label})
    if (ARROW_RE.test(line)) {
      // 40-02: the arrow alternation is BUILT from the family table (no
      // second drifted copy of the token set). Full-token families match the
      // authored spelling whole (`---->` parses as one length-4 span, which
      // the old lazy `-->` split truncated on rename — the length survived
      // only by accident of group 2, which the rebuild dropped).
      // Inline-text links (`A -- go --> B`) are spelled in the pipe form
      // first, so the source/target spans below never swallow the opener and
      // the label text (the rename used to drop the label).
      const edgeLine = canonicalizeInlineLine(line);
      const arrowMatch = edgeLine.match(EDGE_LINE_ARROW_RE);
      if (arrowMatch) {
        // Backlog C: a bare 12.3 edge id (`A e1@--> B`) sits in the source
        // span, and a chained tail (`--> C`) trails the target span — both
        // must be re-emitted verbatim around the renamed node.
        const srcParts = extractTrailingBareEdgeId(arrowMatch[2] ?? '');
        const srcEdgePrefix = srcParts.edgeId ? ` ${srcParts.edgeId}@` : '';
        const srcRaw = srcParts.edgeId ? '' : srcParts.span;
        const tailParts = splitHopTail(arrowMatch[6] ?? '');
        // Check source (with or without explicit shape)
        if (arrowMatch[1] === nodeId) {
          if (srcRaw) {
            // Phase 27: directive source — rebuild through the directive
            // writer so the shape key and unknown params survive (P4).
            const srcDirective = srcRaw.startsWith('@{') ? parseAtDirective(srcRaw) : null;
            if (srcDirective) {
              // 39-01 (ICON-01): media params survive the rename (bare media
              // spans keep the bare form — no shape key inserted).
              lines[i] =
                `${nodeId}${rebuildDirectiveSpan(srcDirective, nodeId, emitKeyForLabelEdit(srcDirective.shape), newLabel)}${srcEdgePrefix}${arrowMatch[3]}${arrowMatch[4] !== undefined ? `|${arrowMatch[4]}|` : ''}${arrowMatch[6] ? ' ' : ''}${arrowMatch[5]}${tailParts.hopPrefix}${tailParts.tail}`;
              return lines.join('\n');
            }
            // Node has explicit shape
            const { shape, quoted } = parseNodeLabel(srcRaw);
            lines[i] =
              `${nodeId}${shapeWrap(newLabel, shape, quoted)}${srcEdgePrefix}${arrowMatch[3]}${arrowMatch[4] !== undefined ? `|${arrowMatch[4]}|` : ''}${arrowMatch[6] ? ' ' : ''}${arrowMatch[5]}${tailParts.hopPrefix}${tailParts.tail}`;
          } else {
            // Node has no explicit shape, add one with the new label
            lines[i] =
              `${nodeId}${shapeWrap(newLabel, 'rect', false)}${srcEdgePrefix}${arrowMatch[3]}${arrowMatch[4] !== undefined ? `|${arrowMatch[4]}|` : ''}${arrowMatch[6] ? ' ' : ''}${arrowMatch[5]}${tailParts.hopPrefix}${tailParts.tail}`;
          }
          return lines.join('\n');
        }
        // Check target (with or without explicit shape)
        if (arrowMatch[5] === nodeId) {
          // Find target ID position in the line, after the arrow and optional edge label
          // (avoids matching the ID inside edge labels or node shapes)
          const arrowEndPos = arrowMatch[0].indexOf(arrowMatch[3]) + arrowMatch[3].length;
          let searchFrom = arrowEndPos;
          if (arrowMatch[4] !== undefined) {
            // Skip past |edgeLabel|
            const pipeOpen = arrowMatch[0].indexOf('|', searchFrom);
            if (pipeOpen !== -1) {
              const pipeClose = arrowMatch[0].indexOf('|', pipeOpen + 1);
              if (pipeClose !== -1) {
                searchFrom = pipeClose + 1;
              }
            }
          }
          const targetInMatch = arrowMatch[0].indexOf(arrowMatch[5], searchFrom);
          const beforeTarget = edgeLine.substring(0, (arrowMatch.index ?? 0) + targetInMatch);

          if (tailParts.targetSpan.trim()) {
            const tgtRaw = tailParts.targetSpan.trim();
            // Phase 27: directive target — same directive-writer rebuild.
            const tgtDirective = tgtRaw.startsWith('@{') ? parseAtDirective(tgtRaw) : null;
            if (tgtDirective) {
              // 39-01 (ICON-01): media params survive the target rename.
              lines[i] =
                `${beforeTarget}${nodeId}${rebuildDirectiveSpan(tgtDirective, nodeId, emitKeyForLabelEdit(tgtDirective.shape), newLabel)}${tailParts.hopPrefix}${tailParts.tail}`;
              return lines.join('\n');
            }
            // Node has explicit shape
            const { shape, quoted } = parseNodeLabel(tgtRaw);
            lines[i] =
              `${beforeTarget}${nodeId}${shapeWrap(newLabel, shape, quoted)}${tailParts.hopPrefix}${tailParts.tail}`;
          } else {
            // Node has no explicit shape, add one with the new label
            lines[i] =
              `${beforeTarget}${nodeId}${shapeWrap(newLabel, 'rect', false)}${tailParts.hopPrefix}${tailParts.tail}`;
          }
          return lines.join('\n');
        }
      }
    }
  }
  return source;
}

/**
 * Split `rest` (everything after a node id on its line) into the node's own
 * balanced bracket span and the verbatim remainder of the line — an edge tail
 * like ` --> B{x}`. Returns null when the rest is unbalanced (no closing
 * bracket), so callers keep their previous whole-rest behavior.
 * Depth-aware per bracket family and quote-aware: labels may carry their own
 * brackets and quotes. The opener's own families seed at depth 1, so a nested
 * closer cannot close the span early (a `}` inside `{[("x")]}` stays open).
 * 38 UAT walk: updateNodeShape's legacy branch matched `[^\n]+` after the
 * opener and wrapped the whole edge line into the new shape delimiters — the
 * reproduced corruption `A{([Start]) --> B{Is it working?}}`. Only the node's
 * span may be re-wrapped; the tail is the user's syntax and is preserved
 * byte-for-byte.
 */
function splitNodeSpan(rest: string): { span: string; tail: string } | null {
  const openerMatch = rest.match(/^(?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[)/);
  if (!openerMatch) {
    return null;
  }
  const depth = new Map<string, number>();
  const pairOf = (ch: string): string | null =>
    ch === '(' ? ')' : ch === '[' ? ']' : ch === '{' ? '}' : null;
  for (const ch of openerMatch[0]) {
    if (pairOf(ch)) {
      depth.set(ch, (depth.get(ch) || 0) + 1);
    }
  }
  let quote: string | null = null;
  for (let i = openerMatch[0].length; i < rest.length; i++) {
    const ch = rest[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (pairOf(ch)) {
      depth.set(ch, (depth.get(ch) || 0) + 1);
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      const open = ch === ')' ? '(' : ch === ']' ? '[' : '{';
      depth.set(open, (depth.get(open) || 0) - 1);
      if ([...depth.values()].every(v => v <= 0)) {
        return { span: rest.slice(0, i + 1), tail: rest.slice(i + 1) };
      }
    }
  }
  return null;
}

export function updateNodeShape(source: string, nodeId: string, newShape: NodeShape): string {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Phase 27: the opener alternation gains the at-brace, so a directive
    // definition line is matched — but only rebuilt when the post-id
    // remainder is EXACTLY a standalone span (an edge line whose match would
    // swallow the arrow returns source unchanged — decision D3, the missing
    // edge-line branch stays documented pre-existing debt).
    const nodeMatch = line.match(
      /^(\s*)([A-Za-z_][A-Za-z0-9_-]*)(\s*)((?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[|\(\["|@\{)["']?[^\n]+)/
    );
    if (nodeMatch && nodeMatch[2] === nodeId) {
      const rest = nodeMatch[4].trim();
      if (rest.startsWith('@{')) {
        // The spaced form (id, whitespace, span) is invalid mermaid 12.1.0 —
        // decline it exactly like the parser does, never silently normalize.
        if (nodeMatch[3] !== '' || !/^@\{.*\}\s*$/.test(rest)) {
          return source;
        }
        const parsed = parseAtDirective(rest);
        if (!parsed) {
          return source;
        }
        const label = parsed.label ?? nodeId;
        // 39-01 (ICON-01): typed media params cannot ride a bracket-form
        // emission — a media-bearing span always re-emits the directive form
        // (media-first canonical order, unknowns verbatim after). The bare
        // media form gains a shape key here: carrying an explicit shape is
        // inherent to a shape change, and the silent alternative would be
        // dropping the media config (prohibited).
        if (parsed.icon || parsed.img) {
          lines[i] =
            `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${directiveWrap(toDirectiveShapeName(newShape) ?? newShape, label, parsed.unknownParams, { icon: parsed.icon, img: parsed.img })}`;
          return lines.join('\n');
        }
        const extras = DIRECTIVE_EMISSION_SHAPES.includes(newShape)
          ? parsed.unknownParams
          : undefined;
        lines[i] =
          `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${shapeWrap(label, newShape, true, extras)}`;
        return lines.join('\n');
      }
      // 38 UAT walk: the rest may carry an edge tail (` --> B{x}`). Rewrite
      // only the node's balanced span and append the tail verbatim — the
      // previous whole-rest wrap corrupted multi-node edge lines.
      const restTrimmed = nodeMatch[4].trim();
      const split = splitNodeSpan(restTrimmed);
      const parsed = parseNodeLabel(split ? split.span : restTrimmed);
      const tail = split ? split.tail : '';
      lines[i] =
        `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${shapeWrap(parsed.label, newShape, parsed.quoted)}${tail}`;
      return lines.join('\n');
    }
  }
  return source;
}

/**
 * 39-01 (ICON-01): the ONLY write path for media params — updateNodeIcon /
 * updateNodeImg route here; components never regex-edit directive spans
 * (locked 38-SSOT rule). Surface-1 switch semantics (39-UI-SPEC):
 *
 * - SET icon strips any img params; SET img strips any icon params (the
 *   cross-strip); null removes ONLY that media's params — the other media
 *   and every shape/style/label value survive verbatim.
 * - Typed params serialize in canonical order through the directiveWrap
 *   choke point (CR-01 escape rules); unrelated unknownParams re-emit
 *   verbatim AFTER the typed params (decline-don't-normalize).
 * - Attachment: a node already carrying a directive span gains/loses media
 *   params inside its existing span (bare media spans keep the bare form —
 *   no shape key is inserted); clearing the last media from a bare span
 *   emits the shaped rect form (a directive span needs shape or media).
 *   A bracket-form node GAINING media converts to the canonical directive
 *   span — the conversion is inherent to carrying directive params (shape
 *   key via toDirectiveShapeName, label value preserved); clearing media on
 *   a bracket node is a no-op (there is nothing to remove).
 * - Long data-URI img values emit as a single quoted value — no wrapping,
 *   no truncation.
 */
/**
 * The media param vocabulary the mutators OWN: on any media mutation, pairs
 * with these keys are replaced by the typed serialization — stale media
 * params never survive a set/clear. Reachability (39-REVIEW WR-05): this
 * strip only runs on spans the fence admits, so its legacy heal cases are
 * the media-ORPHAN spellings (e.g. `form: "squircle"` beside no typed
 * icon/img — directiveSpanEditable keeps those editable); an icon-attached
 * legacy span is fenced upstream and unreachable by any mutator, so its
 * `form: "squircle"` heals only by a manual source edit. Keys OUTSIDE this
 * family (foo, animate, step, view...) re-emit verbatim after the typed
 * params — decline-don't-normalize.
 */
const MEDIA_PARAM_KEYS = new Set(['icon', 'img', 'form', 'pos', 'w', 'h', 'constraint']);

function stripMediaFamilyParams(unknownParams: string[]): string[] {
  return unknownParams.filter(p => !MEDIA_PARAM_KEYS.has(p.slice(0, p.indexOf(':')).trim()));
}

function updateNodeMedia(
  source: string,
  nodeId: string,
  which: 'icon' | 'img',
  config: IconConfig | ImgConfig | null
): string {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nodeMatch = line.match(
      /^(\s*)([A-Za-z_][A-Za-z0-9_-]*)(\s*)((?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[|\(\["|@\{)["']?[^\n]+)/
    );
    if (!nodeMatch || nodeMatch[2] !== nodeId) {
      continue;
    }
    const rest = nodeMatch[4].trim();
    if (rest.startsWith('@{')) {
      // Standalone span only; the spaced form and a directive span on an
      // edge line decline exactly like updateNodeShape (D3) — never rewrite
      // a line the writer cannot reconstruct faithfully.
      if (nodeMatch[3] !== '' || !/^@\{.*\}\s*$/.test(rest)) {
        return source;
      }
      const parsed = parseAtDirective(rest);
      if (!parsed) {
        return source;
      }
      // The mutator owns the media param family: stale/failed media pairs
      // (form: "squircle") are replaced by the typed serialization, while
      // unrelated unknowns re-emit verbatim after the typed params.
      const unknownOut = stripMediaFamilyParams(parsed.unknownParams);
      // Cross-strip + keep semantics: SET replaces this media and strips
      // the other; null removes only this media and keeps the other.
      const newIcon =
        which === 'icon' ? (config as IconConfig | null) : config === null ? parsed.icon : null;
      const newImg =
        which === 'img' ? (config as ImgConfig | null) : config === null ? parsed.img : null;
      const hadLabelParam = parsed.label !== null;
      const effectiveLabel = parsed.label ?? nodeId;
      const configLabel = (config as IconConfig | ImgConfig | null)?.label;
      const newLabel = hadLabelParam || configLabel === undefined ? effectiveLabel : configLabel;
      if (!newIcon && !newImg) {
        // No media left: the shaped rect form is the only valid directive
        // form for a bare span; a shaped span keeps its own shape key.
        const shapeKey = parsed.mediaOnly
          ? 'rect'
          : (toDirectiveShapeName(parsed.shape) ?? parsed.shape);
        lines[i] =
          `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${directiveWrap(shapeKey, newLabel, unknownOut)}`;
        return lines.join('\n');
      }
      if (parsed.mediaOnly) {
        // Bare form: the label rides the first media config's canonical slot.
        const iconOut: IconConfig | undefined = newIcon
          ? { ...newIcon, label: undefined }
          : undefined;
        const imgOut: ImgConfig | undefined = newImg ? { ...newImg, label: undefined } : undefined;
        const labelTarget = iconOut ?? imgOut;
        if (labelTarget && (hadLabelParam || configLabel !== undefined)) {
          if (iconOut) {
            iconOut.label = newLabel;
          } else if (imgOut) {
            imgOut.label = newLabel;
          }
        }
        const parts = [
          ...(iconOut ? serializeIconParams(iconOut) : []),
          ...(imgOut ? serializeImgParams(imgOut) : []),
          ...unknownOut,
        ];
        lines[i] = `${nodeMatch[1]}${nodeId}${nodeMatch[3]}@{ ${parts.join(', ')} }`;
        return lines.join('\n');
      }
      // Shaped span: label at span level — strip config labels from the
      // media serialization so the label param cannot emit twice.
      const iconOut: IconConfig | undefined = newIcon
        ? { ...newIcon, label: undefined }
        : undefined;
      const imgOut: ImgConfig | undefined = newImg ? { ...newImg, label: undefined } : undefined;
      lines[i] =
        `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${directiveWrap(toDirectiveShapeName(parsed.shape) ?? parsed.shape, newLabel, unknownOut, { icon: iconOut, img: imgOut })}`;
      return lines.join('\n');
    }
    // Bracket/other span — conversion path: only a SET carries media onto a
    // node that has no directive params yet; CLEAR is a no-op here.
    if (config === null) {
      return source;
    }
    const split = splitNodeSpan(nodeMatch[4].trim());
    const spanRaw = split ? split.span : nodeMatch[4].trim();
    const tail = split ? split.tail : '';
    const { label, shape } = parseNodeLabel(spanRaw);
    const shapeKey = toDirectiveShapeName(shape) ?? shape;
    const mediaOut =
      which === 'icon'
        ? { icon: { ...(config as IconConfig), label: undefined }, img: undefined }
        : { icon: undefined, img: { ...(config as ImgConfig), label: undefined } };
    lines[i] =
      `${nodeMatch[1]}${nodeId}${nodeMatch[3]}${directiveWrap(shapeKey, label, undefined, mediaOut)}${tail}`;
    return lines.join('\n');
  }
  return source;
}

export function updateNodeIcon(source: string, nodeId: string, icon: IconConfig | null): string {
  return updateNodeMedia(source, nodeId, 'icon', icon);
}

export function updateNodeImg(source: string, nodeId: string, img: ImgConfig | null): string {
  return updateNodeMedia(source, nodeId, 'img', img);
}

export function addNode(source: string, id: string, label: string, shape: NodeShape): string {
  const lines = source.split('\n');
  const insertIdx = lines.length > 1 ? lines.length - 1 : 1;
  const newLine = `  ${id}${shapeWrap(label, shape)}`;
  lines.splice(insertIdx, 0, newLine);
  return lines.join('\n');
}

export function removeNode(source: string, nodeId: string): string {
  // 38-03 (SHP-06): the deleted node's id plus the ids of every edge hop
  // that dies with it cascade their linked `id@{...}` metadata lines.
  const deadIds = new Set<string>([nodeId]);
  const lines: string[] = [];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith(`style ${nodeId} `)) {
      continue;
    }
    if (trimmed.startsWith(`style ${nodeId}\t`)) {
      continue;
    }
    if (trimmed.startsWith('class ')) {
      const classMatch = trimmed.match(/^class\s+([A-Za-z0-9_,\s-]+?)\s+([^\s;]+)\s*(;?\s*)$/);
      if (classMatch) {
        const idsInLine = classMatch[1]
          .split(',')
          .map(id => id.trim())
          .filter(Boolean);
        if (idsInLine.includes(nodeId)) {
          const surviving = idsInLine.filter(id => id !== nodeId);
          if (surviving.length > 0) {
            const indent = line.match(/^\s*/)?.[0] ?? '';
            lines.push(
              `${indent}class ${surviving.join(',')} ${classMatch[2]}${classMatch[3].trim()}`
            );
          }
          continue;
        }
      }
    }

    // 38-03: the standalone branch is guarded on edge lines exactly like
    // updateNodeLabel's — without the ARROW_RE guard it fired on lines whose
    // SOURCE carries a directive span (`A@{...} --> B`), deleting the whole
    // line before the chain rebuild ran and vanishing the untouched target
    // (the reproduced vanished-B ghost-node defect). Edge lines fall through
    // to the hop-aware chain rebuild below, which is the only path that may
    // rewrite them.
    const nodeMatch = line.match(
      /^(\s*)([A-Za-z_][A-Za-z0-9_-]*)(\s*)((?:\(\[|\[\[|\[\(|\(\(|\{\{|\{|\(|\[\/|\[\\|>|\[|@\{)[^\n]+)/
    );
    if (nodeMatch && nodeMatch[2] === nodeId && !ARROW_RE.test(trimmed)) {
      continue;
    }

    // Backlog C: chained lines are rebuilt hop-aware — removing a node drops
    // only the hops touching it. The entering hop (target === nodeId) and the
    // exiting hop (source === nodeId) die with the node; hops before keep the
    // original source as lead, hops after restart from the exiting hop's
    // target. Untouched endpoints that were only declared on this line keep a
    // standalone definition so they do not vanish from the graph.
    const chain = ARROW_RE.test(trimmed) ? matchEdgeChain(trimmed) : null;
    if (chain) {
      const entryIdx = chain.hops.findIndex(h => h.targetId === nodeId);
      const isChainSource = chain.sourceId === nodeId;
      const exitIdx = isChainSource
        ? 0
        : chain.hops.findIndex((h, i) => i > 0 && chain.hops[i - 1].targetId === nodeId);
      if (entryIdx === -1 && exitIdx === -1) {
        lines.push(line);
        continue;
      }

      // 38-03: hops in [dropStart, dropEnd) die as EDGES with the node —
      // their bare 12.3 edge ids cascade the ids' linked metadata lines.
      const dropStart = entryIdx === -1 ? 0 : entryIdx;
      const dropEnd = exitIdx === -1 ? chain.hops.length : exitIdx + 1;
      for (let h = dropStart; h < dropEnd; h++) {
        const deadEdgeId = chain.hops[h].edgeId;
        if (deadEdgeId) {
          deadIds.add(deadEdgeId);
        }
      }

      const indent = line.match(/^\s*/)?.[0] ?? '';
      const out: string[] = [];
      // Pre-segment: hops leading INTO the node, original source as lead.
      if (entryIdx > 0) {
        out.push(
          `${indent}${chain.sourceId}${chain.sourceShapeRaw.trim()}${chain.hops.slice(0, entryIdx).map(emitHop).join('')}`
        );
      } else if (entryIdx === 0 && !isChainSource) {
        // The untouched source keeps a standalone declaration (its only one).
        out.push(`${indent}${chain.sourceId}${chain.sourceShapeRaw.trim()}`);
      }
      // Post-segment: the exiting hop's target leads the remaining hops.
      if (exitIdx !== -1 && exitIdx + 1 <= chain.hops.length) {
        const lead = chain.hops[exitIdx];
        out.push(
          `${indent}${lead.targetId}${lead.targetShapeRaw.trim()}${chain.hops
            .slice(exitIdx + 1)
            .map(emitHop)
            .join('')}`
        );
      }
      lines.push(...out);
      continue;
    }

    lines.push(line);
  }
  // 38-03: node/subgraph deletion cascades linked metadata lines generic by
  // id — the dead node's own `id@{...}` lines and the ids of the edges that
  // died with it. Unrelated entities' linked lines are never touched.
  return stripLinkedDirectiveLines(lines, source, deadIds);
}

export function removeNodeStyles(source: string, nodeIds: string[]): string {
  const ids = new Set(nodeIds);
  const lines = source.split('\n');
  const affectedClassNames = new Set<string>();
  const survivingClassReferences = new Set<string>();

  // First pass: inspect class assignments & inline :::cls references so shared
  // classDefs (like `class WAN1,WAN2,FMON,FW device;`) survive for sibling nodes.
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('%%')) continue;
    if (trimmed.startsWith('class ')) {
      const classMatch = trimmed.match(/^class\s+([A-Za-z0-9_,\s-]+?)\s+([^\s;]+)\s*(;?\s*)$/);
      if (classMatch) {
        const idsInLine = classMatch[1]
          .split(',')
          .map(id => id.trim())
          .filter(Boolean);
        const cls = classMatch[2];
        const hasTarget = idsInLine.some(id => ids.has(id));
        const hasSurvivor = idsInLine.some(id => !ids.has(id));
        if (hasTarget) affectedClassNames.add(cls);
        if (hasSurvivor) survivingClassReferences.add(cls);
      }
      continue;
    }
    if (!trimmed.startsWith('classDef ')) {
      for (const m of trimmed.matchAll(/:::([A-Za-z0-9_-]+)/g)) {
        survivingClassReferences.add(m[1]);
      }
    }
  }

  const classNamesToRemove = new Set<string>();
  for (const cls of affectedClassNames) {
    if (!survivingClassReferences.has(cls)) {
      classNamesToRemove.add(cls);
    }
  }

  // Second pass: remove direct style lines, prune target IDs from class lines,
  // and drop classDef lines ONLY when zero surviving nodes reference them.
  const rebuilt: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();

    let isTargetStyleLine = false;
    for (const id of ids) {
      if (trimmed.startsWith(`style ${id} `) || trimmed.startsWith(`style ${id}\t`)) {
        isTargetStyleLine = true;
        break;
      }
    }
    if (isTargetStyleLine) continue;

    if (trimmed.startsWith('class ')) {
      const classMatch = trimmed.match(/^class\s+([A-Za-z0-9_,\s-]+?)\s+([^\s;]+)\s*(;?\s*)$/);
      if (classMatch) {
        const idsInLine = classMatch[1]
          .split(',')
          .map(id => id.trim())
          .filter(Boolean);
        if (idsInLine.some(id => ids.has(id))) {
          const surviving = idsInLine.filter(id => !ids.has(id));
          if (surviving.length > 0) {
            const indent = line.match(/^\s*/)?.[0] ?? '';
            rebuilt.push(
              `${indent}class ${surviving.join(',')} ${classMatch[2]}${classMatch[3].trim()}`
            );
          }
          continue;
        }
      }
    }

    if (trimmed.startsWith('classDef ')) {
      const rest = trimmed.slice(9).trim();
      const spaceIdx = rest.search(/\s/);
      if (spaceIdx !== -1) {
        const className = rest.slice(0, spaceIdx);
        if (classNamesToRemove.has(className)) {
          continue;
        }
      }
    }

    rebuilt.push(line);
  }

  // Clean up excessive blank lines
  const result = rebuilt.join('\n').replace(/\n{3,}/g, '\n\n');
  // Preserve original trailing newline behavior
  if (source.endsWith('\n')) {
    return result.trimEnd() + '\n';
  }
  return result.trimEnd();
}

export function addEdge(
  source: string,
  sourceId: string,
  targetId: string,
  arrowType = '-->',
  label = ''
): string {
  const lines = source.split('\n');
  const edgeLine = label
    ? `  ${sourceId} ${arrowType}|${label}| ${targetId}`
    : `  ${sourceId} ${arrowType} ${targetId}`;
  lines.push(edgeLine);
  return lines.join('\n');
}

export function getNodeStyle(
  styles: Map<string, NodeStyle>,
  classDefs: Map<string, NodeStyle>,
  nodeClasses: Map<string, string[]>,
  nodeId: string
): NodeStyle {
  const directStyle = styles.get(nodeId) ?? {};
  const classes = nodeClasses.get(nodeId) ?? [];
  const classStyle: NodeStyle = {};
  for (const cls of classes) {
    const def = classDefs.get(cls);
    if (def) {
      Object.assign(classStyle, def);
    }
  }
  return { ...classStyle, ...directStyle };
}

export function generateNodeId(existingIds: string[]): string {
  const set = new Set(existingIds);
  let i = 1;
  while (set.has(`node${i}`)) {
    i++;
  }
  return `node${i}`;
}

function generateSubgraphId(source: string): string {
  const existingIds = new Set<string>();
  const re = /^\s*subgraph\s+(\w+)/gm;
  let m;
  while ((m = re.exec(source)) !== null) {
    existingIds.add(m[1]);
  }
  let i = 1;
  while (existingIds.has(`subgraph${i}`)) {
    i++;
  }
  return `subgraph${i}`;
}

function isMetaLine(trimmed: string): boolean {
  return (
    trimmed.startsWith('style ') ||
    trimmed.startsWith('classDef ') ||
    trimmed.startsWith('class ') ||
    trimmed.startsWith('linkStyle ')
  );
}

export function addSubgraph(source: string, id?: string, label?: string): string {
  const subgraphId = id ?? generateSubgraphId(source);
  const subgraphLabel = label ?? 'Subgraph';
  const lines = source.split('\n');

  // Detect indentation from existing content nodes (skip config and empty lines)
  let indent = '    '; // default 4 spaces
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      trimmed &&
      !trimmed.startsWith('---') &&
      !trimmed.startsWith('config:') &&
      !trimmed.startsWith('flowchart') &&
      !trimmed.startsWith('graph') &&
      !trimmed.startsWith('subgraph') &&
      !isMetaLine(trimmed)
    ) {
      const match = line.match(/^(\s+)/);
      if (match) {
        indent = match[1];
        break;
      }
    }
  }

  let insertIdx = lines.length;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (isMetaLine(lines[i].trim())) {
      insertIdx = i;
    } else if (lines[i].trim() === 'end' || lines[i].trim() === '') {
      // Skip trailing blank lines and end keywords
    } else {
      break;
    }
  }

  const prefix = insertIdx > 0 && lines[insertIdx - 1].trim() !== '' ? '\n' : '';
  const needsQuotes = /[^a-zA-Z0-9_-]/.test(subgraphLabel);
  const labelFormat = needsQuotes ? `["${subgraphLabel}"]` : `[${subgraphLabel}]`;
  // Add a default node inside so the subgraph is visible (with proper indentation)
  const innerIndent = indent + '  ';
  const block = `${prefix}${indent}subgraph ${subgraphId}${labelFormat}\n${innerIndent}N1[${subgraphLabel}]\n${indent}end`;

  lines.splice(insertIdx, 0, block);
  return lines.join('\n');
}

export function updateSubgraphLabel(source: string, subgraphId: string, newLabel: string): string {
  const lines = source.split('\n');
  const idPattern = escapeRegex(subgraphId);

  // Helper to format subgraph label with or without quotes
  const formatSubgraphLabel = (label: string): string => {
    const needsQuotes = /[^a-zA-Z0-9_-]/.test(label);
    return needsQuotes ? `["${label}"]` : `[${label}]`;
  };

  // Match bracket format: subgraph id["label"] or subgraph id[label]
  const bracketRe = new RegExp(`^(\\s*subgraph\\s+${idPattern})\\[["']?[^"\\]]*["']?\\]`, '');
  // Match inline format: subgraph id label
  const inlineRe = new RegExp(`^(\\s*subgraph\\s+${idPattern})\\s+(?!\\[)\\S`, '');
  // Match bare subgraph id (label on next line)
  const bareRe = new RegExp(`^\\s*subgraph\\s+${idPattern}\\s*$`, '');

  for (let i = 0; i < lines.length; i++) {
    const bracketMatch = lines[i].match(bracketRe);
    if (bracketMatch) {
      const indent = lines[i].match(/^(\s*)/)?.[1] ?? '';
      lines[i] = `${indent}subgraph ${subgraphId}${formatSubgraphLabel(newLabel)}`;
      return lines.join('\n');
    }

    const inlineMatch = lines[i].match(inlineRe);
    if (inlineMatch) {
      const indent = lines[i].match(/^(\s*)/)?.[1] ?? '';
      lines[i] = `${indent}subgraph ${subgraphId}${formatSubgraphLabel(newLabel)}`;
      return lines.join('\n');
    }

    if (bareRe.test(lines[i])) {
      // Label is on the next non-empty, non-end line
      for (let j = i + 1; j < lines.length; j++) {
        const nextTrimmed = lines[j].trim();
        if (
          nextTrimmed === '' ||
          nextTrimmed === 'end' ||
          nextTrimmed.startsWith('subgraph') ||
          nextTrimmed.startsWith('direction')
        ) {
          continue;
        }
        // Remove the old label line and convert to bracket format
        const indent = lines[i].match(/^(\s*)/)?.[1] ?? '';
        lines[i] = `${indent}subgraph ${subgraphId}${formatSubgraphLabel(newLabel)}`;
        lines.splice(j, 1);
        return lines.join('\n');
      }
      // No label line found — just add bracket label
      const indent = lines[i].match(/^(\s*)/)?.[1] ?? '';
      lines[i] = `${indent}subgraph ${subgraphId}${formatSubgraphLabel(newLabel)}`;
      return lines.join('\n');
    }
  }
  return source;
}

export interface FrontmatterConfig {
  title?: string;
  config?: Record<string, unknown>;
}

export function parseFrontmatter(content: string): {
  frontmatter: FrontmatterConfig;
  body: string;
} {
  const lines = content.split('\n');
  let currentLine = 0;

  // Check for YAML frontmatter format (---...---)
  if (lines[0]?.trim() === '---') {
    const frontmatterLines: string[] = [];
    let foundEnd = false;
    currentLine++; // Skip opening ---

    while (currentLine < lines.length) {
      const line = lines[currentLine];
      if (line.trim() === '---') {
        foundEnd = true;
        currentLine++;
        break;
      }
      frontmatterLines.push(line);
      currentLine++;
    }

    if (foundEnd) {
      const body = lines.slice(currentLine).join('\n').trim();
      const parsed = parseYamlFrontmatter(frontmatterLines.join('\n'));
      // The YAML format has a top-level 'config' key that contains the actual config
      const config = (parsed.config as Record<string, unknown>) || parsed;
      return { frontmatter: { title: config.title as string | undefined, config }, body };
    }
  }

  // Check for old init directive format (%%{init:...}%%)
  if (lines[0]?.startsWith('%%{init:')) {
    let initBlock = '';
    let foundEnd = false;

    while (currentLine < lines.length) {
      const line = lines[currentLine];
      initBlock += line + '\n';

      // WR-04: the block ends at the directive's OWN close (`}%%`), not at
      // any line that merely *ends* with `%%`. The old suffix check skipped
      // a directive line carrying trailing text (`...}}%% note`) and kept
      // scanning, so a later `%%`-terminated line (e.g. a `%% comment %%`)
      // ended the block — swallowing the diagram lines into initBlock and
      // returning an empty body. Containment (rather than a line suffix)
      // also keeps multi-line directives working: the close arrives on its
      // own line. A spurious early `}%%` cannot lose data — the regex +
      // JSON.parse gate below then fails and the full content falls through
      // as the body.
      if (line.includes('}%%')) {
        foundEnd = true;
        currentLine++;
        break;
      }
      currentLine++;
    }

    if (foundEnd) {
      const body = lines.slice(currentLine).join('\n').trim();

      try {
        // WR-03: the regex previously demanded a trailing `)%%` which no legal
        // directive spelling can satisfy (legal `%%{init: {...}}%%` has no `)`;
        // flat JSON has no second `}` for a `\}\)%%` tail), so this branch
        // never returned a parsed config. The stray `)` is dropped — flat and
        // nested payloads now round-trip (codeUtils.test.ts, Pitfall 5).
        const configMatch = initBlock.match(/%%\{init:\s*({[\s\S]*?})\s*\}%%/);
        if (configMatch) {
          const config = JSON.parse(configMatch[1]);
          return {
            frontmatter: {
              title: config.title,
              config,
            },
            body,
          };
        }
      } catch {
        // Invalid JSON, treat as no frontmatter
      }
    }
  }

  return { frontmatter: {}, body: content };
}

/**
 * D6 fail-safe (DIA-04), reworked in Phase 27: parse-completeness test for
 * the v12 metadata-attach syntax (`@{...}`) OUTSIDE frontmatter. The
 * directive parser now consumes well-formed spans, so content whose body
 * carries them opens the visual editor EDITABLE; any at-brace line the
 * directive rules cannot fully consume keeps the whole-document read-only
 * fence — malformed or unclosed spans, the invalid space-separated form,
 * subgraph-header directives (their rename path would drop the trailing
 * metadata), and spans whose icon/img params failed their enum/shape checks
 * or carry typed media beside unparsed siblings (39-01 ICON-01: well-formed
 * media spans are typed and editable — the deliberate narrowing of the
 * 38-03 img: fence; malformed media stays fenced per T-39-01). Superset-safe
 * by design: when consumption is uncertain, fence. The body comes from the
 * app's own parseFrontmatter split, so frontmatter-embedded metadata
 * (legitimate mermaid config) and legacy `%%{init:...}%%` directives never
 * trigger the gate — consistent with detectDiagramType's stripping semantics.
 * Formerly also fenced: chained hops (`A --> B --> C`) and bare 12.3 edge
 * ids (`A e1@--> B`) — the mutation writers now survive both (their
 * chain/edge-id survival is gated by chain-survival.test.ts), so both forms
 * are editable.
 */

export function bodyHasUnparsedAtDirective(content: string): boolean {
  if (!content.includes('@{') && !content.includes('&')) {
    return false;
  }
  const body = parseFrontmatter(content).body;
  const hasAtBrace = body.includes('@{');
  const hasAmp = body.includes('&');
  if (!hasAtBrace && !hasAmp) {
    return false;
  }
  const len = body.length;
  let lineStart = 0;
  while (lineStart <= len) {
    const nlIdx = body.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? len : nlIdx;
    const line = body.slice(lineStart, lineEnd);
    // Backlog C: chained hops and bare 12.3 edge ids are EDITABLE now — the
    // mutation writers survive both (chain-survival.test.ts gates that), so
    // no fence here anymore. The remaining fences are the at-brace forms the
    // directive rules cannot fully consume — plus (40-02) the amp + multi-hop
    // combination, whose group-rebuild writers handle single-hop amp lines
    // only (plain multi-hop lines stay lifted).
    if (!hasAtBrace || !line.includes('@{')) {
      if (hasAmp && line.includes('&')) {
        const trimmed = line.trim();
        if (hasArrowToken(trimmed)) {
          const chain = matchEdgeChain(trimmed);
          if (chain?.isAmp && chain.hops.length > 1) {
            return true;
          }
        }
      }
    } else if (!directiveLineFullyConsumed(line.trim())) {
      return true;
    }
    if (nlIdx === -1) {
      break;
    }
    lineStart = nlIdx + 1;
  }
  return false;
}

/**
 * FEAT-04 embedded-diagram gate: detects an engine-accepted embedded block
 * (`mermaid id {` or `mermaid id["Title"] {`) at the start of a statement in
 * the body after frontmatter is stripped. Statement starts are line starts and
 * positions after a `;` separator (mermaid accepts `A --> B; mermaid seq {`);
 * text inside double-quoted labels and `%%` comments is ignored because a
 * multiline quoted label can carry a line beginning with `mermaid ... {`
 * without being an embedded block. The mermaid parser stays the syntax
 * authority — this helper only feeds read-only gating, so a miss never changes
 * rendering.
 */
const EMBEDDED_STATEMENT_RE = /^mermaid\s+[^\s{[]+(?:\s*\[[^\n\]]*\])?\s*\{/;

export function bodyHasEmbeddedDiagram(content: string): boolean {
  const body = parseFrontmatter(content).body;
  let inQuote = false;
  for (const line of body.split('\n')) {
    let atStatementStart = !inQuote;
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === '"') {
          inQuote = false;
        }
        i++;
        continue;
      }
      if (ch === '"') {
        inQuote = true;
        atStatementStart = false;
        i++;
        continue;
      }
      if (ch === '%' && line[i + 1] === '%') {
        break;
      } // comment to end of line
      if (ch === ';') {
        atStatementStart = true;
        i++;
        continue;
      }
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (atStatementStart) {
        if (EMBEDDED_STATEMENT_RE.test(line.slice(i))) {
          return true;
        }
        atStatementStart = false;
      }
      i++;
    }
  }
  return false;
}

/**
 * 39-01 (ICON-01) — the deliberate narrowing of the 38-03 fence. A span is
 * editable when its media params parse TYPED: well-formed `icon:`/`img:`
 * params leave unknownParams and the mutator write-back (updateNodeIcon /
 * updateNodeImg, plus the media-preserving rebuilds above) keeps them
 * intact. The guard stays for what did not parse: a media param that failed
 * its enum/shape checks still sits in unknownParams and fences the span
 * (T-39-01 — nothing the parser cannot fully consume is ever rewritten),
 * and a span carrying typed media beside ANY unparsed sibling param fences
 * too — re-emission would reorder such a span's params, so mixed spans
 * stay read-only until the source is fixed.
 */
function directiveSpanEditable(span: string): boolean {
  // LOOSE parse: 12.3 edge directives (`e1@{ step: 1 }`) carry no shape but
  // parse cleanly — they count as consumed (editable) like node spans.
  const parsed = parseAtDirectiveLoose(span);
  if (!parsed) {
    return false;
  }
  if (parsed.icon || parsed.img) {
    return parsed.unknownParams.length === 0;
  }
  // No typed media: only a FAILED media param fences (the 38-03 rule,
  // unchanged for spans whose icon/img params did not parse). 40-04: a
  // FAILED subgraph view param fences the same way — a `view:` value the
  // subgraph family cannot consume sits in unknownParams and the D6 pill
  // guards the line (a well-formed view span stays consumed/editable).
  return (
    !parsed.unknownParams.some(p => /^icon\s*:/.test(p)) &&
    !parsed.unknownParams.some(p => /^img\s*:/.test(p)) &&
    !parsed.unknownParams.some(p => /^view\s*:/.test(p))
  );
}

/**
 * True when parseDiagram's directive rules consume the whole line. The
 * checks mirror the parser's branches exactly — standalone form only outside
 * arrow lines, edge form via the same arrow-line matcher the parser itself
 * uses — so a line the parser would mangle can never be called consumable
 * here.
 */
function directiveLineFullyConsumed(trimmed: string): boolean {
  if (!trimmed || trimmed.startsWith('%%')) {
    return true;
  }
  // A subgraph header carrying a directive stays fenced: its rename path
  // (updateSubgraphLabel) rewrites the line and would drop the metadata.
  if (trimmed.startsWith('subgraph')) {
    return false;
  }
  if (!hasArrowToken(trimmed)) {
    const standalone = trimmed.match(STANDALONE_DIRECTIVE_RE);
    if (standalone) {
      return directiveSpanEditable(standalone[2]);
    }
    return false;
  }
  const edge = matchArrowLine(trimmed);
  if (edge) {
    // 40-02 (EDGE-01): an amp line combined with additional hops fences —
    // the group-rebuild writers handle single-hop amp lines only, so the D6
    // pill guards the multi-hop combinations read-only.
    if (trimmed.includes('&')) {
      const chain = matchEdgeChain(trimmed);
      if (chain?.isAmp && chain.hops.length > 1) {
        return false;
      }
    }
    const sourceCapture = edge.sourceRaw;
    const targetCapture = edge.targetRaw;
    const sourceRaw = sourceCapture.trim();
    const targetRaw = targetCapture.trim();
    // WR-04: a directive span must attach directly to its id — the
    // space-separated form stays fenced on edge lines too (mirrors the
    // standalone rule and parseNodeRawDirective's decline).
    if (
      sourceRaw.startsWith('@{') &&
      (!sourceCapture.startsWith('@{') || !directiveSpanEditable(sourceRaw))
    ) {
      return false;
    }
    if (
      targetRaw.startsWith('@{') &&
      (!targetCapture.startsWith('@{') || !directiveSpanEditable(targetRaw))
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function parseYamlFrontmatter(yaml: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = yaml.split('\n');

  // Stack for tracking nested objects: [object, indentLevel]
  const stack: Array<[Record<string, unknown>, number]> = [[result, -1]];

  for (const line of lines) {
    const trimmed = line.trimEnd();
    if (!trimmed || trimmed.startsWith('%%')) continue;

    const indent = line.search(/\S/);
    const colonIdx = trimmed.indexOf(':');

    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    const rest = trimmed.slice(colonIdx + 1).trim();

    // Find the appropriate parent by popping from stack
    while (stack.length > 1 && stack[stack.length - 1][1] >= indent) {
      stack.pop();
    }

    const [parentObj] = stack[stack.length - 1];

    if (!rest) {
      // This is a nested object key
      const newObj: Record<string, unknown> = {};
      parentObj[key] = newObj;
      stack.push([newObj, indent]);
    } else {
      // This is a leaf value
      parentObj[key] = parseYamlValue(rest);
    }
  }

  return result;
}

function parseYamlValue(value: string): unknown {
  // Remove quotes if present
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    return value.slice(1, -1);
  }

  // Try to parse as number
  const num = Number(value);
  if (!isNaN(num)) {
    return num;
  }

  // Try to parse as boolean
  if (value === 'true') return true;
  if (value === 'false') return false;

  return value;
}

export function generateFrontmatter(config: Record<string, unknown>): string {
  return `---\nconfig:\n${objectToYaml(config, 2)}---`;
}

function objectToYaml(obj: Record<string, unknown>, indent: number = 0): string {
  const spaces = ' '.repeat(indent);
  let result = '';

  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;

    if (typeof value === 'object' && !Array.isArray(value)) {
      result += `${spaces}${key}:\n${objectToYaml(value as Record<string, unknown>, indent + 2)}`;
    } else if (Array.isArray(value)) {
      result += `${spaces}${key}:\n${spaces}  - ${(value as unknown[]).join('\n' + spaces + '  - ')}\n`;
    } else if (typeof value === 'string') {
      result += `${spaces}${key}: '${value}'\n`;
    } else {
      result += `${spaces}${key}: ${value}\n`;
    }
  }

  return result;
}

interface SubgraphRegion {
  id: string;
  startLineIdx: number;
  endLineIdx: number;
  indent: string;
}

function findSubgraphRegions(lines: string[]): SubgraphRegion[] {
  const regions: SubgraphRegion[] = [];
  const stack: { id: string; startLineIdx: number; indent: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (trimmed.startsWith('subgraph')) {
      const match = trimmed.match(/^subgraph\s+([A-Za-z_][A-Za-z0-9_-]*)/);
      if (match) {
        const indentMatch = lines[i].match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1] : '';
        stack.push({ id: match[1], startLineIdx: i, indent });
      }
    } else if (trimmed === 'end' && stack.length > 0) {
      const entry = stack.pop()!;
      regions.push({
        id: entry.id,
        startLineIdx: entry.startLineIdx,
        endLineIdx: i,
        indent: entry.indent,
      });
    }
  }

  return regions;
}

/** Find the line index of a node's standalone declaration, or the first edge line it appears on */
function findNodeLine(lines: string[], nodeId: string): { index: number; isStandalone: boolean } {
  const idPattern = new RegExp(`\\b${escapeRegex(nodeId)}\\b`);

  // First: look for standalone declaration (nodeId[Label], nodeId(Label), etc.)
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (
      trimmed.startsWith(nodeId) &&
      !ARROW_RE.test(trimmed) &&
      !trimmed.startsWith('style ') &&
      !trimmed.startsWith('class ')
    ) {
      // Matches standalone node pattern (at-brace included — Phase 27
      // directive definitions resolve for moveNodeToSubgraph)
      if (trimmed.match(new RegExp(`^${escapeRegex(nodeId)}(\\[|\\(|\\{|>|\\/|@|$)`))) {
        return { index: i, isStandalone: true };
      }
    }
  }

  // Second: look for node on an edge line
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (ARROW_RE.test(trimmed) && idPattern.test(trimmed)) {
      return { index: i, isStandalone: false };
    }
  }

  return { index: -1, isStandalone: false };
}

/**
 * Move a node to a subgraph (or to root if targetSubgraphId is null).
 * Returns the modified source string, or the original if no changes needed.
 */
export function moveNodeToSubgraph(
  source: string,
  nodeId: string,
  targetSubgraphId: string | null
): string {
  const lines = source.split('\n');
  const regions = findSubgraphRegions(lines);

  const { index: nodeLineIdx, isStandalone } = findNodeLine(lines, nodeId);
  if (nodeLineIdx === -1) return source;

  // Find current subgraph of the node (innermost)
  let currentSubgraphId: string | null = null;
  let minRange = Infinity;
  for (const region of regions) {
    if (nodeLineIdx > region.startLineIdx && nodeLineIdx < region.endLineIdx) {
      const range = region.endLineIdx - region.startLineIdx;
      if (range < minRange) {
        minRange = range;
        currentSubgraphId = region.id;
      }
    }
  }

  // No-op: already in target
  if (currentSubgraphId === targetSubgraphId) return source;

  const lineToMove = lines[nodeLineIdx].trim();

  if (targetSubgraphId === null) {
    // MOVING OUT to root
    // If it's a standalone line, move the whole line.
    // If it's an edge line, we move the whole edge line because usually
    // we want the relationship to be at the root level if one of its nodes is out.
    lines.splice(nodeLineIdx, 1);
    const updatedRegions = findSubgraphRegions(lines);

    let insertIdx = lines.length;
    const firstSubgraph = updatedRegions.sort((a, b) => a.startLineIdx - b.startLineIdx)[0];

    if (firstSubgraph) {
      insertIdx = firstSubgraph.startLineIdx;
      while (insertIdx > 0 && lines[insertIdx - 1].trim() === '') {
        insertIdx--;
      }
    } else {
      for (let i = lines.length - 1; i >= 0; i--) {
        const t = lines[i].trim();
        if (
          t &&
          !t.startsWith('style ') &&
          !t.startsWith('classDef ') &&
          !t.startsWith('class ') &&
          !t.startsWith('linkStyle ')
        ) {
          insertIdx = i + 1;
          break;
        }
      }
    }
    lines.splice(insertIdx, 0, `  ${lineToMove}`);
  } else {
    // MOVING IN to a subgraph
    const targetRegion = findSubgraphRegions(lines).find(r => r.id === targetSubgraphId);
    if (!targetRegion) return source;

    if (isStandalone) {
      // Move the standalone line into the subgraph
      lines.splice(nodeLineIdx, 1);
      const updatedRegions = findSubgraphRegions(lines);
      const updatedTarget = updatedRegions.find(r => r.id === targetSubgraphId);
      if (updatedTarget) {
        lines.splice(updatedTarget.endLineIdx, 0, `${updatedTarget.indent}  ${lineToMove}`);
      }
    } else {
      // Node only exists in an edge.
      // DON'T move the edge (it would drag the other node too).
      // Instead, add a standalone definition for the node in the target subgraph.
      // This forces Mermaid to place the node in that subgraph.
      lines.splice(targetRegion.endLineIdx, 0, `${targetRegion.indent}  ${nodeId}`);
    }
  }

  return lines.join('\n');
}

// ===== Preset Management =====

export type PresetType = 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface PresetColors {
  primaryColor: string;
  successColor: string;
  warningColor: string;
  errorColor: string;
  infoColor: string;
}

/**
 * Apply a preset to nodes using classDef
 * Creates/updates a classDef for the preset and assigns nodes to it
 */
export function applyNodePreset(
  source: string,
  nodeIds: string[],
  presetType: PresetType,
  colors: PresetColors
): string {
  if (nodeIds.length === 0) return source;

  const lines = source.split('\n');
  const className = `preset${presetType.charAt(0).toUpperCase() + presetType.slice(1)}`;

  // Get the color for this preset - use the actual theme colors passed in
  const colorMap: Record<PresetType, keyof PresetColors> = {
    primary: 'primaryColor',
    success: 'successColor',
    warning: 'warningColor',
    danger: 'errorColor',
    info: 'infoColor',
  };

  const color = colors[colorMap[presetType]];

  // Create or update the classDef - use black border for all presets
  const classDefLine = `classDef ${className} fill:${color},stroke:#000000,color:#000000`;
  const classDefIdx = lines.findIndex(l => l.trim().startsWith(`classDef ${className}`));

  if (classDefIdx !== -1) {
    lines[classDefIdx] = classDefLine;
  } else {
    // Find a good place to insert the classDef (after existing classDefs or near the end)
    let insertIdx = lines.length;
    const lastClassDefIdx = lines
      .map(l => l.trim())
      .map((t, i) => ({ t, i }))
      .filter(x => x.t.startsWith('classDef '))
      .pop();

    if (lastClassDefIdx) {
      insertIdx = lastClassDefIdx.i + 1;
    } else {
      // Find last style/class line
      for (let i = lines.length - 1; i >= 0; i--) {
        const t = lines[i].trim();
        if (t.startsWith('style ') || t.startsWith('class ') || t.startsWith('linkStyle ')) {
          insertIdx = i + 1;
          break;
        }
      }
    }

    lines.splice(insertIdx, 0, classDefLine);
  }

  // Assign nodes to the class
  for (const nodeId of nodeIds) {
    const classLine = `class ${nodeId} ${className}`;
    const existingClassIdx = lines.findIndex(l => {
      const trimmed = l.trim();
      return trimmed.startsWith(`class ${nodeId} `) || trimmed.startsWith(`class ${nodeId}\t`);
    });

    if (existingClassIdx !== -1) {
      // Append to existing class assignment
      const existingLine = lines[existingClassIdx];
      if (!existingLine.includes(className)) {
        lines[existingClassIdx] = existingLine.trim() + ',' + className;
      }
    } else {
      // Find the line after the node definition to insert the class line
      const nodeIdx = lines.findIndex(l => {
        const trimmed = l.trim();
        // Check if line contains the node (as standalone or in edge; the
        // at-sign covers Phase 27 directive definitions)
        return new RegExp(`(^|\\s)${nodeId}(\\s|\\[|\\(|\\{|@|$)`).test(l);
      });

      if (nodeIdx !== -1) {
        // Insert after the node line
        let insertAfter = nodeIdx;
        // Find the end of multi-line node definition if any. Anchored (27-01
        // Rule-1 fix): the previous pattern's unanchored whitespace/comma
        // alternatives matched ANY line containing a space — including the
        // classDef line this function may have just appended — so the class
        // line never landed next to the node it belongs to.
        while (
          insertAfter + 1 < lines.length &&
          /^[\x5B\x5D{},]/.test(lines[insertAfter + 1].trim())
        ) {
          insertAfter++;
        }
        lines.splice(insertAfter + 1, 0, `  ${classLine}`);
      } else {
        // Node not found, add at end
        lines.push(`  ${classLine}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Update all preset classDef colors when theme changes
 * Finds all preset classDef lines and updates their colors
 */
export function updatePresetColors(source: string, colors: PresetColors): string {
  const lines = source.split('\n');

  const colorMap: Record<string, string> = {
    presetPrimary: colors.primaryColor,
    presetSuccess: colors.successColor,
    presetWarning: colors.warningColor,
    presetDanger: colors.errorColor,
    presetInfo: colors.infoColor,
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    for (const [className, color] of Object.entries(colorMap)) {
      if (trimmed.startsWith(`classDef ${className}`)) {
        // Update the classDef with new colors - use black border for all presets
        lines[i] = `classDef ${className} fill:${color},stroke:#000000,color:#000000`;
        break;
      }
    }
  }

  return lines.join('\n');
}

/**
 * Check if a node uses a preset class
 */
export function getNodePreset(source: string, nodeId: string): PresetType | null {
  const lines = source.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith(`class ${nodeId} `) || trimmed.startsWith(`class ${nodeId}\t`)) {
      const rest = trimmed.slice(6).trim();
      const classNames = rest.split(',').map(c => c.trim());
      for (const cn of classNames) {
        if (cn.startsWith('preset')) {
          const preset = cn.replace('preset', '').toLowerCase();
          if (['primary', 'success', 'warning', 'danger', 'info'].includes(preset)) {
            return preset as PresetType;
          }
        }
      }
    }
  }
  return null;
}
