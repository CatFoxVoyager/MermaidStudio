/**
 * Tests for the canonical 53-shape SSOT registry (38-01, SHP-01).
 *
 * The load-bearing instrument is the DIST DRIFT battery: it re-runs the
 * shape-table extraction against the live mermaid 13 dist chunk at test time
 * and asserts the registry exports equal the extraction (44 grouped defs +
 * 9 flowchart extras = 53 canonical names, their alias arrays verbatim
 * — 99 raw alias entries). This is the test that goes red the day mermaid
 * is bumped — the registry must be re-extracted, never hand-patched.
 *
 * Oracle (mermaid 13.0.0): the chunk exposes a frozen array of shape-def
 * groups — Object.freeze([["rect","proc",...], ...]) — where the first
 * element is the canonical shortName and the rest are aliases, plus a
 * space-separated extras string that lists the remaining known names across
 * every diagram family. Chunk filenames are content-hashed per release, so
 * the oracle is discovered dynamically at runtime, never by hash.
 */
import { describe, it, expect } from 'vitest';
// Bare 'fs'/'path' + __dirname: the repo's ambient node shims
// (src/types/node-builtin-shims.d.ts) declare exactly these — the same
// convention as bundlePerf.test.ts / crawlableShell.test.ts (Phase 28).
import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import {
  CANONICAL_SHAPES,
  CANONICAL_SHORT_NAMES,
  ALIAS_TO_CANONICAL,
  SHAPE_CATEGORIES,
  BORDER_RADIUS_SHAPES,
  toDirectiveShapeName,
  shapeSupportsBorderRadius,
  type CategoryKey,
} from '../shapes';

// The chunk filename is content-hashed and changes on every mermaid release
// even when the shapes table is untouched — discover the oracle dynamically
// instead of pinning a hash that every bump would invalidate.
const MERMAID_CHUNKS_ROOT = resolve(__dirname, '../../../..', 'node_modules/mermaid/dist/chunks');

// The v13 shape-def group table starts with [["rect","proc",...; the extras
// string rides the same chunk next to the [...flat()] vocabulary combine.
const SHAPES_TABLE_MARKER = /Object\.freeze\(\[\["rect",\s*"proc"/;
const EXTRAS_STRING_RE =
  /="([^"]+)",[A-Za-z0-9_$]+=Object\.freeze\(\[\.\.\.[A-Za-z0-9_$]+\.flat\(\)/;

function findShapesChunk(): string {
  const candidates: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/^chunk-.*\.mjs$/.test(entry.name)) continue;
      const chunk = readFileSync(full, 'utf8');
      if (SHAPES_TABLE_MARKER.test(chunk) && EXTRAS_STRING_RE.test(chunk)) {
        candidates.push(full);
      }
    }
  };
  walk(MERMAID_CHUNKS_ROOT);
  candidates.sort((a, b) => a.localeCompare(b));
  const [best] = candidates;
  if (!best) {
    throw new Error(
      `no mermaid dist chunk exposes the v13 shape-def groups and extras list under ${MERMAID_CHUNKS_ROOT}`
    );
  }
  return best;
}

// No skip fallback: the mermaid version is pinned (13.0.0), so a missing
// oracle is a real drift/format change that must fail loudly.
const MERMAID_CHUNK = findShapesChunk();

function driftChunk(): string {
  return MERMAID_CHUNK;
}

interface ShapesDef {
  name: string;
  aliases: string[];
}

interface ShapesOracle {
  /** The 44 grouped defs, in dist declaration order. */
  defs: ShapesDef[];
  /** The 43 extra names (space-separated list in the dist chunk). */
  extras: string[];
}

/**
 * Parse the mermaid 13 dist oracle: slice the frozen groups array and
 * JSON.parse it (the table is plain JSON arrays of strings), then capture the
 * extras string that follows. Fails loudly if the chunk layout changes.
 */
function extractShapesOracle(chunkPath: string): ShapesOracle {
  const chunk = readFileSync(chunkPath, 'utf8');
  const freezeIdx = chunk.search(SHAPES_TABLE_MARKER);
  if (freezeIdx < 0) throw new Error('mermaid dist shape-def group table not found');
  const start = chunk.indexOf('[[', freezeIdx);
  let depth = 0;
  let end = -1;
  for (let i = start; i < chunk.length; i += 1) {
    if (chunk[i] === '[') depth += 1;
    else if (chunk[i] === ']') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) throw new Error('unterminated mermaid dist shape-def group table');
  const groups = JSON.parse(chunk.slice(start, end + 1)) as string[][];
  const extrasMatch = chunk.slice(end).match(EXTRAS_STRING_RE);
  if (!extrasMatch) throw new Error('mermaid dist shape extras list not found');
  return {
    defs: groups.map(g => ({ name: g[0], aliases: g.slice(1) })),
    extras: extrasMatch[1].split(' '),
  };
}

