// Single list of the generated static pages. generate-static-pages.mjs renders
// from it and generate-sitemap.mjs lists it, so the two cannot drift.
// Docs pages are derived from the user guide of each language in DOC_LANGS
// (docs/user-guide/*.md, docs/user-guide/fr/*.md): one page per
// "## Tutorial N: …" / "## Tutoriel N : …" section of tutorials.md.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify, urlSlug } from './markdown.mjs';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Per-language guide: where its Markdown lives, where it is published, and
 * the localized strings the generated pages need. A language is published
 * when its folder holds a README.md; every language mirrors the English pages
 * (same roles, same tutorials in the same order) so hreflang can pair them.
 */
export const DOC_LANGS = {
  en: {
    dir: 'docs/user-guide',
    base: '/docs',
    quickStart: 'quick-start',
    tutorials: 'tutorials',
    tutorialHeading: /^## (Tutorial \d+:.*)$/,
    tutorialPrefix: /^Tutorial \d+:\s*/,
    goal: /^### Goal:\s*(.+)$/m,
    goalSuffix: 'A step-by-step MermaidStudio tutorial with Mermaid code to follow along.',
    docsTitle: 'MermaidStudio documentation — user guide',
    docsDescription:
      'User guide for MermaidStudio, the free open-source Mermaid diagram editor: getting started, code and visual editing, AI assistance, export and tutorials.',
    quickStartTitle: (h1) => `${h1 || 'Quick Start'} — MermaidStudio docs`,
    quickStartDescription:
      'Get started with MermaidStudio in minutes: open the editor, create your first Mermaid diagram, edit it visually, save it and export it.',
    tutorialsTitle: 'MermaidStudio tutorials — step-by-step Mermaid diagrams',
    labels: { docs: 'Docs', tutorials: 'Tutorials', pages: 'Documentation pages', allTutorials: 'All tutorials' },
  },
  fr: {
    dir: 'docs/user-guide/fr',
    base: '/fr/docs',
    quickStart: 'demarrage-rapide',
    tutorials: 'tutoriels',
    tutorialHeading: /^## (Tutoriel \d+\s*:.*)$/,
    tutorialPrefix: /^Tutoriel \d+\s*:\s*/,
    goal: /^### Objectif\s*:\s*(.+)$/m,
    goalSuffix: 'Un tutoriel MermaidStudio pas à pas, avec le code Mermaid à suivre.',
    docsTitle: "Documentation de MermaidStudio — guide d'utilisation",
    docsDescription:
      "Guide d'utilisation de MermaidStudio, éditeur de diagrammes Mermaid gratuit et open source : prise en main, code, édition visuelle, IA, export et tutoriels.",
    quickStartTitle: (h1) => `${h1 || 'Démarrage rapide'} — MermaidStudio`,
    quickStartDescription:
      'Prenez MermaidStudio en main en quelques minutes : créez votre premier diagramme Mermaid, modifiez-le visuellement, enregistrez-le et exportez-le.',
    tutorialsTitle: 'Tutoriels MermaidStudio — diagrammes Mermaid pas à pas',
    labels: { docs: 'Documentation', tutorials: 'Tutoriels', pages: 'Pages de la documentation', allTutorials: 'Tous les tutoriels' },
  },
};

/** Languages whose guide exists under `root`, in DOC_LANGS order (English first). */
export const publishedDocLangs = (root) =>
  Object.keys(DOC_LANGS).filter((l) => existsSync(join(root, DOC_LANGS[l].dir, 'README.md')));

const CONCLUSION_HEADING = /^## Conclusion\s*$/;

/**
 * CommonMark fenced-code tracker. Returns a function that, fed lines in order,
 * tells whether each line belongs to a fence (delimiters included). A fence
 * closes only on the same character, at least as long, with no info string,
 * so a ```` block can hold ``` lines.
 */
export function createFenceTracker() {
  let open = null;
  return (line) => {
    const m = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!open) {
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
        open = { ch: m[1][0], len: m[1].length };
        return true;
      }
      return false;
    }
    if (m && m[1][0] === open.ch && m[1].length >= open.len && !m[2].trim()) open = null;
    return true;
  };
}

/**
 * Split tutorials.md into intro, one section per tutorial, and the conclusion.
 * Each section keeps its GitHub heading anchor (what guide links point at) and
 * an accent-free URL slug (its page path).
 */
export function splitTutorials(md, heading = DOC_LANGS.en.tutorialHeading) {
  const lines = md.split(/\r?\n/);
  const intro = [];
  const sections = [];
  const conclusion = [];
  let target = intro;
  const inFence = createFenceTracker();
  for (const line of lines) {
    const fence = inFence(line);
    const t = !fence && line.match(heading);
    if (t) {
      const title = t[1].trim();
      sections.push({ title, anchor: slugify(title), slug: urlSlug(title), lines: [line] });
      target = sections[sections.length - 1].lines;
      continue;
    }
    if (!fence && CONCLUSION_HEADING.test(line)) target = conclusion;
    target.push(line);
  }
  return {
    intro: intro.join('\n').trim(),
    sections: sections.map((s) => ({
      title: s.title,
      anchor: s.anchor,
      slug: s.slug,
      body: s.lines.join('\n').trim(),
    })),
    conclusion: conclusion.join('\n').trim(),
  };
}

