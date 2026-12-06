import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  GitBranch,
  GitCommitHorizontal,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  FactCategory,
  FactConflict,
  LanguageCode,
  MemoryFact,
  TimelineEvent,
  UserRole,
} from '../../shared/types.ts';
import { getCopy } from '../i18n.ts';
import type { PageRoute } from './HomePage.tsx';

interface MemoryEvolutionPageProps {
  language: LanguageCode;
  role: UserRole;
  facts: MemoryFact[];
  conflicts: FactConflict[];
  timeline: TimelineEvent[];
  loadingSample: boolean;
  onLoadSample: () => void;
  onNavigate: (page: PageRoute) => void;
}

type ThreadFilter = 'all' | 'revised' | 'conflicted' | 'stable';

interface MemoryThread {
  factKey: string;
  label: string;
  subject: string;
  category: FactCategory;
  activeFact?: MemoryFact;
  versions: MemoryFact[];
  events: TimelineEvent[];
  pendingConflict?: FactConflict;
  revisionCount: number;
  hasConflictHistory: boolean;
}

export function MemoryEvolutionPage({
  language,
  role,
  facts,
  conflicts,
  timeline,
  loadingSample,
  onLoadSample,
  onNavigate,
}: MemoryEvolutionPageProps) {
  const t = getCopy(language).evolution;
  const homeCopy = role === 'manager' ? getCopy(language).managerHome : getCopy(language).home;
  const isManager = role === 'manager';

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ThreadFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FactCategory>('ALL');

  const threads = useMemo<MemoryThread[]>(() => {
    const map = new Map<
      string,
      {
        facts: MemoryFact[];
        events: TimelineEvent[];
        conflicts: FactConflict[];
      }
    >();

    for (const f of facts) {
      const entry = map.get(f.factKey) ?? { facts: [], events: [], conflicts: [] };
      entry.facts.push(f);
      map.set(f.factKey, entry);
    }

    for (const ev of timeline) {
      const entry = map.get(ev.factKey) ?? { facts: [], events: [], conflicts: [] };
      entry.events.push(ev);
      map.set(ev.factKey, entry);
    }

    for (const c of conflicts) {
      const entry = map.get(c.factKey) ?? { facts: [], events: [], conflicts: [] };
      entry.conflicts.push(c);
      map.set(c.factKey, entry);
    }

    return Array.from(map.entries())
      .map(([factKey, group]) => {
        const sortedFacts = [...group.facts].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        );
        const sortedEvents = [...group.events].sort((a, b) =>
          a.timestamp.localeCompare(b.timestamp)
        );
        const activeFact =
          sortedFacts.find((f) => f.status === 'active') ?? sortedFacts[sortedFacts.length - 1];
        const pendingConflict = group.conflicts.find((c) => c.status === 'pending');
        const revisionCount = sortedEvents.filter(
          (e) => e.eventType === 'resolved_new' || e.eventType === 'resolved_old'
        ).length;
        const hasConflictHistory =
          group.conflicts.length > 0 ||
          sortedEvents.some((e) => e.eventType === 'conflict_detected');

        return {
          factKey,
          label: activeFact?.label ?? sortedEvents[0]?.label ?? factKey,
          subject: activeFact?.subject ?? 'General',
          category: activeFact?.category ?? sortedEvents[0]?.category ?? 'other',
          activeFact,
          versions: sortedFacts,
          events: sortedEvents,
          pendingConflict,
          revisionCount,
          hasConflictHistory,
        };
      })
      .sort((a, b) => {
        if (a.pendingConflict && !b.pendingConflict) return -1;
        if (!a.pendingConflict && b.pendingConflict) return 1;
        const aTime = a.events[a.events.length - 1]?.timestamp ?? '';
        const bTime = b.events[b.events.length - 1]?.timestamp ?? '';
        return bTime.localeCompare(aTime);
      });
  }, [facts, conflicts, timeline]);

  const dailyActivity = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; captured: number; conflicts: number; resolved: number }
    >();
    for (const ev of timeline) {
      const date = ev.timestamp.slice(0, 10);
      const row = byDate.get(date) ?? { date, captured: 0, conflicts: 0, resolved: 0 };
      if (ev.eventType === 'created') row.captured += 1;
      else if (ev.eventType === 'conflict_detected') row.conflicts += 1;
      else row.resolved += 1;
      byDate.set(date, row);
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10);
  }, [timeline]);

  const maxDailyTotal = useMemo(() => {
    return Math.max(
      1,
      ...dailyActivity.map((d) => d.captured + d.conflicts + d.resolved)
    );
  }, [dailyActivity]);

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((thread) => {
      if (statusFilter === 'revised' && thread.revisionCount === 0 && !thread.hasConflictHistory) {
        return false;
      }
      if (statusFilter === 'conflicted' && !thread.pendingConflict && !thread.hasConflictHistory) {
        return false;
      }
      if (statusFilter === 'stable' && (thread.pendingConflict || thread.revisionCount > 0)) {
        return false;
      }
      if (categoryFilter !== 'ALL' && thread.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        thread.label.toLowerCase().includes(q) ||
        thread.subject.toLowerCase().includes(q) ||
        (thread.activeFact?.value.toLowerCase().includes(q) ?? false) ||
        thread.events.some(
          (e) =>
            e.sourceName.toLowerCase().includes(q) ||
            e.newValue.toLowerCase().includes(q) ||
            (e.previousValue?.toLowerCase().includes(q) ?? false)
        )
      );
    });
  }, [threads, statusFilter, categoryFilter, query]);

  const revisedCount = threads.filter((th) => th.revisionCount > 0 || th.hasConflictHistory).length;
  const pendingCount = threads.filter((th) => Boolean(th.pendingConflict)).length;

  function eventCaption(ev: TimelineEvent): string {
    switch (ev.eventType) {
      case 'created':
        return t.initialCapture;
      case 'confirmed':
        return 'Re-confirmed across sources';
      case 'conflict_detected':
        return t.conflictFlagged;
      case 'resolved_new':
        return t.resolvedUpdate;
      case 'resolved_old':
        return 'Retained baseline value';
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
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('changes')}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Review Conflicts ({pendingCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isManager ? getCopy(language).managerNav.graph : getCopy(language).nav.graph}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4-Column Evolution KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.totalThreads}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {threads.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.revisedThreads}
          </div>
          <div className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-400 tabular-nums">
            {revisedCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.conflictEvents}
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {pendingCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.activeRecords}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {timeline.length}
          </div>
        </div>
      </div>

      {threads.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center space-y-4">
          <GitBranch className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">{t.empty}</p>
          <button
            type="button"
            disabled={loadingSample}
            onClick={onLoadSample}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            {loadingSample ? homeCopy.loadingSample : homeCopy.loadSample}
          </button>
        </div>
      ) : (
        <>
          {/* Daily Memory Mutation Chart */}
          {dailyActivity.length > 0 && (
            <section
              aria-labelledby="evolution-chart-heading"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2
                  id="evolution-chart-heading"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Memory Mutation Activity by Date
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" aria-hidden="true" />
                    Captured
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                    Confirmed / Resolved
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
                    Conflicts Flagged
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {dailyActivity.map((day) => {
                  const total = day.captured + day.resolved + day.conflicts;
                  const pct = Math.max(8, Math.round((total / maxDailyTotal) * 100));
                  const capPct = Math.round((day.captured / total) * 100);
                  const resPct = Math.round((day.resolved / total) * 100);
                  const conPct = Math.max(0, 100 - capPct - resPct);
                  return (
                    <div
                      key={day.date}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {day.date}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {total} events
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex"
                        style={{ width: `${pct}%` }}
                      >
                        {day.captured > 0 && (
                          <div className="bg-blue-600 h-full" style={{ width: `${capPct}%` }} />
                        )}
                        {day.resolved > 0 && (
                          <div className="bg-emerald-600 h-full" style={{ width: `${resPct}%` }} />
                        )}
                        {day.conflicts > 0 && (
                          <div className="bg-amber-500 h-full" style={{ width: `${conPct}%` }} />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {day.captured} new · {day.resolved} resolved · {day.conflicts} conflicts
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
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
                aria-label="Thread evolution filter"
                className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
              >
                {(
                  [
                    { id: 'all', label: t.filterAll },
                    { id: 'revised', label: t.filterUpdated },
                    { id: 'conflicted', label: t.filterConflicted },
                    { id: 'stable', label: t.filterStable },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === item.id}
                    onClick={() => setStatusFilter(item.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      statusFilter === item.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="evo-category-select" className="sr-only">
                Filter by category
              </label>
              <select
                id="evo-category-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | FactCategory)}
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Categories</option>
                <option value="deadline">Deadlines</option>
                <option value="exam_date">Review / Exam Dates</option>
                <option value="venue">Venues</option>
                <option value="task">Tasks</option>
                <option value="policy">Policies</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          {/* Fact Evolution Threads */}
          {filteredThreads.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No memory threads match the current filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredThreads.map((thread) => (
                <article
                  key={thread.factKey}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {thread.label}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{thread.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{thread.category.replace('_', ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{thread.events.length} recorded state changes</span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.currentRecord}
                      </div>
                      <div className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                        {thread.activeFact?.value ?? thread.events[thread.events.length - 1]?.newValue}
                      </div>
                    </div>
                  </div>

                  {/* Chronological Version Progression */}
                  <ol className="space-y-3">
                    {thread.events.map((ev, index) => (
                      <li key={ev.id} className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {ev.eventType === 'conflict_detected' ? (
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                              aria-hidden="true"
                            />
                          ) : ev.eventType === 'resolved_new' || ev.eventType === 'confirmed' ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : ev.eventType === 'created' ? (
                            <Clock
                              className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                              v{index + 1} · {eventCaption(ev)}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {new Date(ev.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
                            {ev.previousValue && (
                              <>
                                <span className="line-through text-slate-400 dark:text-slate-500">
                                  {ev.previousValue}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                              </>
                            )}
                            <span className="font-medium">{ev.newValue}</span>
                          </div>

                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {t.sourceRef}: {ev.sourceName} ({ev.pageOrDate})
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {thread.pendingConflict && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        Pending update: “{thread.pendingConflict.oldValue}” vs “
                        {thread.pendingConflict.newValue}”
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('changes')}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                      >
                        Resolve Conflict
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
