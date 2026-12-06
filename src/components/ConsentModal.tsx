import { ShieldCheck, X } from 'lucide-react';
import type { LanguageCode } from '../../shared/types.ts';
import { getCopy } from '../i18n.ts';

interface ConsentModalProps {
  open: boolean;
  language: LanguageCode;
  busy: boolean;
  onAccept: () => void;
  onClose: () => void;
}

export function ConsentModal({ open, language, busy, onAccept, onClose }: ConsentModalProps) {
  if (!open) return null;
  const copy = getCopy(language).consent;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-xl sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 id="consent-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {copy.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.cancelBtn}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {copy.body}
        </p>

        <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
          {copy.points.map((pt, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
              <span>{pt}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {copy.cancelBtn}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onAccept}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            {copy.acceptBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
