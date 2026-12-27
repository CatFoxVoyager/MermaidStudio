// Shared HTML skeleton for the generated static pages (/about, /fr/a-propos,
// /docs/**). Zero JS: the only <script> is JSON-LD. Same look as
// public/fr/index.html and public/privacy.html.

export const SITE_BASE = 'https://www.mermaidstudio.net';
export const DEV_DOCS_BASE = 'https://catfoxvoyager.github.io/MermaidStudio/';

const NAV = {
  en: [
    ['/', 'Open the editor'],
    ['/docs/', 'Docs'],
    ['/about', 'About'],
  ],
  fr: [
    ['/', "Ouvrir l'application"],
    ['/fr/docs/', 'Documentation'],
    ['/fr/a-propos', 'À propos'],
  ],
};

const LANG_LABEL = { en: 'English', fr: 'Français' };

export const TRUST_LINE = {
  en:
    'Free &amp; open source (MIT) · Runs entirely in your browser — even the AI · ' +
    '<a href="https://github.com/CatFoxVoyager/MermaidStudio">★ GitHub</a> · ' +
    '<a href="/docs/">Docs</a> · ' +
    '<a href="https://github.com/CatFoxVoyager/MermaidStudio/releases">Changelog</a> · ' +
    '<a href="https://liberapay.com/Jeremie/">Liberapay</a> · ' +
    '<a href="/privacy">Privacy</a>',
  fr:
    "Gratuit &amp; open source (MIT) · Fonctionne entièrement dans votre navigateur — même l'IA · " +
    '<a href="https://github.com/CatFoxVoyager/MermaidStudio">★ GitHub</a> · ' +
    '<a href="/fr/docs/">Documentation</a> · ' +
    '<a href="https://github.com/CatFoxVoyager/MermaidStudio/releases">Changelog</a> · ' +
    '<a href="https://liberapay.com/Jeremie/">Liberapay</a> · ' +
    '<a href="/privacy">Confidentialité</a>',
};

const CSS = `
      body{margin:0;background:#0d1117}
      .shell{min-height:100vh;box-sizing:border-box;max-width:52rem;margin:0 auto;padding:2rem 1.5rem 4rem;background:#0d1117;color:#e6edf3;font-family:Inter,system-ui,-apple-system,sans-serif}
      .shell h1{font-size:2rem;line-height:1.25;margin:0 0 1rem;font-weight:600}
      .shell h2{font-size:1.375rem;line-height:1.3;font-weight:600;margin:2rem 0 .75rem}
      .shell h3{font-size:1.1rem;line-height:1.35;font-weight:600;margin:1.5rem 0 .5rem}
      .shell p{line-height:1.65;margin:0 0 1.25rem}
      .shell ul,.shell ol{line-height:1.65;margin:0 0 1.5rem;padding-left:1.25rem}
      .shell li{margin-bottom:.4rem}
      .shell a{color:#58a6ff}
      .shell pre{overflow-x:auto;padding:1rem;border-radius:8px;background:rgba(128,128,128,.12);border:1px solid rgba(128,128,128,.3);line-height:1.5}
      .shell code{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.9em}
      .shell .site-nav{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;margin:0 0 2.5rem;font-size:.95rem}
      .shell .site-nav .brand{font-weight:700;color:inherit;text-decoration:none;margin-right:auto}
      .shell .breadcrumb{font-size:.875rem;opacity:.85;margin:0 0 1rem}
      .shell .pager{display:flex;justify-content:space-between;gap:1rem;margin:2.5rem 0 1.5rem;font-size:.95rem}
      .shell .trust{font-size:.95rem;opacity:.85;margin-top:2.5rem}
      @media (prefers-color-scheme:light){body,.shell{background:#fafaf9}.shell{color:#1f2328}.shell a{color:#0969da}}
`;

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * @param {{ lang: 'en'|'fr', path: string, title: string, description: string,
 *   alternates?: {hreflang: string, path: string}[], jsonLd: object[],
 *   bodyHtml: string, dateModified?: string }} page
 * @returns {string}
 */
export function renderStaticPage(page) {
  const { lang, path, title, description, alternates = [], jsonLd, bodyHtml, dateModified } = page;
  const url = SITE_BASE + path;
  const ld = jsonLd.map((block, i) =>
    i === 0 && dateModified ? { ...block, dateModified } : block
  );
  const otherLang = alternates.find((a) => a.hreflang !== lang && a.hreflang !== 'x-default');
  const nav = NAV[lang]
    .map(([href, label]) => `<a href="${href}">${label}</a>`)
    .concat(
      otherLang
        ? [
            `<a href="${otherLang.path}" hreflang="${otherLang.hreflang}" lang="${otherLang.hreflang}">${LANG_LABEL[otherLang.hreflang]}</a>`,
          ]
        : []
    )
    .join('\n        ');

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${url}">
${alternates.map((a) => `    <link rel="alternate" hreflang="${a.hreflang}" href="${SITE_BASE}${a.path}">`).join('\n')}
    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:image" content="${SITE_BASE}/og-image.png">
    <meta name="twitter:card" content="summary_large_image">
${ld
  // "<" is escaped so text such as "</script>" in a description cannot end the block.
  .map((block) => `    <script type="application/ld+json">\n${JSON.stringify(block, null, 2).replace(/</g, '\\u003c')}\n    </script>`)
  .join('\n')}
    <style>${CSS}    </style>
  </head>
  <body>
    <main class="shell">
      <nav class="site-nav">
        <a class="brand" href="/">MermaidStudio</a>
        ${nav}
      </nav>
${bodyHtml}
      <p class="trust">${TRUST_LINE[lang]}</p>
    </main>
  </body>
</html>
`;
}
