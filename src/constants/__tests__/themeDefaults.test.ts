import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  DEFAULT_LIGHT_THEME,
  DEFAULT_DARK_THEME,
  THEME_COMMENT_RE,
  extractThemeIdFromContent,
} from '../themeDefaults';
import * as derivation from '../themeDerivation';

const stripCommentLines = (source: string): string =>
  source
    .split('\n')
    .filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n');

describe('themeDefaults (boot-path module)', () => {
  it('keeps the v13 default theme ids', () => {
    expect(DEFAULT_LIGHT_THEME.id).toBe('mermaid-default');
    expect(DEFAULT_DARK_THEME.id).toBe('mermaid-dark');
    expect(DEFAULT_LIGHT_THEME.baseTheme).toBe('default');
    expect(DEFAULT_DARK_THEME.baseTheme).toBe('dark');
  });

  it('parses the theme comment, and returns null without one', () => {
    expect(extractThemeIdFromContent('%% @theme my-theme\ngraph TD\nA-->B')).toBe('my-theme');
    expect(extractThemeIdFromContent('graph TD\nA-->B')).toBeNull();
    expect(THEME_COMMENT_RE.test('%% @theme x\n')).toBe(true);
  });

  it('is re-exported by themeDerivation as the same references', () => {
    expect(derivation.DEFAULT_LIGHT_THEME).toBe(DEFAULT_LIGHT_THEME);
    expect(derivation.DEFAULT_DARK_THEME).toBe(DEFAULT_DARK_THEME);
    expect(derivation.extractThemeIdFromContent).toBe(extractThemeIdFromContent);
  });

  it('does not import the derivation engine (boot-path purity)', () => {
    const source = stripCommentLines(
      readFileSync(resolve(__dirname, '../themeDefaults.ts'), 'utf8')
    );
    expect(source).toMatch(/@\/constants\/themes/);
    expect(source).not.toMatch(/themeDerivation/);
  });
});
