import { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { Decoration, keymap, type DecorationSet } from '@codemirror/view';
import { EditorSelection, EditorState, Prec, StateEffect, StateField } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { undo, defaultKeymap, indentWithTab, redo } from '@codemirror/commands';
import { bracketMatching } from '@codemirror/language';
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint';
import { mermaidLanguage } from '@/lib/mermaid/language';
import { mermaidAutocomplete } from '@/lib/mermaid/autocomplete';
import { detectDiagramType } from '@/lib/mermaid/diagramType';
import {
  registerCodeViewAccessor,
  unregisterCodeViewAccessor,
  registerHistoryCommands,
  unregisterHistoryCommands,
  registerSearchOpener,
  unregisterSearchOpener,
  type SearchOpenOptions,
  type SearchOpener,
} from '@/lib/editor/codeViewRegistry';
import { CodeSearchBar } from './CodeSearchBar';
import {
  createHiddenSearchExtension,
  extractSelectionPrefill,
  syncSearchQuery,
  computeMatchStats,
  clearSearchState,
  goToNextMatch,
  goToPreviousMatch,
  replaceCurrentMatch,
  replaceAllMatches,
  type CodeSearchOptions,
  type MatchStats,
} from './codeSearch';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSave?: () => void;
  theme: 'dark' | 'light';
}

export interface CodeEditorRef {
  getView: () => EditorView | null;
  highlightLine: (line: number) => void;
  scrollToLine: (line: number) => void;
  selectSourceRange: (from: number, to: number) => void;
  openSearch: (options?: SearchOpenOptions) => void;
}

// StateEffects for adding/removing line highlight
const highlightLineEffect = StateEffect.define<number>();
const clearHighlightEffect = StateEffect.define<void>();

// StateField that manages the highlight decoration
const highlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(highlightLineEffect)) {
        const line = effect.value;
        if (line >= 1 && line <= tr.state.doc.lines) {
          const lineInfo = tr.state.doc.line(line);
          const decoration = Decoration.line({
            attributes: { class: 'cm-active-line-highlight' },
          });
          decorations = Decoration.set([decoration.range(lineInfo.from)]);
        }
      }
      if (effect.is(clearHighlightEffect)) {
        decorations = Decoration.none;
      }
    }
    decorations = decorations.map(tr.changes);
    return decorations;
  },
  provide: f => EditorView.decorations.from(f),
});

// Phase 53 (FEAT-02): temporary source-range highlight for preview click-to-source.
const rangeHighlightEffect = StateEffect.define<{ from: number; to: number }>();
const clearRangeHighlightEffect = StateEffect.define<void>();

const rangeHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(rangeHighlightEffect)) {
        const max = tr.state.doc.length;
        const from = Math.max(0, Math.min(effect.value.from, max));
        const to = Math.max(0, Math.min(effect.value.to, max));
        decorations =
          from < to
            ? Decoration.set([
                Decoration.mark({ class: 'cm-source-range-highlight' }).range(from, to),
              ])
            : Decoration.none;
      }
      if (effect.is(clearRangeHighlightEffect)) {
        decorations = Decoration.none;
      }
    }
    return decorations;
  },
  provide: f => EditorView.decorations.from(f),
});

const agentflowLinter = linter(
  async (view): Promise<Diagnostic[]> => {
    const doc = view.state.doc;
    const text = doc.toString();
    if (detectDiagramType(text) !== 'agentflow') {
      return [];
    }
    const { collectAgentflowDiagnostics, mapAgentflowDiagnosticsToCodeMirror } =
      await import('@/lib/mermaid/agentflowDiagnostics');
    const diags = await collectAgentflowDiagnostics(text);
    // Avoid applying stale diagnostics if the document changed while awaiting Mermaid
    if (view.state.doc.toString() !== text) {
      return [];
    }
    return mapAgentflowDiagnosticsToCodeMirror(view.state.doc, diags);
  },
  { delay: 450 }
);

