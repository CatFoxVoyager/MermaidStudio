import { describe, it, expect } from 'vitest';
import { deriveThemeVariables, deriveThemeVariablesForDiagramType, applyThemeToFrontmatter, applyC4FromTheme, applyStyleToContent, extractStyleOptionsFromContent, stripThemeDirective, removeThemeColorsFromFrontmatter, DEFAULT_LIGHT_THEME, DEFAULT_DARK_THEME } from '../themeDerivation';
import { NATIVE_MERMAID_THEMES } from '../themes';
import { parseFrontmatter } from '@/lib/mermaid/codeUtils';
import { sanitizeThemeCss } from '@/lib/mermaid/themeCss';
import { toHex } from '@/utils/colorConversion';
import type { ThemeCoreColors } from '@/types';

describe('themeDerivation', () => {
  describe('deriveThemeVariables', () => {
    it('produces >= 150 themeVariables from core colors', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(Object.keys(result).length).toBeGreaterThanOrEqual(150);
    });

    it('derives secondaryColor from primaryColor when not provided', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.secondaryColor).toBeDefined();
      expect(result.secondaryColor).not.toBe('#ECECFF');
    });

    it('derives tertiaryColor from primaryColor when not provided', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.tertiaryColor).toBeDefined();
      expect(result.tertiaryColor).not.toBe('#ECECFF');
    });

    it('derives border colors via mkBorder', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.primaryBorderColor).toBeDefined();
      expect(result.secondaryBorderColor).toBeDefined();
      expect(result.tertiaryBorderColor).toBeDefined();
    });

    it('derives text colors via invert', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.primaryTextColor).toBeDefined();
      expect(result.secondaryTextColor).toBeDefined();
      expect(result.tertiaryTextColor).toBeDefined();
    });

    it('produces cScale0-cScale11', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 0; i <= 11; i++) {
        expect(result[`cScale${i}`]).toBeDefined();
      }
    });

    it('darkens cScale differently for dark vs light mode', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const lightResult = deriveThemeVariables(coreColors, false);
      const darkResult = deriveThemeVariables(coreColors, true);
      // cScale0 should be different between light and dark
      expect(lightResult.cScale0).not.toBe(darkResult.cScale0);
    });

    it('derives fillType0-7', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 0; i <= 7; i++) {
        expect(result[`fillType${i}`]).toBeDefined();
      }
    });

    it('derives pie1-12', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 1; i <= 12; i++) {
        expect(result[`pie${i}`]).toBeDefined();
      }
    });

    it('derives git0-7 with dark/light adjustments', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const lightResult = deriveThemeVariables(coreColors, false);
      const darkResult = deriveThemeVariables(coreColors, true);
      for (let i = 0; i <= 7; i++) {
        expect(lightResult[`git${i}`]).toBeDefined();
        expect(darkResult[`git${i}`]).toBeDefined();
        // Git colors should be different between light and dark
        expect(lightResult[`git${i}`]).not.toBe(darkResult[`git${i}`]);
      }
    });

    it('derives surface0-4 and surfacePeer0-4', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 0; i <= 4; i++) {
        expect(result[`surface${i}`]).toBeDefined();
        expect(result[`surfacePeer${i}`]).toBeDefined();
      }
    });

    it('derives quadrant fill/text colors', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 1; i <= 4; i++) {
        expect(result[`quadrant${i}Fill`]).toBeDefined();
        expect(result[`quadrant${i}TextFill`]).toBeDefined();
      }
    });

    it('derives xyChart nested object', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.xyChart).toBeDefined();
      expect(typeof result.xyChart).toBe('string');
    });

    it('derives radar nested object', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.radar).toBeDefined();
      expect(typeof result.radar).toBe('string');
    });

    it('derives venn1-8', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      for (let i = 1; i <= 8; i++) {
        expect(result[`venn${i}`]).toBeDefined();
      }
    });

    it('derives requirement colors', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.requirementBackground).toBeDefined();
      expect(result.requirementBorderColor).toBeDefined();
      expect(result.requirementTextColor).toBeDefined();
    });

    it('derives architecture edge/group colors', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const result = deriveThemeVariables(coreColors, false);
      expect(result.archEdgeColor).toBeDefined();
      expect(result.archGroupBorderColor).toBeDefined();
    });

    it('darkMode produces different rowOdd/rowEven', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
      };
      const lightResult = deriveThemeVariables(coreColors, false);
      const darkResult = deriveThemeVariables(coreColors, true);
      expect(lightResult.rowOdd).not.toBe(darkResult.rowOdd);
      expect(lightResult.rowEven).not.toBe(darkResult.rowEven);
    });

    it('user overrides preserved after derivation (calculate pattern)', () => {
      const coreColors: ThemeCoreColors = {
        primaryColor: '#ECECFF',
        background: '#ffffff',
        lineColor: '#ff0000',
      };
      const result = deriveThemeVariables(coreColors, false);
      // User-provided lineColor should be preserved
      expect(result.lineColor).toBe('#ff0000');
    });
  });

  describe('applyThemeToFrontmatter', () => {
    it('wraps content in YAML frontmatter with themeVariables', () => {
      const theme = {
        id: 'test',
        name: 'Test',
        description: 'Test theme',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#ECECFF',
          background: '#ffffff',
        },
      };
      const content = 'flowchart TD\n  A --> B';
      const result = applyThemeToFrontmatter(content, theme, false);
      expect(result).toMatch(/^---\nconfig:/);
      expect(result).toContain("theme: 'base'");
      expect(result).toContain('themeVariables:');
      expect(result).toContain('primaryColor:');
    });

    it('strips existing frontmatter before applying', () => {
      const theme = {
        id: 'test',
        name: 'Test',
        description: 'Test theme',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#ECECFF',
          background: '#ffffff',
        },
      };
      const content = `---
config:
  theme: default
---
flowchart TD
  A --> B`;
      const result = applyThemeToFrontmatter(content, theme, false);
      // Should only have one frontmatter block. Count block OPENERS (`---` +
      // `config:`) with the `m` flag (WR-02): without `m`, `^` matches only at
      // string index 0, so a strip regression leaking the old block mid-string
      // stayed invisible; and a bare `^---` with `m` would count the CLOSING
      // delimiter line too (the template always emits open + close), so the
      // opener shape `---\nconfig:` is the countable unit.
      const frontmatterCount = (result.match(/^---\nconfig:/gm) || []).length;
      expect(frontmatterCount).toBe(1);
      // Pin the strip negatively: the old block's `theme: default` must never
      // survive into the regenerated output — the neighboring toContain merge
      // assertions cannot distinguish a leaked old block from the new one.
      expect(result).not.toContain('theme: default');
    });

    it('drops the previous theme\'s derived overrides on a theme switch', () => {
      const forest = {
        id: 'forest',
        name: 'Forest',
        description: 'Forest',
        isBuiltin: true,
        coreColors: { primaryColor: '#C6F2C6', background: '#DCFCE7' },
      };
      const sunset = {
        id: 'sunset',
        name: 'Sunset',
        description: 'Sunset',
        isBuiltin: true,
        coreColors: { primaryColor: '#FED7AA', background: '#FEF3C7' },
      };
      // First apply writes derived overrides (nodeBkg, arrowheadColor…).
      const withForest = applyThemeToFrontmatter('flowchart TD\n  A --> B', forest, false);
      expect(withForest).toContain('%% @theme forest');
      expect(withForest).toContain("nodeBkg: '#C6F2C6'");

      // Switching to Sunset must NOT inherit Forest's derived values — they
      // would otherwise pin the old palette onto the new theme's render
      // (reproduced live: nodes stayed Forest-green after applying Sunset).
      const withSunset = applyThemeToFrontmatter(withForest, sunset, false);
      expect(withSunset).not.toContain("nodeBkg: '#C6F2C6'");
      expect(withSunset).toContain("nodeBkg: '#FED7AA'");
      expect(withSunset).toContain('%% @theme sunset');
    });

    it('still preserves genuinely manual themeVariable edits on re-apply', () => {
      const themeA = {
        id: 'a',
        name: 'A',
        description: 'A',
        isBuiltin: true,
        coreColors: { primaryColor: '#111111', background: '#ffffff' },
      };
      const themeB = {
        id: 'b',
        name: 'B',
        description: 'B',
        isBuiltin: true,
        coreColors: { primaryColor: '#222222', background: '#ffffff' },
      };
      const first = applyThemeToFrontmatter('flowchart TD\n  A --> B', themeA, false);
      // A user hand-edit AFTER the apply: not a derived key, must survive.
      const handEdited = first.replace('flowchart TD', 'flowchart TB');
      const switched = applyThemeToFrontmatter(handEdited, themeB, false);
      expect(switched).toContain('flowchart TB');
    });
  });

  describe('applyC4FromTheme', () => {
    it('generates UpdateElementStyle directives from theme', () => {
      const theme = {
        id: 'test',
        name: 'Test',
        description: 'Test theme',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#ECECFF',
          background: '#ffffff',
        },
      };
      const c4Content = `C4Context
    title System Context
    Person(user, "User")
    System(sys, "System")`;
      const result = applyC4FromTheme(c4Content, theme);
      expect(result).toContain('UpdateElementStyle(person,');
      expect(result).toContain('UpdateElementStyle(system,');
      expect(result).toContain(theme.coreColors.primaryColor);
    });
  });

  describe('applyStyleToContent', () => {
    it('preserves existing themeVariables when adding style options', () => {
      const contentWithTheme = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff6b6b'
    primaryTextColor: '#ffffff'
    lineColor: '#ff6b6b'
    fontSize: '16px'
  flowchart:
    curve: basis
---
graph TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(contentWithTheme, {
        fontFamily: 'Arial, Helvetica, sans-serif'
      });

      // Should preserve existing themeVariables
      expect(result).toContain("primaryColor: '#ff6b6b'");
      expect(result).toContain("primaryTextColor: '#ffffff'");
      expect(result).toContain("lineColor: '#ff6b6b'");
      expect(result).toContain("fontSize: '16px'");

      // Should add the new fontFamily
      expect(result).toContain("fontFamily: 'Arial, Helvetica, sans-serif'");
    });

    it('preserves existing themeVariables when changing fontSize', () => {
      const contentWithTheme = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff6b6b'
    fontSize: '16px'
---
graph TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(contentWithTheme, {
        fontSize: 20
      });

      // Should preserve existing primaryColor
      expect(result).toContain("primaryColor: '#ff6b6b'");

      // Should update the fontSize
      expect(result).toContain("fontSize: '20px'");

      // Should NOT contain the old fontSize value
      expect(result).not.toContain("fontSize: '16px'");
    });

    it('preserves existing themeVariables when adding primaryColor', () => {
      const contentWithTheme = `---
config:
  theme: base
  themeVariables:
    fontSize: '16px'
    fontFamily: 'Arial, sans-serif'
---
graph TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(contentWithTheme, {
        primaryColor: '#00ff00'
      });

      // Should preserve existing themeVariables
      expect(result).toContain("fontSize: '16px'");
      expect(result).toContain("fontFamily: 'Arial, sans-serif'");

      // Should add the new primaryColor
      expect(result).toContain("primaryColor: '#00ff00'");
    });

    it('adds only the specified option when no themeVariables exist', () => {
      const contentWithoutTheme = `graph TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(contentWithoutTheme, {
        fontFamily: 'Arial, Helvetica, sans-serif'
      }, false); // light mode

      // Should only include fontFamily, not all default colors
      expect(result).toContain("themeVariables:");
      expect(result).toContain("fontFamily: 'Arial, Helvetica, sans-serif'");
      // Should NOT include default theme colors
      expect(result).not.toContain("primaryColor:");
      expect(result).not.toContain("background:");
    });

    // IN-02: applyStyleToContent declares a darkMode parameter but never reads
    // it (themeDerivation.ts:781-785), so this exercises the identical
    // light-mode path under darkMode=true. Kept as a mode sweep so a future
    // wiring of the flag is already covered; the name no longer implies
    // dark-specific behavior.
    it('adds only the specified option with darkMode=true (flag currently inert)', () => {
      const contentWithoutTheme = `graph TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(contentWithoutTheme, {
        fontSize: 18
      }, true); // darkMode flag — currently inert (see IN-02 note above)

      // Should only include fontSize, not all default colors
      expect(result).toContain("themeVariables:");
      expect(result).toContain("fontSize: '18px'");
      // Should NOT include default theme colors
      expect(result).not.toContain("primaryColor:");
      expect(result).not.toContain("background:");
    });

    // THM-05 / 51-04: Theme default font selection clears an authored
    // themeVariables.fontFamily from stored content (no font key remains, so
    // the v13 theme spec drives typography again).
    it('clears an authored themeVariables.fontFamily and drops an empty themeVariables block', () => {
      const content = `---
config:
  themeVariables:
    fontFamily: 'Inter, system-ui, sans-serif'
---
flowchart TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(content, { fontFamily: undefined });

      expect(result).not.toContain('fontFamily');
      expect(result).not.toContain('themeVariables');
      expect(extractStyleOptionsFromContent(result).fontFamily).toBeUndefined();
    });

    it('decodes frontmatter config scalars carrying trailing YAML comments (51 IN-03)', () => {
      const content = `---
config:
  theme: forest # keep forest
  look: handDrawn # sketch style
  handDrawnSeed: 7 # explicit seed
---
flowchart TD
    A[Start] --> B[End]
`;

      const extracted = extractStyleOptionsFromContent(content);

      expect(extracted.theme).toBe('forest');
      expect(extracted.look).toBe('handDrawn');
      expect(extracted.handDrawnSeed).toBe(7);
    });

    it('treats an empty fontFamily string as clearing the authored font family', () => {
      const content = `---
config:
  themeVariables:
    fontFamily: 'Inter, system-ui, sans-serif'
---
flowchart TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(content, { fontFamily: '' });

      expect(result).not.toContain('fontFamily');
      expect(result).not.toContain('themeVariables');
      expect(extractStyleOptionsFromContent(result).fontFamily).toBeUndefined();
    });

    it('clears only fontFamily and keeps sibling themeVariables keys', () => {
      const content = `---
config:
  themeVariables:
    fontFamily: 'Inter, system-ui, sans-serif'
    primaryColor: '#ff6b6b'
---
flowchart TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(content, { fontFamily: undefined });

      expect(result).not.toContain('fontFamily');
      expect(result).toContain("primaryColor: '#ff6b6b'");
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.fontFamily).toBeUndefined();
      expect(extracted.primaryColor).toBe('#ff6b6b');
    });

    it('returns content unchanged when clearing a fontFamily that was never authored', () => {
      const content = `flowchart TD
    A[Start] --> B[End]
`;

      expect(applyStyleToContent(content, { fontFamily: undefined })).toBe(content);
    });

    it('WR-07: clears a root-level config.fontFamily when selecting Theme default', () => {
      const content = `---
config:
  fontFamily: 'Arial, sans-serif'
---
flowchart TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(content, { fontFamily: undefined });

      expect(result).not.toContain('fontFamily');
      expect(extractStyleOptionsFromContent(result).fontFamily).toBeUndefined();
    });

    it('WR-07: setting a font removes a root-level config.fontFamily duplicate', () => {
      const content = `---
config:
  fontFamily: 'Arial, sans-serif'
---
flowchart TD
    A[Start] --> B[End]
`;

      const result = applyStyleToContent(content, {
        fontFamily: 'Inter, system-ui, sans-serif',
      });

      expect(result).not.toContain("fontFamily: 'Arial, sans-serif'");
      expect(result).toContain("fontFamily: 'Inter, system-ui, sans-serif'");
      expect(extractStyleOptionsFromContent(result).fontFamily).toBe(
        'Inter, system-ui, sans-serif'
      );
    });
  });

  // 40-03 EDGE-04: the flowchart config block grows stepDuration and
  // markdownAutoWrap alongside the 13-value curve union. The
  // deriveThemeVariables snapshots above stay untouched — these keys ride
  // applyStyleToContent's flowchart config section only.
  describe('flowchart config growth (40-03 EDGE-04)', () => {
    const flowchartSource = `flowchart TD
    A[Start] --> B[End]
`;
    const sequenceSource = `sequenceDiagram
    A->>B: hello
`;

    it('writes flowchart.curve linear on a basis source (13-union value)', () => {
      const result = applyStyleToContent(flowchartSource, { curveStyle: 'linear' });
      expect(result).toContain('flowchart:');
      expect(result).toMatch(/curve: 'linear'/);
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.curveStyle).toBe('linear');
    });

    it('writes flowchart.curve rounded (new union member)', () => {
      const result = applyStyleToContent(flowchartSource, { curveStyle: 'rounded' });
      expect(result).toMatch(/curve: 'rounded'/);
    });

    it('stepDuration 400 writes flowchart.stepDuration and extracts back', () => {
      const result = applyStyleToContent(flowchartSource, { stepDuration: 400 });
      expect(result).toMatch(/flowchart:\n(?:.*\n)*?\s+stepDuration: 400/);
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.stepDuration).toBe(400);
    });

    it('stepDuration undefined writes NO stepDuration key (mermaid default applies)', () => {
      const result = applyStyleToContent(flowchartSource, { nodePadding: 20 });
      expect(result).not.toContain('stepDuration');
    });

    it('clearing stepDuration removes an existing stepDuration while unrelated updates preserve it', () => {
      const withStep = applyStyleToContent(flowchartSource, { stepDuration: 400 });
      expect(withStep).toMatch(/stepDuration: 400/);

      // Unrelated update without stepDuration property preserves it
      const unrelated = applyStyleToContent(withStep, { nodePadding: 20 });
      expect(unrelated).toMatch(/stepDuration: '?400'?/);

      // Explicit clear removes it
      const cleared = applyStyleToContent(withStep, { stepDuration: undefined });
      expect(cleared).not.toContain('stepDuration');
      expect(extractStyleOptionsFromContent(cleared).stepDuration).toBeUndefined();
    });

    it('markdownAutoWrap true writes at root config and extracts the boolean back', () => {
      const result = applyStyleToContent(flowchartSource, { markdownAutoWrap: true });
      expect(result).toMatch(/config:\n\s{2}markdownAutoWrap: true/);
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.markdownAutoWrap).toBe(true);
    });

    it('stepDuration accepts positive finite decimals (e.g. 0.5, 2.5) and rejects invalid values', () => {
      const decimal = applyStyleToContent(flowchartSource, { stepDuration: 0.5 });
      expect(decimal).toMatch(/stepDuration: 0\.5/);
      expect(extractStyleOptionsFromContent(decimal).stepDuration).toBe(0.5);

      const untouched = applyStyleToContent(flowchartSource, { nodePadding: 20 });
      expect(untouched).not.toContain('markdownAutoWrap');
      const invalid = applyStyleToContent(flowchartSource, {
        markdownAutoWrap: 'yes' as unknown as boolean,
        stepDuration: 0,
      });
      expect(invalid).not.toContain('markdownAutoWrap');
      expect(invalid).not.toContain('stepDuration');
      const negative = applyStyleToContent(flowchartSource, { stepDuration: -2 });
      expect(negative).not.toContain('stepDuration');
    });

    it('markdownAutoWrap false round-trips at root config and migrates legacy flowchart.markdownAutoWrap', () => {
      const result = applyStyleToContent(flowchartSource, { markdownAutoWrap: false });
      expect(result).toMatch(/config:\n\s{2}markdownAutoWrap: false/);
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.markdownAutoWrap).toBe(false);

      const legacy = `---\nconfig:\n  flowchart:\n    markdownAutoWrap: false\n---\nflowchart TD\n  A --> B`;
      expect(extractStyleOptionsFromContent(legacy).markdownAutoWrap).toBe(false);
      const migrated = applyStyleToContent(legacy, { markdownAutoWrap: true });
      expect(migrated).toMatch(/config:\n\s{2}markdownAutoWrap: true/);
      expect(migrated).not.toMatch(/flowchart:\n[\s\S]*markdownAutoWrap/);
    });

    it('a non-flowchart (sequence) source gates flowchart keys while allowing root markdownAutoWrap', () => {
      const result = applyStyleToContent(sequenceSource, {
        curveStyle: 'rounded',
        stepDuration: 400,
        markdownAutoWrap: true,
      });
      expect(result).not.toContain('flowchart:');
      expect(result).not.toContain('stepDuration');
      expect(result).toMatch(/config:\n\s{2}markdownAutoWrap: true/);
    });

    it('FIX-02 preserves top-level frontmatter siblings (title with colon, displayMode) losslessly', () => {
      const withSiblings = `---\ntitle: 'System: Overview'\ndisplayMode: compact\n---\nflowchart TD\n  A --> B`;
      const styled = applyStyleToContent(withSiblings, { curveStyle: 'linear' });
      expect(styled).toContain("title: 'System: Overview'");
      expect(styled).toContain("displayMode: 'compact'");
      expect(styled).toContain("curve: 'linear'");

      const themed = applyThemeToFrontmatter(withSiblings, DEFAULT_LIGHT_THEME, false);
      expect(themed).toContain("title: 'System: Overview'");
      expect(themed).toContain("displayMode: 'compact'");

      const removed = removeThemeColorsFromFrontmatter(themed);
      expect(removed).toContain("title: 'System: Overview'");
      expect(removed).toContain("displayMode: 'compact'");
    });

    it('FIX-04 writes and extracts all Sequence config controls (mapping actorWidth/Height to width/height)', () => {
      const result = applyStyleToContent(sequenceSource, {
        actorMargin: 80,
        diagramMarginX: 40,
        diagramMarginY: 20,
        actorWidth: 180,
        actorHeight: 70,
        mirrorActors: false,
      });
      expect(result).toMatch(/sequence:\n/);
      expect(result).toContain('actorMargin: 80');
      expect(result).toContain('diagramMarginX: 40');
      expect(result).toContain('diagramMarginY: 20');
      expect(result).toContain('width: 180');
      expect(result).toContain('height: 70');
      expect(result).toContain('mirrorActors: false');

      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.actorMargin).toBe(80);
      expect(extracted.diagramMarginX).toBe(40);
      expect(extracted.diagramMarginY).toBe(20);
      expect(extracted.actorWidth).toBe(180);
      expect(extracted.actorHeight).toBe(70);
      expect(extracted.mirrorActors).toBe(false);
    });

    it('FIX-04 writes and extracts all Gantt config controls (including colon axisFormat and top-level displayMode)', () => {
      const ganttSource = `gantt\n  title Plan\n  section A\n  Task 1 :a1, 2026-01-01, 3d`;
      const result = applyStyleToContent(ganttSource, {
        barHeight: 30,
        barGap: 8,
        topPadding: 60,
        leftPadding: 100,
        axisFormat: '%H:%M',
        displayMode: 'compact',
      });
      expect(result).toContain("displayMode: 'compact'");
      expect(result).toMatch(/gantt:\n/);
      expect(result).toContain('barHeight: 30');
      expect(result).toContain('barGap: 8');
      expect(result).toContain('topPadding: 60');
      expect(result).toContain('leftPadding: 100');
      expect(result).toContain("axisFormat: '%H:%M'");

      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.barHeight).toBe(30);
      expect(extracted.barGap).toBe(8);
      expect(extracted.topPadding).toBe(60);
      expect(extracted.leftPadding).toBe(100);
      expect(extracted.axisFormat).toBe('%H:%M');
      expect(extracted.displayMode).toBe('compact');

      const uncompacted = applyStyleToContent(result, { displayMode: undefined });
      expect(uncompacted).not.toContain('displayMode');
      expect(extractStyleOptionsFromContent(uncompacted).displayMode).toBeUndefined();
    });
  });

  describe('stripThemeDirective', () => {
    it('strips YAML frontmatter', () => {
      const content = `---
config:
  theme: base
---
flowchart TD
  A --> B`;
      const result = stripThemeDirective(content);
      expect(result).not.toMatch(/^---/);
      expect(result).toContain('flowchart TD');
    });

    it('strips %%{init}%% blocks', () => {
      const content = `%%{init: {'theme': 'base'}}%%
flowchart TD
  A --> B`;
      const result = stripThemeDirective(content);
      expect(result).not.toContain('%%{init');
      expect(result).toContain('flowchart TD');
    });

    it('strips %% @theme comments', () => {
      const content = `%% @theme ocean
flowchart TD
  A --> B`;
      const result = stripThemeDirective(content);
      expect(result).not.toContain('%% @theme');
      expect(result).toContain('flowchart TD');
    });

    it('preserves custom classDef lines', () => {
      const content = `flowchart TD
  A[Start] --> B[End]
  classDef myCustom fill:#f9f,stroke:#333,stroke-width:2px
  classDef anotherStyle fill:#bbf,stroke:#666
  class A myCustom`;
      const result = stripThemeDirective(content);
      expect(result).toContain('classDef myCustom');
      expect(result).toContain('classDef anotherStyle');
    });

    it('preserves custom class assignment lines', () => {
      const content = `flowchart TD
  A[Start] --> B[End]
  classDef myCustom fill:#f9f
  class A myCustom
  class B myCustom`;
      const result = stripThemeDirective(content);
      expect(result).toContain('class A myCustom');
      expect(result).toContain('class B myCustom');
    });

    it('preserves preset class definitions', () => {
      const content = `flowchart TD
  A[Start] --> B[End]
  classDef presetPrimary fill:#ff6b6b
  class A presetPrimary`;
      const result = stripThemeDirective(content);
      expect(result).toContain('classDef presetPrimary');
      expect(result).toContain('class A presetPrimary');
    });

    it('strips C4 UpdateElementStyle and UpdateRelStyle directives', () => {
      const content = `C4Context
    title System Context
    Person(user, "User")
    UpdateElementStyle(person, $bgColor="#fff", $fontColor="#000")
    UpdateRelStyle(line, $lineColor="#666")
    System(sys, "System")`;
      const result = stripThemeDirective(content);
      expect(result).not.toContain('UpdateElementStyle');
      expect(result).not.toContain('UpdateRelStyle');
      expect(result).toContain('Person(user, "User")');
      expect(result).toContain('System(sys, "System")');
    });
  });

  // IN-01: renamed so the two applyThemeToFrontmatter suites (basic wrapping
  // above, merge semantics here) are distinguishable in test output.
  describe('applyThemeToFrontmatter — merge semantics', () => {
    it('merges new colors into existing themeVariables (preserves custom keys)', () => {
      const theme = {
        id: 'test',
        name: 'Test',
        description: 'Test theme',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#00ff00',
          background: '#111111',
          lineColor: '#00ff00',
        },
      };
      const content = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff6b6b'
    fontSize: '16px'
    fontFamily: 'Arial, sans-serif'
---
flowchart TD
  A[Start] --> B[End]`;

      const result = applyThemeToFrontmatter(content, theme, false);

      // New theme colors should override
      expect(result).toContain("primaryColor: '#00ff00'");

      // Custom keys should be preserved
      expect(result).toContain("fontSize: '16px'");
      expect(result).toContain("fontFamily: 'Arial, sans-serif'");
    });

    it('overwrites color keys from theme even when they already exist', () => {
      const theme = {
        id: 'ocean',
        name: 'Ocean',
        description: 'Ocean theme',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#4ECDC4',
          background: '#1A535C',
          lineColor: '#F7FFF7',
        },
      };
      const content = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff0000'
    background: '#ffffff'
---
flowchart TD
  A --> B`;

      const result = applyThemeToFrontmatter(content, theme, false);

      expect(result).toContain("primaryColor: '#4ECDC4'");
      expect(result).toContain("background: '#1A535C'");
    });

    it('preserves layout config (non-theme, non-themeVariables keys)', () => {
      const theme = {
        id: 'test',
        name: 'Test',
        description: 'Test',
        isBuiltin: true,
        coreColors: {
          primaryColor: '#ECECFF',
          background: '#ffffff',
        },
      };
      const content = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff6b6b'
  flowchart:
    curve: basis
    padding: 20
---
flowchart TD
  A --> B`;

      const result = applyThemeToFrontmatter(content, theme, false);

      expect(result).toContain('curve:');
      expect(result).toContain('basis');
      expect(result).toContain('padding:');
      expect(result).toContain('20');
    });
  });

  describe('removeThemeColorsFromFrontmatter', () => {
    // CR-02 regression: the function is declared to return string, but the
    // return statement was dropped — the built frontmatter was discarded and
    // the function returned undefined. The caller (DiagramColorsPanel
    // handleResetToDefault) assigns the result to the diagram content and
    // feeds it straight into onContentChange, so a dropped return destroys
    // the editor content on "Reset to default".
    it('returns a string that preserves the diagram body for frontmatter input (CR-02)', () => {
      const content = `---
config:
  theme: base
  themeVariables:
    primaryColor: '#ff6b6b'
    fontSize: '16px'
  flowchart:
    curve: basis
---
flowchart TD
  A[Start] --> B[End]`;

      const result: unknown = removeThemeColorsFromFrontmatter(content);

      // Contract with the caller: the result replaces the diagram content.
      expect(typeof result).toBe('string');
      const text = result as string;
      // Diagram body survives the reset verbatim
      expect(text).toContain('flowchart TD');
      expect(text).toContain('A[Start] --> B[End]');
      // Theme-derived colors are stripped (primaryColor is in the flowchart
      // derived set) — the reset's whole purpose
      expect(text).not.toContain('#ff6b6b');
      // Typography (typographyKeys) and layout config are preserved
      expect(text).toContain("fontSize: '16px'");
      expect(text).toContain('curve:');
      expect(text).toContain('basis');
    });

    it('returns the cleaned body unchanged for content without frontmatter', () => {
      const content = 'flowchart TD\n  A --> B';
      expect(removeThemeColorsFromFrontmatter(content)).toBe('flowchart TD\n  A --> B');
    });
  });

  describe('default themes', () => {
    it('DEFAULT_LIGHT_THEME is a valid MermaidTheme', () => {
      expect(DEFAULT_LIGHT_THEME).toBeDefined();
      expect(DEFAULT_LIGHT_THEME.id).toBeDefined();
      expect(DEFAULT_LIGHT_THEME.name).toBeDefined();
      expect(DEFAULT_LIGHT_THEME.coreColors).toBeDefined();
      expect(DEFAULT_LIGHT_THEME.coreColors.primaryColor).toBeDefined();
      expect(DEFAULT_LIGHT_THEME.coreColors.background).toBeDefined();
    });

    it('DEFAULT_DARK_THEME is a valid MermaidTheme', () => {
      expect(DEFAULT_DARK_THEME).toBeDefined();
      expect(DEFAULT_DARK_THEME.id).toBeDefined();
      expect(DEFAULT_DARK_THEME.name).toBeDefined();
      expect(DEFAULT_DARK_THEME.coreColors).toBeDefined();
      expect(DEFAULT_DARK_THEME.coreColors.primaryColor).toBeDefined();
      expect(DEFAULT_DARK_THEME.coreColors.background).toBeDefined();
    });

    it('deriveThemeVariables with DEFAULT_LIGHT_THEME produces all variables', () => {
      const result = deriveThemeVariables(DEFAULT_LIGHT_THEME.coreColors, false);
      expect(Object.keys(result).length).toBeGreaterThanOrEqual(150);
    });

    it('deriveThemeVariables with DEFAULT_DARK_THEME produces all variables', () => {
      const result = deriveThemeVariables(DEFAULT_DARK_THEME.coreColors, true);
      expect(Object.keys(result).length).toBeGreaterThanOrEqual(150);
    });
  });
});

