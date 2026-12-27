#!/usr/bin/env node
/**
 * Generates the zero-JS static pages served from public/:
 *   /docs/**                 from docs/user-guide/*.md (Markdown stays the single source)
 *   /about, /fr/a-propos     from the HTML partials in scripts/static-pages/about/
 *
 * Output is committed. `--check` regenerates in memory and exits 1 when a
 * committed page is stale or orphaned (a vitest test runs it, so CI catches a
 * guide edit committed without `pnpm run pages`). `--root <dir>` points at
 * another repository root (fixture tests).
 *
 * dateModified never depends on the environment (CI clones are shallow): a
 * page keeps its committed date while its content, date excluded, is
 * unchanged; otherwise it gets today's date.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, createFenceTracker, GUIDE_DIR, REPO_ROOT, splitTutorials } from './static-pages/manifest.mjs';
import { renderMarkdown } from './static-pages/markdown.mjs';
import { DEV_DOCS_BASE, renderStaticPage, SITE_BASE } from './static-pages/template.mjs';

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const rootArg = args.indexOf('--root');
const ROOT = rootArg >= 0 ? resolve(args[rootArg + 1]) : REPO_ROOT;
const PUBLIC = join(ROOT, 'public');
const REPO_BLOB = 'https://github.com/CatFoxVoyager/MermaidStudio/blob/main/';
const TODAY = new Date().toISOString().slice(0, 10);
const DATE_FIELD = /"dateModified": "\d{4}-\d{2}-\d{2}"/;
const POINTER = /<!-- site-pointer -->[\s\S]*?<!-- \/site-pointer -->\s*/;
const IMAGE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;

const pages = buildManifest(ROOT);
const docs = pages.filter((p) => p.kind === 'docs');
const guide = (name) => readFileSync(join(ROOT, GUIDE_DIR, name), 'utf8');
const tut = splitTutorials(guide('tutorials.md'));
const tutorialPages = docs.filter((p) => p.source.type === 'tutorial');
const warnings = [];

/** Resolve a link found in docs/user-guide/*.md to an absolute URL, or null to drop it. */
function resolveLink(href) {
  const [rawPath, anchor] = href.split('#');
  if (IMAGE.test(rawPath)) return null;
  const hash = anchor ? `#${anchor}` : '';
  const target = posix.normalize(posix.join('docs/user-guide', rawPath));
  if (target === 'docs/user-guide/README.md') return `${SITE_BASE}/docs/${hash}`;
  if (target === 'docs/user-guide/quick-start.md') return `${SITE_BASE}/docs/quick-start${hash}`;
  if (target === 'docs/user-guide/tutorials.md') {
    const hit = tutorialPages.find((p) => p.path.endsWith(`/${anchor}`));
    if (hit) return SITE_BASE + hit.path;
    if (anchor === 'conclusion' && tutorialPages.length)
      return SITE_BASE + tutorialPages[tutorialPages.length - 1].path + hash;
    return `${SITE_BASE}/docs/tutorials/${hash}`;
  }
  if (target.startsWith('docs/')) return DEV_DOCS_BASE + target.slice('docs/'.length) + hash;
  return REPO_BLOB + target + hash;
}

