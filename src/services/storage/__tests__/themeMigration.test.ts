/**
 * One-time theme identity migration (phase 51-02).
 *
 * Stored v12 theme identities (`mermaid-default` / `mermaid-dark`, content
 * `config.theme: default|dark`, `%% @theme ...`, and the default-theme storage
 * key) migrate once to the v13 classic pair behind `themeMigrationVersion`.
 * A second load must leave post-marker writes untouched.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { migrateLegacyThemeId } from '@/constants/themes';
import { DEFAULT_THEME_STORAGE_KEY } from '@/constants/themeDefaults';
import type { BackupData } from '@/types';

const DB_NAME = 'MermaidStudio';
const STORE_DATA = 'data';
const LOCAL_KEY = 'mermaid_studio_v1';
const CUSTOM_THEMES_KEY = 'mermaid-studio-custom-themes';

type DbModule = typeof import('../database');

const legacyLightContent = [
  '%% @theme mermaid-default',
  '---',
  'config:',
  "  theme: 'default'",
  '---',
  'flowchart TD',
  '  A-->B',
].join('\n');

const legacyDarkContent = [
  '%% @theme mermaid-dark',
  '---',
  'config:',
  '  theme: "dark"',
  '  look: neo',
  '  themeCSS: ".a { fill: red; }"',
  '---',
  'flowchart TD',
  '  C-->D',
].join('\n');

const bareDefaultContent = [
  '---',
  'config:',
  '  theme: default',
  '---',
  'flowchart TD',
  '  E-->F',
].join('\n');

const otherThemeContent = [
  '%% @theme mermaid-forest',
  '---',
  'config:',
  '  theme: forest',
  '---',
  'flowchart TD',
  '  G-->H',
].join('\n');

const customThemeContent = [
  '%% @theme my-custom-theme',
  '---',
  'config:',
  '  themeVariables:',
  "    primaryColor: '#123456'",
  '---',
  'flowchart TD',
  '  I-->J',
].join('\n');

const migratedLightContent = legacyLightContent
  .replace('%% @theme mermaid-default', '%% @theme mermaid-classic')
  .replace("theme: 'default'", "theme: 'classic'");

const migratedDarkContent = legacyDarkContent
  .replace('%% @theme mermaid-dark', '%% @theme mermaid-classic-dark')
  .replace('theme: "dark"', 'theme: "classic-dark"');

const migratedBareDefaultContent = bareDefaultContent.replace(
  'theme: default',
  'theme: classic'
);

function makeBaseData(overrides: Record<string, unknown> = {}) {
  return {
    folders: [],
    diagrams: [],
    versions: [],
    tags: [],
    diagramTags: [],
    settings: {
      theme: 'light',
      language: 'en',
      ai_api_key: '',
      ai_base_url: '',
      ai_model: 'gemma-4-E2B-it-mermaid-q4f16_1-MLC',
    },
    userTemplates: [],
    ...overrides,
  };
}

function makeLegacyData() {
  return makeBaseData({
    diagrams: [
      {
        id: 'd-light',
        title: 'Light',
        content: legacyLightContent,
        themeId: 'mermaid-default',
        folder_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'd-dark',
        title: 'Dark',
        content: legacyDarkContent,
        themeId: 'mermaid-dark',
        folder_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'd-bare',
        title: 'Bare',
        content: bareDefaultContent,
        folder_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'd-other',
        title: 'Other native',
        content: otherThemeContent,
        themeId: 'mermaid-forest',
        folder_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'd-custom',
        title: 'Custom',
        content: customThemeContent,
        themeId: 'my-custom-theme',
        folder_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    versions: [
      {
        id: 'v-legacy',
        diagram_id: 'd-light',
        content: legacyLightContent,
        label: 'v1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'v-other',
        diagram_id: 'd-other',
        content: otherThemeContent,
        label: 'v2',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    userTemplates: [
      {
        id: 't-legacy',
        title: 'Legacy template',
        description: '',
        category: 'flowchart',
        complexity: 'simple',
        content: legacyLightContent,
        type: 'flowchart',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
}

async function freshDbModule(): Promise<DbModule> {
  vi.resetModules();
  return import('../database');
}

function openRawDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_DATA)) {
        db.createObjectStore(STORE_DATA);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function seedIndexedDb(data: unknown): Promise<void> {
  const db = await openRawDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_DATA], 'readwrite');
    tx.objectStore(STORE_DATA).put(data, 'main');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function readIndexedDbRecord<T = any>(): Promise<T | undefined> {
  const db = await openRawDb();
  const record = await new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction([STORE_DATA], 'readonly');
    const request = tx.objectStore(STORE_DATA).get('main');
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return record;
}

describe('theme identity migration', () => {
  let realIndexedDb: IDBFactory;

  beforeEach(() => {
    realIndexedDb = globalThis.indexedDB;
    clearLocalStorage();
  });

  afterEach(() => {
    globalThis.indexedDB = realIndexedDb;
    clearLocalStorage();
    vi.restoreAllMocks();
  });

  function clearLocalStorage() {
    localStorage.clear();
  }

  it('migrateLegacyThemeId maps only the legacy default pair', () => {
    expect(migrateLegacyThemeId('mermaid-default')).toBe('mermaid-classic');
    expect(migrateLegacyThemeId('mermaid-dark')).toBe('mermaid-classic-dark');
    expect(migrateLegacyThemeId('mermaid-classic')).toBe('mermaid-classic');
    expect(migrateLegacyThemeId('mermaid-classic-dark')).toBe('mermaid-classic-dark');
    expect(migrateLegacyThemeId('mermaid-redux-color')).toBe('mermaid-redux-color');
    expect(migrateLegacyThemeId('mermaid-forest')).toBe('mermaid-forest');
    expect(migrateLegacyThemeId('my-custom-theme')).toBe('my-custom-theme');
  });

  it('migrates stored identities once on first IndexedDB load', async () => {
    await seedIndexedDb(makeLegacyData());
    localStorage.setItem(DEFAULT_THEME_STORAGE_KEY, 'mermaid-default');
    localStorage.setItem(
      CUSTOM_THEMES_KEY,
      JSON.stringify([{ id: 'my-custom-theme', baseTheme: 'default', coreColors: {} }])
    );

    const db = await freshDbModule();
    const diagrams = await db.getDiagrams();
    const byId = new Map(diagrams.map(d => [d.id, d]));

    // Diagram themeId + content markers + frontmatter config.theme (quoted/bare).
    expect(byId.get('d-light')?.themeId).toBe('mermaid-classic');
    expect(byId.get('d-light')?.content).toBe(migratedLightContent);
    expect(byId.get('d-light')?.content.split('\n')).toHaveLength(
      legacyLightContent.split('\n').length
    );

    expect(byId.get('d-dark')?.themeId).toBe('mermaid-classic-dark');
    expect(byId.get('d-dark')?.content).toBe(migratedDarkContent);
    // Legacy keys preserved untouched for the render normalizer.
    expect(byId.get('d-dark')?.content).toContain('look: neo');
    expect(byId.get('d-dark')?.content).toContain('themeCSS: ".a { fill: red; }"');

    expect(byId.get('d-bare')?.content).toBe(migratedBareDefaultContent);

    // Other native themes and custom themeVariables are unchanged.
    expect(byId.get('d-other')?.themeId).toBe('mermaid-forest');
    expect(byId.get('d-other')?.content).toBe(otherThemeContent);
    expect(byId.get('d-custom')?.themeId).toBe('my-custom-theme');
    expect(byId.get('d-custom')?.content).toBe(customThemeContent);

    // Version snapshots and user templates get the same content rewrites.
    const versions = await db.getVersions('d-light');
    expect(versions.find(v => v.id === 'v-legacy')?.content).toBe(migratedLightContent);
    const otherVersions = await db.getVersions('d-other');
    expect(otherVersions.find(v => v.id === 'v-other')?.content).toBe(otherThemeContent);
    const templates = await db.getUserTemplates();
    expect(templates.find(t => t.id === 't-legacy')?.content).toBe(migratedLightContent);

    // Default-theme storage key mapped; custom themes never rewritten.
    expect(localStorage.getItem(DEFAULT_THEME_STORAGE_KEY)).toBe('mermaid-classic');
    expect(localStorage.getItem(CUSTOM_THEMES_KEY)).toBe(
      JSON.stringify([{ id: 'my-custom-theme', baseTheme: 'default', coreColors: {} }])
    );

    // Marker set and persisted together with the migrated record.
    const settings = await db.getSettings();
    expect(settings.themeMigrationVersion).toBe(1);
    const persisted = await readIndexedDbRecord<{
      settings: { themeMigrationVersion?: number };
      diagrams: { id: string; themeId?: string }[];
    }>();
    expect(persisted?.settings.themeMigrationVersion).toBe(1);
    expect(persisted?.diagrams.find(d => d.id === 'd-light')?.themeId).toBe('mermaid-classic');
  });

  it('leaves a post-marker mermaid-default diagram untouched on the next load', async () => {
    await seedIndexedDb(makeLegacyData());
    localStorage.setItem(DEFAULT_THEME_STORAGE_KEY, 'mermaid-default');

    const first = await freshDbModule();
    await first.getDiagrams();

    // A diagram written after the marker with the legacy-looking identity.
    const written = await first.createDiagram('Post marker', legacyLightContent);
    await first.updateDiagram(written.id, {
      themeId: 'mermaid-default',
      content: legacyLightContent,
    });
    localStorage.setItem(DEFAULT_THEME_STORAGE_KEY, 'mermaid-default');

    const second = await freshDbModule();
    const diagrams = await second.getDiagrams();
    const fresh = diagrams.find(d => d.id === written.id);
    expect(fresh?.themeId).toBe('mermaid-default');
    expect(fresh?.content).toBe(legacyLightContent);
    expect(localStorage.getItem(DEFAULT_THEME_STORAGE_KEY)).toBe('mermaid-default');

    // First-load data stays on the migrated classic pair (no double mapping).
    expect(diagrams.find(d => d.id === 'd-light')?.themeId).toBe('mermaid-classic');
  });

  it('runs on the localStorage fallback path before caching', async () => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(makeLegacyData()));
    localStorage.setItem(DEFAULT_THEME_STORAGE_KEY, 'mermaid-dark');

    globalThis.indexedDB = {
      open: () => {
        throw new Error('Simulated IndexedDB failure');
      },
    } as unknown as IDBFactory;

    const db = await freshDbModule();
    const diagrams = await db.getDiagrams();
    const byId = new Map(diagrams.map(d => [d.id, d]));

    expect(byId.get('d-light')?.themeId).toBe('mermaid-classic');
    expect(byId.get('d-light')?.content).toBe(migratedLightContent);
    expect(byId.get('d-dark')?.themeId).toBe('mermaid-classic-dark');
    expect(localStorage.getItem(DEFAULT_THEME_STORAGE_KEY)).toBe('mermaid-classic-dark');

    const settings = await db.getSettings();
    expect(settings.themeMigrationVersion).toBe(1);

    // Fallback persistence carries the marker and migrated content.
    const persisted = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}');
    expect(persisted.settings.themeMigrationVersion).toBe(1);
    expect(persisted.diagrams.find((d: { id: string }) => d.id === 'd-light').themeId).toBe(
      'mermaid-classic'
    );
  });

  it('WR-06: migrates a legacy v1 backup imported after the local marker is set', async () => {
    await seedIndexedDb(makeLegacyData());
    const db = await freshDbModule();
    // First load consumes the one-time migration and stores the marker.
    await db.getDiagrams();
    expect((await db.getSettings()).themeMigrationVersion).toBe(1);

    const oldBackup: BackupData = {
      version: 1,
      exported_at: '2026-01-02T00:00:00.000Z',
      folders: [],
      diagrams: [
        {
          id: 'backup-old-light',
          title: 'Old light',
          content: legacyLightContent,
          themeId: 'mermaid-default',
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'backup-old-dark',
          title: 'Old dark',
          content: legacyDarkContent,
          themeId: 'mermaid-dark',
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      versions: [
        {
          id: 'backup-version-1',
          diagram_id: 'backup-old-light',
          content: legacyLightContent,
          label: 'v1',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      tags: [],
      diagramTags: [],
      userTemplates: [
        {
          id: 'backup-template-1',
          title: 'Backup template',
          description: '',
          category: 'flowchart',
          complexity: 'simple',
          content: legacyLightContent,
          type: 'flowchart',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    };

    const result = await db.importBackup(oldBackup);
    expect(result.diagrams).toBe(2);

    const byId = new Map((await db.getDiagrams()).map(d => [d.id, d]));
    expect(byId.get('backup-old-light')?.themeId).toBe('mermaid-classic');
    expect(byId.get('backup-old-light')?.content).toBe(migratedLightContent);
    expect(byId.get('backup-old-dark')?.themeId).toBe('mermaid-classic-dark');
    expect(byId.get('backup-old-dark')?.content).toBe(migratedDarkContent);

    const versions = await db.getVersions('backup-old-light');
    expect(versions.find(v => v.id === 'backup-version-1')?.content).toBe(migratedLightContent);
    const templates = await db.getUserTemplates();
    expect(templates.find(t => t.id === 'backup-template-1')?.content).toBe(migratedLightContent);
  });

  it('WR-06: keeps v2 (post-migration) backup theme identities untouched on import', async () => {
    await seedIndexedDb(makeLegacyData());
    const db = await freshDbModule();
    await db.getDiagrams();

    const v13Content = [
      '---',
      'config:',
      "  theme: 'default'",
      '---',
      'flowchart TD',
      '  A-->B',
    ].join('\n');
    const currentBackup: BackupData = {
      version: 2,
      exported_at: '2026-01-02T00:00:00.000Z',
      folders: [],
      diagrams: [
        {
          id: 'backup-v13',
          title: 'Current',
          content: v13Content,
          themeId: 'mermaid-default',
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      versions: [],
      tags: [],
      diagramTags: [],
      userTemplates: [],
    };

    await db.importBackup(currentBackup);
    const imported = (await db.getDiagrams()).find(d => d.id === 'backup-v13');
    expect(imported?.themeId).toBe('mermaid-default');
    expect(imported?.content).toBe(v13Content);
  });

  it('WR-05: migrates legacy init-directive theme default/dark to the classic pair', async () => {
    const initLight = [
      '%%{init: {"theme": "default", "look": "classic"}}%%',
      'flowchart TD',
      '  A-->B',
    ].join('\n');
    const initDark = [
      '%%{init: {"theme": "dark", "look": "neo"}}%%',
      'flowchart TD',
      '  C-->D',
    ].join('\n');
    const initNested = [
      '%%{init: {"flowchart": {"theme": "default"}}}%%',
      'flowchart TD',
      '  E-->F',
    ].join('\n');

    await seedIndexedDb(
      makeBaseData({
        diagrams: [
          {
            id: 'd-init-light',
            title: 'Init light',
            content: initLight,
            folder_id: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'd-init-dark',
            title: 'Init dark',
            content: initDark,
            folder_id: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'd-init-nested',
            title: 'Init nested',
            content: initNested,
            folder_id: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
    );

    const db = await freshDbModule();
    const byId = new Map((await db.getDiagrams()).map(d => [d.id, d]));

    const migratedLight = initLight.replace('"default"', '"classic"');
    expect(byId.get('d-init-light')?.content).toBe(migratedLight);
    expect(byId.get('d-init-light')?.content).toContain('"look": "classic"');
    expect(byId.get('d-init-light')?.content.split('\n')).toHaveLength(
      initLight.split('\n').length
    );

    const migratedDark = initDark.replace('"dark"', '"classic-dark"');
    expect(byId.get('d-init-dark')?.content).toBe(migratedDark);

    // Nested section theme keys are not root init theme keys and stay untouched.
    expect(byId.get('d-init-nested')?.content).toBe(initNested);
  });

  it('tolerates malformed or theme-less content without throwing', async () => {
    const data = makeBaseData({
      diagrams: [
        {
          id: 'd-empty',
          title: 'Empty',
          content: '',
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'd-malformed',
          title: 'Malformed',
          content: '---\nconfig: [broken\n---\nflowchart TD',
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'd-nested',
          title: 'Nested theme under config',
          content: [
            '---',
            'config:',
            '  flowchart:',
            '    theme: default',
            '---',
            'flowchart TD',
            '  A-->B',
          ].join('\n'),
          folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    await seedIndexedDb(data);

    const db = await freshDbModule();
    const diagrams = await db.getDiagrams();
    const byId = new Map(diagrams.map(d => [d.id, d]));

    expect(byId.get('d-empty')?.content).toBe('');
    expect(byId.get('d-malformed')?.content).toBe('---\nconfig: [broken\n---\nflowchart TD');
    // Nested section theme is not config.theme and stays untouched.
    expect(byId.get('d-nested')?.content).toContain('    theme: default');
  });
});
