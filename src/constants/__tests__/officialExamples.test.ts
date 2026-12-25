// Official Mermaid examples (`@mermaid-js/examples`) locks.
//
// Lock 1 — mapping: every package example becomes exactly one Template with a
// unique, prefixed id, non-empty content, and a type that agrees with the
// app's own detector (never a hand-copied label that can drift).
//
// Lock 2 — render: every example goes through the app's single mermaid
// entrypoint (renderDiagram, never mermaid.render directly) and the app's
// content validation without error. A package bump that ships syntax the
// pinned mermaid cannot render — or that the app's validator rejects — fails
// here instead of as a broken card in the Template Library.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { DiagramType } from '@/types';
import { diagramData } from '@mermaid-js/examples';

// The full package surface is locked: Phase 53 FEAT-03 added json/yaml to the
// app's DiagramType union, detector, localization and renderer, so no diagram
// type is deferred from the official example mapping anymore.
import {
  loadOfficialExamples,
  localizeOfficialExamples,
  toOfficialTemplates,
  OFFICIAL_EXAMPLE_ID_PREFIX,
} from '../officialExamples';
import {
  OFFICIAL_DIAGRAM_FR_DESCRIPTIONS,
  OFFICIAL_EXAMPLE_FR_TITLES,
} from '../officialExamples.fr';
import { TEMPLATES } from '../templates';
import { renderDiagram, initMermaid } from '@/lib/mermaid/core';
import { validateDiagramContent } from '@/utils/validation';

// jsdom implements no SVG text measurement: diagrams that size labels with
// getBBox (as in templates.test / theme-matrix, IN-05) or getComputedTextLength
// (c4, architecture, timeline, treemap, venn, wardley) abort mid-layout there.
// Narrowed to exactly those two missing APIs — any other error still fails.
const JSDOM_TEXT_MEASUREMENT_LIMITATION =
  /\b(getBBox|getComputedTextLength)\b[^\n]*\bnot a function\b/;