/** Promote a "## Tutorial N" section: ## → #, ### → ##, … (outside code fences). */
function shiftHeadings(md) {
  const inFence = createFenceTracker();
  return md
    .split('\n')
    .map((line) => (!inFence(line) && /^#{2,6} /.test(line) ? line.slice(1) : line))
    .join('\n');
}

// Titles come from Markdown headings: escape them wherever they are reused as HTML.
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const label = (p) => escapeHtml(p.title.split(' — ')[0]);
const link = (p) => `<a href="${p.path}">${label(p)}</a>`;
const list = (ps) => `<ul>\n${ps.map((p) => `  <li>${link(p)}</li>`).join('\n')}\n</ul>`;

function markdownFor(page) {
  switch (page.source.type) {
    case 'readme': {
      const all = docs.filter((p) => p !== page);
      return { md: guide('README.md').replace(POINTER, ''), after: `<h2>Documentation pages</h2>\n${list(all)}` };
    }
    case 'quick-start':
      return { md: guide('quick-start.md') };
    case 'tutorials-index':
      return {
        md: tut.intro,
        after: `<h2>All tutorials</h2>\n<ul>\n${tutorialPages
          .map((p) => `  <li>${link(p)}: ${escapeHtml(p.description)}</li>`)
          .join('\n')}\n</ul>`,
      };
    case 'tutorial': {
      const s = tut.sections[page.source.index];
      const last = page.source.index === tut.sections.length - 1;
      return { md: shiftHeadings(s.body) + (last && tut.conclusion ? `\n\n${tut.conclusion}` : '') };
    }
  }
  throw new Error(`unknown docs source ${page.source.type}`);
}

function crumbs(page) {
  const items = [{ name: 'Docs', path: '/docs/' }];
  if (page.source.type === 'tutorial') items.push({ name: 'Tutorials', path: '/docs/tutorials/' });
  if (page.path !== '/docs/') items.push({ name: page.title.split(' — ')[0], path: page.path });
  return items;
}

function renderDocsPage(page, date) {
  const { md, before = '', after = '' } = markdownFor(page);
  const { html, warnings: w } = renderMarkdown(md, { resolveLink });
  warnings.push(...w.map((x) => `${page.file}: ${x}`));
  const trail = crumbs(page);
  const i = docs.indexOf(page);
  const prev = docs[i - 1];
  const next = docs[i + 1];
  const breadcrumb = `<p class="breadcrumb">${trail
    .map((c, k) => (k === trail.length - 1 ? escapeHtml(c.name) : `<a href="${c.path}">${escapeHtml(c.name)}</a>`))
    .join(' › ')}</p>`;
  const pager = `<nav class="pager">${prev ? `<a href="${prev.path}" rel="prev">← ${label(prev)}</a>` : '<span></span>'}${next ? `<a href="${next.path}" rel="next">${label(next)} →</a>` : ''}</nav>`;
  return renderStaticPage({
    lang: 'en',
    path: page.path,
    title: page.title,
    description: page.description,
    dateModified: date,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        headline: page.title.split(' — ')[0],
        description: page.description,
        inLanguage: 'en',
        url: SITE_BASE + page.path,
        isPartOf: { '@id': `${SITE_BASE}/#website` },
      },
      // Google requires at least two ListItems; /docs/ is the trail's root.
      ...(trail.length >= 2
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: trail.map((c, k) => ({
                '@type': 'ListItem',
                position: k + 1,
                name: c.name,
                item: SITE_BASE + c.path,
              })),
            },
          ]
        : []),
    ],
    bodyHtml: [breadcrumb, before, html, after, pager].filter(Boolean).join('\n'),
  });
}

// Line endings are not content: a Windows checkout (core.autocrlf) holds CRLF.
const normalize = (s) => s.replace(/\r\n/g, '\n').replace(DATE_FIELD, '"dateModified": ""');
const stale = [];

const ABOUT_DIR = join(dirname(fileURLToPath(import.meta.url)), 'static-pages', 'about');
const ABOUT_ALTERNATES = [
  { hreflang: 'en', path: '/about' },
  { hreflang: 'fr', path: '/fr/a-propos' },
  { hreflang: 'x-default', path: '/about' },
];

function renderAboutPage(page, date) {
  const home = page.lang === 'fr' ? 'Accueil' : 'Home';
  const name = page.title.split(' — ')[0];
  return renderStaticPage({
    lang: page.lang,
    path: page.path,
    title: page.title,
    description: page.description,
    alternates: ABOUT_ALTERNATES,
    dateModified: date,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name,
        url: SITE_BASE + page.path,
        inLanguage: page.lang,
        description: page.description,
        isPartOf: { '@id': `${SITE_BASE}/#website` },
        mainEntity: { '@type': 'WebApplication', name: 'MermaidStudio', url: `${SITE_BASE}/` },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: home, item: `${SITE_BASE}${page.lang === 'fr' ? '/fr/' : '/'}` },
          { '@type': 'ListItem', position: 2, name, item: SITE_BASE + page.path },
        ],
      },
    ],
    bodyHtml: readFileSync(join(ABOUT_DIR, `${page.source.partial}.html`), 'utf8').trim(),
  });
}

for (const page of pages) {
  const file = join(PUBLIC, page.file);
  const existing = existsSync(file) ? readFileSync(file, 'utf8') : null;
  const fresh = page.kind === 'about' ? renderAboutPage(page, TODAY) : renderDocsPage(page, TODAY);
  if (existing !== null && normalize(existing) === normalize(fresh)) continue;
  stale.push(page.file);
  if (!CHECK) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, fresh);
  }
}

// Orphans: generated pages whose source section no longer exists.
const expected = new Set(docs.map((p) => p.file));
const walk = (dir, rel = '') =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name), `${rel}${e.name}/`) : [`${rel}${e.name}`]
      )
    : [];
for (const f of walk(join(PUBLIC, 'docs'), 'docs/')) {
  if (!f.endsWith('.html') || expected.has(f)) continue;
  stale.push(`${f} (orphan)`);
  if (!CHECK) rmSync(join(PUBLIC, f));
}

for (const w of warnings) console.log(`generate-static-pages: warning: ${w}`);
if (CHECK) {
  if (stale.length) {
    console.error(`generate-static-pages: stale (run \`pnpm run pages\`):\n  ${stale.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`generate-static-pages: ${pages.length} pages up to date`);
} else {
  console.log(`generate-static-pages: ${pages.length} pages, ${stale.length} written or removed`);
}
