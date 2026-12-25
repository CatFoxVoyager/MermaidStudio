// 53-02 (FEAT-02) AST range map tests.
//
// Ranges come from mermaid.prepare on the ORIGINAL source string. Harness
// conventions copied from layout-engines.test.ts: all engine work goes through
// one core entrypoint (prepareAstMap) — never mermaid.render or mermaid.prepare
// directly — with a per-describe timeout for the real mermaid runtime.
import { describe, it, expect } from 'vitest';
import { prepareAstMap, type AstRange } from '../core';

const FLOWCHART = 'flowchart TD\n  A[Alpha] --> B{Beta}';
const FLOWCHART_DUPLICATES =
  'flowchart TD\n  A[Alpha] --> B{Beta}\n  B --> C[Gamma]\n  C --> B';
const JSON_DOC = 'json\n{\n  "a": 1,\n  "nested": {\n    "b": 2\n  }\n}';
const STATE_DOC = 'stateDiagram-v2\n  Idle --> Run: start\n  Run --> Idle';
const EMBEDDED_HOST = `flowchart TD
  A[Start] --> B[End]
  mermaid seq["Title"] {
    sequenceDiagram
      Alice->>Bob: Hi
  }`;
const EMBEDDED_BLOCK = `mermaid seq["Title"] {
    sequenceDiagram
      Alice->>Bob: Hi
  }`;
// themeCSS is commented out by normalizeRenderInput, which shortens the line;
// using normalized content for prepare would shift every following offset.
const FRONTMATTER = `---
config:
  theme: base
  themeCSS: ".node{}"
---
flowchart TD
  A[Alpha] --> B{Beta}`;

function sliceOf(
  source: string,
  map: Map<string, AstRange> | null,
  id: string
): string {
  const range = map?.get(id);
  expect(range, `expected AST id ${id} in map`).toBeDefined();
  return source.slice(range!.start, range!.end);
}

