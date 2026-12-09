import {
  SearchQuery,
  setSearchQuery,
  getSearchQuery,
  openSearchPanel,
  closeSearchPanel,
  searchPanelOpen,
  findNext,
  findPrevious,
  replaceNext,
  replaceAll,
  search,
} from '@codemirror/search';
import { EditorSelection, type EditorState, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

export const MAX_PREFILL_LENGTH = 200;
export const MAX_MATCH_COUNT = 999;

export interface CodeSearchOptions {
  search: string;
  replace: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regexp: boolean;
}

export interface MatchStats {
  total: number;
  capped: boolean;
  activeIndex: number;
  invalidRegex: boolean;
}

const EMPTY_STATS: MatchStats = {
  total: 0,
  capped: false,
  activeIndex: 0,
  invalidRegex: false,
};

/**
 * Registers `@codemirror/search` with a hidden panel element so CodeMirror's
 * native `.cm-searchMatch` / `.cm-searchMatch-selected` highlighter runs
 * without ever showing CodeMirror's built-in DOM form or stealing focus from
 * our React `CodeSearchBar` inputs (no `[main-field]` attribute).
 */
export function createHiddenSearchExtension(): Extension {
  return search({
    createPanel: () => {
      const dom = document.createElement('div');
      dom.style.display = 'none';
      dom.setAttribute('aria-hidden', 'true');
      return { dom };
    },
  });
}

/**
 * Returns the active single-line selection text up to MAX_PREFILL_LENGTH chars
 * to prefill the Find input on open; returns null for empty, multiline, or
 * overly long selections.
 */
export function extractSelectionPrefill(state: EditorState): string | null {
  const { from, to } = state.selection.main;
  if (from === to) {
    return null;
  }
  const length = to - from;
  if (length > MAX_PREFILL_LENGTH) {
    return null;
  }
  const text = state.sliceDoc(from, to);
  if (text.includes('\n') || text.includes('\r')) {
    return null;
  }
  return text;
}

export function buildSearchQuery(options: CodeSearchOptions): {
  query: SearchQuery;
  invalidRegex: boolean;
} {
  try {
    const query = new SearchQuery({
      search: options.search,
      replace: options.replace,
      caseSensitive: options.caseSensitive,
      wholeWord: options.wholeWord,
      regexp: options.regexp,
      literal: !options.regexp,
    });
    const invalidRegex = options.regexp && options.search.length > 0 && !query.valid;
    return { query, invalidRegex };
  } catch {
    return {
      query: new SearchQuery({ search: '' }),
      invalidRegex: options.regexp && options.search.length > 0,
    };
  }
}

export function computeMatchStats(state: EditorState, options: CodeSearchOptions): MatchStats {
  if (options.search.length === 0) {
    return { ...EMPTY_STATS };
  }

  const { query, invalidRegex } = buildSearchQuery(options);
  if (invalidRegex || !query.valid) {
    return {
      total: 0,
      capped: false,
      activeIndex: 0,
      invalidRegex,
    };
  }

  const sel = state.selection.main;
  let total = 0;
  let activeIndex = 0;
  let capped = false;

  try {
    const cursor = query.getCursor(state);
    while (true) {
      const step = cursor.next();
      if (step.done) {
        break;
      }
      total += 1;
      if (total > MAX_MATCH_COUNT) {
        capped = true;
        total = MAX_MATCH_COUNT;
        break;
      }
      if (activeIndex === 0 && step.value.from === sel.from && step.value.to === sel.to) {
        activeIndex = total;
      }
    }
  } catch {
    return {
      total: 0,
      capped: false,
      activeIndex: 0,
      invalidRegex: options.regexp,
    };
  }

  return {
    total,
    capped,
    activeIndex,
    invalidRegex: false,
  };
}

export function formatMatchCounter(stats: MatchStats): string {
  if (stats.total === 0) {
    return '0';
  }
  return `${stats.activeIndex} / ${stats.capped ? `${MAX_MATCH_COUNT}+` : stats.total}`;
}

function findFirstMatchFrom(
  state: EditorState,
  query: SearchQuery,
  startPos: number
): { from: number; to: number } | null {
  try {
    const fromCursor = query.getCursor(state, startPos);
    const nextStep = fromCursor.next();
    if (!nextStep.done) {
      return { from: nextStep.value.from, to: nextStep.value.to };
    }
    if (startPos > 0) {
      const wrapCursor = query.getCursor(state, 0, startPos);
      const wrapStep = wrapCursor.next();
      if (!wrapStep.done) {
        return { from: wrapStep.value.from, to: wrapStep.value.to };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function syncSearchQuery(
  view: EditorView,
  options: CodeSearchOptions,
  jumpToMatch = false
): MatchStats {
  if (!searchPanelOpen(view.state)) {
    openSearchPanel(view);
  }

  if (options.search.length === 0) {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) });
    return { ...EMPTY_STATS };
  }

  const { query, invalidRegex } = buildSearchQuery(options);
  if (invalidRegex || !query.valid) {
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) });
    return {
      total: 0,
      capped: false,
      activeIndex: 0,
      invalidRegex,
    };
  }

  view.dispatch({ effects: setSearchQuery.of(query) });
  const stats = computeMatchStats(view.state, options);

  if (jumpToMatch && stats.total > 0 && stats.activeIndex === 0) {
    const target = findFirstMatchFrom(view.state, query, view.state.selection.main.from);
    if (target) {
      view.dispatch({
        selection: EditorSelection.range(target.from, target.to),
        scrollIntoView: true,
      });
      return computeMatchStats(view.state, options);
    }
  }

  return stats;
}

export function clearSearchState(view: EditorView): void {
  view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) });
  if (searchPanelOpen(view.state)) {
    closeSearchPanel(view);
  }
}

export function goToNextMatch(view: EditorView): boolean {
  const query = getSearchQuery(view.state);
  if (!query.valid || query.search.length === 0) {
    return false;
  }
  return findNext(view);
}

export function goToPreviousMatch(view: EditorView): boolean {
  const query = getSearchQuery(view.state);
  if (!query.valid || query.search.length === 0) {
    return false;
  }
  return findPrevious(view);
}

export function replaceCurrentMatch(view: EditorView, options: CodeSearchOptions): boolean {
  if (options.search.length === 0) {
    return false;
  }
  const { query, invalidRegex } = buildSearchQuery(options);
  if (invalidRegex || !query.valid) {
    return false;
  }
  if (!searchPanelOpen(view.state)) {
    openSearchPanel(view);
  }
  view.dispatch({ effects: setSearchQuery.of(query) });
  const stats = computeMatchStats(view.state, options);
  if (stats.total === 0) {
    return false;
  }
  if (stats.activeIndex === 0) {
    findNext(view);
  }
  return replaceNext(view);
}

export function replaceAllMatches(view: EditorView, options: CodeSearchOptions): boolean {
  if (options.search.length === 0) {
    return false;
  }
  const { query, invalidRegex } = buildSearchQuery(options);
  if (invalidRegex || !query.valid) {
    return false;
  }
  if (!searchPanelOpen(view.state)) {
    openSearchPanel(view);
  }
  view.dispatch({ effects: setSearchQuery.of(query) });
  const stats = computeMatchStats(view.state, options);
  if (stats.total === 0) {
    return false;
  }
  return replaceAll(view);
}