// ---------------------------------------------------------------------------
// Exact-hex palette lock (v12 source values → v11 hex, D5/D7) — THM-02.
//
// (a) The two deviations locked below are DELIBERATE v11-behavior preservation,
//     NOT bugs: signalColor ← lineColor (themeDerivation.ts:232) and
//     edgeLabelBackground ← background (themeDerivation.ts:225-226). Mermaid's
//     own Theme.updateColors() derives signalColor ← textColor and
//     edgeLabelBackground ← (darkMode ? darken(secondaryColor, 30) : secondaryColor)
//     (v12 chunk-KMA2NSDO.mjs:935/927 — byte-identical to v11.17.2 per tarball
//     diff, 23-RESEARCH.md). The engine file's "mirrors Theme.updateColors()
//     exactly" header has NEVER been literally true and must NOT be
//     "corrected": these deviations are the historical source of the v11 look
//     (23-RESEARCH.md Pitfall 1; D6/D7). If these tests fail because someone
//     "aligned", "synced" or "fixed" the engine toward mermaid's formulas,
//     that edit is the Pitfall-1 prohibition firing — revert it.
// (b) The v11 → v12 theme-system deltas are research-verified output-neutral
//     (23-RESEARCH.md, v11.17.2 vs 12.0.0 tarball diff):
//       - `flowContainerStroke` is a NEW v12 theme-base variable the app never
//         sets — no assertion here (asserting the engine's absence would
//         false-fail a benign future emission; same discipline as Phase 21's
//         rect.background not-emitted record).
//       - `Theme.calculate()`'s new useGradient tail (a nodeBorder override
//         without explicit useGradient flips it to false) is neo-look-gated
//         and invisible under the app's classic-look pin in doInit().
// Equality criterion: EXACT hex after toHex() normalization (D5 — epsilon 0).
// No ΔE, no value tolerance, no approximate match (D3).
// ---------------------------------------------------------------------------

