// Markdown → static HTML for the generated /docs/ pages.
// Raw HTML in the source is skipped (never interpreted); fenced code renders
// as escaped <pre><code>; relative URLs go through the caller's resolveLink;
// headings get GitHub-style ids so in-page anchors keep working.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown, { defaultUrlTransform } from 'react-markdown';

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:/i;

/** GitHub-style heading slug: lowercase, punctuation dropped, spaces → '-'. */
export function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** URL path segment: accents folded, every other non-alphanumeric run → one '-'. */
export function urlSlug(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const textOf = (node) =>
  node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('');

/**
 * @param {string} md
 * @param {{ resolveLink(href: string): string | null }} opts
 * @returns {{ html: string, warnings: string[] }}
 */
export function renderMarkdown(md, { resolveLink }) {
  const warnings = [];
  const seen = new Map();
  const urlTransform = (url, key) => {
    if (ABSOLUTE.test(url) || url.startsWith('#')) return defaultUrlTransform(url);
    const resolved = resolveLink(url);
    if (resolved === null && key === 'src') warnings.push(`dropped image: ${url}`);
    return resolved;
  };
  const heading =
    (tag) =>
    ({ node, ...props }) => {
      const base = slugify(textOf(node));
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return createElement(tag, { ...props, id: n ? `${base}-${n}` : base });
    };
  const components = {
    img: ({ node, ...props }) => (props.src ? createElement('img', props) : null),
  };
  for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) components[tag] = heading(tag);
  const html = renderToStaticMarkup(
    createElement(Markdown, { skipHtml: true, urlTransform, components }, md)
  );
  return { html, warnings };
}
