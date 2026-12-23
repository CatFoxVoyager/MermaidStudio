#!/usr/bin/env node
/**
 * Post-build guard (29-02 PERF-01/02; Mermaid 13 chunk names since 50-02):
 * the editor/runtime chunks must stay lazily-imported — reachable only through
 * the dynamic-import boundaries (ModalProvider modals; the WorkspacePanel /
 * MobileWorkspace editor+preview cells).
 *
 * Same regression shape check-ai-lazy guards: a shared runtime helper or an
 * eager re-import silently lands one of these chunks in the entry's static
 * closure (and index.html's modulepreload list), dragging megabytes back into
 * first paint. Nothing errors when that happens — this script turns the
 * regression into a red build.
 *
 * Mermaid 13 chunk names (declared in vite.config.ts advancedChunks):
 *   mermaid-core, mermaid-plugins, mermaid-math, mermaid-examples,
 *   elk, layout-grid, layout-tidy-tree, codemirror-core, codemirror-features.
 * `analytics` is deliberately absent: it is an eager, tiny chunk.
 *
 * Run after `pnpm run build` (npm script `check:editor-lazy`, wired into the CI
 * build job).
 *
 * Checks:
 *  (a) every listed chunk exists (guards against a vacuous BFS when a group is
 *      renamed or re-inlined into an eager chunk),
 *  (b) dist/index.html contains no script/modulepreload reference to one,
 *  (c) none is reachable from the entry chunk by following static ESM imports
 *      only (dynamic import("./x") edges are fine),
 *  (d) the ELK and MathJax engines are not statically reachable from
 *      mermaid-core or mermaid-plugins (on-demand only),
 *  (e) the entry chunk is at most ENTRY_BUDGET_KB (342 kB).
 */
import fs from 'node:fs';
import path from 'node:path';

const LAZY_CHUNK_NAMES = [
  'mermaid-core',
  'mermaid-plugins',
  'mermaid-math',
  'mermaid-examples',
  'elk',
  'layout-grid',
  'layout-tidy-tree',
  'codemirror-core',
  'codemirror-features',
];

/** Entry chunk budget in kB (Phase 50 success criterion), measured as bytes / 1024. */
const ENTRY_BUDGET_KB = 342;

const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LAZY_CHUNK_RE = new RegExp(`^(${LAZY_CHUNK_NAMES.map(escapeRe).join('|')})-.*\\.js$`);

const distDir = path.resolve(process.cwd(), 'dist');
const assetsDir = path.join(distDir, 'assets');

function fail(message) {
  console.error(`\n[check-editor-lazy] FAILED: ${message}`);
  console.error('[check-editor-lazy] Fix: editor/runtime chunks must stay dynamically imported —');
  console.error('[check-editor-lazy] boundaries must stay lazy (React.lazy + import()); the');
  console.error('[check-editor-lazy] chunk layout itself comes from the advancedChunks groups');
  console.error('[check-editor-lazy] in vite.config.ts (order decides ownership).\n');
  process.exit(1);
}

if (!fs.existsSync(assetsDir)) {
  fail(`no ${path.relative(process.cwd(), assetsDir)} directory found — run "pnpm run build" first`);
}

// (a) every listed chunk exists (vacuous-pass guard for the BFS below).
const chunks = fs.readdirSync(assetsDir).filter((name) => LAZY_CHUNK_RE.test(name));
for (const base of LAZY_CHUNK_NAMES) {
  if (!chunks.some((name) => name.startsWith(`${base}-`))) {
    fail(
      `no ${base}-*.js chunk in dist/assets — the group was renamed, dropped, or the code was re-inlined into an eager chunk`,
    );
  }
}

const indexHtmlPath = path.join(distDir, 'index.html');
const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

