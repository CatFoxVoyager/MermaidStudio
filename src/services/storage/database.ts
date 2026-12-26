/**
 * IndexedDB-based storage for MermaidStudio
 * Replaces localStorage with much higher capacity and better persistence
 *
 * Automatically migrates data from localStorage on first load
 */

import type {
  Diagram,
  DiagramVersion,
  Folder,
  Tag,
  AppSettings,
  UserTemplate,
  BackupData,
} from '@/types';
import { encrypt, decrypt } from '@/utils/encryption';
import { generateSecureId } from '@/utils/crypto';
import { logger } from '@/utils/logger';
import { migrateLegacyThemeId } from '@/constants/themes';
import { DEFAULT_THEME_STORAGE_KEY } from '@/constants/themeDefaults';

const log = logger.scope('Database');

const DB_NAME = 'MermaidStudio';
const DB_VERSION = 1;
const STORE_DATA = 'data';
const LOCAL_KEY = 'mermaid_studio_v1';
const THEME_MIGRATION_VERSION = 1;
/** v2 backups are post-theme-migration and must not be rewritten on import. */
const BACKUP_VERSION = 2;

interface DBData {
  folders: Folder[];
  diagrams: Diagram[];
  versions: DiagramVersion[];
  tags: Tag[];
  diagramTags: { diagram_id: string; tag_id: string }[];
  settings: AppSettings;
  userTemplates: UserTemplate[];
}

let dbCache: IDBDatabase | null = null;
let dataCache: DBData | null = null;

/**
 * Open or create the IndexedDB database
 */
function openDB(): Promise<IDBDatabase> {
  if (dbCache) {
    return Promise.resolve(dbCache);
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      dbCache = request.result;
      resolve(dbCache);
    };

    request.onupgradeneeded = event => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_DATA)) {
        db.createObjectStore(STORE_DATA);
      }
    };
  });
}

/**
 * Get data from IndexedDB, migrating from localStorage if needed
 */
/**
 * One-shot backfill for stores created before the seed linked tags to the
 * Welcome Diagram: without it, existing users hit an empty list on their
 * first tag-chip click and read it as a bug (critique iter-5 P2). Runs only
 * when the relation table is empty AND the seed tags are present — a user
 * who removed tags or created relations is left untouched. The condition
 * clears itself once the relations are written.
 */
function backfillSeedTagRelations(data: DBData): void {
  if (data.diagramTags.length > 0) {
    return;
  }
  const welcome = data.diagrams.find(d => d.title === 'Welcome Diagram');
  const architecture = data.tags.find(t => t.name === 'architecture');
  const workflow = data.tags.find(t => t.name === 'workflow');
  if (!welcome || !architecture || !workflow) {
    return;
  }
  data.diagramTags = [
    { diagram_id: welcome.id, tag_id: architecture.id },
    { diagram_id: welcome.id, tag_id: workflow.id },
  ];
  void save(data);
}

interface InitThemeEdit {
  start: number;
  end: number;
  value: string;
}

/**
 * Rewrite a root `theme: default|dark` scalar inside one `%%{init: ...}%%`
 * inner object (the text between `init:` and `}%%`). Nested section objects
 * are skipped via brace-depth tracking; quotes and escapes are respected.
 */