// The ONE fixed lock fixture: all 9 semantic slots set to stable, visually
// distinct hex values, with primaryColor/background taken verbatim from the
// v12 theme-base constructor (chunk-KMA2NSDO.mjs:891-903, quoted in
// 23-RESEARCH.md) so the lock is literally "fed by v12 source values" (D7).
const V12_SOURCE_LOCK_FIXTURE: ThemeCoreColors = {
  primaryColor: '#fff4dd',       // v12 theme-base constructor value
  secondaryColor: '#e0f2fe',
  background: '#f4f4f4',         // v12 theme-base constructor value
  lineColor: '#1d4ed8',
  primaryTextColor: '#333333',
  successColor: '#16a34a',
  warningColor: '#f59e0b',
  errorColor: '#dc2626',
  infoColor: '#2563eb',
};

// Observation provenance (Phase 21/22 golden-capture discipline — never invent
// expected values): OBSERVED_LIGHT / OBSERVED_DARK are the derivation engine's
// ACTUAL complete output for V12_SOURCE_LOCK_FIXTURE, observed 2026-09-13 on
// mermaid 12.0.0 (updateColors formula-identical to v11.17.2 per tarball diff —
// 23-RESEARCH.md) via a temporary probe test that has since been deleted
// (Phase 22 probe-observe-delete pattern). Every subsequent derivation must
// equal these maps exactly (toEqual: same keys, same values, no extras). If the
// fixture changes, re-run the probe; never hand-adjust these constants.
const OBSERVED_LIGHT: Record<string, string> = {
  'activationBkgColor': '#e0f2fe',
  'activationBorderColor': '#afddfc',
  'activeTaskBkgColor': '#ffffff',
  'activeTaskBorderColor': '#fff4dd',
  'actorBkg': '#fff4dd',
  'actorBorder': '#eedebb',
  'actorLineColor': '#eedebb',
  'actorTextColor': '#333333',
  'altBackground': '#f7f9ff',
  'altSectionBkgColor': 'white',
  'archEdgeArrowColor': '#777',
  'archEdgeColor': '#777',
  'archEdgeWidth': '3',
  'archGroupBorderColor': '#000',
  'archGroupBorderWidth': '2px',
  'arrowheadColor': '#0b0b0b',
  'attributeBackgroundColorEven': '#c6ffaa',
  'attributeBackgroundColorOdd': '#fff4dd',
  'background': '#f4f4f4',
  'border2': '#d0d9f3',
  'branchLabelColor': '#333333',
  'cScale0': '#ffcb5e',
  'cScale1': '#65befa',
  'cScale10': '#ff5e92',
  'cScale11': '#ff7a5e',
  'cScale2': '#7899ff',
  'cScale3': '#e3ff5e',
  'cScale4': '#92ff5e',
  'cScale5': '#5eff7a',
  'cScale6': '#5effcb',
  'cScale7': '#5ee3ff',
  'cScale8': '#bfbfbf',
  'cScale9': '#ff5ee3',
  'cScaleInv0': '#0034a1',
  'cScaleInv1': '#9a4105',
  'cScaleInv10': '#00a16d',
  'cScaleInv11': '#0085a1',
  'cScaleInv2': '#876600',
  'cScaleInv3': '#1c00a1',
  'cScaleInv4': '#6d00a1',
  'cScaleInv5': '#a10085',
  'cScaleInv6': '#a10034',
  'cScaleInv7': '#a11c00',
  'cScaleInv8': '#404040',
  'cScaleInv9': '#00a11c',
  'cScaleLabel0': '#333333',
  'cScaleLabel1': '#333333',
  'cScaleLabel10': '#333333',
  'cScaleLabel11': '#333333',
  'cScaleLabel2': '#333333',
  'cScaleLabel3': '#333333',
  'cScaleLabel4': '#333333',
  'cScaleLabel5': '#333333',
  'cScaleLabel6': '#333333',
  'cScaleLabel7': '#333333',
  'cScaleLabel8': '#333333',
  'cScaleLabel9': '#333333',
  'cScalePeer0': '#ffbb2b',
  'cScalePeer1': '#34a9f8',
  'cScalePeer10': '#ff2b70',
  'cScalePeer11': '#ff502b',
  'cScalePeer2': '#4573ff',
  'cScalePeer3': '#daff2b',
  'cScalePeer4': '#70ff2b',
  'cScalePeer5': '#2bff50',
  'cScalePeer6': '#2bffbb',
  'cScalePeer7': '#2bdaff',
  'cScalePeer8': '#a6a6a6',
  'cScalePeer9': '#ff2bda',
  'classText': '#333333',
  'clusterBkg': '#f7f9ff',
  'clusterBorder': '#d0d9f3',
  'commitLabelBackground': '#e0f2fe',
  'commitLabelColor': '#1f0d01',
  'commitLabelFontSize': '10px',
  'compositeBackground': '#f4f4f4',
  'compositeBorder': '#eedebb',
  'compositeTitleBackground': '#fff4dd',
  'critBkgColor': 'red',
  'critBorderColor': '#ff8888',
  'defaultLinkColor': '#1d4ed8',
  'doneTaskBkgColor': 'lightgrey',
  'doneTaskBorderColor': 'grey',
  'edgeLabelBackground': '#f4f4f4',
  'errorBkgColor': '#f7f9ff',
  'errorColor': '#dc2626',
  'errorTextColor': '#080600',
  'excludeBkgColor': '#eeeeee',
  'fillType0': '#fff4dd',
  'fillType1': '#e0f2fe',
  'fillType2': '#e6ffdd',
  'fillType3': '#eee0fe',
  'fillType4': '#ffddea',
  'fillType5': '#e0feea',
  'fillType6': '#ddfff9',
  'fillType7': '#fee0ee',
  'git0': '#ffcb5e',
  'git1': '#65befa',
  'git2': '#7899ff',
  'git3': '#ff7a5e',
  'git4': '#ff5e92',
  'git5': '#ff5ee3',
  'git6': '#92ff5e',
  'git7': '#5effcb',
  'gitBranchLabel0': '#333333',
  'gitBranchLabel1': '#333333',
  'gitBranchLabel2': '#333333',
  'gitBranchLabel3': '#333333',
  'gitBranchLabel4': '#333333',
  'gitBranchLabel5': '#333333',
  'gitBranchLabel6': '#333333',
  'gitBranchLabel7': '#333333',
  'gitInv0': '#0034a1',
  'gitInv1': '#9a4105',
  'gitInv2': '#876600',
  'gitInv3': '#0085a1',
  'gitInv4': '#00a16d',
  'gitInv5': '#00a11c',
  'gitInv6': '#6d00a1',
  'gitInv7': '#a10034',
  'gridColor': 'lightgrey',
  'infoColor': '#2563eb',
  'innerEndBackground': '#eedebb',
  'labelBackgroundColor': '#fff4dd',
  'labelBoxBkgColor': '#fff4dd',
  'labelBoxBorderColor': '#eedebb',
  'labelTextColor': '#333333',
  'lineColor': '#1d4ed8',
  'loopTextColor': '#333333',
  'mainBkg': '#fff4dd',
  'nodeBkg': '#fff4dd',
  'nodeBorder': '#eedebb',
  'nodeTextColor': '#333333',
  'noteBkgColor': '#fff5ad',
  'noteBorderColor': '#e4db95',
  'noteTextColor': '#333',
  'personBkg': '#fff4dd',
  'personBorder': '#eedebb',
  'pie1': '#fff4dd',
  'pie10': '#a3ff77',
  'pie11': '#ff77a3',
  'pie12': '#aaffe4',
  'pie2': '#e0f2fe',
  'pie3': '#f7f9ff',
  'pie4': '#ffe4aa',
  'pie5': '#afddfc',
  'pie6': '#c4d3ff',
  'pie7': '#c6ffaa',
  'pie8': '#ffaac6',
  'pie9': '#ddfff4',
  'pieLegendTextColor': '#333333',
  'pieLegendTextSize': '17px',
  'pieOpacity': '0.7',
  'pieOuterStrokeColor': 'black',
  'pieOuterStrokeWidth': '2px',
  'pieSectionTextColor': '#333333',
  'pieSectionTextSize': '17px',
  'pieStrokeColor': 'black',
  'pieStrokeWidth': '2px',
  'pieTitleTextColor': '#333333',
  'pieTitleTextSize': '25px',
  'primaryBorderColor': '#eedebb',
  'primaryColor': '#fff4dd',
  'primaryTextColor': '#333333',
  'quadrant1Fill': '#fff4dd',
  'quadrant1TextFill': '#333333',
  'quadrant2Fill': '#fff9e2',
  'quadrant2TextFill': '#2e2e2e',
  'quadrant3Fill': '#fffee7',
  'quadrant3TextFill': '#292929',
  'quadrant4Fill': '#ffffec',
  'quadrant4TextFill': '#242424',
  'quadrantExternalBorderStrokeFill': '#eedebb',
  'quadrantInternalBorderStrokeFill': '#eedebb',
  'quadrantPointFill': '#000000',
  'quadrantPointTextFill': '#333333',
  'quadrantTitleFill': '#333333',
  'quadrantXAxisTextFill': '#333333',
  'quadrantYAxisTextFill': '#333333',
  'radar': '{"axisColor":"#1d4ed8","axisStrokeWidth":2,"axisLabelFontSize":12,"curveOpacity":0.5,"curveStrokeWidth":2,"graticuleColor":"#DEDEDE","graticuleStrokeWidth":1,"graticuleOpacity":0.3,"legendBoxSize":12,"legendFontSize":12}',
  'relationColor': '#1d4ed8',
  'relationLabelBackground': '#e0f2fe',
  'relationLabelColor': '#333333',
  'requirementBackground': '#fff4dd',
  'requirementBorderColor': '#eedebb',
  'requirementBorderSize': '1',
  'requirementTextColor': '#333333',
  'rowEven': '#fffcf7',
  'rowOdd': '#ffffff',
  'scaleLabelColor': '#333333',
  'secondaryBorderColor': '#bfdaec',
  'secondaryColor': '#e0f2fe',
  'secondaryTextColor': '#1f0d01',
  'sectionBkgColor': '#e0f2fe',
  'sectionBkgColor2': '#fff4dd',
  'sequenceNumberColor': '#e2b127',
  'signalColor': '#1d4ed8',
  'signalTextColor': '#333333',
  'specialStateColor': '#1d4ed8',
  'stateBkg': '#fff4dd',
  'stateLabelColor': '#333333',
  'successColor': '#16a34a',
  'surface0': '#c8d8fb',
  'surface1': '#bacef9',
  'surface2': '#acc4f8',
  'surface3': '#9ebbf7',
  'surface4': '#8fb1f6',
  'surfacePeer0': '#bacef9',
  'surfacePeer1': '#acc4f8',
  'surfacePeer2': '#9ebbf7',
  'surfacePeer3': '#8fb1f6',
  'surfacePeer4': '#81a7f5',
  'tagLabelBackground': '#fff4dd',
  'tagLabelBorder': '#eedebb',
  'tagLabelColor': '#333333',
  'tagLabelFontSize': '10px',
  'taskBkgColor': '#fff4dd',
  'taskBorderColor': '#eedebb',
  'taskTextClickableColor': '#003163',
  'taskTextColor': '#333333',
  'taskTextDarkColor': '#333333',
  'taskTextLightColor': '#333333',
  'taskTextOutsideColor': '#333333',
  'tertiaryBorderColor': '#d0d9f3',
  'tertiaryColor': '#f7f9ff',
  'tertiaryTextColor': '#080600',
  'textColor': '#333333',
  'titleColor': '#080600',
  'todayLineColor': 'red',
  'transitionColor': '#1d4ed8',
  'transitionLabelColor': '#333333',
  'venn1': '#ffc344',
  'venn2': '#4cb4f9',
  'venn3': '#5e86ff',
  'venn4': '#81ff44',
  'venn5': '#ff4481',
  'venn6': '#914cf9',
  'venn7': '#44ffc3',
  'venn8': '#f94cb4',
  'vennSetTextColor': '#333333',
  'vennTitleTextColor': '#080600',
  'vertLineColor': 'navy',
  'warningColor': '#f59e0b',
  'xyChart': '{"backgroundColor":"#f4f4f4","titleColor":"#333333","xAxisTitleColor":"#333333","xAxisLabelColor":"#333333","xAxisTickColor":"#333333","xAxisLineColor":"#333333","yAxisTitleColor":"#333333","yAxisLabelColor":"#333333","yAxisTickColor":"#333333","yAxisLineColor":"#333333","plotColorPalette":"#FFF4DD,#FFD8B1,#FFA07A,#ECEFF1,#D6DBDF,#C3E0A8,#FFB6A4,#FFD74D,#738FA7,#FFFFF0"}',
};