// (b) no eager reference from the HTML, regardless of attribute order.
const htmlPattern = new RegExp(
  `<(?:script|link)\\b[^>]*\\b(?:src|href)="[^"]*(?:${LAZY_CHUNK_NAMES.map(escapeRe).join('|')})-[^"]*"`,
  'i',
);
const eagerReference = indexHtml.match(htmlPattern);
if (eagerReference) {
  fail(`dist/index.html eagerly references an editor chunk: ${eagerReference[0]}`);
}

// Static edges in rolldown's minified output: `import"./x.js"` and
// `...from"./x.js"`. Dynamic imports (`import("./x.js")`) do not match.
const staticImports = (code) => {
  const targets = [];
  for (const match of code.matchAll(/(?:import|from)"(\.\/[^"]+\.js)"/g)) {
    targets.push(path.basename(match[1]));
  }
  return targets;
};

/** Static-import closure from one or more chunk file names. */
function staticClosure(startNames) {
  const visited = new Set();
  const parentOf = new Map();
  const queue = [...startNames];
  while (queue.length > 0) {
    const name = queue.pop();
    if (visited.has(name)) continue;
    visited.add(name);
    const filePath = path.join(assetsDir, name);
    if (!fs.existsSync(filePath)) continue;
    for (const dep of staticImports(fs.readFileSync(filePath, 'utf8'))) {
      if (!parentOf.has(dep)) parentOf.set(dep, name);
      if (!visited.has(dep)) queue.push(dep);
    }
  }
  return { visited, parentOf };
}

// (c) BFS from the entry chunk.
const entryMatch = indexHtml.match(/<script\b[^>]*\bsrc="([^"]*assets\/index-[^"]*\.js)"/i);
if (!entryMatch) {
  fail('could not find the entry chunk (assets/index-*.js) referenced by dist/index.html');
}
const entryName = path.basename(entryMatch[1]);
const entryClosure = staticClosure([entryName]);
for (const name of entryClosure.visited) {
  if (!LAZY_CHUNK_RE.test(name)) continue;
  const chain = [name];
  for (let current = name; entryClosure.parentOf.has(current); current = entryClosure.parentOf.get(current)) {
    chain.unshift(entryClosure.parentOf.get(current));
  }
  fail(
    `${name} is statically imported from the entry chunk (via ${chain.join(' -> ')}) — it must only be dynamically imported`,
  );
}

// (d) ELK / MathJax engines stay on demand, never pulled by the core/plugin
// chunks. A static edge from those roots already means the engine would load
// with the first render instead of when a diagram asks for it.
const engineRoots = [
  ...chunks.filter((name) => name.startsWith('mermaid-core-')),
  ...chunks.filter((name) => name.startsWith('mermaid-plugins-')),
];
const engineClosure = staticClosure(engineRoots);
for (const engine of ['elk', 'mermaid-math']) {
  for (const engineChunk of chunks.filter((name) => name.startsWith(`${engine}-`))) {
    if (engineClosure.visited.has(engineChunk)) {
      fail(
        `${engineChunk} is statically imported from mermaid-core/mermaid-plugins — the engine must load on demand`,
      );
    }
  }
}

// (e) entry budget: the boot chunk stays under ENTRY_BUDGET_KB. Compared
// unrounded, in the same unit the summary line prints (bytes / 1024).
const entryBytes = fs.statSync(path.join(assetsDir, entryName)).size;
if (entryBytes / 1024 > ENTRY_BUDGET_KB) {
  fail(
    `entry chunk ${entryName} is ${(entryBytes / 1024).toFixed(1)} kB, over the ${ENTRY_BUDGET_KB} kB budget — check for a new static import on the boot path`,
  );
}
console.log(
  `[check-editor-lazy] OK: ${LAZY_CHUNK_NAMES.join(', ')} — no static-import path from the entry, nothing eager in index.html; engines on demand`,
);
console.log(
  `[check-editor-lazy] entry closure: ${entryClosure.visited.size} chunks, entry ${(entryBytes / 1024).toFixed(0)} kB`,
);
