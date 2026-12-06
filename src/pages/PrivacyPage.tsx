import { ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode, PiiMaskStats, SourceDoc, UserSession } from '../../shared/types.ts';
import { api } from '../api.ts';
import { getCopy } from '../i18n.ts';

interface PrivacyPageProps {
  token: string;
  language: LanguageCode;
  profile: UserSession;
  sources: SourceDoc[];
  onRequireConsent: () => void;
  onRefresh: () => Promise<void>;
}

export function PrivacyPage({
  token,
  language,
  profile,
  sources,
  onRequireConsent,
  onRefresh,
}: PrivacyPageProps) {
  const t = getCopy(language).privacy;
  const [sampleInput, setSampleInput] = useState(
    'Contact HR Arjun at arjun.hr@company.com or +91 98401 22334, Employee ID: 22EMP1084.'
  );
  const [maskOutput, setMaskOutput] = useState<{ maskedText: string; stats: PiiMaskStats } | null>(
    null
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runMaskTest() {
    setError(null);
    try {
      const res = await api.previewMask(token, sampleInput);
      setMaskOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run PII masking preview.');
    }
  }

  async function handleDeleteSource(sourceId: string) {
    setDeletingId(sourceId);
    setError(null);
    try {
      await api.deleteSource(token, sourceId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete source.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleWipeAll() {
    setWiping(true);
    setError(null);
    try {
      await api.wipeAllData(token);
      setConfirmWipe(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete all data.');
    } finally {
      setWiping(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.subtitle}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* Consent Status & Isolation Guarantee */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {profile.consentAcceptedAt
                ? `${t.consentActive} ${new Date(profile.consentAcceptedAt).toLocaleString()}`
                : t.consentPending}
            </span>
          </div>
          {!profile.consentAcceptedAt && (
            <button
              type="button"
              onClick={onRequireConsent}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white whitespace-nowrap"
            >
              {getCopy(language).consent.acceptBtn}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Workspace owner: {profile.name} ({profile.email}) · Workspace ID: {profile.userId} ·
          Uploaded content is wrapped in untrusted data delimiters and never executed as instructions.
        </p>
      </section>

      {/* PII Masking Tester */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.maskTesterTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.maskTesterDesc}</p>
        </div>

        <textarea
          rows={3}
          aria-label="Sample text for PII masking test"
          value={sampleInput}
          onChange={(e) => setSampleInput(e.target.value)}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={runMaskTest}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium whitespace-nowrap"
          >
            {t.maskTesterBtn}
          </button>
        </div>

        {maskOutput && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-2">
            <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 tabular-nums">
              Masked output ({maskOutput.stats.emails} emails · {maskOutput.stats.phones} phones ·{' '}
              {maskOutput.stats.ids} IDs)
            </div>
            <p className="text-sm font-mono text-slate-900 dark:text-slate-100 break-words">
              {maskOutput.maskedText}
            </p>
          </div>
        )}
      </section>

      {/* Individual Source Deletion */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.manageSources}
        </h2>

        {sources.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No sources stored.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {sources.map((src) => (
              <li
                key={src.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {src.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {src.type.toUpperCase()} · {src.chunkCount} chunks · {src.factCount} facts ·{' '}
                    {new Date(src.uploadedAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingId === src.id}
                  onClick={() => handleDeleteSource(src.id)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete source
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Delete All Data */}
      <section className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-red-700 dark:text-red-400">{t.wipeTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.wipeDesc}</p>
        </div>

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-red-300 dark:border-red-800 px-4 py-2 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.wipeBtn}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={wiping}
              onClick={handleWipeAll}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-sm font-medium text-white whitespace-nowrap"
            >
              {t.wipeConfirm}
            </button>
            <button
              type="button"
              onClick={() => setConfirmWipe(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