const OBSERVED_DARK: Record<string, string> = {
  'activationBkgColor': '#e0f2fe',
  'activationBorderColor': '#afddfc',
  'activeTaskBkgColor': '#ffffff',
  'activeTaskBorderColor': '#fff4dd',
  'actorBkg': '#fff4dd',
  'actorBorder': '#ffffff',
  'actorLineColor': '#ffffff',
  'actorTextColor': '#333333',
  'altBackground': '#f7f9ff',
  'altSectionBkgColor': 'white',
  'archEdgeArrowColor': '#777',
  'archEdgeColor': '#777',
  'archEdgeWidth': '3',
  'archGroupBorderColor': '#000',
  'archGroupBorderWidth': '2px',
  'arrowheadColor': '#0b0b0b',
  'attributeBackgroundColorEven': '#c6ffaa',
  'attributeBackgroundColorOdd': '#fff4dd',
  'background': '#f4f4f4',
  'border2': '#ffffff',
  'branchLabelColor': 'black',
  'cScale0': '#5e3f00',
  'cScale1': '#03395d',
  'cScale10': '#5e001e',
  'cScale11': '#5e1100',
  'cScale2': '#001e78',
  'cScale3': '#4d5e00',
  'cScale4': '#1e5e00',
  'cScale5': '#005e11',
  'cScale6': '#005e3f',
  'cScale7': '#004d5e',
  'cScale8': '#404040',
  'cScale9': '#5e004d',
  'cScaleInv0': '#a1c0ff',
  'cScaleInv1': '#fcc6a2',
  'cScaleInv10': '#a1ffe1',
  'cScaleInv11': '#a1eeff',
  'cScaleInv2': '#ffe187',
  'cScaleInv3': '#b2a1ff',
  'cScaleInv4': '#e1a1ff',
  'cScaleInv5': '#ffa1ee',
  'cScaleInv6': '#ffa1c0',
  'cScaleInv7': '#ffb2a1',
  'cScaleInv8': '#bfbfbf',
  'cScaleInv9': '#a1ffb2',
  'cScaleLabel0': '#333333',
  'cScaleLabel1': '#333333',
  'cScaleLabel10': '#333333',
  'cScaleLabel11': '#333333',
  'cScaleLabel2': '#333333',
  'cScaleLabel3': '#333333',
  'cScaleLabel4': '#333333',
  'cScaleLabel5': '#333333',
  'cScaleLabel6': '#333333',
  'cScaleLabel7': '#333333',
  'cScaleLabel8': '#333333',
  'cScaleLabel9': '#333333',
  'cScalePeer0': '#916100',
  'cScalePeer1': '#05578e',
  'cScalePeer10': '#91002e',
  'cScalePeer11': '#911a00',
  'cScalePeer2': '#002bab',
  'cScalePeer3': '#779100',
  'cScalePeer4': '#2e9100',
  'cScalePeer5': '#00911a',
  'cScalePeer6': '#009161',
  'cScalePeer7': '#007791',
  'cScalePeer8': '#5a5a5a',
  'cScalePeer9': '#910077',
  'classText': '#333333',
  'clusterBkg': '#f7f9ff',
  'clusterBorder': '#ffffff',
  'commitLabelBackground': '#e0f2fe',
  'commitLabelColor': '#1f0d01',
  'commitLabelFontSize': '10px',
  'compositeBackground': '#f4f4f4',
  'compositeBorder': '#ffffff',
  'compositeTitleBackground': '#fff4dd',
  'critBkgColor': 'red',
  'critBorderColor': '#ff8888',
  'defaultLinkColor': '#1d4ed8',
  'doneTaskBkgColor': 'lightgrey',
  'doneTaskBorderColor': 'grey',
  'edgeLabelBackground': '#f4f4f4',
  'errorBkgColor': '#f7f9ff',
  'errorColor': '#dc2626',
  'errorTextColor': '#080600',
  'excludeBkgColor': '#eeeeee',
  'fillType0': '#fff4dd',
  'fillType1': '#e0f2fe',
  'fillType2': '#e6ffdd',
  'fillType3': '#eee0fe',
  'fillType4': '#ffddea',
  'fillType5': '#e0feea',
  'fillType6': '#ddfff9',
  'fillType7': '#fee0ee',
  'git0': '#ffffff',
  'git1': '#ffffff',
  'git2': '#ffffff',
  'git3': '#ffffff',
  'git4': '#ffffff',
  'git5': '#ffffff',
  'git6': '#ffffff',
  'git7': '#ffffff',
  'gitBranchLabel0': 'black',
  'gitBranchLabel1': 'black',
  'gitBranchLabel2': 'black',
  'gitBranchLabel3': 'black',
  'gitBranchLabel4': 'black',
  'gitBranchLabel5': 'black',
  'gitBranchLabel6': 'black',
  'gitBranchLabel7': 'black',
  'gitInv0': '#000000',
  'gitInv1': '#000000',
  'gitInv2': '#000000',
  'gitInv3': '#000000',
  'gitInv4': '#000000',
  'gitInv5': '#000000',
  'gitInv6': '#000000',
  'gitInv7': '#000000',
  'gridColor': 'lightgrey',
  'infoColor': '#2563eb',
  'innerEndBackground': '#ffffff',
  'labelBackgroundColor': '#fff4dd',
  'labelBoxBkgColor': '#fff4dd',
  'labelBoxBorderColor': '#ffffff',
  'labelTextColor': '#333333',
  'lineColor': '#1d4ed8',
  'loopTextColor': '#333333',
  'mainBkg': '#fff4dd',
  'nodeBkg': '#fff4dd',
  'nodeBorder': '#ffffff',
  'nodeTextColor': '#333333',
  'noteBkgColor': '#fff5ad',
  'noteBorderColor': '#f9f7e6',
  'noteTextColor': '#333',
  'personBkg': '#fff4dd',
  'personBorder': '#ffffff',
  'pie1': '#fff4dd',
  'pie10': '#a3ff77',
  'pie11': '#ff77a3',
  'pie12': '#aaffe4',
  'pie2': '#e0f2fe',
  'pie3': '#f7f9ff',
  'pie4': '#ffe4aa',
  'pie5': '#afddfc',
  'pie6': '#c4d3ff',
  'pie7': '#c6ffaa',
  'pie8': '#ffaac6',
  'pie9': '#ddfff4',
  'pieLegendTextColor': '#333333',
  'pieLegendTextSize': '17px',
  'pieOpacity': '0.7',
  'pieOuterStrokeColor': 'black',
  'pieOuterStrokeWidth': '2px',
  'pieSectionTextColor': '#333333',
  'pieSectionTextSize': '17px',
  'pieStrokeColor': 'black',
  'pieStrokeWidth': '2px',
  'pieTitleTextColor': '#333333',
  'pieTitleTextSize': '25px',
  'primaryBorderColor': '#ffffff',
  'primaryColor': '#fff4dd',
  'primaryTextColor': '#333333',
  'quadrant1Fill': '#fff4dd',
  'quadrant1TextFill': '#333333',
  'quadrant2Fill': '#fff9e2',
  'quadrant2TextFill': '#2e2e2e',
  'quadrant3Fill': '#fffee7',
  'quadrant3TextFill': '#292929',
  'quadrant4Fill': '#ffffec',
  'quadrant4TextFill': '#242424',
  'quadrantExternalBorderStrokeFill': '#ffffff',
  'quadrantInternalBorderStrokeFill': '#ffffff',
  'quadrantPointFill': '#000000',
  'quadrantPointTextFill': '#333333',
  'quadrantTitleFill': '#333333',
  'quadrantXAxisTextFill': '#333333',
  'quadrantYAxisTextFill': '#333333',
  'radar': '{"axisColor":"#1d4ed8","axisStrokeWidth":2,"axisLabelFontSize":12,"curveOpacity":0.5,"curveStrokeWidth":2,"graticuleColor":"#DEDEDE","graticuleStrokeWidth":1,"graticuleOpacity":0.3,"legendBoxSize":12,"legendFontSize":12}',
  'relationColor': '#1d4ed8',
  'relationLabelBackground': '#4cb4f9',
  'relationLabelColor': '#333333',
  'requirementBackground': '#fff4dd',
  'requirementBorderColor': '#ffffff',
  'requirementBorderSize': '1',
  'requirementTextColor': '#333333',
  'rowEven': '#ffe4aa',
  'rowOdd': '#ffecc4',
  'scaleLabelColor': '#333333',
  'secondaryBorderColor': '#ffffff',
  'secondaryColor': '#e0f2fe',
  'secondaryTextColor': '#1f0d01',
  'sectionBkgColor': '#e0f2fe',
  'sectionBkgColor2': '#fff4dd',
  'sequenceNumberColor': '#e2b127',
  'signalColor': '#1d4ed8',
  'signalTextColor': '#333333',
  'specialStateColor': '#1d4ed8',
  'stateBkg': '#fff4dd',
  'stateLabelColor': '#333333',
  'successColor': '#16a34a',
  'surface0': '#81a7f5',
  'surface1': '#497ff0',
  'surface2': '#1358e9',
  'surface3': '#0e43b0',
  'surface4': '#0a2d78',
  'surfacePeer0': '#497ff0',
  'surfacePeer1': '#1358e9',
  'surfacePeer2': '#0e43b0',
  'surfacePeer3': '#0a2d78',
  'surfacePeer4': '#05183f',
  'tagLabelBackground': '#fff4dd',
  'tagLabelBorder': '#ffffff',
  'tagLabelColor': '#333333',
  'tagLabelFontSize': '10px',
  'taskBkgColor': '#fff4dd',
  'taskBorderColor': '#ffffff',
  'taskTextClickableColor': '#003163',
  'taskTextColor': '#333333',
  'taskTextDarkColor': '#333333',
  'taskTextLightColor': '#333333',
  'taskTextOutsideColor': '#333333',
  'tertiaryBorderColor': '#ffffff',
  'tertiaryColor': '#f7f9ff',
  'tertiaryTextColor': '#080600',
  'textColor': '#333333',
  'titleColor': '#080600',
  'todayLineColor': 'red',
  'transitionColor': '#1d4ed8',
  'transitionLabelColor': '#333333',
  'venn1': '#ffc344',
  'venn2': '#4cb4f9',
  'venn3': '#5e86ff',
  'venn4': '#81ff44',
  'venn5': '#ff4481',
  'venn6': '#914cf9',
  'venn7': '#44ffc3',
  'venn8': '#f94cb4',
  'vennSetTextColor': '#333333',
  'vennTitleTextColor': '#080600',
  'vertLineColor': 'navy',
  'warningColor': '#f59e0b',
  'xyChart': '{"backgroundColor":"#f4f4f4","titleColor":"#333333","xAxisTitleColor":"#333333","xAxisLabelColor":"#333333","xAxisTickColor":"#333333","xAxisLineColor":"#333333","yAxisTitleColor":"#333333","yAxisLabelColor":"#333333","yAxisTickColor":"#333333","yAxisLineColor":"#333333","plotColorPalette":"#FFF4DD,#FFD8B1,#FFA07A,#ECEFF1,#D6DBDF,#C3E0A8,#FFB6A4,#FFD74D,#738FA7,#FFFFF0"}',
};