export const CodeEditor = forwardRef<CodeEditorRef, Props>(function CodeEditor(
  { value, onChange, onSave, theme },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const rangeHighlightTimerRef = useRef<number | null>(null);
  // Latest-ref pattern: assign DURING RENDER. CodeMirror's updateListener
  // fires synchronously inside view.dispatch(); syncing these refs in a
  // passive useEffect left a window (render committed, effect not yet run)
  // where a dispatch — e.g. an E2E setCode immediately after a tab switch,
  // or a fast typist — wrote through the PREVIOUS tab's onChange closure,
  // corrupting the wrong tab's content (clobbered again by the value-sync
  // effect). Webkit's slower pipeline hit the window on every run; chromium
  // masked it by winning the race (VAL-02, plan 24-05).
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  // Latest-ref assignment during render is deliberate (VAL-02, see above)
  onChangeRef.current = onChange; // oxlint-disable-line react/refs
  onSaveRef.current = onSave; // oxlint-disable-line react/refs

  const [searchOpen, setSearchOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [searchOptions, setSearchOptions] = useState<CodeSearchOptions>({
    search: '',
    replace: '',
    caseSensitive: false,
    wholeWord: false,
    regexp: false,
  });
  const [matchStats, setMatchStats] = useState<MatchStats>({
    total: 0,
    capped: false,
    activeIndex: 0,
    invalidRegex: false,
  });
  const [focusTarget, setFocusTarget] = useState<'search' | 'replace'>('search');
  const [focusSeq, setFocusSeq] = useState(0);

  const searchOpenRef = useRef(false);
  const showReplaceRef = useRef(false);
  const searchOptionsRef = useRef<CodeSearchOptions>({
    search: '',
    replace: '',
    caseSensitive: false,
    wholeWord: false,
    regexp: false,
  });
  const openSearchRef = useRef<SearchOpener>(() => {});
  const closeSearchRef = useRef<() => void>(() => {});

  const updateMatchStats = useCallback((next: MatchStats) => {
    setMatchStats(prev =>
      prev.total === next.total &&
      prev.capped === next.capped &&
      prev.activeIndex === next.activeIndex &&
      prev.invalidRegex === next.invalidRegex
        ? prev
        : next
    );
  }, []);

  const openSearch = useCallback(
    (options?: SearchOpenOptions) => {
      const view = viewRef.current;
      const prefill = view ? extractSelectionPrefill(view.state) : null;
      const prevOpts = searchOptionsRef.current;
      const nextSearch = prefill !== null ? prefill : prevOpts.search;
      const nextOpts: CodeSearchOptions = { ...prevOpts, search: nextSearch };
      const nextShowReplace = options?.replace
        ? true
        : searchOpenRef.current
          ? showReplaceRef.current
          : false;

      searchOptionsRef.current = nextOpts;
      searchOpenRef.current = true;
      showReplaceRef.current = nextShowReplace;

      setSearchOptions(nextOpts);
      setShowReplace(nextShowReplace);
      setSearchOpen(true);
      setFocusTarget(options?.replace && nextSearch.length > 0 ? 'replace' : 'search');
      setFocusSeq(seq => seq + 1);

      if (view) {
        const stats = syncSearchQuery(view, nextOpts, false);
        updateMatchStats(stats);
      }
    },
    [updateMatchStats]
  );

  const closeSearch = useCallback(() => {
    searchOpenRef.current = false;
    setSearchOpen(false);
    const view = viewRef.current;
    if (view) {
      clearSearchState(view);
      view.focus();
    }
  }, []);

  useEffect(() => {
    openSearchRef.current = openSearch;
    closeSearchRef.current = closeSearch;
  }, [openSearch, closeSearch]);

  const applySearchOptions = useCallback(
    (nextOpts: CodeSearchOptions, jumpToMatch: boolean) => {
      searchOptionsRef.current = nextOpts;
      setSearchOptions(nextOpts);
      const view = viewRef.current;
      if (view) {
        const stats = syncSearchQuery(view, nextOpts, jumpToMatch);
        updateMatchStats(stats);
      }
    },
    [updateMatchStats]
  );

  const handleSearchChange = useCallback(
    (nextSearch: string) => {
      applySearchOptions({ ...searchOptionsRef.current, search: nextSearch }, true);
    },
    [applySearchOptions]
  );

  const handleReplaceChange = useCallback(
    (nextReplace: string) => {
      applySearchOptions({ ...searchOptionsRef.current, replace: nextReplace }, false);
    },
    [applySearchOptions]
  );

  const handleToggleCaseSensitive = useCallback(() => {
    const prev = searchOptionsRef.current;
    applySearchOptions({ ...prev, caseSensitive: !prev.caseSensitive }, true);
  }, [applySearchOptions]);

  const handleToggleWholeWord = useCallback(() => {
    const prev = searchOptionsRef.current;
    applySearchOptions({ ...prev, wholeWord: !prev.wholeWord }, true);
  }, [applySearchOptions]);

  const handleToggleRegexp = useCallback(() => {
    const prev = searchOptionsRef.current;
    applySearchOptions({ ...prev, regexp: !prev.regexp }, true);
  }, [applySearchOptions]);

  const handleToggleShowReplace = useCallback(() => {
    const next = !showReplaceRef.current;
    showReplaceRef.current = next;
    setShowReplace(next);
  }, []);

  const handleOpenReplace = useCallback(() => {
    showReplaceRef.current = true;
    setShowReplace(true);
    setFocusTarget('replace');
    setFocusSeq(seq => seq + 1);
  }, []);

  const handleFindNext = useCallback(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    goToNextMatch(view);
    updateMatchStats(computeMatchStats(view.state, searchOptionsRef.current));
  }, [updateMatchStats]);

  const handleFindPrevious = useCallback(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    goToPreviousMatch(view);
    updateMatchStats(computeMatchStats(view.state, searchOptionsRef.current));
  }, [updateMatchStats]);

  const handleReplace = useCallback(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    replaceCurrentMatch(view, searchOptionsRef.current);
    updateMatchStats(computeMatchStats(view.state, searchOptionsRef.current));
  }, [updateMatchStats]);

  const handleReplaceAll = useCallback(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    replaceAllMatches(view, searchOptionsRef.current);
    updateMatchStats(computeMatchStats(view.state, searchOptionsRef.current));
  }, [updateMatchStats]);

  useImperativeHandle(
    ref,
    () => ({
      getView: () => viewRef.current,
      openSearch: (options?: SearchOpenOptions) => openSearchRef.current(options),
      highlightLine(line: number) {
        const view = viewRef.current;
        if (!view) return;
        const clampedLine = Math.min(Math.max(1, line), view.state.doc.lines);
        view.dispatch({
          effects: [
            highlightLineEffect.of(clampedLine),
            EditorView.scrollIntoView(view.state.doc.line(clampedLine).from),
          ],
        });
        // Auto-clear after 2 seconds
        setTimeout(() => {
          if (viewRef.current) {
            viewRef.current.dispatch({ effects: clearHighlightEffect.of(undefined) });
          }
        }, 2000);
      },
      scrollToLine(line: number) {
        const view = viewRef.current;
        if (!view) return;
        const clampedLine = Math.min(Math.max(1, line), view.state.doc.lines);
        const lineInfo = view.state.doc.line(clampedLine);
        view.dispatch({
          effects: EditorView.scrollIntoView(lineInfo.from),
        });
      },
      selectSourceRange(from: number, to: number) {
        const view = viewRef.current;
        if (!view) return;
        const len = view.state.doc.length;
        let a = Math.max(0, Math.min(from, len));
        let b = Math.max(0, Math.min(to, len));
        if (b < a) {
          [a, b] = [b, a];
        }
        view.dispatch({
          selection: EditorSelection.range(a, b),
          effects:
            a < b
              ? [rangeHighlightEffect.of({ from: a, to: b }), EditorView.scrollIntoView(a)]
              : [clearRangeHighlightEffect.of(undefined), EditorView.scrollIntoView(a)],
        });
        if (rangeHighlightTimerRef.current !== null) {
          window.clearTimeout(rangeHighlightTimerRef.current);
        }
        rangeHighlightTimerRef.current = window.setTimeout(() => {
          rangeHighlightTimerRef.current = null;
          if (viewRef.current) {
            viewRef.current.dispatch({ effects: clearRangeHighlightEffect.of(undefined) });
          }
        }, 2000);
      },
    }),
    []
  );

  useEffect(() => {
    if (!containerRef.current) {
      return undefined;
    }

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        createHiddenSearchExtension(),
        mermaidLanguage,
        mermaidAutocomplete,
        agentflowLinter,
        lintGutter(),
        bracketMatching(),
        highlightField,
        rangeHighlightField,
        ...(theme === 'dark' ? [oneDark] : []),
        Prec.high(
          keymap.of([
            {
              key: 'Mod-f',
              run: () => {
                openSearchRef.current({ replace: false });
                return true;
              },
              preventDefault: true,
            },
            {
              key: 'Mod-h',
              run: () => {
                openSearchRef.current({ replace: true });
                return true;
              },
              preventDefault: true,
            },
            {
              key: 'Escape',
              run: () => {
                if (!searchOpenRef.current) {
                  return false;
                }
                closeSearchRef.current();
                return true;
              },
            },
          ])
        ),
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              onSaveRef.current?.();
              return true;
            },
          },
          // Escape releases the editor back to the page (iter-24 P1: CM6
          // consumed 6 consecutive Tabs — keyboard/switch users could never
          // reach the Symbols & arrows row below the editor). Escape blurs
          // the view, returning focus to the page where Tab continues.
          {
            key: 'Escape',
            run: view => {
              view.contentDOM.blur();
              return false;
            },
          },
          // CM6's historyKeymap only binds redo to Mod-y on Windows/Linux
          // (Mod-Shift-z exists there solely as the mac variant of Mod-y).
          // Without this entry Ctrl+Shift+Z falls through to the browser's
          // native contenteditable undo, which destroys text OUTSIDE CM6's
          // history — redo appears to "delete" characters. The in-app
          // shortcut help (KeyboardShortcuts) documents Ctrl+Shift+Z as redo,
          // so the editor must honor it on every platform.
          { key: 'Mod-Shift-z', run: redo },
          indentWithTab,
          ...defaultKeymap,
        ]),
        EditorView.updateListener.of(u => {
          if (u.docChanged) {
            onChangeRef.current(u.state.doc.toString());
          }
          if (searchOpenRef.current && (u.docChanged || u.selectionSet)) {
            updateMatchStats(computeMatchStats(u.state, searchOptionsRef.current));
          }
        }),
        EditorView.theme({ '&': { height: '100%' } }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;
    // Register the live view in the module-level registry so toolbar buttons
    // rendered OUTSIDE this component's tree (mobile topbar, desktop
    // WorkspacePanel) can dispatch history commands through it. Registered
    // here — not by the hosts — so every mount site is covered, including
    // future ones (sanctioned seam: codeViewRegistry.ts header). The
    // unregister passes this instance's accessor: a late teardown of a
    // PREVIOUS editor (layout switch) must not clear OUR registration.
    const viewAccessor = () => viewRef.current;
    registerCodeViewAccessor(viewAccessor);
    // 29-03: register the CM6 history command pair so historyActions
    // (imported eagerly by both toolbars) can dispatch undo/redo without an
    // eager @codemirror/commands edge. Same ownership pattern as the view
    // accessor: registered inside the chunk that owns the commands, torn
    // down with this instance's pair.
    const historyCmds = { undo, redo };
    registerHistoryCommands(historyCmds);
    const searchOpener: SearchOpener = options => openSearchRef.current(options);
    registerSearchOpener(searchOpener);
    if (searchOpenRef.current) {
      const stats = syncSearchQuery(view, searchOptionsRef.current, false);
      updateMatchStats(stats);
    }
    // Store EditorView instance on DOM element for E2E test access
    const dom = containerRef.current.querySelector('.cm-editor');
    if (dom) {
      (dom as { cmView?: EditorView }).cmView = view;
    }

    return () => {
      unregisterCodeViewAccessor(viewAccessor);
      unregisterHistoryCommands(historyCmds);
      unregisterSearchOpener(searchOpener);
      if (rangeHighlightTimerRef.current !== null) {
        window.clearTimeout(rangeHighlightTimerRef.current);
        rangeHighlightTimerRef.current = null;
      }
      view.destroy();
      viewRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const cur = view.state.doc.toString();
    if (cur !== value) {
      view.dispatch({ changes: { from: 0, to: cur.length, insert: value } });
    }
  }, [value]);

  return (
    <div data-testid="code-editor" className="flex flex-col h-full overflow-hidden">
      {searchOpen && (
        <CodeSearchBar
          search={searchOptions.search}
          replace={searchOptions.replace}
          caseSensitive={searchOptions.caseSensitive}
          wholeWord={searchOptions.wholeWord}
          regexp={searchOptions.regexp}
          showReplace={showReplace}
          stats={matchStats}
          focusTarget={focusTarget}
          focusSeq={focusSeq}
          onSearchChange={handleSearchChange}
          onReplaceChange={handleReplaceChange}
          onToggleCaseSensitive={handleToggleCaseSensitive}
          onToggleWholeWord={handleToggleWholeWord}
          onToggleRegexp={handleToggleRegexp}
          onToggleShowReplace={handleToggleShowReplace}
          onOpenReplace={handleOpenReplace}
          onFindNext={handleFindNext}
          onFindPrevious={handleFindPrevious}
          onReplace={handleReplace}
          onReplaceAll={handleReplaceAll}
          onClose={closeSearch}
        />
      )}
      <div ref={containerRef} className="flex-1 min-h-0 overflow-hidden" />
    </div>
  );
});
