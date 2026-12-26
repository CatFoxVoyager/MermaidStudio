import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, ChevronUp, X } from 'lucide-react';
import { FOCUS_RING_CLASSES } from '@/components/shared/touchTargets';
import { formatMatchCounter, MAX_MATCH_COUNT, type MatchStats } from './codeSearch';

export interface CodeSearchBarProps {
  search: string;
  replace: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regexp: boolean;
  showReplace: boolean;
  stats: MatchStats;
  focusTarget: 'search' | 'replace';
  focusSeq: number;
  onSearchChange: (value: string) => void;
  onReplaceChange: (value: string) => void;
  onToggleCaseSensitive: () => void;
  onToggleWholeWord: () => void;
  onToggleRegexp: () => void;
  onToggleShowReplace: () => void;
  onOpenReplace: () => void;
  onFindNext: () => void;
  onFindPrevious: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export function CodeSearchBar({
  search,
  replace,
  caseSensitive,
  wholeWord,
  regexp,
  showReplace,
  stats,
  focusTarget,
  focusSeq,
  onSearchChange,
  onReplaceChange,
  onToggleCaseSensitive,
  onToggleWholeWord,
  onToggleRegexp,
  onToggleShowReplace,
  onOpenReplace,
  onFindNext,
  onFindPrevious,
  onReplace,
  onReplaceAll,
  onClose,
}: CodeSearchBarProps) {
  const { t } = useTranslation();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const targetInput =
      focusTarget === 'replace' && showReplace ? replaceInputRef.current : searchInputRef.current;
    if (targetInput) {
      targetInput.focus();
      targetInput.select();
    }
  }, [focusSeq, focusTarget, showReplace]);

  const actionsDisabled = !search || stats.invalidRegex || stats.total === 0;
  const counterText = formatMatchCounter(stats);
  const totalDisplay = stats.capped ? `${MAX_MATCH_COUNT}+` : String(stats.total);
  const counterAriaLabel =
    stats.total === 0
      ? t('editor.search.noResults')
      : t('editor.search.matchCount', { current: stats.activeIndex, total: totalDisplay });

  const iconButtonBase = `inline-flex items-center justify-center rounded text-xs transition-colors h-7 min-w-7 px-1.5 max-md:min-h-[44px] max-md:min-w-[44px] disabled:opacity-35 disabled:cursor-not-allowed ${FOCUS_RING_CLASSES}`;
  const toggleButtonBase = `inline-flex items-center justify-center rounded font-mono text-[11px] font-medium transition-colors h-7 min-w-7 px-1.5 max-md:min-h-[44px] max-md:min-w-[44px] border ${FOCUS_RING_CLASSES}`;

  const getToggleStyle = (active: boolean) => ({
    background: active ? 'var(--accent-dim)' : 'transparent',
    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
    color: active ? 'var(--accent)' : 'var(--text-secondary)',
  });

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey) {
        onFindPrevious();
      } else {
        onFindNext();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const lower = e.key.toLowerCase();
      if (lower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        searchInputRef.current?.select();
      } else if (lower === 'h') {
        e.preventDefault();
        e.stopPropagation();
        onOpenReplace();
      }
    }
  };

  const handleReplaceKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey) {
        onFindPrevious();
      } else {
        onReplace();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const lower = e.key.toLowerCase();
      if (lower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (lower === 'h') {
        e.preventDefault();
        e.stopPropagation();
        replaceInputRef.current?.select();
      }
    }
  };

  return (
    <div
      role="region"
      aria-label={t('editor.search.barLabel')}
      data-testid="code-search-bar"
      onKeyDown={handleContainerKeyDown}
      className="shrink-0 border-b px-2 py-1.5 flex flex-col gap-1.5"
      style={{
        background: 'var(--surface-raised)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Row 1: Find */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-testid="code-search-toggle-replace"
          aria-expanded={showReplace}
          aria-label={t('editor.search.toggleReplace')}
          title={t('editor.search.toggleReplace')}
          onClick={onToggleShowReplace}
          className={iconButtonBase}
          style={{ color: 'var(--text-secondary)' }}
        >
          {showReplace ? (
            <ChevronDown size={14} aria-hidden="true" />
          ) : (
            <ChevronRight size={14} aria-hidden="true" />
          )}
        </button>

        <input
          ref={searchInputRef}
          type="text"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={t('editor.search.findPlaceholder')}
          aria-label={t('editor.search.findPlaceholder')}
          aria-invalid={stats.invalidRegex || undefined}
          data-testid="code-search-input"
          spellCheck={false}
          autoComplete="off"
          className={`flex-1 min-w-[120px] h-7 max-md:min-h-[44px] px-2 rounded border text-xs font-mono ${FOCUS_RING_CLASSES}`}
          style={{
            background: 'var(--surface-base)',
            borderColor: stats.invalidRegex ? 'var(--danger)' : 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="code-search-case"
            aria-pressed={caseSensitive}
            aria-label={t('editor.search.caseSensitive')}
            title={t('editor.search.caseSensitive')}
            onClick={onToggleCaseSensitive}
            className={toggleButtonBase}
            style={getToggleStyle(caseSensitive)}
          >
            Aa
          </button>
          <button
            type="button"
            data-testid="code-search-word"
            aria-pressed={wholeWord}
            aria-label={t('editor.search.wholeWord')}
            title={t('editor.search.wholeWord')}
            onClick={onToggleWholeWord}
            className={toggleButtonBase}
            style={getToggleStyle(wholeWord)}
          >
            ab
          </button>
          <button
            type="button"
            data-testid="code-search-regex"
            aria-pressed={regexp}
            aria-label={t('editor.search.regex')}
            title={t('editor.search.regex')}
            onClick={onToggleRegexp}
            className={toggleButtonBase}
            style={getToggleStyle(regexp)}
          >
            .*
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            data-testid="code-search-count"
            aria-live="polite"
            aria-label={
              stats.invalidRegex
                ? t('editor.search.invalidRegex')
                : search.length > 0
                  ? counterAriaLabel
                  : undefined
            }
            className="text-[11px] tabular-nums px-1.5 min-w-[44px] text-center select-none"
            style={{ color: stats.invalidRegex ? 'var(--danger)' : 'var(--text-tertiary)' }}
          >
            {stats.invalidRegex ? (
              <span
                data-testid="code-search-regex-error"
                role="alert"
                title={t('editor.search.invalidRegex')}
                className="font-medium"
                style={{ color: 'var(--danger)' }}
              >
                {t('editor.search.invalidRegex')}
              </span>
            ) : search.length > 0 ? (
              counterText
            ) : null}
          </span>

          <button
            type="button"
            data-testid="code-search-prev"
            disabled={actionsDisabled}
            aria-label={t('editor.search.previousMatch')}
            title={t('editor.search.previousMatch')}
            onClick={onFindPrevious}
            className={iconButtonBase}
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="code-search-next"
            disabled={actionsDisabled}
            aria-label={t('editor.search.nextMatch')}
            title={t('editor.search.nextMatch')}
            onClick={onFindNext}
            className={iconButtonBase}
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="code-search-close"
            aria-label={t('editor.search.close')}
            title={t('editor.search.close')}
            onClick={onClose}
            className={iconButtonBase}
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Row 2: Replace (collapsible) */}
      {showReplace && (
        <div className="flex flex-wrap items-center gap-1 pl-8 max-md:pl-0">
          <input
            ref={replaceInputRef}
            type="text"
            value={replace}
            onChange={e => onReplaceChange(e.target.value)}
            onKeyDown={handleReplaceKeyDown}
            placeholder={t('editor.search.replacePlaceholder')}
            aria-label={t('editor.search.replacePlaceholder')}
            data-testid="code-replace-input"
            spellCheck={false}
            autoComplete="off"
            className={`flex-1 min-w-[120px] h-7 max-md:min-h-[44px] px-2 rounded border text-xs font-mono ${FOCUS_RING_CLASSES}`}
            style={{
              background: 'var(--surface-base)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="code-replace-one"
              disabled={actionsDisabled}
              onClick={onReplace}
              className={`h-7 max-md:min-h-[44px] px-2.5 rounded border text-xs font-medium transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${FOCUS_RING_CLASSES}`}
              style={{
                background: 'var(--surface-floating)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {t('editor.search.replace')}
            </button>
            <button
              type="button"
              data-testid="code-replace-all"
              disabled={actionsDisabled}
              onClick={onReplaceAll}
              className={`h-7 max-md:min-h-[44px] px-2.5 rounded border text-xs font-medium transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${FOCUS_RING_CLASSES}`}
              style={{
                background: 'var(--surface-floating)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {t('editor.search.replaceAll')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