const extrasOnlyNames = (oracle: ShapesOracle): string[] => {
  const grouped = new Set(oracle.defs.map(d => d.name));
  return CANONICAL_SHAPES.map(s => s.shortName).filter(name => !grouped.has(name));
};

describe('shapes registry — dist drift (can-fail instrument, v13 oracle)', () => {
  it('exports the dist shape names in v13 order: 44 grouped defs then 9 extras', () => {
    const oracle = extractShapesOracle(driftChunk());
    const groupedNames = oracle.defs.map(d => d.name);

    expect(groupedNames, 'dist oracle must expose exactly 44 grouped defs').toHaveLength(44);
    expect(CANONICAL_SHAPES).toHaveLength(53);
    expect(CANONICAL_SHORT_NAMES.size).toBe(53);

    const extras = extrasOnlyNames(oracle);
    expect(extras).toHaveLength(9);
    for (const extra of extras) {
      expect(oracle.extras, `extra ${extra} must be listed in the dist extras string`).toContain(
        extra
      );
    }
    const extrasInDistOrder = oracle.extras.filter(e => extras.includes(e));
    expect(CANONICAL_SHAPES.map(s => s.shortName)).toEqual([...groupedNames, ...extrasInDistOrder]);
  });

  it('carries each dist group aliases array verbatim (99 raw entries total)', () => {
    const oracle = extractShapesOracle(driftChunk());
    const byName = new Map<string, (typeof CANONICAL_SHAPES)[number]>(
      CANONICAL_SHAPES.map(s => [s.shortName, s] as [string, (typeof CANONICAL_SHAPES)[number]])
    );

    const rawTotal = oracle.defs.reduce((acc, d) => acc + d.aliases.length, 0);
    expect(rawTotal).toBe(99);
    for (const def of oracle.defs) {
      const entry = byName.get(def.name);
      expect(entry, `registry entry for ${def.name}`).toBeDefined();
      expect(entry?.aliases).toEqual(def.aliases);
    }
    for (const extra of extrasOnlyNames(oracle)) {
      expect(byName.get(extra)?.aliases, `extras entry ${extra} has no aliases`).toEqual([]);
    }
  });

  it('resolves every dist alias to the shape that declares it', () => {
    const oracle = extractShapesOracle(driftChunk());
    for (const def of oracle.defs) {
      for (const alias of def.aliases) {
        expect(
          ALIAS_TO_CANONICAL.get(alias),
          `alias ${alias} must resolve to ${def.name}`
        ).toBe(def.name);
      }
    }
  });
});

describe('shapes registry — count locks', () => {
  it('holds exactly 53 canonical shapes with 53 distinct shortNames', () => {
    expect(CANONICAL_SHAPES).toHaveLength(53);
    expect(new Set(CANONICAL_SHAPES.map(s => s.shortName)).size).toBe(53);
    expect(CANONICAL_SHORT_NAMES.size).toBe(53);
  });

  it('holds the measured alias map: 99 raw entries + 6 net-new legacy keys = 105', () => {
    // 99 unique dist entries + 9 legacy mappings, of which exactly 3
    // (subroutine, cylinder, trapezoid) land on identical existing targets.
    // Any other collision shrinks the map below 105 — a silent override is
    // forbidden, so the exact size IS the uniqueness lock.
    expect(ALIAS_TO_CANONICAL.size).toBe(105);
  });

  it('is a frozen build-time constant (no runtime mutation path)', () => {
    expect(Object.isFrozen(CANONICAL_SHAPES)).toBe(true);
    expect(Object.isFrozen(SHAPE_CATEGORIES)).toBe(true);
    for (const shape of CANONICAL_SHAPES) {
      expect(Object.isFrozen(shape.aliases)).toBe(true);
    }
  });
});

describe('shapes registry — mapping uniqueness', () => {
  it('raw dist alias set is duplicate-free (99 entries, 99 unique)', () => {
    const oracle = extractShapesOracle(driftChunk());
    const all = oracle.defs.flatMap(d => d.aliases);
    expect(all).toHaveLength(99);
    expect(new Set(all).size).toBe(99);
  });

  it('every alias resolves to exactly one target — no key was overwritten', () => {
    const oracle = extractShapesOracle(driftChunk());
    const expected = new Map<string, string>();
    for (const def of oracle.defs) {
      for (const alias of def.aliases) {
        expected.set(alias, def.name);
      }
    }
    // Expected derived independently from the same extraction — sizes must
    // agree (99 raw unique) and every key must carry its extraction target.
    expect(expected.size).toBe(99);
    for (const [alias, target] of expected) {
      expect(ALIAS_TO_CANONICAL.get(alias)).toBe(target);
    }
  });
});

