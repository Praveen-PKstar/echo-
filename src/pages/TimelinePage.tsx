import { ArrowRight, CheckCircle2, Clock, GitCommitHorizontal, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LanguageCode, TimelineEvent, UserRole } from '../../shared/types.ts';
import { getCopy } from '../i18n.ts';

interface TimelinePageProps {
  language: LanguageCode;
  role: UserRole;
  timeline: TimelineEvent[];
}

export function TimelinePage({ language, role, timeline }: TimelinePageProps) {
  const t = getCopy(language).timeline;
  const isManager = role === 'manager';
  const [selectedFactKey, setSelectedFactKey] = useState<string>('ALL');

  const factKeys = useMemo(() => {
    const set = new Map<string, string>();
    for (const ev of timeline) {
      if (!set.has(ev.factKey)) {
        set.set(ev.factKey, ev.label);
      }
    }
    return Array.from(set.entries()).map(([key, label]) => ({ key, label }));
  }, [timeline]);

  const filtered = useMemo(() => {
    if (selectedFactKey === 'ALL') return timeline;
    return timeline.filter((ev) => ev.factKey === selectedFactKey);
  }, [timeline, selectedFactKey]);

  function eventLabel(type: TimelineEvent['eventType']) {
    switch (type) {
      case 'created':
        return 'First captured';
      case 'confirmed':
        return 'Confirmed';
      case 'conflict_detected':
        return 'Conflict flagged';
      case 'resolved_new':
        return 'Updated to new value';
      case 'resolved_old':
        return 'Kept previous value';
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isManager ? t.managerTitle : t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isManager ? t.managerSubtitle : t.subtitle}
          </p>
        </div>

        {factKeys.length > 0 && (
          <div className="shrink-0">
            <label htmlFor="timeline-fact-filter" className="sr-only">
              Filter by fact
            </label>
            <select
              id="timeline-fact-filter"
              value={selectedFactKey}
              onChange={(e) => setSelectedFactKey(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">{t.filterAll}</option>
              {factKeys.map((fk) => (
                <option key={fk.key} value={fk.key}>
                  {fk.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t.empty}
        </div>
      ) : (
        <ol className="space-y-4">
          {filtered.map((ev) => (
            <li
              key={ev.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-start gap-4"
            >
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {ev.eventType === 'conflict_detected' ? (
                  <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                ) : ev.eventType === 'resolved_new' || ev.eventType === 'confirmed' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : ev.eventType === 'created' ? (
                  <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                ) : (
                  <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {ev.label}
                  </h2>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      ev.eventType === 'conflict_detected'
                        ? 'text-amber-700 dark:text-amber-400'
                        : ev.eventType === 'resolved_new'
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {eventLabel(ev.eventType)}
                  </span>
                </div>

                <div className="mt-2 text-sm text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-2">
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

                {ev.note && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{ev.note}</p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{ev.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Ref: {ev.pageOrDate}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(ev.timestamp).toLocaleString()}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
