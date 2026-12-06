import { Download, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { EvalCase, EvalRunResponse, LanguageCode, UserRole } from '../../shared/types.ts';
import { api } from '../api.ts';
import { getCopy } from '../i18n.ts';

interface EvaluationPageProps {
  token: string;
  language: LanguageCode;
  role: UserRole;
  initialCases: EvalCase[];
  initialRun: EvalRunResponse | null;
  onUpdated: () => Promise<void>;
}

const PRESET_CASES: Omit<EvalCase, 'id'>[] = [
  {
    question: 'When is the Q4 Performance Review Session and where is it held?',
    expectedAnswer:
      'The Q4 Performance Review Session was rescheduled to December 23, 2026 at 10:00 AM in Executive Briefing Room E-101.',
    expectedSource: 'Engineering_Team_WhatsApp.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the registration deadline and pod size for the Trivora Annual Product Summit?',
    expectedAnswer:
      'Registration closes on December 14, 2026 at 6:00 PM at the Innovation Center Auditorium, with 2 to 4 employees per demo pod.',
    expectedSource: 'Annual_Company_Summit_Notice.txt',
    expectRefusal: false,
  },
  {
    question: 'When is the Project Apollo API Freeze due?',
    expectedAnswer: 'Project Apollo API Freeze is due December 10, 2026 by 11:59 PM.',
    expectedSource: 'Q4_Engineering_Handbook_2026.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the Wi-Fi password for the Rooftop Cafeteria?',
    expectedAnswer: "I don't have this information.",
    expectedSource: '',
    expectRefusal: true,
  },
];

const PRESET_CASES_MANAGER: Omit<EvalCase, 'id'>[] = [
  {
    question: 'What is the updated Q4 Performance Review date and venue per the HR circular?',
    expectedAnswer:
      'The Q4 Performance Review was shifted to December 23, 2026 at 10:00 AM in Executive Briefing Room E-101.',
    expectedSource: 'HR_Policy_Circular_Dec2026.txt',
    expectRefusal: false,
  },
  {
    question: 'When must managers upload calibrated appraisal packets to People Ops?',
    expectedAnswer: 'Calibrated appraisal packets must be uploaded by December 19, 2026.',
    expectedSource: 'HR_Policy_Circular_Dec2026.txt',
    expectRefusal: false,
  },
  {
    question: 'When is the final compensation sign-off deadline on the HRIS Portal?',
    expectedAnswer: 'December 29, 2026 by 5:00 PM.',
    expectedSource: 'Q4_Department_Operations_Plan.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the catering budget approved for the Executive Offsite?',
    expectedAnswer: "I don't have this information.",
    expectedSource: '',
    expectRefusal: true,
  },
];

export function EvaluationPage({
  token,
  language,
  role,
  initialCases,
  initialRun,
  onUpdated,
}: EvaluationPageProps) {
  const t = getCopy(language).evaluation;
  const isManager = role === 'manager';
  const [cases, setCases] = useState<EvalCase[]>(initialCases);
  const [runReport, setRunReport] = useState<EvalRunResponse | null>(initialRun);

  const [newQuestion, setNewQuestion] = useState('');
  const [newExpected, setNewExpected] = useState('');
  const [newSource, setNewSource] = useState('');
  const [newExpectRefusal, setNewExpectRefusal] = useState(false);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function syncCases(next: EvalCase[]) {
    setCases(next);
    try {
      await api.saveEvalCases(token, next);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save test cases.');
    }
  }

  async function handleAddCase(e: FormEvent) {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    const item: EvalCase = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      question: newQuestion.trim(),
      expectedAnswer: newExpectRefusal
        ? newExpected.trim() || "I don't have this information."
        : newExpected.trim(),
      expectedSource: newSource.trim(),
      expectRefusal: newExpectRefusal,
    };
    setNewQuestion('');
    setNewExpected('');
    setNewSource('');
    setNewExpectRefusal(false);
    await syncCases([...cases, item]);
  }

  async function handleLoadPreset() {
    const sourcePresets = isManager ? PRESET_CASES_MANAGER : PRESET_CASES;
    const next: EvalCase[] = sourcePresets.map((c, idx) => ({
      ...c,
      id: `ev_preset_${Date.now()}_${idx}`,
    }));
    await syncCases(next);
  }

  async function handleRemoveCase(id: string) {
    await syncCases(cases.filter((c) => c.id !== id));
  }

  async function handleRunAll() {
    if (cases.length === 0 || running) return;
    setRunning(true);
    setError(null);
    try {
      const report = await api.runEvaluation(token, cases);
      setRunReport(report);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation run failed.');
    } finally {
      setRunning(false);
    }
  }

  function exportCsv() {
    if (!runReport) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Question',
      'Expected Answer',
      'Expected Source',
      'Expect Refusal',
      'RAG Answer',
      'RAG Citations',
      'RAG Answer Correct',
      'RAG Citation Correct',
      'RAG Refusal Correct',
      'RAG Latency (ms)',
      'Baseline Answer',
      'Baseline Citations',
      'Baseline Answer Correct',
      'Baseline Citation Correct',
      'Baseline Refusal Correct',
      'Baseline Latency (ms)',
    ];
    const rows = runReport.results.map((r) => [
      r.question,
      r.expectedAnswer,
      r.expectedSource || '',
      r.expectRefusal,
      r.rag.answer,
      r.rag.citations.join('; '),
      r.rag.answerCorrect,
      r.rag.citationCorrect,
      r.rag.refusalCorrect,
      r.rag.latencyMs,
      r.keywordBaseline.answer,
      r.keywordBaseline.citations.join('; '),
      r.keywordBaseline.answerCorrect,
      r.keywordBaseline.citationCorrect,
      r.keywordBaseline.refusalCorrect,
      r.keywordBaseline.latencyMs,
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusmemory-eval-${runReport.runId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleLoadPreset}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {t.loadPreset}
          </button>

          {runReport && (
            <button
              type="button"
              onClick={exportCsv}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.exportCsv}
            </button>
          )}

          <button
            type="button"
            disabled={running || cases.length === 0}
            onClick={handleRunAll}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-sm font-medium text-white whitespace-nowrap"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            {running ? t.running : t.runAll}
          </button>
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

      {/* Measured Summary Comparison (Strictly Measured Only) */}
      {runReport && (
        <section
          aria-labelledby="eval-summary-heading"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="eval-summary-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Measured Comparison ({runReport.summary.totalCases} test cases)
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Measured {new Date(runReport.ranAt).toLocaleString()}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">System</th>
                  <th className="py-2.5 px-4 font-medium text-right">Answer Accuracy</th>
                  <th className="py-2.5 px-4 font-medium text-right">Citation Correctness</th>
                  <th className="py-2.5 px-4 font-medium text-right">Refusal Accuracy</th>
                  <th className="py-2.5 px-4 font-medium text-right">Mean Latency</th>
                  <th className="py-2.5 pl-4 font-medium text-right">P95 Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                <tr>
                  <td className="py-3 pr-4 font-semibold text-blue-700 dark:text-blue-400">
                    CampusMemory RAG (Gemini Embeddings + Grounded QA)
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">
                    {runReport.summary.ragAccuracyPct}%
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">
                    {runReport.summary.ragCitationPct}%
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">
                    {runReport.summary.ragRefusalPct}%
                  </td>
                  <td className="py-3 px-4 text-right">{runReport.summary.ragAvgLatencyMs} ms</td>
                  <td className="py-3 pl-4 text-right">{runReport.summary.ragP95LatencyMs} ms</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-700 dark:text-slate-300">
                    Keyword-Search Baseline (Lexical Match)
                  </td>
                  <td className="py-3 px-4 text-right">{runReport.summary.baselineAccuracyPct}%</td>
                  <td className="py-3 px-4 text-right">{runReport.summary.baselineCitationPct}%</td>
                  <td className="py-3 px-4 text-right">{runReport.summary.baselineRefusalPct}%</td>
                  <td className="py-3 px-4 text-right">
                    {runReport.summary.baselineAvgLatencyMs} ms
                  </td>
                  <td className="py-3 pl-4 text-right">
                    {runReport.summary.baselineP95LatencyMs} ms
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add test case form */}
      <form
        onSubmit={handleAddCase}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.addCase}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="eval-q"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Test question
            </label>
            <input
              id="eval-q"
              type="text"
              required
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="e.g. When is the Q4 Performance Review?"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="eval-src"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Expected source name (optional for refusals)
            </label>
            <input
              id="eval-src"
              type="text"
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              placeholder="e.g. Engineering_Team_WhatsApp.txt"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="eval-ans"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Expected answer
          </label>
          <input
            id="eval-ans"
            type="text"
            required={!newExpectRefusal}
            value={newExpected}
            onChange={(e) => setNewExpected(e.target.value)}
            placeholder={
              newExpectRefusal
                ? "I don't have this information."
                : 'e.g. Rescheduled to December 23, 2026 at 10:00 AM in Hall E-101'
            }
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newExpectRefusal}
              onChange={(e) => setNewExpectRefusal(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Expect refusal (“I don&apos;t have this information.”)</span>
          </label>

          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 text-sm font-medium whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addCase}
          </button>
        </div>
      </form>

      {/* Test Cases & Per-Row Measured Results */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        {cases.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.empty}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {cases.map((tc) => {
              const row = runReport?.results.find((r) => r.caseId === tc.id);
              return (
                <div key={tc.id} className="py-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tc.question}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Expected: {tc.expectedAnswer}
                        {tc.expectedSource ? ` · Source: ${tc.expectedSource}` : ''}
                        {tc.expectRefusal ? ' · Expect Refusal' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCase(tc.id)}
                      aria-label={`Remove question ${tc.question}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {row && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                        <div className="flex items-center justify-between font-medium tabular-nums">
                          <span className="text-blue-700 dark:text-blue-400">CampusMemory RAG</span>
                          <span
                            className={
                              row.rag.answerCorrect
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }
                          >
                            {row.rag.answerCorrect ? 'Pass' : 'Fail'} ·{' '}
                            {row.rag.citationCorrect ? 'Citation OK' : 'Citation Miss'} ·{' '}
                            {row.rag.latencyMs} ms
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{row.rag.answer}</p>
                        {row.rag.citations.length > 0 && (
                          <div className="text-slate-500">
                            Cited: {row.rag.citations.join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                        <div className="flex items-center justify-between font-medium tabular-nums">
                          <span className="text-slate-600 dark:text-slate-300">
                            Keyword Baseline
                          </span>
                          <span
                            className={
                              row.keywordBaseline.answerCorrect
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }
                          >
                            {row.keywordBaseline.answerCorrect ? 'Pass' : 'Fail'} ·{' '}
                            {row.keywordBaseline.citationCorrect ? 'Citation OK' : 'Citation Miss'}{' '}
                            · {row.keywordBaseline.latencyMs} ms
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          {row.keywordBaseline.answer}
                        </p>
                        {row.keywordBaseline.citations.length > 0 && (
                          <div className="text-slate-500">
                            Cited: {row.keywordBaseline.citations.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
