/**
 * Single source of truth for the CDN embed snippet's mermaid version pin and
 * SRI integrity hash. Used by ExportModal's "copy embed code" action.
 *
 * The standalone browser fixture `scripts/verify-cdn-embed.html` must carry
 * the exact same URL and integrity hash —
 * `src/constants/__tests__/cdnEmbed.test.ts` enforces that the two stay in
 * sync and that the hash really matches the pinned version's
 * `node_modules/mermaid/dist/mermaid.min.js` artifact.
 *
 * When bumping mermaid:
 *  1. Update MERMAID_CDN_VERSION below (and package.json).
 *  2. Recompute the SRI hash over the installed artifact, e.g.:
 *     node -e "const c=require('crypto'),fs=require('fs');console.log('sha384-'+c.createHash('sha384').update(fs.readFileSync('node_modules/mermaid/dist/mermaid.min.js')).digest('base64'))"
 *  3. Update MERMAID_CDN_SRI and scripts/verify-cdn-embed.html.
 * The test will fail until every copy agrees — browsers hard-block
 * SRI-mismatched scripts, so a stale hash silently breaks pasted embeds.
 *
 * Limitation: the jsdelivr artifact is the core-only mermaid build. It excludes
 * plugins and optional layouts (HTML labels, math, icons, hand-drawn look,
 * interactions, ELK, grid, tidy-tree), so pasted embeds render with SVG text
 * labels and default layouts.
 */
export const MERMAID_CDN_VERSION = '13.0.0';

export const MERMAID_CDN_URL = `https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_CDN_VERSION}/dist/mermaid.min.js`;

export const MERMAID_CDN_SRI =
  'sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F';

const MERMAID_CDN_BUMP_NOTE =
  '<!-- version tag and integrity hash must be bumped together manually — exact pin, hash valid only for this exact version -->';

/**
 * Build the standalone embed snippet for a diagram's source text.
 * Byte-for-byte the same markup as `scripts/verify-cdn-embed.html` (which the
 * cdnEmbed test enforces), so what users paste is what the fixture verifies.
 */
export function buildMermaidEmbedSnippet(diagramContent: string): string {
  return `<div class="mermaid">
${diagramContent}
</div>
${MERMAID_CDN_BUMP_NOTE}
<script src="${MERMAID_CDN_URL}" integrity="${MERMAID_CDN_SRI}" crossorigin="anonymous"></script>
<script>mermaid.initialize({ startOnLoad: true });</script>`;
}