function rewriteInitInnerTheme(inner: string): string {
  const edits: InitThemeEdit[] = [];
  const n = inner.length;
  let i = 0;
  const skipWs = () => {
    while (i < n && /\s/.test(inner[i])) i++;
  };
  skipWs();
  if (inner[i] !== '{') return inner;
  i++;
  while (i < n) {
    skipWs();
    if (i >= n || inner[i] === '}') break;
    const keyStart = i;
    let key = '';
    if (inner[i] === '"' || inner[i] === "'") {
      const quote = inner[i++];
      const contentStart = i;
      while (i < n && inner[i] !== quote) {
        if (inner[i] === '\\') i++;
        i++;
      }
      key = inner.slice(contentStart, Math.min(i, n));
      if (i < n) i++;
    } else {
      while (i < n && !/[\s,:{}[\]]/.test(inner[i])) i++;
      key = inner.slice(keyStart, i);
    }
    skipWs();
    if (i >= n || inner[i] !== ':') {
      if (i === keyStart) i++;
      continue;
    }
    i++;
    skipWs();
    const valueStart = i;
    if (i < n && (inner[i] === '{' || inner[i] === '[')) {
      const stack: string[] = [];
      let quote: string | null = null;
      while (i < n) {
        const ch = inner[i];
        if (quote) {
          if (ch === '\\') {
            i += 2;
            continue;
          }
          if (ch === quote) quote = null;
          i++;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          i++;
          continue;
        }
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if (ch === '}' || ch === ']') {
          stack.pop();
          i++;
          if (stack.length === 0) break;
          continue;
        }
        i++;
      }
    } else {
      let quote: string | null = null;
      while (i < n) {
        const ch = inner[i];
        if (quote) {
          if (ch === '\\') {
            i += 2;
            continue;
          }
          if (ch === quote) quote = null;
          i++;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          i++;
          continue;
        }
        if (ch === ',' || ch === '}') break;
        i++;
      }
    }
    const valueEnd = i;
    const rawSegment = inner.slice(valueStart, valueEnd);
    const leading = rawSegment.length - rawSegment.trimStart().length;
    const trailing = rawSegment.length - rawSegment.trimEnd().length;
    let tokenStart = valueStart + leading;
    let tokenEnd = valueEnd - trailing;
    let rawValue = inner.slice(tokenStart, tokenEnd);
    if (
      rawValue.length >= 2 &&
      (rawValue[0] === '"' || rawValue[0] === "'") &&
      rawValue[rawValue.length - 1] === rawValue[0]
    ) {
      tokenStart++;
      tokenEnd--;
      rawValue = rawValue.slice(1, -1);
    }
    if (key === 'theme' && (rawValue === 'default' || rawValue === 'dark')) {
      edits.push({
        start: tokenStart,
        end: tokenEnd,
        value: rawValue === 'default' ? 'classic' : 'classic-dark',
      });
    }
    if (i < n && inner[i] === ',') {
      i++;
      continue;
    }
    if (i < n && inner[i] === '}') break;
    if (i === keyStart) i++;
  }
  if (edits.length === 0) return inner;
  let out = inner;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    out = out.slice(0, edit.start) + edit.value + out.slice(edit.end);
  }
  return out;
}

