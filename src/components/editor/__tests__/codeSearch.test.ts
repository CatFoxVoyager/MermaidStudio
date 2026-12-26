import { describe, it, expect, afterEach } from 'vitest';
import { EditorState, EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { history, undo } from '@codemirror/commands';
import {
  MAX_MATCH_COUNT,
  MAX_PREFILL_LENGTH,
  createHiddenSearchExtension,
  extractSelectionPrefill,
  buildSearchQuery,
  computeMatchStats,
  formatMatchCounter,
  syncSearchQuery,
  clearSearchState,
  goToNextMatch,
  goToPreviousMatch,
  replaceCurrentMatch,
  replaceAllMatches,
  type CodeSearchOptions,
} from '../codeSearch';

const baseOptions: CodeSearchOptions = {
  search: '',
  replace: '',
  caseSensitive: false,
  wholeWord: false,
  regexp: false,
};

function createTestView(doc: string, selection?: { anchor: number; head?: number }): EditorView {
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const state = EditorState.create({
    doc,
    selection: selection
      ? EditorSelection.single(selection.anchor, selection.head ?? selection.anchor)
      : undefined,
    extensions: [history(), createHiddenSearchExtension()],
  });
  return new EditorView({ state, parent });
}

describe('codeSearch', () => {
  const views: EditorView[] = [];

  afterEach(() => {
    while (views.length > 0) {
      const view = views.pop()!;
      const parent = view.dom.parentElement;
      view.destroy();
      parent?.remove();
    }
  });

  it('computes match stats accurately for case-insensitive, case-sensitive, whole-word, and valid regex queries', () => {
    const doc = 'foo Foo foobar foo';
    // Select second "Foo" at [4, 7]
    const state = EditorState.create({
      doc,
      selection: EditorSelection.single(4, 7),
    });

    expect(computeMatchStats(state, { ...baseOptions, search: 'foo' })).toEqual({
      total: 4,
      capped: false,
      activeIndex: 2,
      invalidRegex: false,
    });

    expect(
      computeMatchStats(state, { ...baseOptions, search: 'Foo', caseSensitive: true })
    ).toEqual({
      total: 1,
      capped: false,
      activeIndex: 1,
      invalidRegex: false,
    });

    expect(computeMatchStats(state, { ...baseOptions, search: 'foo', wholeWord: true })).toEqual({
      total: 3,
      capped: false,
      activeIndex: 2,
      invalidRegex: false,
    });

    expect(computeMatchStats(state, { ...baseOptions, search: 'foo\\w*', regexp: true })).toEqual({
      total: 4,
      capped: false,
      activeIndex: 2,
      invalidRegex: false,
    });
  });

  it('handles invalid regular expressions safely without throwing, clears highlights, and refuses replace', () => {
    const doc = 'alpha beta alpha';
    const view = createTestView(doc);
    views.push(view);

    // First sync a valid query so highlights exist
    syncSearchQuery(view, { ...baseOptions, search: 'alpha' }, false);
    expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBeGreaterThan(0);

    for (const badPattern of ['[abc', '(unclosed']) {
      const invalidOpts: CodeSearchOptions = {
        ...baseOptions,
        search: badPattern,
        replace: 'X',
        regexp: true,
      };
      expect(() => buildSearchQuery(invalidOpts)).not.toThrow();
      expect(computeMatchStats(view.state, invalidOpts)).toEqual({
        total: 0,
        capped: false,
        activeIndex: 0,
        invalidRegex: true,
      });

      const syncedStats = syncSearchQuery(view, invalidOpts, true);
      expect(syncedStats.invalidRegex).toBe(true);
      expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBe(0);

      expect(replaceCurrentMatch(view, invalidOpts)).toBe(false);
      expect(replaceAllMatches(view, invalidOpts)).toBe(false);
      expect(view.state.doc.toString()).toBe(doc);
    }
  });

  it('caps match counts at 999+ and formats counters cleanly', () => {
    const repeated = Array.from({ length: MAX_MATCH_COUNT + 25 }, () => 'a').join(' ');
    const stateOnFirst = EditorState.create({
      doc: repeated,
      selection: EditorSelection.single(0, 1),
    });
    const stateNotOnMatch = EditorState.create({
      doc: repeated,
      selection: EditorSelection.single(1, 1),
    });

    const cappedOnFirst = computeMatchStats(stateOnFirst, { ...baseOptions, search: 'a' });
    expect(cappedOnFirst).toEqual({
      total: MAX_MATCH_COUNT,
      capped: true,
      activeIndex: 1,
      invalidRegex: false,
    });
    expect(formatMatchCounter(cappedOnFirst)).toBe('1 / 999+');

    const cappedNoActive = computeMatchStats(stateNotOnMatch, { ...baseOptions, search: 'a' });
    expect(cappedNoActive).toEqual({
      total: MAX_MATCH_COUNT,
      capped: true,
      activeIndex: 0,
      invalidRegex: false,
    });
    expect(formatMatchCounter(cappedNoActive)).toBe('0 / 999+');

    expect(
      formatMatchCounter({ total: 0, capped: false, activeIndex: 0, invalidRegex: false })
    ).toBe('0');
    expect(
      formatMatchCounter({ total: 12, capped: false, activeIndex: 2, invalidRegex: false })
    ).toBe('2 / 12');
  });

  it('extracts single-line selections up to 200 characters and ignores empty, multiline, or >200-char selections', () => {
    const exact200 = 'x'.repeat(MAX_PREFILL_LENGTH);
    const over200 = 'x'.repeat(MAX_PREFILL_LENGTH + 1);

    expect(
      extractSelectionPrefill(
        EditorState.create({ doc: 'hello world', selection: EditorSelection.single(0, 0) })
      )
    ).toBeNull();

    expect(
      extractSelectionPrefill(
        EditorState.create({ doc: 'hello world', selection: EditorSelection.single(0, 5) })
      )
    ).toBe('hello');

    expect(
      extractSelectionPrefill(
        EditorState.create({
          doc: exact200,
          selection: EditorSelection.single(0, MAX_PREFILL_LENGTH),
        })
      )
    ).toBe(exact200);

    expect(
      extractSelectionPrefill(
        EditorState.create({
          doc: over200,
          selection: EditorSelection.single(0, MAX_PREFILL_LENGTH + 1),
        })
      )
    ).toBeNull();

    expect(
      extractSelectionPrefill(
        EditorState.create({ doc: 'line1\nline2', selection: EditorSelection.single(0, 11) })
      )
    ).toBeNull();

    expect(
      extractSelectionPrefill(
        EditorState.create({ doc: 'line1\rline2', selection: EditorSelection.single(0, 11) })
      )
    ).toBeNull();
  });

  it('highlights matches via hidden panel without visible CM6 form, supports nav/clear, and makes replaceAll single-step undoable', () => {
    const doc = 'A --> B\nB --> C\nB --> D';
    const view = createTestView(doc);
    views.push(view);

    const opts: CodeSearchOptions = { ...baseOptions, search: 'B', replace: 'NodeX' };
    const stats = syncSearchQuery(view, opts, true);
    expect(stats.total).toBe(3);
    expect(stats.activeIndex).toBe(1);

    // Hidden panel must not render a visible native CM6 search form
    expect(view.dom.querySelector('.cm-search')).toBeNull();
    expect(view.dom.querySelector('[main-field]')).toBeNull();
    expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBeGreaterThan(0);

    // Next / Previous navigation
    expect(goToNextMatch(view)).toBe(true);
    expect(computeMatchStats(view.state, opts).activeIndex).toBe(2);
    expect(goToPreviousMatch(view)).toBe(true);
    expect(computeMatchStats(view.state, opts).activeIndex).toBe(1);

    // Replace current match replaces the active occurrence and advances
    expect(replaceCurrentMatch(view, opts)).toBe(true);
    expect(view.state.doc.toString()).toBe('A --> NodeX\nB --> C\nB --> D');
    expect(computeMatchStats(view.state, opts).total).toBe(2);

    // Undo single replace to restore doc
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(doc);

    // Replace all replaces every match in one transaction undoable in a single undo step
    expect(replaceAllMatches(view, opts)).toBe(true);
    expect(view.state.doc.toString()).toBe('A --> NodeX\nNodeX --> C\nNodeX --> D');

    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(doc);

    // Clear search removes highlights
    clearSearchState(view);
    expect(view.dom.querySelectorAll('.cm-searchMatch').length).toBe(0);
  });
});
