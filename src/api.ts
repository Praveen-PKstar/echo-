import type {
  AskResponse,
  EvalCase,
  EvalRunResponse,
  FactConflict,
  LanguageCode,
  MemoryFact,
  PiiMaskStats,
  SourceDoc,
  SourceInspectionResponse,
  TimelineEvent,
  UserRole,
  UserSession,
} from '../shared/types.ts';

export interface DashboardPayload {
  profile: UserSession;
  sources: SourceDoc[];
  facts: MemoryFact[];
  conflicts: FactConflict[];
  timeline: TimelineEvent[];
  evalCases: EvalCase[];
  lastEvalRun: EvalRunResponse | null;
}

export interface IngestResponse {
  source: SourceDoc;
  chunksAdded: number;
  factsExtracted: number;
  conflictsDetected: number;
  embeddingCacheHits: number;
}

async function apiRequest<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const isNetworkErr = /network|failed to fetch/i.test(lastError.message);
      if (!isNetworkErr || attempt === 2) throw lastError;
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  throw lastError ?? new Error('Unknown error');
}

export const api = {
  signIn(name: string, email: string, role: UserRole) {
    return apiRequest<{ token: string; profile: UserSession }>('/api/auth/signin', null, {
      method: 'POST',
      body: JSON.stringify({ name, email, role }),
    });
  },

  getDashboard(token: string) {
    return apiRequest<DashboardPayload>('/api/dashboard', token);
  },

  acceptConsent(token: string) {
    return apiRequest<{ profile: UserSession }>('/api/privacy/consent', token, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  previewMask(token: string, text: string) {
    return apiRequest<{ maskedText: string; stats: PiiMaskStats }>(
      '/api/privacy/mask-preview',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    );
  },

  ingestForm(token: string, formData: FormData) {
    return apiRequest<IngestResponse>('/api/sources/ingest', token, {
      method: 'POST',
      body: formData,
    });
  },

  ingestText(
    token: string,
    payload: {
      sourceName: string;
      sourceType: 'paste' | 'txt' | 'whatsapp';
      rawText: string;
      pageOrDateLabel?: string;
    }
  ) {
    return apiRequest<IngestResponse>('/api/sources/ingest', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loadSampleData(token: string) {
    return apiRequest<{ loadedCount: number; results: IngestResponse[] }>(
      '/api/demo/load',
      token,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  getSourceDetails(token: string, sourceId: string) {
    return apiRequest<SourceInspectionResponse>(`/api/sources/${sourceId}/chunks`, token);
  },

  deleteSource(token: string, sourceId: string) {
    return apiRequest<{ deletedSourceId: string }>(`/api/sources/${sourceId}`, token, {
      method: 'DELETE',
    });
  },

  wipeAllData(token: string) {
    return apiRequest<{ wiped: boolean; profile: UserSession }>('/api/privacy/all', token, {
      method: 'DELETE',
    });
  },

  ask(
    token: string,
    question: string,
    language: LanguageCode,
    history: Array<{ role: 'user' | 'assistant'; text: string }>
  ) {
    return apiRequest<AskResponse>('/api/ask', token, {
      method: 'POST',
      body: JSON.stringify({ question, language, history }),
    });
  },

  resolveConflict(token: string, conflictId: string, decision: 'confirm_new' | 'keep_old') {
    return apiRequest(`/api/conflicts/${conflictId}/resolve`, token, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  },

  saveEvalCases(token: string, cases: EvalCase[]) {
    return apiRequest<{ evalCases: EvalCase[] }>('/api/eval/cases', token, {
      method: 'PUT',
      body: JSON.stringify({ cases }),
    });
  },

  runEvaluation(token: string, cases: EvalCase[]) {
    return apiRequest<EvalRunResponse>('/api/eval/run', token, {
      method: 'POST',
      body: JSON.stringify({ cases }),
    });
  },
};