/** Rewrite root legacy init-directive themes while preserving line count. */
function migrateInitDirectiveThemes(content: string): string {
  const directiveRe = /%%\{\s*init\s*:/gi;
  let result = '';
  let last = 0;
  let replaced = false;
  let match: RegExpExecArray | null;
  while ((match = directiveRe.exec(content)) !== null) {
    const innerStart = match.index + match[0].length;
    const closeIndex = content.indexOf('}%%', innerStart);
    if (closeIndex === -1) break;
    const inner = content.slice(innerStart, closeIndex);
    const rewritten = rewriteInitInnerTheme(inner);
    if (rewritten !== inner) {
      result += content.slice(last, innerStart) + rewritten;
      last = closeIndex;
      replaced = true;
    }
    directiveRe.lastIndex = closeIndex + 3;
  }
  return replaced ? result + content.slice(last) : content;
}

/**
 * Rewrite persisted v12 theme identities inside a content string. Literal and
 * line-preserving only:
 * - `%% @theme mermaid-default|mermaid-dark` comments → classic pair
 * - frontmatter `config.theme: default|dark` (quoted or bare) → classic pair
 * - root `theme: default|dark` inside `%%{init: ...}%%` directives → classic pair
 * Other config keys (legacy `look`, `themeCSS`, custom `themeVariables`) and
 * nested section `theme` keys stay untouched for the render normalizer.
 */
function migrateThemeContent(content: string): string {
  if (typeof content !== 'string' || content.length === 0) {
    return content;
  }

  const result = migrateInitDirectiveThemes(
    content.replace(
      /(%%\s*@theme\s+)(mermaid-default|mermaid-dark)(?=\s|$)/g,
      (_match, prefix: string, id: string) => `${prefix}${migrateLegacyThemeId(id)}`
    )
  );

  const lines = result.split('\n');
  // Frontmatter starts at line 0, or after leading `%%` comment lines (the
  // app emits the theme comment either above or below the frontmatter).
  let openIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === '---') {
      openIndex = i;
      break;
    }
    if (trimmed === '' || trimmed.startsWith('%%')) {
      continue;
    }
    break;
  }
  if (openIndex === -1) {
    return result;
  }

  let closingIndex = -1;
  for (let i = openIndex + 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      closingIndex = i;
      break;
    }
  }
  if (closingIndex === -1) {
    return result;
  }

  let changed = false;
  let inConfig = false;
  let configIndent = 0;
  let childIndent: number | null = null;

  for (let i = openIndex + 1; i < closingIndex; i++) {
    const rawLine = lines[i];
    const hasCR = rawLine.endsWith('\r');
    const line = hasCR ? rawLine.slice(0, -1) : rawLine;
    const trimmed = line.trim();

    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    const indent = line.length - line.trimStart().length;

    if (inConfig) {
      if (indent <= configIndent) {
        inConfig = false;
        childIndent = null;
      } else {
        if (childIndent === null) {
          childIndent = indent;
        }
        if (indent === childIndent) {
          const themeMatch = line.match(
            /^(\s*theme\s*:\s*)(['"]?)(default|dark)(['"]?)(\s*(?:#.*)?)$/
          );
          if (themeMatch) {
            const mapped = themeMatch[3] === 'default' ? 'classic' : 'classic-dark';
            lines[i] =
              `${themeMatch[1]}${themeMatch[2]}${mapped}${themeMatch[4]}${themeMatch[5]}${hasCR ? '\r' : ''}`;
            changed = true;
          }
        }
        continue;
      }
    }

    const configMatch = line.match(/^(\s*)config\s*:\s*(?:#.*)?$/);
    if (configMatch) {
      inConfig = true;
      configIndent = configMatch[1].length;
      childIndent = null;
    }
  }

  return changed ? lines.join('\n') : result;
}

/**
 * One-time migration of persisted legacy (v12 meaning) theme identities to the
 * v13 classic pair. Gated by `settings.themeMigrationVersion`: once the marker
 * is stored, later loads never rewrite identities written after it.
 */
async function applyThemeIdentityMigration(data: DBData): Promise<boolean> {
  const settings = data.settings ?? (data.settings = migrateSettings({}));
  if ((settings.themeMigrationVersion ?? 0) >= THEME_MIGRATION_VERSION) {
    return false;
  }

  for (const diagram of data.diagrams ?? []) {
    if (typeof diagram.themeId === 'string') {
      diagram.themeId = migrateLegacyThemeId(diagram.themeId);
    }
    if (typeof diagram.content === 'string') {
      diagram.content = migrateThemeContent(diagram.content);
    }
  }

  for (const version of data.versions ?? []) {
    if (typeof version.content === 'string') {
      version.content = migrateThemeContent(version.content);
    }
  }

  for (const template of data.userTemplates ?? []) {
    if (typeof template.content === 'string') {
      template.content = migrateThemeContent(template.content);
    }
  }

  try {
    const storedDefaultTheme = localStorage.getItem(DEFAULT_THEME_STORAGE_KEY);
    if (storedDefaultTheme) {
      const mapped = migrateLegacyThemeId(storedDefaultTheme);
      if (mapped !== storedDefaultTheme) {
        localStorage.setItem(DEFAULT_THEME_STORAGE_KEY, mapped);
      }
    }
  } catch (error) {
    log.warn('Failed to migrate the stored default theme key:', error);
  }

  settings.themeMigrationVersion = THEME_MIGRATION_VERSION;
  return true;
}

async function load(): Promise<DBData> {
  if (dataCache) {
    return dataCache;
  }

  try {
    const db = await openDB();
    const data = await new Promise<DBData | undefined>((resolve, reject) => {
      const transaction = db.transaction([STORE_DATA], 'readonly');
      const store = transaction.objectStore(STORE_DATA);
      const request = store.get('main');

      request.onsuccess = () => resolve(request.result as DBData | undefined);
      request.onerror = () => reject(request.error);
    });

    if (data) {
      backfillSeedTagRelations(data);
      if (await applyThemeIdentityMigration(data)) {
        await save(data);
      }
      dataCache = data;
      return data;
    }

    // Migrate from localStorage if IndexedDB is empty
    const migrated = await migrateFromLocalStorage();
    await applyThemeIdentityMigration(migrated);
    dataCache = migrated;
    await save(migrated);
    return migrated;
  } catch (error) {
    log.error('IndexedDB error, falling back to localStorage:', error);
    // Fallback to localStorage if IndexedDB fails
    const fallback = await getFromLocalStorageFallback();
    if (await applyThemeIdentityMigration(fallback)) {
      await save(fallback);
    }
    dataCache = fallback;
    return fallback;
  }
}

/**
 * Save data to IndexedDB
 */
async function save(data: DBData): Promise<void> {
  dataCache = data;

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_DATA], 'readwrite');
      const store = transaction.objectStore(STORE_DATA);
      const request = store.put(data, 'main');

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    log.error('IndexedDB save failed, saving to localStorage:', error);
    // Fallback to localStorage
    saveToLocalStorageFallback(data);
  }
}