/** First prose paragraph of a Markdown chunk, as plain text, ≤ 155 chars. */
export function firstParagraph(md) {
  const inFence = createFenceTracker();
  const para = [];
  for (const line of md.split(/\r?\n/)) {
    if (inFence(line)) {
      if (para.length) break;
      continue;
    }
    if (!line.trim()) {
      if (para.length) break;
      continue;
    }
    // Indented code and thematic breaks (---, ***, ___) are never prose.
    if (/^( {4}|\t)/.test(line) || /^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      if (para.length) break;
      continue;
    }
    if (/^\s*(#|>|[-*+] |\d+\. |!\[|<|\|)/.test(line)) {
      if (para.length) break;
      continue;
    }
    para.push(line.trim());
  }
  const text = para
    .join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '');
  if (text.length <= 155) return text;
  const cut = text.slice(0, 152);
  return cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

const read = (root, lang, name) => readFileSync(join(root, DOC_LANGS[lang].dir, name), 'utf8');
const h1Of = (md) => md.match(/^# (.+)$/m)?.[1].trim() ?? '';

/** A tutorial's Goal / Objectif line, else its first prose paragraph. */
export function tutorialDescription(body, lang = 'en') {
  const L = DOC_LANGS[lang];
  const goal = body.match(L.goal)?.[1].trim();
  if (!goal) return firstParagraph(body.replace(/^## .+$/m, ''));
  const text = `${goal}. ${L.goalSuffix}`;
  if (text.length <= 155) return text;
  return goal.length < 155 ? `${goal}.` : `${goal.slice(0, 152)}…`;
}

/** The docs pages of one language: guide index, quick start, tutorials index, one page per tutorial. */
function docsPages(root, lang) {
  const L = DOC_LANGS[lang];
  const tut = splitTutorials(read(root, lang, 'tutorials.md'), L.tutorialHeading);
  const page = (path, file, rest) => ({ path, file, lang, kind: 'docs', ...rest });
  const base = L.base.slice(1);
  return [
    page(`${L.base}/`, `${base}/index.html`, {
      title: L.docsTitle,
      description: L.docsDescription,
      source: { type: 'readme' },
    }),
    page(`${L.base}/${L.quickStart}`, `${base}/${L.quickStart}.html`, {
      title: L.quickStartTitle(h1Of(read(root, lang, 'quick-start.md'))),
      description: L.quickStartDescription,
      source: { type: 'quick-start' },
    }),
    page(`${L.base}/${L.tutorials}/`, `${base}/${L.tutorials}/index.html`, {
      title: L.tutorialsTitle,
      description: firstParagraph(tut.intro.replace(/^# .+$/m, '')),
      source: { type: 'tutorials-index' },
    }),
    ...tut.sections.map((s, i) =>
      page(`${L.base}/${L.tutorials}/${s.slug}`, `${base}/${L.tutorials}/${s.slug}.html`, {
        // "Tutorial N:" stays in the page h1; the <title> keeps the topic (≤ 60 chars).
        title: `${s.title.replace(L.tutorialPrefix, '')} — MermaidStudio`,
        description: tutorialDescription(s.body, lang),
        source: { type: 'tutorial', index: i, anchor: s.anchor },
      })
    ),
  ];
}

/**
 * @param {string} root repository root
 * @returns {{ path: string, file: string, lang: 'en'|'fr', kind: 'docs'|'about',
 *   title: string, description: string, source?: object }[]}
 */
export function buildManifest(root) {
  const [first, ...others] = publishedDocLangs(root);
  const pages = [
    ...docsPages(root, first),
    {
      path: '/about',
      file: 'about.html',
      lang: 'en',
      kind: 'about',
      title: 'About MermaidStudio — free, open-source Mermaid editor',
      description:
        'What MermaidStudio is: a free, open-source Mermaid diagram editor in your browser, with visual editing, version history and a local AI. Privacy, FAQ.',
      source: { type: 'about', partial: 'en' },
    },
    {
      path: '/fr/a-propos',
      file: 'fr/a-propos.html',
      lang: 'fr',
      kind: 'about',
      title: 'À propos de MermaidStudio — éditeur Mermaid gratuit',
      description:
        "MermaidStudio, éditeur de diagrammes Mermaid gratuit et open source dans le navigateur : édition visuelle, historique des versions, IA locale. FAQ.",
      source: { type: 'about', partial: 'fr' },
    },
    ...others.flatMap((lang) => docsPages(root, lang)),
  ];
  return pages;
}

export const STATIC_PAGES = buildManifest(REPO_ROOT);
