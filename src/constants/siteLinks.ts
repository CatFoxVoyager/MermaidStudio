/**
 * Links from the app to the static website pages (scripts/generate-static-pages.mjs).
 * Absolute on purpose: inside the Android shell `/` is the local asset server,
 * so a relative /docs/ or /about would not reach the website.
 */
export const SITE_URL = 'https://www.mermaidstudio.net';

const isFrench = (language: string | undefined) =>
  language?.toLowerCase().startsWith('fr') ?? false;

/** The website user guide in the UI language (French for any fr-* locale). */
export function docsUrl(language: string | undefined): string {
  return isFrench(language) ? `${SITE_URL}/fr/docs/` : `${SITE_URL}/docs/`;
}

/** The website About page in the UI language (French for any fr-* locale). */
export function aboutUrl(language: string | undefined): string {
  return isFrench(language) ? `${SITE_URL}/fr/a-propos` : `${SITE_URL}/about`;
}
