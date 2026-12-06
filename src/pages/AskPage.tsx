import { FileText, Loader2, Mic, MicOff, Send, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Citation, LanguageCode, UserRole } from '../../shared/types.ts';
import { api } from '../api.ts';
import { CitationDrawer } from '../components/CitationDrawer.tsx';
import { getCopy } from '../i18n.ts';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  insufficientEvidence?: boolean;
  citations?: Citation[];
  latencyMs?: number;
  cachedEmbeddingUsed?: boolean;
}

interface AskPageProps {
  token: string;
  language: LanguageCode;
  role: UserRole;
  hasSources: boolean;
}

export function AskPage({ token, language, role, hasSources }: AskPageProps) {
  const t = getCopy(language).ask;
  const a11y = getCopy(language).a11y;
  const isManager = role === 'manager';
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || loading) return;

    setError(null);
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: q };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setQuestion('');
    setLoading(true);

    try {
      const history = turns.slice(-4).map((m) => ({ role: m.role, text: m.text }));
      const res = await api.ask(token, q, language, history);
      setTurns([
        ...nextTurns,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          insufficientEvidence: res.insufficientEvidence,
          citations: res.citations,
          latencyMs: res.latencyMs,
          cachedEmbeddingUsed: res.cachedEmbeddingUsed,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query memory.');
    } finally {
      setLoading(false);
    }
  }

  function startVoiceInput() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    rec.lang = language === 'ta' ? 'ta-IN' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    setListening(true);
    setError(null);

    rec.onresult = (ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setListening(false);
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    rec.start();
  }

  function toggleReadAloud(turn: ChatTurn) {
    if (!('speechSynthesis' in window)) return;
    if (speakingId === turn.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(turn.text);
    utter.lang = language === 'ta' ? 'ta-IN' : 'en-US';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(turn.id);
    window.speechSynthesis.speak(utter);
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isManager ? t.managerTitle : t.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isManager ? t.managerSubtitle : t.subtitle}
          </p>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => setTurns([])}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t.clearChat}
          </button>
        )}
      </div>

      {/* Conversation stream */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 min-h-[380px] flex flex-col justify-between gap-5">
        {turns.length === 0 ? (
          <div className="my-auto py-12 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isManager ? t.managerEmptyTitle : t.emptyTitle}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t.emptyHint}
            </p>
            {hasSources && (
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                {(isManager
                  ? [
                      'What is the updated Q4 Performance Review date and venue?',
                      'When is the final compensation sign-off deadline?',
                      'What is the catering budget for the Executive Offsite?',
                    ]
                  : [
                      'When is the Q4 Performance Review Session?',
                      'Where is the Annual Product Summit held and what is the deadline?',
                      'What is the Rooftop Cafeteria Wi-Fi password?',
                    ]
                ).map((sampleQ) => (
                  <button
                    key={sampleQ}
                    type="button"
                    onClick={() => setQuestion(sampleQ)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {sampleQ}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={
                  turn.role === 'user'
                    ? 'ml-auto max-w-2xl rounded-xl bg-blue-600 text-white px-4 py-3 text-sm leading-relaxed'
                    : 'mr-auto max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3'
                }
              >
                <div className="text-sm leading-relaxed whitespace-pre-wrap">{turn.text}</div>

                {turn.role === 'assistant' && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {turn.latencyMs !== undefined && <span>{turn.latencyMs} ms</span>}
                      {turn.cachedEmbeddingUsed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>cached query vector</span>
                        </>
                      )}
                      {turn.insufficientEvidence && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            Refused (insufficient evidence)
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleReadAloud(turn)}
                      aria-label={speakingId === turn.id ? a11y.stopReading : a11y.readAloud}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    >
                      {speakingId === turn.id ? (
                        <>
                          <VolumeX className="h-4 w-4" aria-hidden="true" />
                          {a11y.stopReading}
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                          {a11y.readAloud}
                        </>
                      )}
                    </button>
                  </div>
                )}

                {turn.citations && turn.citations.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.citationsHeading}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {turn.citations.map((cit, idx) => (
                        <button
                          key={`${cit.chunkId}_${idx}`}
                          type="button"
                          onClick={() => setActiveCitation(cit)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:border-blue-500 dark:hover:border-blue-400 transition-colors"
                        >
                          <FileText
                            className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
                            aria-hidden="true"
                          />
                          <span className="font-medium truncate max-w-[180px]">
                            {cit.sourceName}
                          </span>
                          <span aria-hidden="true" className="text-slate-400">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {cit.pageOrDate}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                <span>{t.thinking}</span>
              </div>
            )}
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

        {/* Question input form */}
        <form onSubmit={handleAsk} className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={startVoiceInput}
            aria-label={listening ? a11y.listening : a11y.voiceInput}
            title={a11y.voiceInput}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors shrink-0 ${
              listening
                ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <label htmlFor="ask-question-input" className="sr-only">
            {t.placeholder}
          </label>
          <input
            id="ask-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              listening ? a11y.listening : isManager ? t.managerPlaceholder : t.placeholder
            }
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2 text-sm text-slate-900 dark:text-slate-100"
          />

          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{t.askBtn}</span>
          </button>
        </form>
      </div>

      <CitationDrawer citation={activeCitation} onClose={() => setActiveCitation(null)} />
    </div>
  );
}
