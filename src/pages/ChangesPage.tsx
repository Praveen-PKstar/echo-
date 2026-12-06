import { AlertTriangle, Check, CheckCircle2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { FactConflict, LanguageCode, UserRole } from '../../shared/types.ts';
import { api } from '../api.ts';
import { getCopy } from '../i18n.ts';

interface ChangesPageProps {
  token: string;
  language: LanguageCode;
  role: UserRole;
  conflicts: FactConflict[];
  onResolved: () => Promise<void>;
}

export function ChangesPage({ token, language, role, conflicts, onResolved }: ChangesPageProps) {
  const t = getCopy(language).changes;
  const isManager = role === 'manager';
  const [tab, setTab] = useState<'pending' | 'resolved'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pending = conflicts.filter((c) => c.status === 'pending');
  const resolved = conflicts.filter((c) => c.status !== 'pending');
  const items = tab === 'pending' ? pending : resolved;

  async function resolve(conflictId: string, decision: 'confirm_new' | 'keep_old') {
    setBusyId(conflictId);
    setError(null);
    try {
      await api.resolveConflict(token, conflictId, decision);
      await onResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve conflict.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isManager ? t.managerTitle : t.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isManager ? t.managerSubtitle : t.subtitle}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Conflict status filter"
        className="inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pending'}
          onClick={() => setTab('pending')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap tabular-nums transition-colors ${
            tab === 'pending'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {t.pendingTab} ({pending.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'resolved'}
          onClick={() => setTab('resolved')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap tabular-nums transition-colors ${
            tab === 'resolved'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {t.resolvedTab} ({resolved.length})
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {tab === 'pending' ? t.emptyPending : t.emptyResolved}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((c) => (
            <article
              key={c.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {c.label}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{c.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>Detected {new Date(c.detectedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                {c.status === 'pending' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Conflict pending
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {c.status === 'confirmed_new' ? 'Confirmed new value' : 'Kept existing value'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {isManager ? t.managerPreviousLabel : t.previousLabel}
                  </div>
                  <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {c.oldValue}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 italic">“{c.oldQuote}”</p>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {c.oldSourceName} · {c.oldPageOrDate}
                  </div>
                </div>

                <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/25 p-4 space-y-2">
                  <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    {isManager ? t.managerNewLabel : t.newLabel}
                  </div>
                  <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {c.newValue}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 italic">“{c.newQuote}”</p>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {c.newSourceName} · {c.newPageOrDate}
                  </div>
                </div>
              </div>

              {c.status === 'pending' && (
                <div className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-1">
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => resolve(c.id, 'keep_old')}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {isManager ? t.managerKeepOld : t.keepOld}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => resolve(c.id, 'confirm_new')}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2 text-sm font-medium text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {isManager ? t.managerConfirmNew : t.confirmNew}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
