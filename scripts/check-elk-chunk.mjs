#!/usr/bin/env node
/**
 * Post-build guard (WR-03 / PKG-04): the Mermaid 13 ELK layout engine
 * (`@mermaid-js/layout-elk` + `elkjs`) must stay in its own lazily-imported
 * chunk.
 *
 * vite.config.ts assigns ELK to its own `elk` group, matched by the engine
 * files rather than the whole package (the package entry is a small shim that
 * registration needs). If the group moves after `mermaid-plugins` or `vendor`,
 * is reduced to `elkjs`, or the chunk is renamed, ELK silently re-inlines into
 * an eagerly-loaded chunk (~+1.4 MB on first paint). This script turns that
 * silent regression into a red build.
 *
 * Run after `pnpm run build` (wired into the CI `build` job as
 * `pnpm run check:elk`; run it locally the same way).
 *
 * Checks:
 *  (a) dist/assets/elk-*.js exists (ELK kept its own chunk),
 *  (b) it is above ~1 MB (the full ELK engine, ~1.4 MB minified today —
 *      guards against a partial/truncated split),
 *  (c) the `org.eclipse.elk` engine marker lives in elk-*.js and in no other
 *      dist/assets JavaScript file (catches a content split that keeps the
 *      chunk name but moves the engine),
 *  (d) dist/index.html contains no script/modulepreload reference to it
 *      (ELK must only be reachable via mermaid's lazy dynamic import).
 */
import fs from 'node:fs';
import path from 'node:path';

const MIN_ELK_BYTES = 1_000_000;

const distDir = path.resolve(process.cwd(), 'dist');
const assetsDir = path.join(distDir, 'assets');

function fail(message) {
  console.error(`\n[check-elk] FAILED: ${message}`);
  console.error('[check-elk] Fix: keep the `elk` group first and ahead of');
  console.error('[check-elk] `mermaid-plugins` and `vendor` in vite.config.ts, and keep');
  console.error('[check-elk] its engine-file patterns (layout-elk/dist/adapter.js, elkjs).\n');
  process.exit(1);
}

if (!fs.existsSync(assetsDir)) {
  fail(`no ${path.relative(process.cwd(), assetsDir)} directory found — run "pnpm run build" first`);
}

const elkChunks = fs.readdirSync(assetsDir).filter((name) => /^elk-.+\.js$/.test(name));
if (elkChunks.length === 0) {
  fail(
    'no elk-*.js chunk in dist/assets — ELK was re-inlined into mermaid-plugins or vendor (or the elk group is missing/misordered)'
  );
}

const sizes = elkChunks.map((name) => fs.statSync(path.join(assetsDir, name)).size);
const totalBytes = sizes.reduce((sum, size) => sum + size, 0);
if (totalBytes < MIN_ELK_BYTES) {
  fail(
    `elk chunk(s) [${elkChunks.join(', ')}] total ${totalBytes} bytes, below the ` +
      `${MIN_ELK_BYTES}-byte sanity floor (full ELK engine is ~1.4 MB minified) — ` +
      'the ELK split looks partial or the chunk no longer contains the engine'
  );
}

// (c) Engine-content ownership: the ELK marker must live in elk-*.js only.
const MARKER = 'org.eclipse.elk';
const jsFiles = fs.readdirSync(assetsDir).filter((name) => name.endsWith('.js'));
const markerChunks = jsFiles.filter((name) =>
  fs.readFileSync(path.join(assetsDir, name), 'utf8').includes(MARKER)
);
const elkMarkerChunks = markerChunks.filter((name) => /^elk-.+\.js$/.test(name));
const foreignMarkerChunks = markerChunks.filter((name) => !/^elk-.+\.js$/.test(name));
if (elkMarkerChunks.length === 0) {
  fail(
    `no elk-*.js chunk contains the engine marker ${MARKER} — the ELK content moved out of the elk group`
  );
}
if (foreignMarkerChunks.length > 0) {
  fail(
    `ELK engine marker ${MARKER} found in non-ELK chunk(s): ${foreignMarkerChunks.join(', ')} — ` +
      'the `elk` group no longer owns the engine (check its order and patterns)'
  );
}

const indexHtmlPath = path.join(distDir, 'index.html');
const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
// Any script/link tag pointing at an elk chunk, regardless of attribute order.
const eagerReference = indexHtml.match(/<(?:script|link)\b[^>]*\b(?:src|href)="[^"]*elk-[^"]*"/i);
if (eagerReference) {
  fail(
    `dist/index.html eagerly references an ELK chunk: ${eagerReference[0]} — ` +
      'ELK must only be reachable via mermaid\'s lazy dynamic import'
  );
}

console.log(
  `[check-elk] OK: ${elkChunks.length} ELK chunk(s), ${(totalBytes / 1024).toFixed(0)} kB, ` +
    `engine marker owned by ${elkMarkerChunks.join(', ')}, not referenced from dist/index.html (stays lazy)`
);