describe('shapes registry — self-named canonical tokens (v13 drops self-aliases)', () => {
  it('the 5 previously self-aliased tokens resolve through canonical pass-through', () => {
    const SELF_NAMES = ['bang', 'cloud', 'hourglass', 'doc', 'tag-doc'] as const;
    for (const self of SELF_NAMES) {
      expect(toDirectiveShapeName(self), `${self} resolves as a canonical shape`).toBe(self);
      expect(ALIAS_TO_CANONICAL.has(self), `${self} is no longer a dist alias`).toBe(false);
    }
  });
});

describe('shapes registry — legacy REQUIREMENTS mappings', () => {
  it('resolves all 9 legacy keys through toDirectiveShapeName', () => {
    const LEGACY: Array<[string, string]> = [
      ['round', 'rounded'],
      ['rhombus', 'diam'],
      ['subroutine', 'fr-rect'],
      ['cylinder', 'cyl'],
      ['parallelogram', 'lean-r'],
      ['parallelogram-alt', 'lean-l'],
      ['trapezoid', 'trap-b'],
      ['trapezoid-alt', 'trap-t'],
      ['asymmetric', 'odd'],
    ];
    for (const [legacyKey, canonical] of LEGACY) {
      expect(toDirectiveShapeName(legacyKey), `${legacyKey} → ${canonical}`).toBe(canonical);
    }
  });
});

describe('shapes registry — null-on-unknown (string-exact contract)', () => {
  it('returns null for a fabricated key — never a silent rect fallback', () => {
    expect(toDirectiveShapeName('Definitely-Not-A-Shape')).toBeNull();
  });

  it('returns null for uppercase variants — no case-folding anywhere in the lookup path', () => {
    expect(toDirectiveShapeName('RECT')).toBeNull();
    expect(toDirectiveShapeName('Rect')).toBeNull();
  });

  it('returns null for padded tokens — no trimming inside the lookup', () => {
    expect(toDirectiveShapeName(' rounded')).toBeNull();
    expect(toDirectiveShapeName('odd ')).toBeNull();
  });

  it('passes canonical names through untouched', () => {
    expect(toDirectiveShapeName('rect')).toBe('rect');
    expect(toDirectiveShapeName('odd')).toBe('odd');
    expect(toDirectiveShapeName('tag-doc')).toBe('tag-doc');
  });
});

describe('shapes registry — category coverage', () => {
  it('declares exactly the 5 category keys in picker display order', () => {
    expect([...SHAPE_CATEGORIES]).toEqual(['basics', 'flow', 'data', 'devices', 'symbols']);
  });

  it('assigns every one of the 53 shapes a declared category', () => {
    const declared = new Set<string>(SHAPE_CATEGORIES);
    for (const shape of CANONICAL_SHAPES) {
      expect(
        declared.has(shape.category),
        `${shape.shortName} carries undeclared category ${shape.category}`
      ).toBe(true);
    }
  });

  it('holds the planner-locked 13/13/11/5/11 per-category split', () => {
    const counts = new Map<CategoryKey, number>();
    for (const shape of CANONICAL_SHAPES) {
      counts.set(shape.category, (counts.get(shape.category) ?? 0) + 1);
    }
    expect(counts.get('basics')).toBe(13);
    expect(counts.get('flow')).toBe(13);
    expect(counts.get('data')).toBe(11);
    expect(counts.get('devices')).toBe(5);
    expect(counts.get('symbols')).toBe(11);
  });
});

describe('shapes registry — border-radius capability', () => {
  const EXPECTED_BORDER_RADIUS = [
    'rect',
    'rounded',
    'datastore',
    'console',
    'browser',
    'person',
    'text',
  ];

  it('contains exactly the 7 rect-backed shapes', () => {
    expect(BORDER_RADIUS_SHAPES.size).toBe(7);
    for (const s of EXPECTED_BORDER_RADIUS) {
      expect(shapeSupportsBorderRadius(s)).toBe(true);
    }
    const unsupported = CANONICAL_SHAPES.map(s => s.shortName).filter(
      s => !EXPECTED_BORDER_RADIUS.includes(s)
    );
    expect(unsupported).toHaveLength(46);
    for (const s of unsupported) {
      expect(shapeSupportsBorderRadius(s), `${s} should not report rx/ry support`).toBe(false);
    }
  });

  it('resolves aliases and excludes media (icon/image) or unknown shapes', () => {
    expect(shapeSupportsBorderRadius('round')).toBe(true);
    expect(shapeSupportsBorderRadius('rectangle')).toBe(true);
    expect(shapeSupportsBorderRadius('diamond')).toBe(false);
    expect(shapeSupportsBorderRadius('rect', true)).toBe(false);
    expect(shapeSupportsBorderRadius('browser', true)).toBe(false);
    expect(shapeSupportsBorderRadius(undefined)).toBe(false);
    expect(shapeSupportsBorderRadius('not-a-shape')).toBe(false);
  });
});