/**
 * Rebuild legacy settings with defaults for missing fields.
 *
 * Single source of truth shared by migrateFromLocalStorage and
 * getFromLocalStorageFallback — the previous duplicated whitelists silently
 * DROPPED seenReleaseNotesVersion and lastOpenDiagramId on every migration
 * (audit constat 5), so keep every AppSettings field carried over here.
 */
function migrateSettings(parsed: Partial<DBData>): DBData['settings'] {
  return {
    theme: parsed.settings?.theme ?? 'light',
    language: parsed.settings?.language ?? 'en',
    ai_api_key: parsed.settings?.ai_api_key ?? '',
    ai_base_url: parsed.settings?.ai_base_url ?? '',
    ai_model: parsed.settings?.ai_model ?? 'gemma-4-E2B-it-mermaid-q4f16_1-MLC',
    _encryptedKey: parsed.settings?._encryptedKey,
    seenReleaseNotesVersion: parsed.settings?.seenReleaseNotesVersion,
    lastOpenDiagramId: parsed.settings?.lastOpenDiagramId,
    themeMigrationVersion: parsed.settings?.themeMigrationVersion,
  };
}

/**
 * Migrate data from localStorage to IndexedDB
 */
async function migrateFromLocalStorage(): Promise<DBData> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DBData>;
      // Apply migrations - only set defaults if values don't exist
      const migrated: DBData = {
        folders: parsed.folders ?? [],
        diagrams: parsed.diagrams ?? [],
        versions: parsed.versions ?? [],
        tags: parsed.tags ?? [],
        diagramTags: parsed.diagramTags ?? [],
        settings: migrateSettings(parsed),
        userTemplates: parsed.userTemplates ?? [],
      };
      log.info('Migrated data from localStorage to IndexedDB');
      return migrated;
    }
  } catch (error) {
    log.warn('Failed to migrate from localStorage:', error);
  }
  return createFreshData();
}

/**
 * Fallback: Get data from localStorage
 */
async function getFromLocalStorageFallback(): Promise<DBData> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DBData>;
      // Apply migrations - only set defaults if values don't exist
      return {
        folders: parsed.folders ?? [],
        diagrams: parsed.diagrams ?? [],
        versions: parsed.versions ?? [],
        tags: parsed.tags ?? [],
        diagramTags: parsed.diagramTags ?? [],
        settings: migrateSettings(parsed),
        userTemplates: parsed.userTemplates ?? [],
      };
    }
  } catch (error) {
    log.warn('Failed to read from localStorage fallback:', error);
  }
  return createFreshData();
}

/**
 * Fallback: Save data to localStorage
 */
function saveToLocalStorageFallback(data: DBData): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
  } catch (error) {
    log.warn('Failed to save to localStorage fallback:', error);
  }
}

/**
 * Create fresh default data
 */
