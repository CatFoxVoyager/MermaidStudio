import { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, X, LayoutTemplate, Search, TriangleAlert } from 'lucide-react';
import { TEMPLATES, CATEGORIES } from '@/constants/templates';
import { loadOfficialExamples, localizeOfficialExamples } from '@/constants/officialExamples';
import { getUserTemplates, deleteUserTemplate } from '@/services/storage/database';
import { renderDiagram } from '@/lib/mermaid/core';
import { sanitizeSVG } from '@/utils/sanitization';
import type { Template, UserTemplate, DiagramType } from '@/types';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { MobileUpsellBanner } from '@/components/shared/MobileUpsellBanner';

const COMPLEXITY_COLORS = {
  simple: { bg: 'var(--success-dim)', color: 'var(--success)' },
  moderate: { bg: 'var(--warning-dim)', color: 'var(--warning)' },
  advanced: { bg: 'var(--danger-dim)', color: 'var(--danger)' },
};

interface Props {
  isOpen?: boolean;
  onSelect: (template: Template) => void;
  onClose: () => void;
}

function TemplateCard({
  template,
  onSelect,
  onDelete,
}: {
  template: Template | UserTemplate;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const [svg, setSvg] = useState('');
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  // Render the preview only once the card nears the viewport: the official
  // examples chip lists ~80 cards, and rendering them all on click stalls the
  // main thread. Without IntersectionObserver (jsdom, old engines) render
  // immediately, as before.
  const [isNearViewport, setIsNearViewport] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const c = COMPLEXITY_COLORS[template.complexity];

  useEffect(() => {
    const el = cardRef.current;
    // The typeof guard pairs with the lazy state initializer: if the global
    // disappears between render and effect (test stubs), this effect must
    // not touch the bare reference at all.
    if (isNearViewport || !el || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isNearViewport]);

  useEffect(() => {
    if (!isNearViewport) {
      return;
    }
    let cancelled = false;
    renderDiagram(template.content, `tmpl_${template.id}_${Date.now()}`).then(({ svg, error }) => {
      if (cancelled) {
        return;
      }
      if (svg) {
        setSvg(svg);
      } else if (error) {
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [template, isNearViewport]);

  return (
    <div
      ref={cardRef}
      data-testid="template-item"
      onClick={onSelect}
      className="group cursor-pointer rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-all duration-200 hover:scale-[1.02] relative"
      style={{ background: 'var(--surface-floating)' }}
    >
      <div
        className="h-28 overflow-hidden flex items-center justify-center relative preview-grid"
        style={{ background: 'var(--surface-base)' }}
      >
        {svg ? (
          <div
            className="mermaid-container pointer-events-none"
            style={{ transform: 'scale(0.35)', transformOrigin: 'center center', maxWidth: '280%' }}
            dangerouslySetInnerHTML={{ __html: sanitizeSVG(svg) }}
          />
        ) : failed ? (
          <TriangleAlert
            size={18}
            data-testid="template-preview-error"
            aria-label={t('templates.previewError')}
            style={{ color: 'var(--text-tertiary)' }}
          />
        ) : (
          <div
            className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--border-strong)', borderTopColor: 'transparent' }}
          />
        )}
        <span
          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full text-[11px] font-bold"
          style={{ background: c.bg, color: c.color }}
        >
          {t(`templates.${template.complexity}`)}
        </span>
        {onDelete && (
          <button
            onClick={e => {
              e.stopPropagation();
              onDelete();
            }}
            className="absolute top-2 left-2 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ background: 'var(--danger-fill)', color: '#ffffff' }}
          >
            <Trash2 size={10} />
          </button>
        )}
      </div>
      <div className="px-3 py-2.5">
        <p
          data-testid="template-name"
          className="text-xs font-semibold mb-0.5"
          style={{ color: 'var(--text-primary)' }}
        >
          {template.title}
        </p>
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>
          {template.description}
        </p>
      </div>
    </div>
  );
}

// Stable keys for the synthetic chips: the selected chip is stored as a key,
// never as its translated label, so a language switch cannot strand the
// selection and a built-in category can never collide with a chip label.
const CAT_ALL = '__all__';
const CAT_MINE = '__mine__';
const CAT_OFFICIAL = '__official__';

export function TemplateLibrary({ isOpen = true, onSelect, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const [cat, setCat] = useState(CAT_ALL);
  const [searchQuery, setSearchQuery] = useState('');
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  const [officialExamples, setOfficialExamples] = useState<Template[]>([]);
  const [officialStatus, setOfficialStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  // Bumped by the retry button to re-run the load effect (loadOfficialExamples
  // clears its cache on failure, so a retry really re-imports the chunk).
  const [officialAttempt, setOfficialAttempt] = useState(0);

  useEffect(() => {
    getUserTemplates().then(setUserTemplates);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setOfficialStatus('loading');
    loadOfficialExamples().then(
      examples => {
        if (!cancelled) {
          setOfficialExamples(examples);
          setOfficialStatus('ready');
        }
      },
      () => {
        if (!cancelled) {
          setOfficialStatus('error');
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [officialAttempt]);

  // Re-derived on language changes: localizeOfficialExamples maps titles and
  // descriptions onto the cached (English) templates without reloading.
  const localizedOfficial = useMemo(
    () => localizeOfficialExamples(officialExamples, i18n.language),
    [officialExamples, i18n.language]
  );

  const categoryChips: { key: string; label: string }[] = [
    { key: CAT_ALL, label: t('templates.all') },
    { key: CAT_MINE, label: t('templates.myTemplates') },
    { key: CAT_OFFICIAL, label: t('templates.officialExamples') },
    ...[...new Set(CATEGORIES)].map(c => ({ key: c, label: c })),
  ];
  const query = searchQuery.trim().toLowerCase();

  async function handleDeleteUserTemplate(id: string) {
    await deleteUserTemplate(id);
    setUserTemplates(await getUserTemplates());
  }

  const isMobile = useMediaQuery('(max-width: 768px)');
  // Typed so a stale label ('architecture' vs the 'architectureDiagram' the
  // detector emits) fails the build instead of silently never matching.
  const RESTRICTED_TYPES: DiagramType[] = ['c4', 'gantt', 'architectureDiagram'];

  // TemplateCard gates preview rendering via IntersectionObserver, so 'All'
  // can display every template (user + built-in + official Mermaid examples)
  // matching the header totalCount without stalling the main thread.
  const rawDisplayTemplates: (Template | UserTemplate)[] =
    cat === CAT_ALL
      ? [...userTemplates, ...TEMPLATES, ...localizedOfficial]
      : cat === CAT_MINE
        ? userTemplates
        : cat === CAT_OFFICIAL
          ? localizedOfficial
          : [
              ...userTemplates.filter(t => t.category === cat),
              ...TEMPLATES.filter(t => t.category === cat),
            ];

  const displayTemplates = isMobile
    ? rawDisplayTemplates.filter(t => !RESTRICTED_TYPES.includes((t as any).type || ''))
    : rawDisplayTemplates;

  // The header count mirrors what the grid can actually show: on mobile the
  // restricted types are filtered out, so counting them would overstate.
  const totalCount = isMobile
    ? [...userTemplates, ...TEMPLATES, ...localizedOfficial].filter(
        t => !RESTRICTED_TYPES.includes((t as any).type || '')
      ).length
    : TEMPLATES.length + userTemplates.length + localizedOfficial.length;

  // Filter by search query
  const filteredTemplates = displayTemplates.filter(t => {
    if (!query) {
      return true;
    }
    return (
      t.title.toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query) ||
      t.category.toLowerCase().includes(query)
    );
  });

  if (!isOpen) {
    return null;
  }

  return (
    <div
      data-testid="templates-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
      style={{ background: 'rgba(0, 0, 0, 0.5)' }}
    >
      {/* Modal Container */}
      <div
        className="w-full max-w-3xl h-[calc(80vh/var(--ui-scale))] max-h-[700px] flex flex-col rounded-xl shadow-2xl overflow-hidden"
        style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-subtle)' }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--accent-dim)' }}
            >
              <LayoutTemplate size={12} style={{ color: 'var(--accent)' }} />
            </div>
            <div>
              <span
                className="text-sm font-semibold block"
                style={{ color: 'var(--text-primary)' }}
              >
                {t('templates.title')}
              </span>
              <span className="text-[11px] block" style={{ color: 'var(--text-tertiary)' }}>
                {totalCount} {t('templates.templates')}
                {userTemplates.length > 0
                  ? ` (${userTemplates.length} ${t('templates.custom')})`
                  : ''}
              </span>
            </div>
          </div>
          <button
            data-testid="close-templates"
            onClick={onClose}
            className="p-1.5 rounded-sm transition-colors hover:bg-[var(--hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Search Input */}
        <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-tertiary)' }}
            />
            <input
              data-testid="search-input"
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('templates.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-hidden transition-colors"
              style={{
                background: 'var(--surface-base)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div
          className="flex items-center gap-2 px-3 py-2 border-b shrink-0 overflow-x-auto"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {categoryChips.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setCat(key)}
              className="px-2 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all duration-150 border"
              style={
                cat === key
                  ? {
                      background: 'var(--accent)',
                      color: 'var(--on-accent)',
                      borderColor: 'transparent',
                    }
                  : {
                      background: 'var(--surface-floating)',
                      color: 'var(--text-secondary)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
            >
              {label}
              {key === CAT_MINE && userTemplates.length > 0 ? ` (${userTemplates.length})` : ''}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {isMobile && <MobileUpsellBanner featureName={t('upsell.advancedTypes')} />}
          {cat === CAT_OFFICIAL && officialStatus !== 'ready' ? (
            <div
              data-testid="official-examples-status"
              className="flex flex-col items-center justify-center py-12"
            >
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {officialStatus === 'loading'
                  ? t('templates.officialLoading')
                  : t('templates.officialError')}
              </p>
              {officialStatus === 'error' && (
                <button
                  type="button"
                  data-testid="official-examples-retry"
                  onClick={() => setOfficialAttempt(n => n + 1)}
                  className="mt-3 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-[var(--hover)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  {t('templates.officialRetry')}
                </button>
              )}
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {t('templates.noResults')}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-tertiary)' }}>
                {t('templates.noResultsHint')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredTemplates.map(t => (
                <TemplateCard
                  key={t.id}
                  template={t as Template}
                  onSelect={() => {
                    onSelect(t as Template);
                    onClose();
                  }}
                  onDelete={'created_at' in t ? () => handleDeleteUserTemplate(t.id) : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
