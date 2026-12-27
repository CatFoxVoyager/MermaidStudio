// Markdown → static HTML for the generated /docs/ pages.
// Raw HTML in the source is skipped (never interpreted); fenced code renders
// as escaped <pre><code>; relative URLs go through the caller's resolveLink.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown, { defaultUrlTransform } from 'react-markdown';

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:/i;

/**
 * @param {string} md
 * @param {{ resolveLink(href: string): string | null }} opts
 * @returns {{ html: string, warnings: string[] }}
 */
export function renderMarkdown(md, { resolveLink }) {
  const warnings = [];
  const urlTransform = (url, key) => {
    if (ABSOLUTE.test(url) || url.startsWith('#')) return defaultUrlTransform(url);
    const resolved = resolveLink(url);
    if (resolved === null && key === 'src') warnings.push(`dropped image: ${url}`);
    return resolved;
  };
  const html = renderToStaticMarkup(
    createElement(
      Markdown,
      {
        skipHtml: true,
        urlTransform,
        components: { img: ({ node, ...props }) => (props.src ? createElement('img', props) : null) },
      },
      md
    )
  );
  return { html, warnings };
}