describe('exact-hex palette lock (v12 source values → v11 hex, D5/D7)', () => {
  it('pass-through lock: primaryColor and background are emitted unchanged (light + dark)', () => {
    for (const darkMode of [false, true]) {
      const result = deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, darkMode);
      expect(result.primaryColor).toBe(toHex(V12_SOURCE_LOCK_FIXTURE.primaryColor));
      expect(result.background).toBe(toHex(V12_SOURCE_LOCK_FIXTURE.background));
    }
  });

  it('deviation lock: signalColor ← lineColor and edgeLabelBackground ← background — deliberate v11-look deviations, NOT mermaid updateColors targets (D6/D7)', () => {
    // Mermaid's Theme.updateColors() would derive signalColor ← textColor and
    // edgeLabelBackground ← (darkMode ? darken(secondaryColor, 30) : secondaryColor)
    // (v12 chunk-KMA2NSDO.mjs:935/927 — byte-identical to v11.17.2). The app
    // engine derives them from lineColor / background instead — that IS the
    // v11 look this milestone must preserve (Pitfall 1; D6/D7). If this test
    // fails after a "fix" toward mermaid's formulas, revert the engine edit.
    for (const darkMode of [false, true]) {
      const result = deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, darkMode);
      expect(result.signalColor).toBe(toHex(V12_SOURCE_LOCK_FIXTURE.lineColor as string));
      expect(result.edgeLabelBackground).toBe(toHex(V12_SOURCE_LOCK_FIXTURE.background));
    }
  });

  it('light-mode derivation equals the recorded observed map exactly (D5: epsilon 0)', () => {
    expect(deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, false)).toEqual(OBSERVED_LIGHT);
  });

  it('dark-mode derivation equals the recorded observed map exactly (D5: epsilon 0)', () => {
    expect(deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, true)).toEqual(OBSERVED_DARK);
  });

  it('v12 theme-base constructor anchors reproduce through the engine (D7)', () => {
    // Fed by v12 theme-base source values (chunk-KMA2NSDO.mjs:891-903):
    //   background #f4f4f4, primaryColor #fff4dd (fixture above),
    //   noteBkgColor #fff5ad, noteTextColor #333, THEME_COLOR_LIMIT 12.
    const light = deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, false);
    const dark = deriveThemeVariables(V12_SOURCE_LOCK_FIXTURE, true);
    expect(light.noteBkgColor).toBe('#fff5ad');
    expect(light.noteTextColor).toBe('#333');
    expect(dark.noteBkgColor).toBe('#fff5ad');
    expect(dark.noteTextColor).toBe('#333');
    // THEME_COLOR_LIMIT = 12 → cScale0..cScale11 emitted, cScale12 absent.
    for (let i = 0; i <= 11; i++) {
      expect(light[`cScale${i}`]).toBeDefined();
      expect(dark[`cScale${i}`]).toBeDefined();
    }
    expect(light.cScale12).toBeUndefined();
    expect(dark.cScale12).toBeUndefined();
  });
});

