import { CheckCircle2, FileUp, Loader2, MessageSquare, ShieldAlert, Type as TypeIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { LanguageCode, UserRole } from '../../shared/types.ts';
import { api, type IngestResponse } from '../api.ts';
import { getCopy } from '../i18n.ts';

interface AddPageProps {
  token: string;
  language: LanguageCode;
  role: UserRole;
  consentAccepted: boolean;
  onRequireConsent: () => void;
  onIngested: () => Promise<void>;
}

type AddMode = 'upload' | 'paste' | 'whatsapp';

export function AddPage({
  token,
  language,
  role,
  consentAccepted,
  onRequireConsent,
  onIngested,
}: AddPageProps) {
  const t = getCopy(language).add;
  const isManager = role === 'manager';
  const [mode, setMode] = useState<AddMode>('upload');
  const [sourceName, setSourceName] = useState('');
  const [pageOrDate, setPageOrDate] = useState('');
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<IngestResponse | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLastResult(null);

    if (!consentAccepted) {
      onRequireConsent();
      return;
    }

    setSubmitting(true);
    try {
      let res: IngestResponse;
      if (mode === 'upload' || (mode === 'whatsapp' && selectedFile)) {
        if (!selectedFile) {
          throw new Error('Please choose a file to upload.');
        }
        if (selectedFile.size > 8 * 1024 * 1024) {
          throw new Error('File exceeds the 8 MB limit.');
        }
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('sourceName', sourceName.trim() || selectedFile.name);
        if (mode === 'whatsapp') fd.append('sourceType', 'whatsapp');
        if (pageOrDate.trim()) fd.append('pageOrDateLabel', pageOrDate.trim());
        res = await api.ingestForm(token, fd);
      } else {
        if (!rawText.trim()) {
          throw new Error('Please enter or paste content before processing.');
        }
        res = await api.ingestText(token, {
          sourceName:
            sourceName.trim() ||
            (mode === 'whatsapp' ? 'WhatsApp_Team_Export.txt' : 'Pasted_Work_Note.txt'),
          sourceType: mode === 'whatsapp' ? 'whatsapp' : 'paste',
          rawText,
          pageOrDateLabel: pageOrDate.trim() || undefined,
        });
      }

      setLastResult(res);
      setSourceName('');
      setPageOrDate('');
      setRawText('');
      setSelectedFile(null);
      await onIngested();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process source.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isManager ? t.managerTitle : t.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isManager ? t.managerSubtitle : t.subtitle}
        </p>
      </div>

      {!consentAccepted && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-4">
          <div className="flex items-center gap-3 text-sm text-blue-950 dark:text-blue-100">
            <ShieldAlert className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{getCopy(language).consent.body}</span>
          </div>
          <button
            type="button"
            onClick={onRequireConsent}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white whitespace-nowrap shrink-0"
          >
            {t.consentRequiredBtn}
          </button>
        </div>
      )}

      {/* Mode segmented tabs */}
      <div
        role="tablist"
        aria-label="Ingestion mode"
        className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'upload'}
          onClick={() => {
            setMode('upload');
            setError(null);
          }}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'upload'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          {t.modeUpload}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'paste'}
          onClick={() => {
            setMode('paste');
            setSelectedFile(null);
            setError(null);
          }}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'paste'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <TypeIcon className="h-4 w-4" aria-hidden="true" />
          {t.modePaste}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'whatsapp'}
          onClick={() => {
            setMode('whatsapp');
            setError(null);
          }}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'whatsapp'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {t.modeWhatsapp}
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="source-name-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.sourceNameLabel}
            </label>
            <input
              id="source-name-input"
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder={isManager ? t.managerSourceNamePlaceholder : t.sourceNamePlaceholder}
              maxLength={140}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="source-date-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.dateLabel}
            </label>
            <input
              id="source-date-input"
              type="text"
              value={pageOrDate}
              onChange={(e) => setPageOrDate(e.target.value)}
              placeholder="e.g. 2026-12-05 or Lecture 7"
              maxLength={60}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {(mode === 'upload' || mode === 'whatsapp') && (
          <div>
            <label
              htmlFor="file-upload-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {mode === 'whatsapp'
                ? 'Upload exported WhatsApp .txt file (optional if pasting below)'
                : t.fileDropLabel}
            </label>
            <input
              id="file-upload-input"
              type="file"
              accept={mode === 'whatsapp' ? '.txt' : '.pdf,.txt,.md,.png,.jpg,.jpeg,.webp'}
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-slate-700 dark:text-slate-300 file:mr-4 file:min-h-[44px] file:px-4 file:py-2 file:rounded-xl file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:text-sm file:font-medium file:text-slate-800 dark:file:text-slate-200 hover:file:bg-slate-200 dark:hover:file:bg-slate-700 cursor-pointer"
            />
            {selectedFile && (
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Selected: {selectedFile.name} · {(selectedFile.size / 1024).toFixed(1)} KB
              </div>
            )}
          </div>
        )}

        {(mode === 'paste' || (mode === 'whatsapp' && !selectedFile)) && (
          <div>
            <label
              htmlFor="raw-text-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {mode === 'whatsapp' ? 'Or paste WhatsApp chat text' : 'Content'}
            </label>
            <textarea
              id="raw-text-input"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                mode === 'whatsapp'
                  ? t.whatsappPlaceholder
                  : isManager
                    ? t.managerPastePlaceholder
                    : t.pastePlaceholder
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting ? t.processing : t.processBtn}
          </button>
        </div>
      </form>

      {lastResult && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-2"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>Processed {lastResult.source.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300 tabular-nums">
            <span>{lastResult.chunksAdded} chunks indexed</span>
            <span aria-hidden="true">·</span>
            <span>{lastResult.factsExtracted} facts extracted</span>
            <span aria-hidden="true">·</span>
            <span>{lastResult.conflictsDetected} conflicts flagged</span>
            <span aria-hidden="true">·</span>
            <span>{lastResult.source.piiMasked.total} PII items masked</span>
            <span aria-hidden="true">·</span>
            <span>{lastResult.embeddingCacheHits} cached embeddings</span>
          </div>
        </div>
      )}
    </div>
  );
}
