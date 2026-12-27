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
import {
  buildManifest,
  createFenceTracker,
  DOC_LANGS,
  publishedDocLangs,
  REPO_ROOT,
  splitTutorials,
} from './static-pages/manifest.mjs';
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
const LANGS = publishedDocLangs(ROOT);
const docsOf = (lang) => docs.filter((p) => p.lang === lang);
const pageOf = (lang, type, index) =>
  docs.find((p) => p.lang === lang && p.source.type === type && (index === undefined || p.source.index === index));
const tutorialPagesOf = (lang) => docsOf(lang).filter((p) => p.source.type === 'tutorial');
const guide = (lang, name) => readFileSync(join(ROOT, DOC_LANGS[lang].dir, name), 'utf8');
const tuts = Object.fromEntries(
  LANGS.map((lang) => [lang, splitTutorials(guide(lang, 'tutorials.md'), DOC_LANGS[lang].tutorialHeading)])
);
const GUIDE_FILES = { 'README.md': 'readme', 'quick-start.md': 'quick-start', 'tutorials.md': 'tutorials-index' };
const warnings = [];

/**
 * Resolve a link found in a guide of `lang` to an absolute URL, or null to drop
 * it. Links to any published guide (its own or another language's) land on the
 * generated page; tutorial anchors land on that tutorial's own page.
 */
const resolveLinkFrom = (lang) => (href) => {
  const [rawPath, anchor] = href.split('#');
  if (IMAGE.test(rawPath)) return null;
  const hash = anchor ? `#${anchor}` : '';
  const target = posix.normalize(posix.join(DOC_LANGS[lang].dir, rawPath));
  const guideLang = LANGS.find((l) => DOC_LANGS[l].dir === posix.dirname(target));
  const role = GUIDE_FILES[posix.basename(target)];
  if (guideLang && role === 'tutorials-index') {
    const tutorials = tutorialPagesOf(guideLang);
    const hit = tutorials.find((p) => p.source.anchor === anchor);
    if (hit) return SITE_BASE + hit.path;
    if (anchor === 'conclusion' && tutorials.length) return SITE_BASE + tutorials[tutorials.length - 1].path + hash;
  }
  if (guideLang && role) return SITE_BASE + pageOf(guideLang, role).path + hash;
  if (target.startsWith('docs/')) return DEV_DOCS_BASE + target.slice('docs/'.length) + hash;
  return REPO_BLOB + target + hash;
};

/** hreflang set of a docs page: the same role (and tutorial) in every published language. */
function docsAlternates(page) {
  const twins = LANGS.map((l) => pageOf(l, page.source.type, page.source.index)).filter(Boolean);
  if (twins.length < 2) return [];
  return [
    ...twins.map((p) => ({ hreflang: p.lang, path: p.path })),
    { hreflang: 'x-default', path: twins[0].path },
  ];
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
  const { lang } = page;
  const { labels } = DOC_LANGS[lang];
  const tut = tuts[lang];
  switch (page.source.type) {
    case 'readme': {
      const all = docsOf(lang).filter((p) => p !== page);
      return { md: guide(lang, 'README.md').replace(POINTER, ''), after: `<h2>${labels.pages}</h2>\n${list(all)}` };
    }
    case 'quick-start':
      return { md: guide(lang, 'quick-start.md') };
    case 'tutorials-index':
      return {
        md: tut.intro,
        after: `<h2>${labels.allTutorials}</h2>\n<ul>\n${tutorialPagesOf(lang)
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
  const { labels } = DOC_LANGS[page.lang];
  const root = pageOf(page.lang, 'readme');
  const items = [{ name: labels.docs, path: root.path }];
  if (page.source.type === 'tutorial') items.push({ name: labels.tutorials, path: pageOf(page.lang, 'tutorials-index').path });
  if (page !== root) items.push({ name: page.title.split(' — ')[0], path: page.path });
  return items;
}

function renderDocsPage(page, date) {
  const { md, before = '', after = '' } = markdownFor(page);
  const { html, warnings: w } = renderMarkdown(md, { resolveLink: resolveLinkFrom(page.lang) });
  warnings.push(...w.map((x) => `${page.file}: ${x}`));
  const trail = crumbs(page);
  const own = docsOf(page.lang);
  const i = own.indexOf(page);
  const prev = own[i - 1];
  const next = own[i + 1];
  const breadcrumb = `<p class="breadcrumb">${trail
    .map((c, k) => (k === trail.length - 1 ? escapeHtml(c.name) : `<a href="${c.path}">${escapeHtml(c.name)}</a>`))
    .join(' › ')}</p>`;
  const pager = `<nav class="pager">${prev ? `<a href="${prev.path}" rel="prev">← ${label(prev)}</a>` : '<span></span>'}${next ? `<a href="${next.path}" rel="next">${label(next)} →</a>` : ''}</nav>`;
  return renderStaticPage({
    lang: page.lang,
    path: page.path,
    title: page.title,
    description: page.description,
    alternates: docsAlternates(page),
    dateModified: date,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        headline: page.title.split(' — ')[0],
        description: page.description,
        inLanguage: page.lang,
        url: SITE_BASE + page.path,
        isPartOf: { '@id': `${SITE_BASE}/#website` },
      },
      // Google requires at least two ListItems; the guide index is the trail's root.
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
const docsDirs = Object.values(DOC_LANGS).map((L) => `${L.base.slice(1)}/`);
for (const f of docsDirs.flatMap((rel) => walk(join(PUBLIC, rel), rel))) {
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
