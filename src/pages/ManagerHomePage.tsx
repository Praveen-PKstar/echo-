import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Database,
  FileSpreadsheet,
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
import type { PageRoute } from './HomePage.tsx';

interface ManagerHomePageProps {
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

export function ManagerHomePage({
  language,
  sources,
  facts,
  conflicts,
  timeline,
  totalChunks,
  loadingSample,
  onLoadSample,
  onNavigate,
}: ManagerHomePageProps) {
  const t = getCopy(language).managerHome;
  const a11y = getCopy(language).a11y;
  const [speaking, setSpeaking] = useState(false);
  const [docQuery, setDocQuery] = useState('');

  const activeFacts = facts.filter((f) => f.status === 'active');
  const pendingConflicts = conflicts.filter((c) => c.status === 'pending');

  const scheduleMilestones = activeFacts
    .filter(
      (f) =>
        f.category === 'deadline' ||
        f.category === 'exam_date' ||
        f.category === 'venue' ||
        Boolean(f.isoDate)
    )
    .sort((a, b) => (a.isoDate || '9999-99-99').localeCompare(b.isoDate || '9999-99-99'));

  const filteredSources = useMemo(() => {
    const q = docQuery.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.type.toLowerCase().includes(q) ||
        s.previewText.toLowerCase().includes(q)
    );
  }, [sources, docQuery]);

  function toggleReadMilestones() {
    if (!('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text =
      scheduleMilestones.length === 0
        ? t.noMilestones
        : scheduleMilestones
            .slice(0, 5)
            .map((f) => `${f.label}: ${f.value}`)
            .join('. ');
    const utter = new SpeechSynthesisUtterance(text);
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
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {loadingSample ? t.loadingSample : t.loadSample}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('add')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addMaterial}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            {t.verifyAsk}
          </button>
        </div>
      </div>

      {/* Discrepancy Banner */}
      {pendingConflicts.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <div className="text-sm text-amber-950 dark:text-amber-100">
              <span className="font-semibold tabular-nums">{pendingConflicts.length}</span>{' '}
              {pendingConflicts.length === 1 ? t.pendingAlert : t.pendingAlertPlural}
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
            {t.resolveNow}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 4-Column Business KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.materials}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {sources.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.units}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totalChunks}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.verifiedFacts}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {activeFacts.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.stats.discrepancies}
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {pendingConflicts.length}
          </div>
        </div>
      </div>

      {/* 2-Column Manager Grid: Milestones & Discrepancy Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section
          aria-labelledby="manager-milestones-heading"
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <CalendarCheck
                className="h-4 w-4 text-blue-600 dark:text-blue-400"
                aria-hidden="true"
              />
              <h2
                id="manager-milestones-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {t.milestonesTitle}
              </h2>
            </div>
            {scheduleMilestones.length > 0 && (
              <button
                type="button"
                onClick={toggleReadMilestones}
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

          {scheduleMilestones.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noMilestones}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Milestone / Room</th>
                    <th className="py-2.5 px-3 font-medium">Source</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Official Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {scheduleMilestones.map((fact) => (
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

        <section
          aria-labelledby="manager-discrepancy-heading"
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
              <h2
                id="manager-discrepancy-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {t.discrepanciesTitle}
              </h2>
            </div>
            {timeline.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('evolution')}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {getCopy(language).managerNav.evolution}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {conflicts.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noDiscrepancies}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {conflicts.slice(0, 5).map((c) => (
                <li key={c.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.label}
                    </span>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        c.status === 'pending'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {c.status === 'pending' ? 'Needs review' : 'Resolved'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {c.oldValue} → {c.newValue}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {c.oldSourceName} vs {c.newSourceName}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Team Document Inventory Table */}
      <section
        aria-labelledby="manager-inventory-heading"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet
              className="h-4 w-4 text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
            <h2
              id="manager-inventory-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {t.inventoryTitle}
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
                  value={docQuery}
                  onChange={(e) => setDocQuery(e.target.value)}
                  placeholder="Filter documents..."
                  aria-label="Filter team documents"
                  className="min-h-[36px] pl-8 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('graph')}
                className="min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
              >
                {getCopy(language).managerNav.graph}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {getCopy(language).managerNav.library}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {sources.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t.noInventory}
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
