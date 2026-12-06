import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Database,
  FileText,
  History,
  MessageSquareText,
  Plus,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  FactConflict,
  LanguageCode,
  MemoryFact,
  SourceDoc,
  TimelineEvent,
} from '../../shared/types.ts';
import { getCopy } from '../i18n.ts';

export type PageRoute =
  | 'home'
  | 'library'
  | 'graph'
  | 'evolution'
  | 'add'
  | 'ask'
  | 'changes'
  | 'timeline'
  | 'evaluation'
  | 'privacy';

interface HomePageProps {
  language: LanguageCode;
  sources: SourceDoc[];
  facts: MemoryFact[];
  conflicts: FactConflict[];
  timeline: TimelineEvent[];
  totalChunks: number;
  loadingSample: boolean;
  onLoadSample: () => void;
  onNavigate: (page: PageRoute) => void;
}

export function HomePage({
  language,
  sources,
  facts,
  conflicts,
  timeline,
  totalChunks,
  loadingSample,
  onLoadSample,
  onNavigate,
}: HomePageProps) {
  const t = getCopy(language).home;
  const a11y = getCopy(language).a11y;
  const [speaking, setSpeaking] = useState(false);
  const [sourceQuery, setSourceQuery] = useState('');

  const activeFacts = facts.filter((f) => f.status === 'active');
  const pendingConflicts = conflicts.filter((c) => c.status === 'pending');

  const upcomingFacts = activeFacts
    .filter((f) => f.category === 'deadline' || f.category === 'exam_date' || Boolean(f.isoDate))
    .sort((a, b) => (a.isoDate || '9999-99-99').localeCompare(b.isoDate || '9999-99-99'));

  const recentEvents = timeline.slice(0, 6);

  const filteredSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.type.toLowerCase().includes(q) ||
        s.previewText.toLowerCase().includes(q)
    );
  }, [sources, sourceQuery]);

  function toggleReadUpcoming() {
    if (!('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const summaryText =
      upcomingFacts.length === 0
        ? t.noUpcoming
        : upcomingFacts
            .slice(0, 5)
            .map((f) => `${f.label}: ${f.value}`)
            .join('. ');
    const utter = new SpeechSynthesisUtterance(summaryText);
    utter.lang = language === 'ta' ? 'ta-IN' : 'en-US';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Action Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingSample}
            onClick={onLoadSample}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {loadingSample ? t.loadingSample : t.loadSample}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('add')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addKnowledge}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            {t.askMemory}
          </button>
        </div>
      </div>

      {/* Pending conflicts alert */}
      {pendingConflicts.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <div className="text-sm text-amber-950 dark:text-amber-100">
              <span className="font-semibold tabular-nums">{pendingConflicts.length}</span>{' '}
              {pendingConflicts.length === 1 ? t.pendingBanner : t.pendingBannerPlural}
              <span className="hidden sm:inline text-amber-800 dark:text-amber-300">
                {' '}
                — {pendingConflicts[0].label}: “{pendingConflicts[0].oldValue}” vs “
                {pendingConflicts[0].newValue}”
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('changes')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap self-start sm:self-auto"
          >
            {t.reviewNow}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 4-Column Business KPI Bar (unified hairline container) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.sources}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {sources.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.chunks}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totalChunks}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.activeFacts}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {activeFacts.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.pendingConflicts}
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {pendingConflicts.length}
          </div>
        </div>
      </div>

      {/* Main 2-column content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Deadlines & Reviews Table */}
        <section
          aria-labelledby="upcoming-heading"
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h2
                id="upcoming-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {t.upcomingTitle}
              </h2>
            </div>
            {upcomingFacts.length > 0 && (
              <button
                type="button"
                onClick={toggleReadUpcoming}
                aria-label={speaking ? a11y.stopReading : a11y.readAloud}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {speaking ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                    {a11y.stopReading}
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {a11y.readAloud}
                  </>
                )}
              </button>
            )}
          </div>

          {upcomingFacts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noUpcoming}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Milestone</th>
                    <th className="py-2.5 px-3 font-medium">Source</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Date / Schedule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingFacts.map((fact) => (
                    <tr
                      key={fact.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {fact.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {fact.subject} · {fact.category.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {fact.sourceName} ({fact.pageOrDate})
                      </td>
                      <td className="py-2.5 pl-3 text-right font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                        {fact.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Memory Changes */}
        <section
          aria-labelledby="recent-changes-heading"
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
              <h2
                id="recent-changes-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {t.recentChangesTitle}
              </h2>
            </div>
            {timeline.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('evolution')}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {getCopy(language).nav.evolution}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {recentEvents.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noChanges}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentEvents.map((ev) => (
                <li key={ev.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ev.label}
                    </span>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        ev.eventType === 'conflict_detected'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {ev.eventType.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {ev.previousValue ? `${ev.previousValue} → ${ev.newValue}` : ev.newValue}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="truncate">{ev.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(ev.timestamp).toLocaleDateString()}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Sources Directory Table */}
      <section
        aria-labelledby="sources-heading"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2
              id="sources-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {t.sourcesTitle}
            </h2>
          </div>
          {sources.length > 0 && (
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder="Filter sources..."
                  aria-label="Filter indexed sources"
                  className="min-h-[36px] pl-8 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('graph')}
                className="min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
              >
                {getCopy(language).nav.graph}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {getCopy(language).nav.library}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {sources.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t.noSources}
            </p>
            <button
              type="button"
              disabled={loadingSample}
              onClick={onLoadSample}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              {loadingSample ? t.loadingSample : t.loadSample}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Document</th>
                  <th className="py-2.5 px-3 font-medium">Format</th>
                  <th className="py-2.5 px-3 font-medium text-right">Chunks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Facts</th>
                  <th className="py-2.5 px-3 font-medium text-right">PII Masked</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Indexed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {filteredSources.map((src) => (
                  <tr
                    key={src.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {src.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 max-w-md">
                        {src.previewText}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {src.type.toUpperCase()}
                    </td>
                    <td className="py-2.5 px-3 text-right">{src.chunkCount}</td>
                    <td className="py-2.5 px-3 text-right">{src.factCount}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                      {src.piiMasked.total}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-xs text-slate-500 dark:text-slate-400">
                      {new Date(src.uploadedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