describe('official examples', () => {
  const templates = toOfficialTemplates(diagramData);
  const exampleCount = diagramData.reduce((n, d) => n + d.examples.length, 0);

  it('maps every package example to one template', () => {
    // Non-vacuity guard: @mermaid-js/examples 13.0.0 ships 35 diagram types /
    // 83 examples, json and yaml included.
    expect(diagramData.length).toBeGreaterThanOrEqual(35);
    expect(templates.length).toBe(exampleCount);
    expect(templates.length).toBeGreaterThanOrEqual(80);
  });

  it('gives every template a unique prefixed id that cannot collide with built-in templates', () => {
    const ids = templates.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const builtIn = new Set(TEMPLATES.map(t => t.id));
    for (const id of ids) {
      expect(id.startsWith(OFFICIAL_EXAMPLE_ID_PREFIX)).toBe(true);
      expect(builtIn.has(id)).toBe(false);
    }
  });

  it('derives type from the content and keeps title/description/category from the package', () => {
    for (const t of templates) {
      expect(t.content.trim()).not.toBe('');
      expect(t.title).not.toBe('');
      expect(t.description).not.toBe('');
      expect(t.category).not.toBe('');
    }
    // Each diagram's default example is flagged simple, the others moderate.
    const flowchart = templates.filter(t =>
      t.id.startsWith(`${OFFICIAL_EXAMPLE_ID_PREFIX}flowchart-v2-`)
    );
    expect(flowchart[0].complexity).toBe('simple');
    expect(flowchart.slice(1).every(t => t.complexity === 'moderate')).toBe(true);
  });

  // Pinned app-side type per official diagram id. 'unknown' marks diagram
  // types the app's DiagramType union does not model yet (they still render:
  // mermaid detects them itself) — adding one to the union flips its row
  // here, and a renamed content keyword or a detector regression fails here.
  const EXPECTED_TYPES: Record<string, DiagramType> = {
    'flowchart-v2': 'flowchart',
    c4: 'c4',
    kanban: 'kanban',
    classDiagram: 'classDiagram',
    sequence: 'sequence',
    pie: 'pie',
    journey: 'journey',
    mindmap: 'mindmap',
    requirement: 'requirementDiagram',
    stateDiagram: 'stateDiagram',
    er: 'erDiagram',
    gitGraph: 'gitGraph',
    architecture: 'architectureDiagram',
    xychart: 'xyChart',
    sankey: 'sankey',
    gantt: 'gantt',
    timeline: 'timeline',
    quadrantChart: 'quadrantChart',
    packet: 'packetDiagram',
    block: 'blockDiagram',
    usecase: 'usecaseDiagram',
    ishikawa: 'ishikawa',
    radar: 'radar',
    treemap: 'treemap',
    eventmodeling: 'eventmodeling',
    venn: 'venn',
    treeView: 'treeView',
    wardley: 'wardley',
    cynefin: 'cynefin',
    railroad: 'railroad',
    railroadEbnf: 'railroad',
    railroadAbnf: 'railroad',
    railroadPeg: 'railroad',
    json: 'json',
    yaml: 'yaml',
  };

  it('maps every official diagram to its pinned app-side type', () => {
    expect(Object.keys(EXPECTED_TYPES).sort()).toEqual(diagramData.map(d => d.id).sort());
    for (const diagram of diagramData) {
      diagram.examples.forEach((_example, index) => {
        const template = templates.find(
          t => t.id === `${OFFICIAL_EXAMPLE_ID_PREFIX}${diagram.id}-${index}`
        );
        expect(template?.type, `${diagram.id}[${index}]`).toBe(EXPECTED_TYPES[diagram.id]);
      });
    }
  });

  // NOTE: deliberately NO version-equality lock between @mermaid-js/examples
  // and the installed mermaid (removed with the mermaid 12.4.1 bump). The
  // examples are mermaid templates, which stay compatible across minor
  // releases; whether that actually holds is proven dynamically by the
  // render battery below — every example goes through the app's mermaid
  // entrypoint and any syntax the installed version cannot handle fails
  // here. The old equality lock was redundant conservatism that blocked
  // every mermaid bump while @mermaid-js/examples lagged on npm.

  // ===== French localization =====
  // The FR dictionary (officialExamples.fr.ts) must cover every package id:
  // a bump adding examples fails here until the translations are completed.
  // Unknown ids fall back to the English strings at runtime.
  it('has a French entry for every package example id and diagram description', () => {
    const missingTitles = templates
      .filter(t => !(t.id in OFFICIAL_EXAMPLE_FR_TITLES))
      .map(t => t.id);
    const missingDescriptions = diagramData
      .map(d => d.id)
      .filter(id => !(id in OFFICIAL_DIAGRAM_FR_DESCRIPTIONS));
    expect(missingTitles, `untranslated titles: ${missingTitles.join(', ')}`).toEqual([]);
    expect(
      missingDescriptions,
      `untranslated descriptions: ${missingDescriptions.join(', ')}`
    ).toEqual([]);
    // No dead keys: every dictionary key must resolve to a real id/diagram.
    const templateIds = new Set(templates.map(t => t.id));
    const deadTitleKeys = Object.keys(OFFICIAL_EXAMPLE_FR_TITLES).filter(
      id => !templateIds.has(id)
    );
    expect(deadTitleKeys, `dead FR title keys: ${deadTitleKeys.join(', ')}`).toEqual([]);
  });

  it('maps the four official json/yaml examples with EN titles and FR localization', () => {
    const jsonTemplates = templates.filter(t => t.id.startsWith('official-json-'));
    const yamlTemplates = templates.filter(t => t.id.startsWith('official-yaml-'));
    expect(jsonTemplates.map(t => t.id)).toEqual(['official-json-0', 'official-json-1']);
    expect(yamlTemplates.map(t => t.id)).toEqual(['official-yaml-0', 'official-yaml-1']);
    expect(jsonTemplates.map(t => t.title)).toEqual(['API Response', 'Styled Configuration']);
    expect(yamlTemplates.map(t => t.title)).toEqual([
      'Service Configuration',
      'CI Pipeline with Styling',
    ]);
    expect(jsonTemplates.map(t => t.category)).toEqual(['JSON Diagram', 'JSON Diagram']);
    expect(yamlTemplates.map(t => t.category)).toEqual(['YAML Diagram', 'YAML Diagram']);
    expect(jsonTemplates.map(t => t.type)).toEqual(['json', 'json']);
    expect(yamlTemplates.map(t => t.type)).toEqual(['yaml', 'yaml']);

    const fr = localizeOfficialExamples(templates, 'fr');
    expect(fr.find(t => t.id === 'official-json-0')?.title).toBe('Réponse d’API');
    expect(fr.find(t => t.id === 'official-json-1')?.title).toBe('Configuration stylisée');
    expect(fr.find(t => t.id === 'official-yaml-0')?.title).toBe('Configuration de service');
    expect(fr.find(t => t.id === 'official-yaml-1')?.title).toBe('Pipeline CI avec styles');
    expect(fr.find(t => t.id === 'official-json-0')?.description).toBe(
      'Visualiser des documents JSON sous forme de boîtes connectées de paires clé-valeur'
    );
    expect(fr.find(t => t.id === 'official-yaml-0')?.description).toBe(
      'Visualiser des documents YAML sous forme de boîtes connectées de mappings et de séquences'
    );
  });

  it('localizes titles and descriptions for French, falls back to English otherwise', () => {
    const fr = localizeOfficialExamples(templates, 'fr');
    const base = templates.find(t => t.id === 'official-flowchart-v2-0')!;
    const localized = fr.find(t => t.id === 'official-flowchart-v2-0')!;
    expect(localized.title).not.toBe(base.title);
    expect(localized.title.length).toBeGreaterThan(2);
    expect(localized.description).not.toBe(base.description);
    // Other fields pass through untouched (content, type, category…).
    expect(localized.content).toBe(base.content);
    expect(localized.type).toBe(base.type);
    expect(localized.category).toBe(base.category);
    // Non-French languages return the input array untouched.
    expect(localizeOfficialExamples(templates, 'en')).toBe(templates);
    expect(localizeOfficialExamples(templates, 'de')).toBe(templates);
  });

  it('loads lazily through loadOfficialExamples and memoizes the result', async () => {
    const first = await loadOfficialExamples();
    expect(first).toEqual(templates);
    expect(await loadOfficialExamples()).toBe(first);
  });

  it('passes the app content validation for every example', () => {
    for (const t of templates) {
      const result = validateDiagramContent(t.content);
      expect(result.valid, `${t.id}: ${result.error}`).toBe(true);
    }
  });

  describe('render', () => {
    // Today 11 examples hit the jsdom text-measurement limitation (c4 ×2,
    // architecture ×3, timeline ×2, treemap ×2, venn, wardley) — verified to
    // render error-free in real Chromium. The bound keeps the tolerance from
    // silently absorbing more examples (e.g. a jsdom wording change making
    // every render take the tolerated branch).
    const MAX_TOLERATED = 11;
    const tolerated: string[] = [];

    beforeAll(() => {
      initMermaid('light');
    });

    afterAll(() => {
      expect(tolerated.length, `tolerated: ${tolerated.join(', ')}`).toBeLessThanOrEqual(
        MAX_TOLERATED
      );
    });

    it.each(templates.map(t => [t.id, t] as const))(
      'renders %s through renderDiagram',
      { timeout: 30000 },
      async (_id, template) => {
        const id = `official_render_${template.id}`.replace(/[^a-zA-Z0-9_]/g, '_');
        const { svg, error } = await renderDiagram(template.content, id);
        try {
          if (error && !JSDOM_TEXT_MEASUREMENT_LIMITATION.test(error)) {
            throw new Error(`Unexpected render error for ${template.id}: ${error}`);
          }
          if (error) {
            tolerated.push(template.id);
          }
          if (!error) {
            expect(svg).toMatch(/<svg[\s>]/);
          }
        } finally {
          document.getElementById(id)?.remove();
          document.getElementById(`d${id}`)?.remove();
        }
      }
    );
  });
});
