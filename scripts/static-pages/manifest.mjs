// Single list of the generated static pages. generate-static-pages.mjs renders
// from it and generate-sitemap.mjs lists it, so the two cannot drift.
// Docs pages are derived from docs/user-guide/*.md: one page per
// "## Tutorial N: …" section of tutorials.md.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from './markdown.mjs';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const GUIDE_DIR = join('docs', 'user-guide');

const TUTORIAL_HEADING = /^## (Tutorial \d+:.*)$/;
const CONCLUSION_HEADING = /^## Conclusion\s*$/;

/** Split tutorials.md into intro, one section per tutorial, and the conclusion. */
export function splitTutorials(md) {
  const lines = md.split(/\r?\n/);
  const intro = [];
  const sections = [];
  const conclusion = [];
  let target = intro;
  let fence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const t = !fence && line.match(TUTORIAL_HEADING);
    if (t) {
      const title = t[1].trim();
      sections.push({ title, slug: slugify(title), lines: [line] });
      target = sections[sections.length - 1].lines;
      continue;
    }
    if (!fence && CONCLUSION_HEADING.test(line)) target = conclusion;
    target.push(line);
  }
  return {
    intro: intro.join('\n').trim(),
    sections: sections.map((s) => ({ title: s.title, slug: s.slug, body: s.lines.join('\n').trim() })),
    conclusion: conclusion.join('\n').trim(),
  };
}

/** First prose paragraph of a Markdown chunk, as plain text, ≤ 155 chars. */
export function firstParagraph(md) {
  let fence = false;
  const para = [];
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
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

const read = (root, name) => readFileSync(join(root, GUIDE_DIR, name), 'utf8');
const h1Of = (md) => md.match(/^# (.+)$/m)?.[1].trim() ?? '';

/** A tutorial's "### Goal: …" line, else its first prose paragraph. */
export function tutorialDescription(body) {
  const goal = body.match(/^### Goal:\s*(.+)$/m)?.[1].trim();
  if (!goal) return firstParagraph(body.replace(/^## .+$/m, ''));
  const text = `${goal}. A step-by-step MermaidStudio tutorial with Mermaid code to follow along.`;
  if (text.length <= 155) return text;
  return goal.length < 155 ? `${goal}.` : `${goal.slice(0, 152)}…`;
}

/**
 * @param {string} root repository root
 * @returns {{ path: string, file: string, lang: 'en'|'fr', kind: 'docs'|'about',
 *   title: string, description: string, source?: object }[]}
 */
export function buildManifest(root) {
  const quick = read(root, 'quick-start.md');
  const tut = splitTutorials(read(root, 'tutorials.md'));
  const pages = [
    {
      path: '/docs/',
      file: 'docs/index.html',
      lang: 'en',
      kind: 'docs',
      title: 'MermaidStudio documentation — user guide',
      description:
        'User guide for MermaidStudio, the free open-source Mermaid diagram editor: getting started, code and visual editing, AI assistance, export and tutorials.',
      source: { type: 'readme' },
    },
    {
      path: '/docs/quick-start',
      file: 'docs/quick-start.html',
      lang: 'en',
      kind: 'docs',
      title: `${h1Of(quick) || 'Quick Start'} — MermaidStudio docs`,
      description:
        'Get started with MermaidStudio in minutes: open the editor, create your first Mermaid diagram, edit it visually, save it and export it.',
      source: { type: 'quick-start' },
    },
    {
      path: '/docs/tutorials/',
      file: 'docs/tutorials/index.html',
      lang: 'en',
      kind: 'docs',
      title: 'MermaidStudio tutorials — step-by-step Mermaid diagrams',
      description: firstParagraph(tut.intro.replace(/^# .+$/m, '')),
      source: { type: 'tutorials-index' },
    },
    ...tut.sections.map((s, i) => ({
      path: `/docs/tutorials/${s.slug}`,
      file: `docs/tutorials/${s.slug}.html`,
      lang: 'en',
      kind: 'docs',
      // "Tutorial N:" stays in the page h1; the <title> keeps the topic (≤ 60 chars).
      title: `${s.title.replace(/^Tutorial \d+:\s*/, '')} — MermaidStudio`,
      description: tutorialDescription(s.body),
      source: { type: 'tutorial', index: i },
    })),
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
  ];
  return pages;
}

export const STATIC_PAGES = buildManifest(REPO_ROOT);
