import { Calendar, FileText, X } from 'lucide-react';
import type { Citation } from '../../shared/types.ts';

interface CitationDrawerProps {
  citation: Citation | null;
  onClose: () => void;
}

export function CitationDrawer({ citation, onClose }: CitationDrawerProps) {
  if (!citation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-t-xl sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="citation-drawer-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
            >
              {citation.sourceName}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                {citation.sourceType.toUpperCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span>{citation.pageOrDate}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Uploaded {new Date(citation.uploadedAt).toLocaleDateString()}
              </span>
              <span aria-hidden="true">·</span>
              <span>Match {citation.score.toFixed(2)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close citation preview"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 p-4">
            <div className="text-xs font-medium text-blue-700 dark:text-blue-300 mb-1.5">
              Cited excerpt
            </div>
            <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
              “{citation.quote}”
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Full indexed chunk (PII masked)
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {citation.chunkText}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