describe('usecase routing (24-01 DIA-02 — DIAGRAM_TYPE_VARIABLES.usecaseDiagram)', () => {
  // The usecase map entry (24-01 Task 1) is a compiler-forced Record key that
  // routes the new type into the EXISTING derivation path — no formula or
  // engine change. These locks prove the routing is real, not vacuous: the
  // discriminating keys below are present in the usecase entry but ABSENT
  // from the `unknown` fallback set, so a missing entry (fallback active)
  // would strip them and fail these assertions.
  const USECASE_ONLY_KEYS = ['defaultLinkColor', 'titleColor', 'edgeLabelBackground'] as const;

  const CORE_COLORS: ThemeCoreColors = {
    primaryColor: '#ECECFF',
    background: '#ffffff',
  };

  it('deriveThemeVariablesForDiagramType filters to the usecase entry — usecase-only keys survive', () => {
    const result = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'usecaseDiagram');
    for (const key of USECASE_ONLY_KEYS) {
      expect(
        result[key],
        `usecase-only key "${key}" was stripped — the usecase map entry is missing and the unknown fallback is active`
      ).toBeDefined();
    }
    // The generic node/edge/label portion of the entry survives too
    // (fontFamily/fontSize are pass-through keys, not engine-derived, so they
    // are only asserted when provided in coreColors).
    expect(result.nodeBkg).toBeDefined();
    expect(result.clusterBkg).toBeDefined();
    expect(result.textColor).toBeDefined();
  });

  it('applyThemeToFrontmatter routes usecase-beta content through the new detect branch', () => {
    const theme = {
      id: 'test', name: 'Test', description: 'Test theme', isBuiltin: true,
      coreColors: {
        ...CORE_COLORS,
        // Discriminator: secondaryTextColor is allowed by the UNKNOWN fallback
        // set but NOT by the usecase entry — its absence from the output
        // proves the content routed through the usecase branch's allowed set.
        secondaryTextColor: '#eeeeee',
      },
    };
    // The render-validated 24-01 Task 1 fixture (verbatim).
    const fixture = `usecase-beta
  actor User
  actor Admin
  Admin --|> User
  systemBoundary App
    "Log in"
    "View dashboard"
  end
  User --> "Log in"
  User --> "View dashboard"
  "Log in" ..> : include "View dashboard"`;
    const result = applyThemeToFrontmatter(fixture, theme, false);
    // Positive: the engine always ensures arrowheadColor for types whose
    // allowed set has it (the usecase entry does) — a derived usecase-set key
    // present in the produced frontmatter.
    expect(result).toContain('arrowheadColor:');
    // Negative discriminator: the usecase entry excludes secondaryTextColor,
    // so the core color is filtered out and the key never reaches the YAML.
    expect(result).not.toContain('secondaryTextColor');
  });
});

describe('swimlane config frontmatter round-trip (41-01 DIAG-03)', () => {
  const swimlaneSource = `swimlane-beta
  subgraph Support
    A[Triage] --> B[Resolve]
  end
`;
  const flowchartSource = `flowchart TD
  A --> B
`;

  it.each(['arc', 'gap', false] as const)(
    'writes and extracts swimlane.lineHops = %s cleanly',
    lineHops => {
      const result = applyStyleToContent(swimlaneSource, { lineHops });
      expect(result).toContain('swimlane:');
      expect(result).toContain(`lineHops: ${typeof lineHops === 'string' ? `'${lineHops}'` : lineHops}`);
      const extracted = extractStyleOptionsFromContent(result);
      expect(extracted.lineHops).toBe(lineHops);
    }
  );

  it('normalizes boolean lineHops: true to arc on write and extraction', () => {
    const result = applyStyleToContent(swimlaneSource, { lineHops: true });
    expect(result).toContain("lineHops: 'arc'");
    expect(extractStyleOptionsFromContent(result).lineHops).toBe('arc');
  });

  it('writes and extracts swimlane.automaticLaneOrdering booleans cleanly', () => {
    const enabled = applyStyleToContent(swimlaneSource, { automaticLaneOrdering: true });
    expect(enabled).toContain('automaticLaneOrdering: true');
    expect(extractStyleOptionsFromContent(enabled).automaticLaneOrdering).toBe(true);

    const disabled = applyStyleToContent(enabled, { automaticLaneOrdering: false });
    expect(disabled).toContain('automaticLaneOrdering: false');
    expect(extractStyleOptionsFromContent(disabled).automaticLaneOrdering).toBe(false);
  });

  it('does not leak swimlane config keys onto non-swimlane diagrams', () => {
    const result = applyStyleToContent(flowchartSource, {
      lineHops: 'gap',
      automaticLaneOrdering: true,
    });
    expect(result).not.toContain('swimlane:');
    expect(result).not.toContain('lineHops');
    expect(result).not.toContain('automaticLaneOrdering');
  });
});

describe('DIAG-04 family-scoped themeDerivation rules (41-02)', () => {
  const CORE_COLORS: ThemeCoreColors = {
    primaryColor: '#ECECFF',
    background: '#ffffff',
    lineColor: '#334155',
    primaryTextColor: '#1f2937',
  };

  it('returns parsed nested objects (not JSON strings) for radar, xyChart, cynefin, and wardley', () => {
    const radarVars = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'radar');
    expect(typeof radarVars.radar).toBe('object');
    expect(radarVars.radar).not.toBeNull();
    expect((radarVars.radar as Record<string, unknown>).axisColor).toBe('#334155');

    const xyVars = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'xyChart');
    expect(typeof xyVars.xyChart).toBe('object');
    expect(xyVars.xyChart).not.toBeNull();
    expect((xyVars.xyChart as Record<string, unknown>).backgroundColor).toBe('#ffffff');

    const cynefinVars = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'cynefin');
    expect(typeof cynefinVars.cynefin).toBe('object');
    expect((cynefinVars.cynefin as Record<string, unknown>).complexBg).toBe('#E8F5E9');

    const wardleyVars = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'wardley');
    expect(typeof wardleyVars.wardley).toBe('object');
    expect((wardleyVars.wardley as Record<string, unknown>).axisColor).toBe('#334155');
  });

  it('produces contrast-safe eventmodeling and cynefin tokens in both light and dark modes', () => {
    const emLight = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'eventmodeling');
    const emDark = deriveThemeVariablesForDiagramType(CORE_COLORS, true, 'eventmodeling');
    expect(emLight.textColor).toBe('#1f2937');
    expect(emLight.emUiFill).toBe('#ffffff');
    expect(emDark.textColor).toBe('#f1f5f9');
    expect(emDark.emUiFill).toBe('#1e293b');
    expect(emLight.emEventFill).not.toBe(emDark.emEventFill);

    const cynLight = deriveThemeVariablesForDiagramType(CORE_COLORS, false, 'cynefin');
    const cynDark = deriveThemeVariablesForDiagramType(CORE_COLORS, true, 'cynefin');
    expect(cynLight.textColor).toBe('#1f2937');
    expect(cynDark.textColor).toBe('#f1f5f9');
    expect((cynLight.cynefin as Record<string, unknown>).clearBg).toBe('#FFF8E1');
    expect((cynDark.cynefin as Record<string, unknown>).clearBg).toBe('#78350F');
  });

  it('applyThemeToFrontmatter and removeThemeColorsFromFrontmatter handle nested objects cleanly', () => {
    const theme = {
      id: 'light-test',
      name: 'Light Test',
      description: 'Light test theme',
      isBuiltin: true,
      coreColors: CORE_COLORS,
    };
    const cynefinContent = 'cynefin-beta\n  complex\n    "Experiment"';
    const themed = applyThemeToFrontmatter(cynefinContent, theme, false);
    expect(themed).toContain('cynefin:');
    expect(themed).toContain("complexBg: '#E8F5E9'");
    // Re-applying with a dark theme preserves no stale light fills
    const darkTheme = {
      id: 'dark-test',
      name: 'Dark Test',
      description: 'Dark test theme',
      isBuiltin: true,
      coreColors: {
        primaryColor: '#1e293b',
        background: '#0f172a',
        lineColor: '#94a3b8',
        primaryTextColor: '#f8fafc',
      },
    };
    const rethemed = applyThemeToFrontmatter(themed, darkTheme, true);
    expect(rethemed).toContain("complexBg: '#1B5E20'");
    expect(rethemed).not.toContain('#E8F5E9');

    const reset = removeThemeColorsFromFrontmatter(rethemed);
    expect(reset).toContain('cynefin-beta');
    expect(reset).not.toContain('complexBg');
  });
});

