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
            // Mermaid 13 core engine + diagram implementations. Order
            // decides ownership: Rolldown hands a module to the first matching
            // group AND pulls that module's static dependencies into the same
            // chunk, so this group must come before the plugin/layout groups.
            {
              name: 'mermaid-core',
              test: (id: string) =>
                id.includes('node_modules') &&
                (/[\\/]mermaid[\\/]/.test(id) ||
                  /[\\/]@mermaid-js[\\/](core|mermaid-base|shared|diagram-[^\\/]+)[\\/]/.test(id)),
            },
            // ELK engine (LAZY): only the package adapter is matched; elkjs is
            // pulled by the layout package's own dynamic import.
            {
              name: 'elk',
              test: (id: string) =>
                id.includes('node_modules') &&
                (/[\\/]elkjs[\\/]/.test(id) ||
                  /[\\/]@mermaid-js[\\/]layout-elk[\\/]dist[\\/]adapter\.js/.test(id)),
            },
            // MathJax engine (LAZY): the plugin shim stays with mermaid-plugins;
            // this group owns only the ~1.8 MB engine file.
            {
              name: 'mermaid-math',
              test: (id: string) =>
                id.includes('node_modules') &&
                /[\\/]@mermaid-js[\\/]plugin-math[\\/]dist[\\/]engine\.js/.test(id),
            },
            {
              name: 'layout-tidy-tree',
              test: (id: string) =>
                id.includes('node_modules') && /[\\/]@mermaid-js[\\/]layout-tidy-tree[\\/]/.test(id),
            },
            {
              name: 'layout-grid',
              test: (id: string) =>
                id.includes('node_modules') && /[\\/]@mermaid-js[\\/]layout-grid[\\/]/.test(id),
            },
            // Plugin shims + hand-drawn engine (LAZY, registered on demand).
            {
              name: 'mermaid-plugins',
              test: (id: string) =>
                id.includes('node_modules') &&
                (/[\\/]@mermaid-js[\\/](plugin-|layout-elk)/.test(id) || /[\\/]roughjs[\\/]/.test(id)),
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
            // Vercel analytics injector: eager but tiny; keeping it out of
            // vendor lets vendor stay lazy (the react-markdown stack).
            {
              name: 'analytics',
              test: (id: string) => id.includes('node_modules') && id.includes('@vercel/analytics'),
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
                !id.includes('@iconify-json') &&
                !id.includes('@mermaid-js') &&
                !id.includes('elkjs'),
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
    // ai-webgpu (~6 MB) and mermaid-core (~2.5 MB) are LAZY chunks reached
    // through dynamic imports; neither is part of the entry closure.
    chunkSizeWarningLimit: 7000,
  },
});
