import {
  Database,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  LanguageCode,
  SourceDoc,
  SourceInspectionResponse,
  SourceType,
  UserRole,
} from '../../shared/types.ts';
import { api } from '../api.ts';
import { getCopy } from '../i18n.ts';
import type { PageRoute } from './HomePage.tsx';

interface DocumentLibraryPageProps {
  token: string;
  language: LanguageCode;
  role: UserRole;
  sources: SourceDoc[];
  loadingSample: boolean;
  onLoadSample: () => void;
  onRefresh: () => Promise<void>;
  onNavigate: (page: PageRoute) => void;
}

type SortKey = 'newest' | 'chunks' | 'facts' | 'name';

export function DocumentLibraryPage({
  token,
  language,
  role,
  sources,
  loadingSample,
  onLoadSample,
  onRefresh,
  onNavigate,
}: DocumentLibraryPageProps) {
  const t = getCopy(language).library;
  const homeCopy = role === 'manager' ? getCopy(language).managerHome : getCopy(language).home;
  const isManager = role === 'manager';

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [inspection, setInspection] = useState<SourceInspectionResponse | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectTab, setInspectTab] = useState<'chunks' | 'facts'>('chunks');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredSources = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = sources.filter((src) => {
      if (typeFilter !== 'all' && src.type !== typeFilter) return false;
      if (!q) return true;
      return (
        src.name.toLowerCase().includes(q) ||
        src.type.toLowerCase().includes(q) ||
        src.previewText.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'chunks':
          return b.chunkCount - a.chunkCount;
        case 'facts':
          return b.factCount - a.factCount;
        case 'name':
          return a.name.localeCompare(b.name);
        case 'newest':
        default:
          return b.uploadedAt.localeCompare(a.uploadedAt);
      }
    });
  }, [sources, query, typeFilter, sortBy]);

  const totals = useMemo(() => {
    return sources.reduce(
      (acc, src) => ({
        chunks: acc.chunks + src.chunkCount,
        facts: acc.facts + src.factCount,
        pii: acc.pii + src.piiMasked.total,
      }),
      { chunks: 0, facts: 0, pii: 0 }
    );
  }, [sources]);

  async function handleInspect(sourceId: string) {
    setSelectedSourceId(sourceId);
    setInspectLoading(true);
    setInspectTab('chunks');
    setError(null);
    try {
      const details = await api.getSourceDetails(token, sourceId);
      setInspection(details);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load document details.');
      setInspection(null);
    } finally {
      setInspectLoading(false);
    }
  }

  async function handleDelete(sourceId: string) {
    setDeletingId(sourceId);
    setError(null);
    try {
      await api.deleteSource(token, sourceId);
      if (selectedSourceId === sourceId) {
        setSelectedSourceId(null);
        setInspection(null);
      }
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isManager ? t.managerTitle : t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {isManager ? t.managerSubtitle : t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingSample}
            onClick={onLoadSample}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {loadingSample ? homeCopy.loadingSample : homeCopy.loadSample}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('add')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addBtn}
          </button>
        </div>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Documents</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {sources.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Indexed Chunks
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totals.chunks}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Extracted Facts
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totals.facts}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">PII Redacted</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {totals.pii}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {sources.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-4">
          <FolderOpen className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">{t.empty}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={loadingSample}
              onClick={onLoadSample}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              {loadingSample ? homeCopy.loadingSample : homeCopy.loadSample}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add')}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t.addBtn}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter & Sort Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="min-h-[40px] w-full sm:w-64 pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div
                role="tablist"
                aria-label="Filter documents by format"
                className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
              >
                {(
                  [
                    { id: 'all', label: t.allTypes },
                    { id: 'pdf', label: 'PDF' },
                    { id: 'txt', label: 'TXT' },
                    { id: 'image', label: 'Image' },
                    { id: 'paste', label: 'Note' },
                    { id: 'whatsapp', label: 'WhatsApp' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    role="tab"
                    aria-selected={typeFilter === fmt.id}
                    onClick={() => setTypeFilter(fmt.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      typeFilter === fmt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="library-sort" className="sr-only">
                Sort documents
              </label>
              <select
                id="library-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="newest">{t.sortNewest}</option>
                <option value="chunks">{t.sortChunks}</option>
                <option value="facts">{t.sortFacts}</option>
                <option value="name">{t.sortAlpha}</option>
              </select>
            </div>
          </div>

          {/* Document Repository Table + Optional Inspector Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              className={`${
                selectedSourceId ? 'lg:col-span-7' : 'lg:col-span-12'
              } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden`}
            >
              {filteredSources.length === 0 ? (
                <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No documents match your filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4 font-medium">Document</th>
                        <th className="py-3 px-3 font-medium">Format</th>
                        <th className="py-3 px-3 font-medium text-right">Chunks</th>
                        <th className="py-3 px-3 font-medium text-right">Facts</th>
                        <th className="py-3 px-3 font-medium text-right">PII</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                      {filteredSources.map((src) => {
                        const isSelected = selectedSourceId === src.id;
                        return (
                          <tr
                            key={src.id}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-blue-50/60 dark:bg-blue-950/30'
                                : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => void handleInspect(src.id)}
                                className="text-left group block max-w-sm"
                              >
                                <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                                  {src.name}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                                  {src.previewText}
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                              {src.type.toUpperCase()}
                            </td>
                            <td className="py-3 px-3 text-right">{src.chunkCount}</td>
                            <td className="py-3 px-3 text-right">{src.factCount}</td>
                            <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400">
                              {src.piiMasked.total}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleInspect(src.id)}
                                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  {t.inspectBtn}
                                </button>

                                {confirmDeleteId === src.id ? (
                                  <button
                                    type="button"
                                    disabled={deletingId === src.id}
                                    onClick={() => void handleDelete(src.id)}
                                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-2.5 py-1 text-xs font-medium text-white whitespace-nowrap"
                                  >
                                    {t.confirmDelete}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(src.id)}
                                    aria-label={`Delete ${src.name}`}
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Document Chunk & Fact Inspector Panel */}
            {selectedSourceId && (
              <aside
                aria-label="Document Inspector"
                className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {inspection?.source.type.toUpperCase() ?? 'DOCUMENT'}
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {inspection?.source.name ?? 'Loading document...'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSourceId(null);
                      setInspection(null);
                    }}
                    aria-label={t.closeBtn}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {inspectLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Loading chunks &amp; extracted facts...
                  </div>
                ) : inspection ? (
                  <>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        {t.piiSummary}: {inspection.source.piiMasked.emails} emails ·{' '}
                        {inspection.source.piiMasked.phones} phones ·{' '}
                        {inspection.source.piiMasked.ids} IDs
                      </span>
                      <span>
                        {new Date(inspection.source.uploadedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Document inspector sections"
                      className="inline-flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectTab === 'chunks'}
                        onClick={() => setInspectTab('chunks')}
                        className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium tabular-nums transition-colors ${
                          inspectTab === 'chunks'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.chunksHeading} ({inspection.chunks.length})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={inspectTab === 'facts'}
                        onClick={() => setInspectTab('facts')}
                        className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium tabular-nums transition-colors ${
                          inspectTab === 'facts'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.factsHeading} ({inspection.facts.length})
                      </button>
                    </div>

                    {inspectTab === 'chunks' ? (
                      <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                        {inspection.chunks.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t.previewEmpty}
                          </p>
                        ) : (
                          inspection.chunks.map((chunk, idx) => (
                            <div
                              key={chunk.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                <span className="font-mono font-medium">Chunk #{idx + 1}</span>
                                <span>{chunk.pageOrDate}</span>
                              </div>
                              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                                {chunk.text}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                        {inspection.facts.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No structured facts extracted from this document.
                          </p>
                        ) : (
                          inspection.facts.map((fact) => (
                            <div
                              key={fact.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {fact.label}
                                </span>
                                <span
                                  className={`font-medium ${
                                    fact.status === 'active'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : fact.status === 'pending_conflict'
                                        ? 'text-amber-700 dark:text-amber-400'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {fact.status.replace('_', ' ')}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                                {fact.value}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                “{fact.quote}”
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}
