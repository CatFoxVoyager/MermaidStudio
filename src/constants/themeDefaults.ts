// src/constants/themeDefaults.ts
// Boot-path module: the default light/dark themes and the theme-comment parser.
// The app shell (AppLayout, useTheme, useTabs) needs only these, so they live
// apart from themeDerivation.ts. That 3,000-line engine arrives with the
// editor and preview chunks and must NEVER be imported from here.

import { builtinThemes, NATIVE_MERMAID_THEMES } from '@/constants/themes';

export const DEFAULT_LIGHT_THEME =
  NATIVE_MERMAID_THEMES.find(t => t.id === 'mermaid-default') ?? builtinThemes[0];
export const DEFAULT_DARK_THEME =
  NATIVE_MERMAID_THEMES.find(t => t.id === 'mermaid-dark') ?? builtinThemes[0];

/** localStorage key holding the user's explicitly chosen default theme id */
export const DEFAULT_THEME_STORAGE_KEY = 'mermaid-studio-default-theme';

export const THEME_COMMENT_RE = /%% @theme (\S+)\n?/m;

export function extractThemeIdFromContent(content: string): string | null {
  const match = content.match(THEME_COMMENT_RE);
  return match ? match[1] : null;
}