describe('Phase 44/51 THM-01..04: native themes, handDrawn, useGradient, stepNumbers & themeCSS', () => {
  const flowchartSource = `flowchart TD
  A[Start] --> B[End]
`;

  it('THM-01: native Mermaid theme writes config.theme without derived color dump and preserves typography/useGradient', () => {
    const nativeNeoDark = {
      id: 'mermaid-neo-dark',
      name: 'Mermaid Neo Dark',
      description: 'Native neo-dark',
      isBuiltin: true,
      isNativeMermaidTheme: true,
      baseTheme: 'neo-dark' as const,
      coreColors: { primaryColor: '#1f2937', background: '#0b0f19' },
    };
    const withTypography = `---
config:
  themeVariables:
    fontFamily: 'Inter, sans-serif'
    fontSize: '15px'
    useGradient: false
---
flowchart TD
  A --> B`;
    const applied = applyThemeToFrontmatter(withTypography, nativeNeoDark, true);
    expect(applied).toContain("theme: 'neo-dark'");
    expect(applied).not.toContain('primaryColor:');
    expect(applied).toContain("fontFamily: 'Inter, sans-serif'");
    expect(applied).toContain("fontSize: '15px'");
    expect(applied).toContain('useGradient: false');
  });

  it('THM-01 (51-03): accepts all 13 registry theme names through write and extract, including classic pair', () => {
    expect(NATIVE_MERMAID_THEMES).toHaveLength(13);
    for (const theme of NATIVE_MERMAID_THEMES) {
      const base = theme.baseTheme!;
      const written = applyStyleToContent(flowchartSource, { theme: base });
      expect(written).toContain(`theme: '${base}'`);
      expect(extractStyleOptionsFromContent(written).theme).toBe(base);
    }

    const classic = applyStyleToContent(flowchartSource, { theme: 'classic' });
    expect(classic).toContain("theme: 'classic'");
    expect(extractStyleOptionsFromContent(classic).theme).toBe('classic');

    const classicDark = applyStyleToContent(flowchartSource, { theme: 'classic-dark' });
    expect(classicDark).toContain("theme: 'classic-dark'");
    expect(extractStyleOptionsFromContent(classicDark).theme).toBe('classic-dark');
  });

  it('THM-02: handDrawn writes config.handDrawn true without look; clearing removes it and wardley blocks it', () => {
    const styled = applyStyleToContent(flowchartSource, {
      look: 'handDrawn',
      handDrawnSeed: 42,
      useGradient: false,
    });
    expect(styled).toContain('handDrawn: true');
    expect(styled).not.toMatch(/\blook\s*:/);
    expect(styled).toContain('handDrawnSeed: 42');
    expect(styled).toContain('useGradient: false');

    const extracted = extractStyleOptionsFromContent(styled);
    expect(extracted.look).toBe('handDrawn');
    expect(extracted.handDrawnSeed).toBe(42);
    expect(extracted.useGradient).toBe(false);

    // Clearing look removes both the handDrawn flag and any legacy look key
    const cleared = applyStyleToContent(styled, { look: undefined });
    expect(cleared).not.toMatch(/\bhandDrawn\s*:/);
    expect(cleared).not.toMatch(/\blook\s*:/);
    expect(extractStyleOptionsFromContent(cleared).look).toBeUndefined();

    // Clearing handDrawnSeed removes it cleanly
    const clearedSeed = applyStyleToContent(styled, { handDrawnSeed: undefined });
    expect(clearedSeed).not.toContain('handDrawnSeed');

    // Wardley blocks handDrawn look
    const wardley = `wardley-beta\n  anchor User [0.95, 0.5]`;
    const wardleyStyled = applyStyleToContent(wardley, { look: 'handDrawn' });
    expect(wardleyStyled).not.toContain('handDrawn');

    // Wardley strips legacy look and never writes handDrawn
    const legacyWardley = `---
config:
  look: 'handDrawn'
  handDrawn: true
---
wardley-beta
  anchor User [0.95, 0.5]`;
    const cleanedWardley = applyStyleToContent(legacyWardley, { look: 'handDrawn' });
    expect(cleanedWardley).not.toMatch(/\blook\s*:/);
    expect(cleanedWardley).not.toMatch(/\bhandDrawn\s*:/);
  });

  it('THM-02: legacy look classic/neo maps to the theme pair only when no explicit theme option is supplied', () => {
    const classicLight = applyStyleToContent(flowchartSource, { look: 'classic' });
    expect(classicLight).toContain("theme: 'classic'");
    expect(classicLight).not.toMatch(/\blook\s*:/);
    expect(extractStyleOptionsFromContent(classicLight).look).toBeUndefined();

    const classicDark = applyStyleToContent(flowchartSource, { look: 'classic' }, true);
    expect(classicDark).toContain("theme: 'classic-dark'");
    expect(classicDark).not.toMatch(/\blook\s*:/);

    const neoLight = applyStyleToContent(flowchartSource, { look: 'neo' });
    expect(neoLight).toContain("theme: 'neo'");
    expect(neoLight).not.toMatch(/\blook\s*:/);

    const neoDark = applyStyleToContent(flowchartSource, { look: 'neo' }, true);
    expect(neoDark).toContain("theme: 'neo-dark'");
    expect(neoDark).not.toMatch(/\blook\s*:/);

    // An explicit theme option wins and the look option still writes no look key
    const explicit = applyStyleToContent(flowchartSource, { look: 'classic', theme: 'forest' });
    expect(explicit).toContain("theme: 'forest'");
    expect(explicit).not.toContain("theme: 'classic'");
    expect(explicit).not.toMatch(/\blook\s*:/);
    expect(extractStyleOptionsFromContent(explicit).theme).toBe('forest');
    expect(extractStyleOptionsFromContent(explicit).look).toBeUndefined();
  });

  it('WR-02: an unrelated panel edit migrates legacy look classic/neo to the theme pair', () => {
    const legacyClassic = `---
config:
  look: 'classic'
---
${flowchartSource}`;
    const classicEdit = applyStyleToContent(legacyClassic, { curveStyle: 'linear' }, false);
    expect(classicEdit).toContain("theme: 'classic'");
    expect(classicEdit).not.toMatch(/\blook\s*:/);
    expect(extractStyleOptionsFromContent(classicEdit).theme).toBe('classic');

    const classicDarkEdit = applyStyleToContent(legacyClassic, { curveStyle: 'linear' }, true);
    expect(classicDarkEdit).toContain("theme: 'classic-dark'");

    const legacyNeo = `---
config:
  look: 'neo'
---
${flowchartSource}`;
    const neoEdit = applyStyleToContent(legacyNeo, { curveStyle: 'linear' }, false);
    expect(neoEdit).toContain("theme: 'neo'");
    expect(neoEdit).not.toMatch(/\blook\s*:/);

    const neoDarkEdit = applyStyleToContent(legacyNeo, { curveStyle: 'linear' }, true);
    expect(neoDarkEdit).toContain("theme: 'neo-dark'");

    // An existing explicit theme still wins over the legacy look family.
    const legacyWithExplicitTheme = `---
config:
  theme: forest
  look: classic
---
${flowchartSource}`;
    const explicitEdit = applyStyleToContent(
      legacyWithExplicitTheme,
      { curveStyle: 'linear' },
      false
    );
    expect(extractStyleOptionsFromContent(explicitEdit).theme).toBe('forest');
    expect(explicitEdit).not.toContain("theme: 'classic'");
    expect(explicitEdit).not.toMatch(/\blook\s*:/);
  });

  it('THM-02: extract reports handDrawn for config.handDrawn or legacy config.look, never classic or neo', () => {
    const withHandDrawn = `---
config:
  handDrawn: true
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(withHandDrawn).look).toBe('handDrawn');

    const legacyHandDrawn = `---
config:
  look: 'handDrawn'
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(legacyHandDrawn).look).toBe('handDrawn');

    const legacyClassic = `---
config:
  look: 'classic'
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(legacyClassic).look).toBeUndefined();

    const legacyNeo = `---
config:
  look: 'neo'
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(legacyNeo).look).toBeUndefined();
  });

  it('THM-03: flowchart.stepNumbers round-trips cleanly', () => {
    const enabled = applyStyleToContent(flowchartSource, { stepNumbers: true });
    expect(enabled).toMatch(/flowchart:\n[\s\S]*stepNumbers: true/);
    expect(extractStyleOptionsFromContent(enabled).stepNumbers).toBe(true);

    const disabled = applyStyleToContent(enabled, { stepNumbers: false });
    expect(disabled).toMatch(/flowchart:\n[\s\S]*stepNumbers: false/);
    expect(extractStyleOptionsFromContent(disabled).stepNumbers).toBe(false);
  });

  it('THM-04: themeCSS is stored raw as a top-level sibling and round-trips byte-for-byte', () => {
    const css = `.edge-step-badge {\n  fill: #2563eb;\n}\n:root { --mermaid-primaryColor: #ff6b6b; }`;
    const styled = applyStyleToContent(flowchartSource, { themeCSS: css });
    expect(styled).toMatch(/^---\nthemeCSS:/);
    expect(styled).not.toContain('config:');
    expect(styled).not.toMatch(/^\s+themeCSS:/m);

    const extracted = extractStyleOptionsFromContent(styled);
    expect(extracted.themeCSS).toBe(css);

    const again = applyStyleToContent(styled, { themeCSS: css });
    expect(again).toBe(styled);

    const cleared = applyStyleToContent(styled, { themeCSS: undefined });
    expect(cleared).not.toContain('themeCSS');
    expect(extractStyleOptionsFromContent(cleared).themeCSS).toBeUndefined();

    const emptied = applyStyleToContent(styled, { themeCSS: '' });
    expect(emptied).not.toContain('themeCSS');
    expect(extractStyleOptionsFromContent(emptied).themeCSS).toBeUndefined();
  });

  it('THM-04: legacy config.themeCSS is read, replaced and migrated to the sibling', () => {
    const legacy = `---
config:
  theme: 'forest'
  themeCSS: '.legacy { fill: red; }'
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(legacy).themeCSS).toBe('.legacy { fill: red; }');

    const replaced = applyStyleToContent(legacy, { themeCSS: '.new { fill: blue; }' });
    expect(replaced).toMatch(/^---\nthemeCSS: '\.new \{ fill: blue; \}'\n/);
    expect(replaced).not.toMatch(/^\s{2}themeCSS:/m);
    expect(replaced).toContain("theme: 'forest'");
    expect(extractStyleOptionsFromContent(replaced).themeCSS).toBe('.new { fill: blue; }');

    const migrated = applyStyleToContent(legacy, { curveStyle: 'linear' });
    expect(migrated).toMatch(/^---\nthemeCSS: '\.legacy \{ fill: red; \}'\n/);
    expect(migrated).not.toMatch(/^\s{2}themeCSS:/m);
    expect(extractStyleOptionsFromContent(migrated).themeCSS).toBe('.legacy { fill: red; }');

    const both = `---
themeCSS: '.sibling { fill: green; }'
config:
  themeCSS: '.legacy { fill: red; }'
---
${flowchartSource}`;
    expect(extractStyleOptionsFromContent(both).themeCSS).toBe('.sibling { fill: green; }');
  });

  it('THM-04 (T-51-08): closing style tag stays inert in storage and the render sanitizer rejects it', () => {
    const payload = '.a { fill: red; }\n</style><script>alert(1)</script>';
    const styled = applyStyleToContent(flowchartSource, { themeCSS: payload });
    const extracted = extractStyleOptionsFromContent(styled);
    expect(extracted.themeCSS).toBe(payload);
    expect(extracted.themeCSS).toContain('</style>');
    expect(sanitizeThemeCss(extracted.themeCSS ?? '', 'root1')).toBe('');
  });

  it('THM-04: content with only a sibling themeCSS keeps its frontmatter on apply', () => {
    const withSibling = `---
themeCSS: '.sibling { fill: green; }'
---
${flowchartSource}`;
    const styled = applyStyleToContent(withSibling, { curveStyle: 'linear' });
    expect(styled).toMatch(/^---\nthemeCSS: '\.sibling \{ fill: green; \}'\n/);
    expect(styled).toContain("curve: 'linear'");
    expect(extractStyleOptionsFromContent(styled).themeCSS).toBe('.sibling { fill: green; }');
  });
});

describe('Phase 53 53-06 — grid layout sub-options (FEAT-05)', () => {
  const FLOW = 'flowchart TD\n  A-->B';

  it('writes all six grid sub-options and extracts them back', () => {
    const written = applyStyleToContent(FLOW, {
      gridColumns: 3,
      gridRowGap: 40,
      gridColumnGap: 30,
      gridCellGap: 10,
      gridHorizontalAlign: 'right',
      gridVerticalAlign: 'bottom',
    });
    const { frontmatter } = parseFrontmatter(written);
    expect(frontmatter.config?.grid).toEqual({
      columns: 3,
      rowGap: 40,
      columnGap: 30,
      cellGap: 10,
      horizontalAlign: 'right',
      verticalAlign: 'bottom',
    });
    const extracted = extractStyleOptionsFromContent(written);
    expect(extracted.gridColumns).toBe(3);
    expect(extracted.gridRowGap).toBe(40);
    expect(extracted.gridColumnGap).toBe(30);
    expect(extracted.gridCellGap).toBe(10);
    expect(extracted.gridHorizontalAlign).toBe('right');
    expect(extracted.gridVerticalAlign).toBe('bottom');
  });

  it('preserves authored placements, lineHops, curve and other unknown grid keys on write', () => {
    const source = `---
config:
  grid:
    placements:
      A: 1
    containerPadding: 12
    lineHops: 'arc'
    curve: 'rounded'
    columns: 2
---
flowchart TD
  A-->B`;
    const written = applyStyleToContent(source, { gridRowGap: 40 });
    const { frontmatter } = parseFrontmatter(written);
    expect(frontmatter.config?.grid).toMatchObject({
      placements: { A: 1 },
      containerPadding: 12,
      lineHops: 'arc',
      curve: 'rounded',
      columns: 2,
      rowGap: 40,
    });
  });

  it('clearing one grid option deletes only that key', () => {
    const written = applyStyleToContent(FLOW, { gridRowGap: 40, gridColumnGap: 30 });
    const cleared = applyStyleToContent(written, {
      ...extractStyleOptionsFromContent(written),
      gridRowGap: undefined,
    });
    const { frontmatter } = parseFrontmatter(cleared);
    expect(frontmatter.config?.grid).toEqual({ columnGap: 30 });
  });

  it('clearing all six grid options removes the grid section', () => {
    const written = applyStyleToContent(FLOW, {
      gridColumns: 3,
      gridRowGap: 40,
      gridColumnGap: 30,
      gridCellGap: 10,
      gridHorizontalAlign: 'left',
      gridVerticalAlign: 'top',
    });
    const cleared = applyStyleToContent(written, {
      gridColumns: undefined,
      gridRowGap: undefined,
      gridColumnGap: undefined,
      gridCellGap: undefined,
      gridHorizontalAlign: undefined,
      gridVerticalAlign: undefined,
    });
    const { frontmatter } = parseFrontmatter(cleared);
    expect(frontmatter.config?.grid).toBeUndefined();
    expect(cleared).not.toContain('grid:');
  });

  it('columns 0 is omitted on write and read back as undefined (Auto)', () => {
    const written = applyStyleToContent(FLOW, { gridColumns: 0, gridRowGap: 40 });
    const { frontmatter } = parseFrontmatter(written);
    const grid = frontmatter.config?.grid as Record<string, unknown> | undefined;
    expect(grid?.columns).toBeUndefined();
    expect(grid?.rowGap).toBe(40);

    const sourceZero = `---
config:
  grid:
    columns: 0
---
flowchart TD
  A-->B`;
    expect(extractStyleOptionsFromContent(sourceZero).gridColumns).toBeUndefined();

    const authored = `---
config:
  grid:
    columns: 3
---
flowchart TD
  A-->B`;
    const cleared = applyStyleToContent(authored, { gridColumns: 0 });
    expect(parseFrontmatter(cleared).frontmatter.config?.grid).toBeUndefined();
  });

  it('gap values of 0 are preserved as authored', () => {
    const written = applyStyleToContent(FLOW, {
      gridRowGap: 0,
      gridColumnGap: 0,
      gridCellGap: 0,
    });
    const { frontmatter } = parseFrontmatter(written);
    expect(frontmatter.config?.grid).toEqual({ rowGap: 0, columnGap: 0, cellGap: 0 });
    const extracted = extractStyleOptionsFromContent(written);
    expect(extracted.gridRowGap).toBe(0);
    expect(extracted.gridColumnGap).toBe(0);
    expect(extracted.gridCellGap).toBe(0);
  });

  it('ignores negative, non-finite, non-integer and invalid-enum grid values', () => {
    const written = applyStyleToContent(FLOW, {
      gridColumns: 2.5,
      gridRowGap: -1,
      gridColumnGap: Number.NaN,
      gridCellGap: Number.POSITIVE_INFINITY,
      gridHorizontalAlign: 'diagonal' as any,
      gridVerticalAlign: 'middle' as any,
    });
    expect(parseFrontmatter(written).frontmatter.config?.grid).toBeUndefined();
  });

  it('extracts only valid grid values and rejects negative, non-integer or invalid enum values', () => {
    const source = `---
config:
  grid:
    columns: -2
    rowGap: -1
    columnGap: 12.5
    cellGap: 0
    horizontalAlign: diagonal
    verticalAlign: middle
---
flowchart TD
  A-->B`;
    const extracted = extractStyleOptionsFromContent(source);
    expect(extracted.gridColumns).toBeUndefined();
    expect(extracted.gridRowGap).toBeUndefined();
    expect(extracted.gridColumnGap).toBe(12.5);
    expect(extracted.gridCellGap).toBe(0);
    expect(extracted.gridHorizontalAlign).toBeUndefined();
    expect(extracted.gridVerticalAlign).toBeUndefined();
  });

  it('writes no config.grid for non-grid-capable types such as swimlane', () => {
    const swim = 'swimlane-beta\n  subgraph A\n    N1[Step]\n  end';
    const written = applyStyleToContent(swim, { gridColumns: 3, gridRowGap: 40 });
    expect(written).not.toContain('grid');
  });
});

describe('Phase 53 53-06 — JSON/YAML grid-only layout write (FEAT-03/05)', () => {
  const JSON_SRC = 'json\n{\n  "name": "MermaidStudio"\n}';
  const YAML_SRC = 'yaml\nservice: web-app\nport: 8080';

  it.each([
    ['json', JSON_SRC],
    ['yaml', YAML_SRC],
  ])('%s writes layout grid and removes layout for dagre or explicit undefined', (_name, source) => {
    const grid = applyStyleToContent(source, { layoutEngine: 'grid' });
    expect(parseFrontmatter(grid).frontmatter.config?.layout).toBe('grid');

    const back = applyStyleToContent(grid, { layoutEngine: 'dagre' });
    expect(parseFrontmatter(back).frontmatter.config?.layout).toBeUndefined();
    expect(back).not.toContain('layout:');

    const cleared = applyStyleToContent(grid, { layoutEngine: undefined });
    expect(parseFrontmatter(cleared).frontmatter.config?.layout).toBeUndefined();
    expect(cleared).not.toContain('layout:');
  });

  it('writes both layout grid and grid sub-options on a json diagram', () => {
    const written = applyStyleToContent(JSON_SRC, {
      layoutEngine: 'grid',
      gridColumns: 3,
      gridRowGap: 40,
    });
    const { frontmatter } = parseFrontmatter(written);
    expect(frontmatter.config?.layout).toBe('grid');
    expect(frontmatter.config?.grid).toEqual({ columns: 3, rowGap: 40 });
  });

  it('does not write a dagre layout key on json without an authored layout', () => {
    const written = applyStyleToContent(JSON_SRC, { layoutEngine: 'dagre' });
    expect(written).not.toContain('layout:');
  });

  it('keeps ELK-capable class diagram dagre behavior (grid -> dagre writes layout dagre)', () => {
    const grid = applyStyleToContent('classDiagram\n  class A', { layoutEngine: 'grid' });
    const back = applyStyleToContent(grid, { layoutEngine: 'dagre' });
    expect(back).toContain("layout: 'dagre'");
  });
});

describe('Phase 53 53-06 — JSON/YAML config.json options (FEAT-03)', () => {
  const JSON_SRC = 'json\n{\n  "name": "MermaidStudio"\n}';
  const YAML_SRC = 'yaml\nservice: web-app\nport: 8080';

  it.each([
    ['json', JSON_SRC],
    ['yaml', YAML_SRC],
  ])('%s writes both keys, preserves authored useMaxWidth and extracts them back', (_name, source) => {
    const withUseMaxWidth = `---
config:
  json:
    useMaxWidth: false
---
${source}`;
    const written = applyStyleToContent(withUseMaxWidth, {
      jsonMaxValueWidth: 240,
      jsonCollapseDepth: 2,
    });
    const { frontmatter } = parseFrontmatter(written);
    expect(frontmatter.config?.json).toEqual({
      useMaxWidth: false,
      maxValueWidth: 240,
      collapseDepth: 2,
    });
    const extracted = extractStyleOptionsFromContent(written);
    expect(extracted.jsonMaxValueWidth).toBe(240);
    expect(extracted.jsonCollapseDepth).toBe(2);
  });

  it('clearing both json options deletes the json section', () => {
    const written = applyStyleToContent(JSON_SRC, {
      jsonMaxValueWidth: 240,
      jsonCollapseDepth: 2,
    });
    const cleared = applyStyleToContent(written, {
      jsonMaxValueWidth: undefined,
      jsonCollapseDepth: undefined,
    });
    expect(parseFrontmatter(cleared).frontmatter.config?.json).toBeUndefined();
    expect(cleared).not.toContain('json:');
  });

  it('ignores negative, non-finite and fractional collapseDepth inputs on write', () => {
    const written = applyStyleToContent(JSON_SRC, {
      jsonMaxValueWidth: -1,
      jsonCollapseDepth: 2.5,
    });
    expect(parseFrontmatter(written).frontmatter.config?.json).toBeUndefined();

    const nonFinite = applyStyleToContent(JSON_SRC, {
      jsonMaxValueWidth: Number.NaN,
      jsonCollapseDepth: Number.POSITIVE_INFINITY,
    });
    expect(parseFrontmatter(nonFinite).frontmatter.config?.json).toBeUndefined();
  });

  it('extracts valid values and rejects negative or fractional collapseDepth', () => {
    const valid = `---
config:
  json:
    maxValueWidth: 240
    collapseDepth: 2
---
json
{"a": 1}`;
    expect(extractStyleOptionsFromContent(valid)).toMatchObject({
      jsonMaxValueWidth: 240,
      jsonCollapseDepth: 2,
    });

    const invalid = `---
config:
  json:
    maxValueWidth: -5
    collapseDepth: 1.5
---
json
{"a": 1}`;
    const extracted = extractStyleOptionsFromContent(invalid);
    expect(extracted.jsonMaxValueWidth).toBeUndefined();
    expect(extracted.jsonCollapseDepth).toBeUndefined();
  });

  it('writing json options on a flowchart leaves the frontmatter unchanged', () => {
    const flow = 'flowchart TD\n  A-->B';
    const written = applyStyleToContent(flow, {
      jsonMaxValueWidth: 240,
      jsonCollapseDepth: 2,
    });
    expect(written).toBe(flow);
  });
});

