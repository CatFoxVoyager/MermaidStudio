import { describe, expect, it } from 'vitest';
// scripts/ sits outside every tsconfig include: vitest-only, same convention
// as scripts/__tests__/check-version-tag.test.ts.
// @ts-ignore -- untyped .mjs module
import { renderMarkdown } from '../static-pages/markdown.mjs';
// @ts-ignore -- untyped .mjs module
import { renderStaticPage } from '../static-pages/template.mjs';

const keep = (h: string) => `https://www.mermaidstudio.net/docs/${h}`;

describe('renderMarkdown', () => {
  it('renders mermaid fences as escaped code, never live HTML', () => {
    const { html } = renderMarkdown('```mermaid\nA[<b>x</b>]\n```', { resolveLink: keep });
    expect(html).toContain('<pre><code');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('drops raw HTML instead of interpreting it', () => {
    const { html } = renderMarkdown('hi <script>alert(1)</script>', { resolveLink: keep });
    expect(html).not.toContain('<script');
  });

  it('rewrites relative links through resolveLink', () => {
    const { html } = renderMarkdown('[t](./tutorials.md#tutorial-3-x)', {
      resolveLink: () => 'https://www.mermaidstudio.net/docs/tutorials/class-diagram',
    });
    expect(html).toContain('href="https://www.mermaidstudio.net/docs/tutorials/class-diagram"');
  });

  it('keeps absolute links untouched', () => {
    const { html } = renderMarkdown('[m](https://mermaid.js.org/)', { resolveLink: () => null });
    expect(html).toContain('href="https://mermaid.js.org/"');
  });

  it('drops an image whose source does not resolve and reports a warning', () => {
    const { html, warnings } = renderMarkdown('![i](./images/missing.png)', {
      resolveLink: () => null,
    });
    expect(html).not.toContain('<img');
    expect(warnings).toHaveLength(1);
  });
});

  it('gives headings GitHub-style ids so in-page anchors resolve', () => {
    const { html } = renderMarkdown('## Getting Started\n\n### Step 1: Do it!\n\n## Getting Started', {
      resolveLink: keep,
    });
    expect(html).toContain('<h2 id="getting-started">');
    expect(html).toContain('<h3 id="step-1-do-it">');
    expect(html).toContain('<h2 id="getting-started-1">');
  });

const sample = {
  lang: 'en' as const,
  path: '/about',
  title: 'About MermaidStudio',
  description: 'What MermaidStudio is.',
  alternates: [
    { hreflang: 'en', path: '/about' },
    { hreflang: 'fr', path: '/fr/a-propos' },
    { hreflang: 'x-default', path: '/about' },
  ],
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'AboutPage' }],
  bodyHtml: '<h1>About</h1><p>Body</p>',
};

describe('renderStaticPage', () => {
  it('emits a zero-JS page: the only script is the JSON-LD block', () => {
    const html = renderStaticPage(sample);
    expect(html.match(/<script/g) ?? []).toHaveLength(1);
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).not.toContain('@import');
    expect(html).not.toContain('url(http');
  });

  it('sets the canonical and hreflang links from SITE_BASE + path', () => {
    const html = renderStaticPage(sample);
    expect(html).toContain('<link rel="canonical" href="https://www.mermaidstudio.net/about">');
    expect(html).toContain(
      '<link rel="alternate" hreflang="fr" href="https://www.mermaidstudio.net/fr/a-propos">'
    );
    const links = html.match(/<link\b[^>]*>/g) ?? [];
    for (const l of links) expect(l).toMatch(/rel="(canonical|alternate)"/);
  });

  it('carries the trust line and the site navigation', () => {
    const html = renderStaticPage(sample);
    expect(html).toContain('class="trust"');
    expect(html).toContain('href="/docs/"');
    expect(html).toContain('href="/privacy"');
  });

  it('puts dateModified only inside the JSON-LD', () => {
    const html = renderStaticPage({
      ...sample,
      jsonLd: [{ '@context': 'https://schema.org', '@type': 'TechArticle' }],
      dateModified: '2026-12-26',
    });
    expect(html).toContain('"dateModified": "2026-12-26"');
    expect(html.split('2026-12-26')).toHaveLength(2);
  });

  it('emits FR pages without U+2019 or U+00A0', () => {
    const html = renderStaticPage({
      ...sample,
      lang: 'fr',
      path: '/fr/a-propos',
      title: 'À propos',
      bodyHtml: "<h1>À propos</h1><p>L'éditeur</p>",
    });
    expect(html).toContain('<html lang="fr">');
    expect(html).not.toMatch(/[\u2019\u00a0]/);
  });
});