function createFreshData(): DBData {
  const welcomeId = generateSecureId();
  const architectureTagId = generateSecureId();
  const workflowTagId = generateSecureId();
  const draftTagId = generateSecureId();
  return {
    folders: [],
    diagrams: [
      {
        id: welcomeId,
        title: 'Welcome Diagram',
        // Deliberately frontmatter-free (critique iter-9 P0): the visual
        // editor's parse path rejects this seed's `config:\n theme: base`
        // header, so a first-time user's very first "show me" tap died in a
        // raw parser dump. Seed content must render everywhere unconditionally.
        content: `flowchart TD
    A([Start]) --> B{Is it working?}
    B -->|Yes| C[🎉 Great!]
    B -->|No| D[Debug it]
    D --> B
    C --> E([End])`,
        folder_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    versions: [],
    tags: [
      { id: architectureTagId, name: 'architecture', color: '#3b82f6' },
      { id: workflowTagId, name: 'workflow', color: '#22c55e' },
      { id: draftTagId, name: 'draft', color: '#f59e0b' },
    ],
    // Two seeded relations: a first click on a tag chip must filter to a
    // non-empty list — an empty result on first touch reads as a bug
    // (critique iter-4 P2).
    diagramTags: [
      { diagram_id: welcomeId, tag_id: architectureTagId },
      { diagram_id: welcomeId, tag_id: workflowTagId },
    ],
    settings: {
      theme: 'light',
      language: 'en',
      ai_api_key: '',
      ai_base_url: '',
      ai_model: 'gemma-4-E2B-it-mermaid-q4f16_1-MLC',
      seenReleaseNotesVersion: undefined,
    },
    userTemplates: [],
  };
}

export function clearCache() {
  dataCache = null;
}

function uid() {
  return generateSecureId();
}

// ===== Folders =====
export async function getFolders(): Promise<Folder[]> {
  return (await load()).folders;
}

export async function createFolder(name: string, parent_id: string | null = null): Promise<Folder> {
  const data = await load();
  const f: Folder = { id: uid(), name, parent_id, created_at: new Date().toISOString() };
  data.folders.push(f);
  await save(data);
  return f;
}

export async function updateFolder(id: string, name: string): Promise<void> {
  const data = await load();
  const f = data.folders.find(f => f.id === id);
  if (f) {
    f.name = name;
    await save(data);
  }
}

/**
 * Delete a single folder and splice its contents upward: child folders are
 * re-parented to the deleted folder's parent and its diagrams follow, so
 * nothing is destroyed and no dangling folder_id survives. The previous
 * version deleted direct child folders while leaving their diagrams pointing
 * at them (audit constat 3).
 */
export async function deleteFolder(id: string): Promise<void> {
  const data = await load();
  const parentId = data.folders.find(f => f.id === id)?.parent_id ?? null;
  data.folders = data.folders
    .filter(f => f.id !== id)
    .map(f => (f.parent_id === id ? { ...f, parent_id: parentId } : f));
  data.diagrams = data.diagrams.map(d => (d.folder_id === id ? { ...d, folder_id: parentId } : d));
  await save(data);
}

// ===== Diagrams =====
export async function getDiagrams(): Promise<Diagram[]> {
  return (await load()).diagrams;
}

export async function getDiagram(id: string): Promise<Diagram | undefined> {
  return (await load()).diagrams.find(d => d.id === id);
}

export async function createDiagram(
  title: string,
  content = `flowchart TD
    A --> B`,
  folder_id: string | null = null
): Promise<Diagram> {
  const data = await load();
  // Don't add theme: base frontmatter - let templates use Mermaid's default theme
  // which has better support for all diagram types (ER, state, journey, etc.)
  const d: Diagram = {
    id: uid(),
    title,
    content,
    folder_id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  data.diagrams.push(d);
  await save(data);
  return d;
}

export async function updateDiagram(id: string, updates: Partial<Diagram>): Promise<void> {
  const data = await load();
  const d = data.diagrams.find(d => d.id === id);
  if (d) {
    Object.assign(d, updates, { updated_at: new Date().toISOString() });
    await save(data);
  }
}

export async function deleteDiagram(id: string): Promise<void> {
  const data = await load();
  data.diagrams = data.diagrams.filter(d => d.id !== id);
  data.versions = data.versions.filter(v => v.diagram_id !== id);
  data.diagramTags = data.diagramTags.filter(dt => dt.diagram_id !== id);
  await save(data);
}

export async function deleteDiagrams(ids: string[]): Promise<void> {
  const data = await load();
  data.diagrams = data.diagrams.filter(d => !ids.includes(d.id));
  data.versions = data.versions.filter(v => !ids.includes(v.diagram_id));
  data.diagramTags = data.diagramTags.filter(dt => !ids.includes(dt.diagram_id));
  await save(data);
}

export async function moveDiagramsToFolder(
  diagramIds: string[],
  folderId: string | null
): Promise<void> {
  const data = await load();

  diagramIds.forEach(id => {
    const diagram = data.diagrams.find(d => d.id === id);
    if (diagram) {
      diagram.folder_id = folderId;
      diagram.updated_at = new Date().toISOString();
    }
  });

  await save(data);
}

// ===== Versions =====
export async function getVersions(diagram_id: string): Promise<DiagramVersion[]> {
  const data = await load();
  return data.versions
    .filter(v => v.diagram_id === diagram_id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function saveVersion(
  diagram_id: string,
  content: string,
  label = ''
): Promise<DiagramVersion> {
  const data = await load();
  const v: DiagramVersion = {
    id: uid(),
    diagram_id,
    content,
    label,
    created_at: new Date().toISOString(),
  };
  data.versions.push(v);
  const all = data.versions.filter(x => x.diagram_id === diagram_id);
  if (all.length > 50) {
    const oldest = all.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    )[0];
    data.versions = data.versions.filter(x => x.id !== oldest.id);
  }
  await save(data);
  return v;
}

// ===== Tags =====
export async function getTags(): Promise<Tag[]> {
  return (await load()).tags;
}

export async function getDiagramTags(diagram_id: string): Promise<Tag[]> {
  const data = await load();
  const ids = data.diagramTags.filter(dt => dt.diagram_id === diagram_id).map(dt => dt.tag_id);
  return data.tags.filter(t => ids.includes(t.id));
}

/** Full tag↔diagram relation list — lets the sidebar filter by tag without N calls. */
export async function getAllDiagramTags(): Promise<{ diagram_id: string; tag_id: string }[]> {
  return (await load()).diagramTags;
}

export async function toggleDiagramTag(diagram_id: string, tag_id: string): Promise<void> {
  const data = await load();
  const idx = data.diagramTags.findIndex(
    dt => dt.diagram_id === diagram_id && dt.tag_id === tag_id
  );
  if (idx >= 0) {
    data.diagramTags.splice(idx, 1);
  } else {
    data.diagramTags.push({ diagram_id, tag_id });
  }
  await save(data);
}

export async function createTag(name: string, color: string): Promise<Tag> {
  const data = await load();
  const t: Tag = { id: uid(), name, color };
  data.tags.push(t);
  await save(data);
  return t;
}

export async function deleteTag(id: string): Promise<void> {
  const data = await load();
  data.tags = data.tags.filter(t => t.id !== id);
  data.diagramTags = data.diagramTags.filter(dt => dt.tag_id !== id);
  await save(data);
}

export async function getDiagramsForTag(tag_id: string): Promise<string[]> {
  return (await load()).diagramTags.filter(dt => dt.tag_id === tag_id).map(dt => dt.diagram_id);
}

// ===== User Templates =====
export async function getUserTemplates(): Promise<UserTemplate[]> {
  return (await load()).userTemplates;
}

export async function saveUserTemplate(
  t: Omit<UserTemplate, 'id' | 'created_at'>
): Promise<UserTemplate> {
  const data = await load();
  const ut: UserTemplate = { ...t, id: uid(), created_at: new Date().toISOString() };
  data.userTemplates.push(ut);
  await save(data);
  return ut;
}

export async function deleteUserTemplate(id: string): Promise<void> {
  const data = await load();
  data.userTemplates = data.userTemplates.filter(t => t.id !== id);
  await save(data);
}

// ===== Settings =====
export async function getSettings(): Promise<AppSettings> {
  const db = await load();
  const settings = { ...db.settings };

  // Drop the legacy ai_provider field (pre-WebGPU cloud providers)
  if ((settings as any).ai_provider !== undefined) {
    log.info('Removing legacy ai_provider from settings');
    delete (settings as any).ai_provider;
    Reflect.deleteProperty(db.settings, 'ai_provider');
    await save(db);
  }

  // Migrate legacy plaintext API key if present
  if (settings.ai_api_key && !settings._encryptedKey) {
    const plaintextKey = settings.ai_api_key;
    const encryptedKey = await encrypt(plaintextKey);

    db.settings._encryptedKey = encryptedKey;
    delete db.settings.ai_api_key;

    settings._encryptedKey = encryptedKey;
    delete settings.ai_api_key;

    await save(db);
  }

  // Decrypt API key if encrypted version exists
  if (settings._encryptedKey) {
    settings.ai_api_key = await decrypt(settings._encryptedKey);
    delete settings._encryptedKey;
  }

  const { _encryptedKey, ...cleanSettings } = settings;
  return cleanSettings;
}

export async function updateSettings(updates: Partial<AppSettings>): Promise<void> {
  const db = await load();

  // Encrypt API key if provided
  if (updates.ai_api_key !== undefined) {
    db.settings._encryptedKey = await encrypt(updates.ai_api_key);
  }

  // Apply all updates EXCEPT ai_api_key (which should only be stored as _encryptedKey)

  const { ai_api_key, ...safeUpdates } = updates;
  Object.assign(db.settings, safeUpdates);

  // Ensure ai_api_key is not stored in the database (only _encryptedKey)
  if ('ai_api_key' in db.settings) {
    delete db.settings.ai_api_key;
  }

  await save(db);
}

// ===== Backup / Import =====
function migrateImportedDiagram(diagram: Diagram): Diagram {
  const next = { ...diagram };
  if (typeof next.themeId === 'string') {
    next.themeId = migrateLegacyThemeId(next.themeId);
  }
  if (typeof next.content === 'string') {
    next.content = migrateThemeContent(next.content);
  }
  return next;
}

function migrateImportedVersion(version: DiagramVersion): DiagramVersion {
  const next = { ...version };
  if (typeof next.content === 'string') {
    next.content = migrateThemeContent(next.content);
  }
  return next;
}

function migrateImportedTemplate(template: UserTemplate): UserTemplate {
  const next = { ...template };
  if (typeof next.content === 'string') {
    next.content = migrateThemeContent(next.content);
  }
  return next;
}

export async function exportBackup(): Promise<BackupData> {
  const db = await load();
  // Strip sensitive encrypted API key from exports for security
  const { _encryptedKey, ai_api_key, ...safeSettings } = db.settings;
  return {
    version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    folders: db.folders,
    diagrams: db.diagrams,
    versions: db.versions,
    tags: db.tags,
    diagramTags: db.diagramTags,
    userTemplates: db.userTemplates,
    settings: safeSettings,
  };
}

export async function importBackup(
  data: BackupData
): Promise<{ diagrams: number; folders: number }> {
  const db = await load();
  const migrateLegacyRecords = (data.version ?? 1) < BACKUP_VERSION;
  const existingDiagramIds = new Set(db.diagrams.map(d => d.id));
  const existingFolderIds = new Set(db.folders.map(f => f.id));

  let dCount = 0;
  let fCount = 0;

  for (const f of data.folders) {
    if (!existingFolderIds.has(f.id)) {
      db.folders.push(f);
      existingFolderIds.add(f.id);
      fCount++;
    }
  }

  for (const d of data.diagrams) {
    if (!existingDiagramIds.has(d.id)) {
      const imported = migrateLegacyRecords ? migrateImportedDiagram(d) : d;
      db.diagrams.push(imported);
      existingDiagramIds.add(d.id);
      dCount++;
    }
  }

  for (const v of data.versions) {
    if (!db.versions.some(x => x.id === v.id)) {
      db.versions.push(migrateLegacyRecords ? migrateImportedVersion(v) : v);
    }
  }

  for (const t of data.tags) {
    if (!db.tags.some(x => x.id === t.id)) {
      db.tags.push(t);
    }
  }

  for (const dt of data.diagramTags) {
    if (!db.diagramTags.some(x => x.diagram_id === dt.diagram_id && x.tag_id === dt.tag_id)) {
      db.diagramTags.push(dt);
    }
  }

  if (data.userTemplates) {
    for (const ut of data.userTemplates) {
      if (!db.userTemplates.some(x => x.id === ut.id)) {
        db.userTemplates.push(migrateLegacyRecords ? migrateImportedTemplate(ut) : ut);
      }
    }
  }

  // Import settings if present in backup
  if (data.settings) {
    // Merge settings - preserve encrypted API key from backup if available
    if (data.settings._encryptedKey) {
      db.settings._encryptedKey = data.settings._encryptedKey;
    }
    // Import other settings
    db.settings.theme = data.settings.theme;
    db.settings.language = data.settings.language;
    db.settings.ai_base_url = data.settings.ai_base_url ?? '';
    db.settings.ai_model = data.settings.ai_model ?? '';
  }

  await save(db);
  return { diagrams: dCount, folders: fCount };
}
