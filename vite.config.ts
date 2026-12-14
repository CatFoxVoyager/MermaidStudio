import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import path from 'path';
import fs from 'fs';

// Single source of truth for the app version. Read from package.json and
// injected both as a JS compile-time constant (__APP_VERSION__) and into
// index.html via the %APP_VERSION% placeholder so the version never has to be
// hardcoded in more than one place.
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const APP_VERSION: string = pkg.version;

const appVersionHtmlPlugin = {
  name: 'app-version-html',
  transformIndexHtml(html: string) {
    return html.replaceAll('%APP_VERSION%', APP_VERSION);
  },
};

// Optional first-party analytics: injected at build time only when
// ANALYTICS_SCRIPT_SRC is set in the deploy environment (e.g. Vercel project
// settings). Unset in the repo and in local/CI builds, so nothing ships.
const analyticsHtmlPlugin = {
  name: 'analytics-html',
  transformIndexHtml(html: string) {
    const src = process.env.ANALYTICS_SCRIPT_SRC;
    if (!src) return html;
    const tag = `<script src="${src}" defer crossorigin="anonymous"></script>`;
    return html.replace('</head>', `    ${tag}\n  </head>`);
  },
};

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    appVersionHtmlPlugin,
    analyticsHtmlPlugin,
    react(),
    visualizer({
      filename: 'dist/stats.html',
      open: false,
      gzipSize: true,
      brotliSize: true,
      template: 'treemap',
    }),
  ],
  resolve: {
    tsconfigPaths: true,
    dedupe: ['react', 'react-dom'],
  },
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  optimizeDeps: {
    exclude: ['lucide-react', '@huggingface/transformers'],
    include: ['@mlc-ai/web-llm'],
  },
  server: {
    host: true,
    port: 5173,
    // LAN device testing (phone via https://<lan-ip>:5173): Vite 8's
    // DNS-rebinding guard rejects non-localhost Host headers by default —
    // the request is received then the socket is destroyed with no response
    // (client sees a hang). host: true without allowedHosts:true is a
    // half-open door: listening on all interfaces but only answering
    // localhost. Dev-only server; the app itself ships through Vercel.
    allowedHosts: true,
    https: fs.existsSync('.cert/cert.pem') ? {
      key: fs.readFileSync('.cert/key.pem'),
      cert: fs.readFileSync('.cert/cert.pem'),
    } : undefined,
    strictPort: false,
    fs: {
      allow: ['..'],
    },
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  build: {
    // Enable better minification (use default for compatibility)
    target: 'esnext',
    // Improve chunk splitting for better caching
    rollupOptions: {
      output: {
        // Rolldown's advancedChunks replaces manualChunks (the two cannot
        // coexist — declaring advancedChunks makes Rolldown ignore
        // manualChunks entirely). Manual chunks were migrated rule-for-rule
        // as ordered groups: with equal priority the earlier group wins,
        // matching the old first-match-wins cascade.
        advancedChunks: {
          groups: [
            {
              // Vite's \0-prefixed runtime helpers (dynamic-import preload
              // helper, modulepreload polyfill, browser-external stub).
              // manualChunks cannot capture them — its return value is
              // ignored for virtual modules — and Rolldown otherwise parks
              // the shared preload helper inside ai-webgpu, making the ~2 MB
              // web-llm chunk a static dependency of the entry chunk.
              name: 'vite-helpers',
              test: (id: string) =>
                id.includes('vite/preload-helper') ||
                id.includes('vite/modulepreload-polyfill') ||
                id === '__vite-browser-external',
            },
            {
              // AI - Transformers.js and ONNX
              name: 'ai-transformers',
              test: (id: string) =>
                id.includes('node_modules') &&
                (id.includes('@huggingface/transformers') || id.includes('onnxruntime-web')),
            },
            {
              // AI - web-llm (LAZY: only reached through the dynamic import
              // in WebGPUMLCProvider)
              name: 'ai-webgpu',
              test: (id: string) => id.includes('node_modules') && id.includes('@mlc-ai/web-llm'),
            },
            // React core
            {
              name: 'react-vendor',
              test: (id: string) =>
                id.includes('node_modules') && (id.includes('/react/') || id.includes('/react-dom/')),
            },
            // Mermaid parser chunk
            {
              name: 'mermaid-parser',
              test: (id: string) => id.includes('node_modules') && id.includes('@mermaid-js/parser'),
            },
            // App-shared runtime libs (29-03): dayjs + khroma are imported by
            // BOTH the eager entry (diagram cards, color derivation) and
            // mermaid. Rolldown's advancedChunks recursively pulls a captured
            // module's dependencies into the SAME group chunk by default —
            // without an earlier claim, mermaid-core drags these into its own
            // chunk file and the eager entry ends up statically importing
            // mermaid-core for them, modulepreloading all of mermaid again.
            // Groups are processed in array order at equal priority: these
            // groups claim the shared libs BEFORE mermaid-core runs. (The
            // dompurify group moved up for the same reason — the app's
            // sanitizer imports DOMPurify eagerly.)
            {
              name: 'shared-libs',
              test: (id: string) =>
                id.includes('node_modules') && (id.includes('dayjs') || id.includes('khroma')),
            },
            {
              name: 'dompurify',
              test: (id: string) => id.includes('node_modules') && id.includes('dompurify'),
            },
            // Official Mermaid examples (LAZY: only reached through the
            // dynamic import in src/constants/officialExamples.ts). The
            // mermaid-core path-segment test below does not match
            // `@mermaid-js/examples`, so without this group the eager
            // `vendor` catch-all would inline it into first paint.
            {
              name: 'mermaid-examples',
              test: (id: string) => id.includes('node_modules') && id.includes('@mermaid-js/examples'),
            },
            // Mermaid core. Deliberately NOT matching mermaid's internal ELK
            // async chunk (dist/chunks/*/elk-*.mjs) nor elkjs: they must fall
            // through to automatic chunking so mermaid's own dynamic-import
            // boundary (lazy elk-*.js chunks) survives.
            // The 'mermaid' test is a PATH-SEGMENT match, not a substring:
            // the project root itself ends in "mermaidstudio" (and CI checks
            // out to .../work/mermaidstudio/mermaidstudio), so a bare
            // `id.includes('mermaid')` swept EVERY non-named-group package
            // (khroma, lucide-react, react-markdown, cytoscape, ...) into
            // this chunk — invisible while the entry eagerly imported
            // mermaid (through 29-02), fatal once 29-03 severed the last
            // static edge: the entry then imported mermaid-core for its
            // stolen lucide icons, modulepreloading all of mermaid again.
            // Mermaid's OWN deps (cytoscape, d3, katex, marked, ...) stay in
            // this chunk via the recursive capture — they are mermaid-only,
            // so keeping them here keeps them lazy and out of the eager
            // vendor catch-all.
            {
              name: 'mermaid-core',
              test: (id: string) =>
                id.includes('node_modules') &&
                /[\\/]mermaid[\\/]/.test(id) &&
                !/mermaid[/\\]dist[/\\]chunks[/\\].*elk-.+\.mjs(\?|$)/.test(id) &&
                !id.includes('elkjs'),
            },
            // CodeMirror - features first, then core
            {
              name: 'codemirror-features',
              test: (id: string) =>
                id.includes('node_modules') &&
                (id.includes('@codemirror/') || id.includes('codemirror') || id.includes('@lezer/')) &&
                (id.includes('language') ||
                  id.includes('autocomplete') ||
                  id.includes('commands') ||
                  id.includes('search')),
            },
            {
              name: 'codemirror-core',
              test: (id: string) =>
                id.includes('node_modules') &&
                (id.includes('@codemirror/') || id.includes('codemirror') || id.includes('@lezer/')),
            },
            // Other major libraries
            { name: 'lucide', test: (id: string) => id.includes('node_modules') && id.includes('lucide-react') },
            { name: 'i18n', test: (id: string) => id.includes('node_modules') && id.includes('i18next') },
            {
              name: 'chart-libs',
              test: (id: string) => id.includes('node_modules') && (id.includes('d3-') || id.includes('dagre')),
            },
            {
              name: 'parsing-libs',
              test: (id: string) => id.includes('node_modules') && (id.includes('langium') || id.includes('chevrotain')),
            },
            // Iconify JSON icon packs (LAZY: 39-02 + 45-02, ICON-02 / LAY-04 / PERF-01).
            // Split logos and mdi ahead of FA6 (`icon-packs`) so each pack downloads
            // strictly on-demand when its prefix is used, never pulling 13 MB at once.
            {
              name: 'icon-pack-logos',
              test: (id: string) => id.includes('node_modules') && id.includes('@iconify-json/logos'),
            },
            {
              name: 'icon-pack-mdi',
              test: (id: string) => id.includes('node_modules') && id.includes('@iconify-json/mdi'),
            },
            {
              name: 'icon-packs',
              test: (id: string) => id.includes('node_modules') && id.includes('@iconify-json'),
            },
            // Tidy-tree layout engine (LAZY: 45-01, LAY-03 + PERF-01). Only
            // reached through the dynamic import() inside layoutLoaders.ts
            // when a Mindmap selects `layout: tidy-tree`.
            {
              name: 'layout-tidy-tree',
              test: (id: string) =>
                id.includes('node_modules') &&
                (id.includes('@mermaid-js/layout-tidy-tree') || id.includes('non-layered-tidy-tree-layout')),
            },
            // vendor catch-all. Deliberately NOT capturing elkjs (nor
            // mermaid's elk-*.mjs above): under manualChunks these returned
            // undefined to stay out of every manual chunk, and letting the
            // catch-all swallow elkjs would inline ~1.6 MB of ELK into this
            // eager chunk (caught by scripts/check-elk-chunk.mjs). Same for
            // katex (29-03): mermaid-only and dynamically imported by it —
            // once the shared-libs claims freed this catch-all from the app's
            // eager deps, katex (~375 kB) would otherwise ride the eagerly
            // imported vendor file into first paint unused. Same for
            // @iconify-json (39-02) and @mermaid-js/layout-tidy-tree (45-01)
            // — locked by src/__tests__/bundlePerf.test.ts.
            {
              name: 'vendor',
              test: (id: string) =>
                id.includes('node_modules') &&
                !id.includes('elkjs') &&
                !id.includes('katex') &&
                !id.includes('@iconify-json') &&
                !id.includes('@mermaid-js/layout-tidy-tree') &&
                !id.includes('non-layered-tidy-tree-layout') &&
                !/elk-.+\.mjs(\?|$)/.test(id),
            },
          ],
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
    sourcemap: false,
    reportCompressedSize: true,
    // 7000: the only chunks over the default 2500 kB limit are ai-webgpu (~6 MB,
    // LAZY — dynamic-imported by WebGPUMLCProvider, not in the initial bundle)
    // and mermaid-core (~2.9 MB v11 baseline, Mermaid core — its bundled ELK
    // loads separately via mermaid's own lazy elk-* chunk). Neither is a real
    // initial-load problem, so raise the limit instead of over-splitting.
    chunkSizeWarningLimit: 7000,
  },
});
