import { describe, expect, it } from 'vitest';
import en from '../locales/en.json';
import fr from '../locales/fr.json';

describe('theme i18n parity', () => {
  it('en.advancedStyle and fr.advancedStyle share keys, have non-empty values, and drop removed look keys', () => {
    const enSection = (en as unknown as Record<string, Record<string, string>>).advancedStyle;
    const frSection = (fr as unknown as Record<string, Record<string, string>>).advancedStyle;

    expect(enSection).toBeDefined();
    expect(frSection).toBeDefined();

    const enKeys = Object.keys(enSection).sort();
    const frKeys = Object.keys(frSection).sort();
    expect(enKeys).toEqual(frKeys);
    expect(enKeys).toEqual(
      expect.arrayContaining([
        'themeDefault',
        'fontFamilyThemeDefault',
        'look',
        'lookHandDrawn',
        'handDrawnSeed',
        'useRecursiveFont',
        'wardleyHandDrawnUnsupported',
        'useGradient',
        'themeCSS',
        'themeCSSPlaceholder',
      ])
    );
    expect(enKeys).not.toContain('lookNeo');
    expect(enKeys).not.toContain('lookClassic');

    for (const key of enKeys) {
      expect(typeof enSection[key]).toBe('string');
      expect(typeof frSection[key]).toBe('string');
      expect(enSection[key].trim().length).toBeGreaterThan(0);
      expect(frSection[key].trim().length).toBeGreaterThan(0);
    }
  });

  it('uses v13 copy for gradients and the scoped custom CSS field', () => {
    const enSection = (en as unknown as Record<string, Record<string, string>>).advancedStyle;
    const frSection = (fr as unknown as Record<string, Record<string, string>>).advancedStyle;

    expect(enSection.useGradient).toBe('Gradients');
    expect(frSection.useGradient).toBe('Dégradés');

    expect(enSection.themeCSS).toBe('Custom CSS');
    expect(frSection.themeCSS).toBe('CSS personnalisé');

    for (const placeholder of [enSection.themeCSSPlaceholder, frSection.themeCSSPlaceholder]) {
      expect(placeholder).toContain('--mermaid-');
      expect(placeholder).toMatch(/:root\s*\{/);
      expect(placeholder).toMatch(/\.[a-z][\w-]*[^\n{]*\{/);
    }
  });

  it('keeps full French accents in advancedStyle labels', () => {
    const frSection = (fr as unknown as Record<string, Record<string, string>>).advancedStyle;

    expect(frSection.useGradient).toContain('é');
    expect(frSection.lookHandDrawn).toContain('é');
    expect(frSection.themeCSS).toContain('é');
    expect(frSection.wardleyHandDrawnUnsupported).toContain('é');
  });

  it('labels the Theme default font option in en and fr', () => {
    const enSection = (en as unknown as Record<string, Record<string, string>>).advancedStyle;
    const frSection = (fr as unknown as Record<string, Record<string, string>>).advancedStyle;

    expect(enSection.fontFamilyThemeDefault).toBe('Theme default');
    expect(frSection.fontFamilyThemeDefault).toBe('Par défaut du thème');
  });
});