describe('prepareAstMap (53-02 FEAT-02)', { timeout: 30000 }, () => {
  it('maps flowchart nodes and edges to original-source slices', async () => {
    const map = await prepareAstMap(FLOWCHART);
    expect(map).not.toBeNull();
    expect(sliceOf(FLOWCHART, map, 'n:A')).toBe('A[Alpha]');
    expect(sliceOf(FLOWCHART, map, 'n:B')).toBe('B{Beta}');
    expect(sliceOf(FLOWCHART, map, 'e:A>B')).toBe('A[Alpha] --> B{Beta}');
    // Half-open UTF-16 offsets of the original string.
    expect(map!.get('n:A')).toEqual({ start: 15, end: 23 });
    expect(map!.get('e:A>B')).toEqual({ start: 15, end: 35 });
  });

  it('keeps duplicate mentions distinct and maps the base id to the full definition', async () => {
    const map = await prepareAstMap(FLOWCHART_DUPLICATES);
    expect(map).not.toBeNull();
    expect(sliceOf(FLOWCHART_DUPLICATES, map, 'n:B')).toBe('B{Beta}');
    expect(sliceOf(FLOWCHART_DUPLICATES, map, 'n:B@2')).toBe('B');
    expect(sliceOf(FLOWCHART_DUPLICATES, map, 'n:B@3')).toBe('B');
    expect(map!.has('n:B')).toBe(true);
    expect(map!.has('n:B@2')).toBe(true);
    expect(map!.has('n:B@3')).toBe(true);
  });

  it('maps JSON document paths to their source slices', async () => {
    const map = await prepareAstMap(JSON_DOC);
    expect(map).not.toBeNull();
    expect(sliceOf(JSON_DOC, map, '$')).toBe('{\n  "a": 1,\n  "nested": {\n    "b": 2\n  }\n}');
    expect(sliceOf(JSON_DOC, map, 'a')).toBe('1');
    expect(sliceOf(JSON_DOC, map, 'nested')).toBe('{\n    "b": 2\n  }');
    expect(sliceOf(JSON_DOC, map, 'nested.b')).toBe('2');
  });

  it('maps state diagram node and edge ids', async () => {
    const map = await prepareAstMap(STATE_DOC);
    expect(map).not.toBeNull();
    expect(sliceOf(STATE_DOC, map, 'n:Idle')).toBe('Idle');
    expect(sliceOf(STATE_DOC, map, 'e:Idle>Run')).toBe('Idle --> Run: start');
  });

  it('maps an embedded host block as n:seq spanning the whole block, without inner ids', async () => {
    const map = await prepareAstMap(EMBEDDED_HOST);
    expect(map).not.toBeNull();
    expect(sliceOf(EMBEDDED_HOST, map, 'n:seq')).toBe(EMBEDDED_BLOCK);
    expect(map!.has('p:Alice')).toBe(false);
    for (const id of map!.keys()) {
      expect(id.startsWith('p:'), `inner embedded id ${id} must not be mapped`).toBe(false);
      expect(id.startsWith('m:'), `inner embedded id ${id} must not be mapped`).toBe(false);
    }
  });

  it('maps n:seq to the embedded block even when the host mentions seq earlier', async () => {
    // CR-01: the flowchart-embedded template references seq before declaring
    // the block. mermaid's AST assigns n:seq to that 3-char mention and
    // n:seq@2 to the block, but the renderer emits data-ast="n:seq" on the
    // embed frame — the base id must resolve to the whole block.
    const host = `flowchart TD
  req[User Request] --> seq
  mermaid seq["Request Flow"] {
    sequenceDiagram
      Alice->>Bob: Hi
  }
  seq --> done[Response Sent]`;
    const block = `mermaid seq["Request Flow"] {
    sequenceDiagram
      Alice->>Bob: Hi
  }`;
    const map = await prepareAstMap(host);
    expect(map).not.toBeNull();
    expect(sliceOf(host, map, 'n:seq')).toBe(block);
    expect(sliceOf(host, map, 'n:req')).toBe('req[User Request]');
    expect(sliceOf(host, map, 'n:done')).toBe('done[Response Sent]');
  });

  it('maps CRLF content to LF-normalized offsets matching the editor document', async () => {
    const crlf = 'flowchart TD\r\n  A[Alpha] --> B{Beta}\r\n  B --> C[Gamma]';
    const lf = crlf.replace(/\r\n/g, '\n');
    const crlfMap = await prepareAstMap(crlf);
    const lfMap = await prepareAstMap(lf);
    expect(crlfMap).not.toBeNull();
    expect(lfMap).not.toBeNull();
    // CodeMirror splits line endings and indexes the LF-normalized document,
    // so the ranges must slice `lf`, not the raw CRLF string.
    expect(crlfMap!.get('n:B')).toEqual(lfMap!.get('n:B'));
    expect(sliceOf(lf, crlfMap, 'n:B')).toBe('B{Beta}');
    expect(sliceOf(lf, crlfMap, 'n:C')).toBe('C[Gamma]');
  });

  it('computes frontmatter offsets against the original source string', async () => {
    const map = await prepareAstMap(FRONTMATTER);
    expect(map).not.toBeNull();
    expect(sliceOf(FRONTMATTER, map, 'n:A')).toBe('A[Alpha]');
    expect(map!.get('n:A')).toEqual({ start: 67, end: 75 });
  });

  it('returns null for invalid, empty, whitespace-only and unknown content', async () => {
    await expect(
      prepareAstMap('flowchart TD\n  A --> B\n  C --> D<script>alert("xss")</script>')
    ).resolves.toBeNull();
    await expect(prepareAstMap('')).resolves.toBeNull();
    await expect(prepareAstMap('   \n\t  ')).resolves.toBeNull();
    await expect(prepareAstMap('not a diagram at all')).resolves.toBeNull();
  });
});
