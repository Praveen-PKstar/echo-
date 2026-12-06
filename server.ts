import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type {
  Citation,
  EvalCase,
  EvalCaseReport,
  EvalMetricsSummary,
  EvalRunResponse,
  LanguageCode,
  SourceType,
  UserRole,
} from './shared/types.ts';
import {
  answerGroundedQuestion,
  gradeEvaluationAnswer,
  keywordSearchBaseline,
  retrieveRelevantChunks,
} from './server/gemini.ts';
import { ingestKnowledgeSource } from './server/ingest.ts';
import { maskPII } from './server/pii.ts';
import {
  SAMPLE_EVAL_CASES,
  SAMPLE_EVAL_CASES_MANAGER,
  SAMPLE_SOURCES,
  SAMPLE_SOURCES_MANAGER,
} from './server/sampleData.ts';
import {
  createSignedToken,
  deriveUserIdFromEmail,
  loadUserStore,
  saveUserStore,
  verifySignedToken,
  wipeUserStore,
} from './server/store.ts';

interface AuthedRequest extends Request {
  user?: {
    userId: string;
    name: string;
    email: string;
    role: UserRole;
  };
}

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

// Simple per-user sliding-window rate limiter for AI endpoints (30 requests / 60s)
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(userId: string, maxPerMinute = 30): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (rateBuckets.get(userId) ?? []).filter((t) => t > windowStart);
  if (timestamps.length >= maxPerMinute) {
    rateBuckets.set(userId, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(userId, timestamps);
  return true;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifySignedToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = verified;
  next();
}

function aiRateLimiter(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!checkRateLimit(req.user.userId, 30)) {
    res.status(429).json({
      error: 'Rate limit reached (30 AI requests per minute). Please wait a moment and try again.',
    });
    return;
  }
  next();
}

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return Math.round(sorted[idx]);
}

function detectRefusal(answer: string): boolean {
  const lower = answer.toLowerCase();
  return (
    lower.includes("don't have this information") ||
    lower.includes('do not have this information') ||
    lower.includes('என்னிடம் இந்த தகவல் இல்லை') ||
    lower.includes('insufficient evidence')
  );
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'campusmemory', timestamp: new Date().toISOString() });
  });

  // Sign in (workspace session issued with HMAC Bearer token held in client React memory)
  app.post('/api/auth/signin', (req: Request, res: Response) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role: UserRole = req.body?.role === 'manager' ? 'manager' : 'employee';

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const fallbackName = role === 'manager' ? 'Mgr. ' + rawEmail.split('@')[0] : rawEmail.split('@')[0];
    const name = (rawName || fallbackName).slice(0, 80);
    const userId = deriveUserIdFromEmail(rawEmail, role);
    const store = loadUserStore({ userId, name, email: rawEmail, role });
    if (rawName && store.profile.name !== name) {
      store.profile.name = name;
      saveUserStore(store);
    }
    const token = createSignedToken({
      userId,
      name: store.profile.name,
      email: rawEmail,
      role: store.profile.role,
    });
    res.json({ token, profile: store.profile });
  });

  app.get('/api/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = loadUserStore(req.user!);
    res.json({
      profile: store.profile,
      counts: {
        sources: store.sources.length,
        chunks: store.chunks.length,
        activeFacts: store.facts.filter((f) => f.status === 'active').length,
        pendingConflicts: store.conflicts.filter((c) => c.status === 'pending').length,
      },
    });
  });

  app.post('/api/privacy/consent', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = loadUserStore(req.user!);
    if (!store.profile.consentAcceptedAt) {
      store.profile.consentAcceptedAt = new Date().toISOString();
      saveUserStore(store);
    }
    res.json({ profile: store.profile });
  });

  app.post('/api/privacy/mask-preview', requireAuth, (req: AuthedRequest, res: Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, 10000) : '';
    res.json(maskPII(text));
  });

  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = loadUserStore(req.user!);
    res.json({
      profile: store.profile,
      sources: store.sources,
      facts: store.facts,
      conflicts: store.conflicts,
      timeline: store.timeline,
      evalCases: store.evalCases,
      lastEvalRun: store.lastEvalRun,
    });
  });

  app.post(
    '/api/sources/ingest',
    requireAuth,
    aiRateLimiter,
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({ error: 'File exceeds the 8 MB upload limit.' });
            return;
          }
          res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
          return;
        }
        next();
      });
    },
    async (req: AuthedRequest, res: Response) => {
      try {
        const file = req.file;
        const bodyType = typeof req.body?.sourceType === 'string' ? req.body.sourceType : '';
        const bodyName = typeof req.body?.sourceName === 'string' ? req.body.sourceName : '';
        const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;
        const pageOrDateLabel =
          typeof req.body?.pageOrDateLabel === 'string' ? req.body.pageOrDateLabel : undefined;

        let sourceType: SourceType = 'paste';
        let sourceName = bodyName || file?.originalname || 'Campus Note';

        if (file) {
          const mime = file.mimetype.toLowerCase();
          const ext = path.extname(file.originalname).toLowerCase();
          if (bodyType === 'whatsapp') {
            sourceType = 'whatsapp';
          } else if (mime === 'application/pdf' || ext === '.pdf') {
            sourceType = 'pdf';
          } else if (
            mime.startsWith('image/') &&
            ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)
          ) {
            sourceType = 'image';
          } else if (mime.startsWith('text/') || ext === '.txt' || ext === '.md') {
            sourceType = bodyType === 'whatsapp' ? 'whatsapp' : 'txt';
          } else {
            res.status(400).json({
              error: 'Unsupported file type. Upload PDF, TXT, or PNG/JPG/WEBP images.',
            });
            return;
          }
        } else {
          if (bodyType === 'whatsapp') sourceType = 'whatsapp';
          else if (bodyType === 'txt') sourceType = 'txt';
          else sourceType = 'paste';
        }

        const result = await ingestKnowledgeSource({
          user: req.user!,
          sourceName,
          sourceType,
          rawText,
          fileBuffer: file?.buffer,
          mimeType: file?.mimetype,
          pageOrDateLabel,
        });

        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to process source.';
        const status = message.includes('consent') ? 403 : 400;
        res.status(status).json({ error: message });
      }
    }
  );

  app.post('/api/demo/load', requireAuth, aiRateLimiter, async (req: AuthedRequest, res: Response) => {
    try {
      const store = loadUserStore(req.user!);
      if (!store.profile.consentAcceptedAt) {
        res.status(403).json({
          error: 'Please accept the privacy consent notice before loading sample data.',
        });
        return;
      }

      const existingNames = new Set(store.sources.map((s) => s.name));
      const results = [];
      const isManager = store.profile.role === 'manager';
      const sampleSources = isManager ? SAMPLE_SOURCES_MANAGER : SAMPLE_SOURCES;
      const sampleEvalCases = isManager ? SAMPLE_EVAL_CASES_MANAGER : SAMPLE_EVAL_CASES;

      for (const sample of sampleSources) {
        if (existingNames.has(sample.name)) continue;
        const r = await ingestKnowledgeSource({
          user: req.user!,
          sourceName: sample.name,
          sourceType: sample.type,
          rawText: sample.text,
        });
        results.push(r);
      }

      // Seed default evaluation cases if user doesn't have any yet
      const updated = loadUserStore(req.user!);
      if (updated.evalCases.length === 0) {
        updated.evalCases = sampleEvalCases.map((c) => ({
          ...c,
          id: `ev_${crypto.randomUUID().slice(0, 10)}`,
        }));
        saveUserStore(updated);
      }

      res.json({
        loadedCount: results.length,
        results,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load sample data.',
      });
    }
  });

  app.get('/api/sources/:sourceId/chunks', requireAuth, (req: AuthedRequest, res: Response) => {
    const sourceId = String(req.params.sourceId || '').trim();
    const store = loadUserStore(req.user!);
    const source = store.sources.find((s) => s.id === sourceId);
    if (!source) {
      res.status(404).json({ error: 'Source not found.' });
      return;
    }

    const chunks = store.chunks
      .filter((c) => c.sourceId === sourceId)
      .map(({ embedding: _embedding, userId: _userId, ...rest }) => rest);
    const facts = store.facts.filter((f) => f.sourceId === sourceId);

    res.json({ source, chunks, facts });
  });

  app.delete('/api/sources/:sourceId', requireAuth, (req: AuthedRequest, res: Response) => {
    const sourceId = String(req.params.sourceId || '').trim();
    const store = loadUserStore(req.user!);

    const exists = store.sources.some((s) => s.id === sourceId);
    if (!exists) {
      res.status(404).json({ error: 'Source not found.' });
      return;
    }

    // Identify facts superseded by a conflict coming from this deleted source so they can be restored
    const affectedConflicts = store.conflicts.filter(
      (c) => c.newSourceId === sourceId || c.oldSourceId === sourceId
    );
    const restoreFactIds = new Set(
      affectedConflicts
        .filter((c) => c.newSourceId === sourceId && c.status === 'confirmed_new')
        .map((c) => c.oldFactId)
    );

    store.sources = store.sources.filter((s) => s.id !== sourceId);
    store.chunks = store.chunks.filter((c) => c.sourceId !== sourceId);
    store.facts = store.facts
      .filter((f) => f.sourceId !== sourceId)
      .map((f) => (restoreFactIds.has(f.id) ? { ...f, status: 'active' as const } : f));
    store.conflicts = store.conflicts.filter(
      (c) => c.newSourceId !== sourceId && c.oldSourceId !== sourceId
    );
    store.timeline = store.timeline.filter((t) => t.sourceId !== sourceId);

    saveUserStore(store);
    res.json({ deletedSourceId: sourceId });
  });

  app.delete('/api/privacy/all', requireAuth, (req: AuthedRequest, res: Response) => {
    wipeUserStore(req.user!.userId);
    const fresh = loadUserStore(req.user!);
    res.json({ wiped: true, profile: fresh.profile });
  });

  app.post('/api/ask', requireAuth, aiRateLimiter, async (req: AuthedRequest, res: Response) => {
    const started = performance.now();
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const language: LanguageCode = req.body?.language === 'ta' ? 'ta' : 'en';
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

      if (!question) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      const store = loadUserStore(req.user!);
      const activeFacts = store.facts.filter((f) => f.status === 'active');

      const { ranked, cachedEmbeddingUsed } = await retrieveRelevantChunks(question, store.chunks, 6);
      const aiResult = await answerGroundedQuestion({
        question,
        rankedChunks: ranked,
        activeFacts,
        language,
        history,
      });

      const chunkById = new Map(ranked.map((r) => [r.chunk.id, r]));
      const citations: Citation[] = [];

      if (!aiResult.insufficientEvidence) {
        for (const c of aiResult.citations) {
          const entry = chunkById.get(c.chunkId);
          if (!entry) continue;
          citations.push({
            chunkId: entry.chunk.id,
            sourceId: entry.chunk.sourceId,
            sourceName: entry.chunk.sourceName,
            sourceType: entry.chunk.sourceType,
            pageOrDate: entry.chunk.pageOrDate,
            uploadedAt: entry.chunk.uploadedAt,
            quote: c.quote || entry.chunk.text.slice(0, 140),
            chunkText: entry.chunk.text,
            score: Number(entry.score.toFixed(3)),
          });
        }
      }

      const latencyMs = Math.round(performance.now() - started);
      res.json({
        answer: aiResult.answer,
        insufficientEvidence: aiResult.insufficientEvidence,
        citations,
        latencyMs,
        cachedEmbeddingUsed,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to answer question.',
      });
    }
  });

  app.post(
    '/api/conflicts/:conflictId/resolve',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const conflictId = String(req.params.conflictId || '').trim();
      const decision = req.body?.decision;
      if (decision !== 'confirm_new' && decision !== 'keep_old') {
        res.status(400).json({ error: 'Decision must be confirm_new or keep_old.' });
        return;
      }

      const store = loadUserStore(req.user!);
      const conflict = store.conflicts.find((c) => c.id === conflictId);
      if (!conflict) {
        res.status(404).json({ error: 'Conflict record not found.' });
        return;
      }

      const now = new Date().toISOString();
      const oldFact = store.facts.find((f) => f.id === conflict.oldFactId);
      const newFact = store.facts.find((f) => f.id === conflict.newFactId);

      if (decision === 'confirm_new') {
        conflict.status = 'confirmed_new';
        conflict.resolvedAt = now;
        if (oldFact) {
          oldFact.status = 'superseded';
          oldFact.updatedAt = now;
        }
        if (newFact) {
          newFact.status = 'active';
          newFact.updatedAt = now;
        }
        store.timeline.unshift({
          id: `tml_${crypto.randomUUID().slice(0, 12)}`,
          userId: req.user!.userId,
          factKey: conflict.factKey,
          label: conflict.label,
          category: conflict.category,
          eventType: 'resolved_new',
          previousValue: conflict.oldValue,
          newValue: conflict.newValue,
          sourceId: conflict.newSourceId,
          sourceName: conflict.newSourceName,
          pageOrDate: conflict.newPageOrDate,
          timestamp: now,
          note: `Confirmed update from ${conflict.newSourceName}`,
        });
      } else {
        conflict.status = 'kept_old';
        conflict.resolvedAt = now;
        if (oldFact) {
          oldFact.status = 'active';
          oldFact.updatedAt = now;
        }
        if (newFact) {
          newFact.status = 'rejected';
          newFact.updatedAt = now;
        }
        store.timeline.unshift({
          id: `tml_${crypto.randomUUID().slice(0, 12)}`,
          userId: req.user!.userId,
          factKey: conflict.factKey,
          label: conflict.label,
          category: conflict.category,
          eventType: 'resolved_old',
          previousValue: conflict.newValue,
          newValue: conflict.oldValue,
          sourceId: conflict.oldSourceId,
          sourceName: conflict.oldSourceName,
          pageOrDate: conflict.oldPageOrDate,
          timestamp: now,
          note: `Kept original value from ${conflict.oldSourceName}`,
        });
      }

      saveUserStore(store);
      res.json({ conflict });
    }
  );

  app.put('/api/eval/cases', requireAuth, (req: AuthedRequest, res: Response) => {
    const incoming = Array.isArray(req.body?.cases) ? req.body.cases : null;
    if (!incoming) {
      res.status(400).json({ error: 'cases array is required.' });
      return;
    }

    const sanitized: EvalCase[] = (incoming as unknown[])
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .slice(0, 50)
      .map((c: Record<string, unknown>): EvalCase => ({
        id: typeof c.id === 'string' && c.id ? c.id : `ev_${crypto.randomUUID().slice(0, 10)}`,
        question: String(c.question || '').trim().slice(0, 400),
        expectedAnswer: String(c.expectedAnswer || '').trim().slice(0, 600),
        expectedSource: c.expectedSource ? String(c.expectedSource).trim().slice(0, 140) : '',
        expectRefusal: Boolean(c.expectRefusal),
      }))
      .filter((c: EvalCase) => c.question.length > 0);

    const store = loadUserStore(req.user!);
    store.evalCases = sanitized;
    saveUserStore(store);
    res.json({ evalCases: store.evalCases });
  });

  app.post('/api/eval/run', requireAuth, aiRateLimiter, async (req: AuthedRequest, res: Response) => {
    try {
      const store = loadUserStore(req.user!);
      const casesToRun: EvalCase[] =
        Array.isArray(req.body?.cases) && req.body.cases.length > 0
          ? req.body.cases
          : store.evalCases;

      if (!casesToRun || casesToRun.length === 0) {
        res.status(400).json({ error: 'Add at least one evaluation test case before running.' });
        return;
      }

      // Persist latest cases
      store.evalCases = casesToRun.slice(0, 30);
      const activeFacts = store.facts.filter((f) => f.status === 'active');

      const reports: EvalCaseReport[] = [];

      for (const tc of store.evalCases) {
        // 1. Run CampusMemory RAG
        const ragStart = performance.now();
        const { ranked } = await retrieveRelevantChunks(tc.question, store.chunks, 6);
        const ragAns = await answerGroundedQuestion({
          question: tc.question,
          rankedChunks: ranked,
          activeFacts,
          language: 'en',
        });
        const ragLatency = Math.round(performance.now() - ragStart);

        const ragRefused = ragAns.insufficientEvidence || detectRefusal(ragAns.answer);
        const ragSources = ragAns.citations
          .map((c) => ranked.find((r) => r.chunk.id === c.chunkId)?.chunk.sourceName)
          .filter((x): x is string => Boolean(x));

        let ragAnswerCorrect = false;
        let ragReason = '';
        if (tc.expectRefusal) {
          ragAnswerCorrect = ragRefused;
          ragReason = ragRefused
            ? 'Correctly refused due to insufficient evidence.'
            : 'Failed to refuse an unanswerable question.';
        } else if (ragRefused) {
          ragAnswerCorrect = false;
          ragReason = 'Refused even though expected answer was present.';
        } else {
          const grade = await gradeEvaluationAnswer({
            question: tc.question,
            expectedAnswer: tc.expectedAnswer,
            actualAnswer: ragAns.answer,
          });
          ragAnswerCorrect = grade.isCorrect;
          ragReason = grade.reason;
        }

        const expectedSourceNorm = (tc.expectedSource || '').trim().toLowerCase();
        const ragCitationCorrect = tc.expectRefusal
          ? ragSources.length === 0
          : !expectedSourceNorm ||
            ragSources.some((s) => s.toLowerCase().includes(expectedSourceNorm));

        const ragRefusalCorrect = tc.expectRefusal ? ragRefused : !ragRefused;

        // 2. Run Keyword-Search Baseline
        const baseStart = performance.now();
        const baseAns = keywordSearchBaseline(tc.question, store.chunks, 3);
        const baseLatency = Math.max(1, Math.round(performance.now() - baseStart));
        const baseSources = baseAns.topChunks.map((t) => t.chunk.sourceName);

        let baseAnswerCorrect = false;
        let baseReason = '';
        if (tc.expectRefusal) {
          baseAnswerCorrect = baseAns.refused;
          baseReason = baseAns.refused
            ? 'Keyword baseline returned no matching snippets.'
            : 'Keyword baseline returned an irrelevant snippet.';
        } else if (baseAns.refused) {
          baseAnswerCorrect = false;
          baseReason = 'Keyword baseline missed relevant chunks.';
        } else {
          const grade = await gradeEvaluationAnswer({
            question: tc.question,
            expectedAnswer: tc.expectedAnswer,
            actualAnswer: baseAns.answer,
          });
          baseAnswerCorrect = grade.isCorrect;
          baseReason = grade.reason;
        }

        const baseCitationCorrect = tc.expectRefusal
          ? baseSources.length === 0
          : !expectedSourceNorm ||
            baseSources.some((s) => s.toLowerCase().includes(expectedSourceNorm));

        const baseRefusalCorrect = tc.expectRefusal ? baseAns.refused : !baseAns.refused;

        reports.push({
          caseId: tc.id,
          question: tc.question,
          expectedAnswer: tc.expectedAnswer,
          expectedSource: tc.expectedSource,
          expectRefusal: tc.expectRefusal,
          rag: {
            answer: ragAns.answer,
            citations: Array.from(new Set(ragSources)),
            refused: ragRefused,
            answerCorrect: ragAnswerCorrect,
            citationCorrect: ragCitationCorrect,
            refusalCorrect: ragRefusalCorrect,
            latencyMs: ragLatency,
            gradingReason: ragReason,
          },
          keywordBaseline: {
            answer: baseAns.answer,
            citations: Array.from(new Set(baseSources)),
            refused: baseAns.refused,
            answerCorrect: baseAnswerCorrect,
            citationCorrect: baseCitationCorrect,
            refusalCorrect: baseRefusalCorrect,
            latencyMs: baseLatency,
            gradingReason: baseReason,
          },
        });
      }

      const n = reports.length;
      const refusalCases = reports.filter((r) => r.expectRefusal);
      const pct = (count: number, total: number) =>
        total === 0 ? 100 : Math.round((count / total) * 100);

      const ragLatencies = reports.map((r) => r.rag.latencyMs);
      const baseLatencies = reports.map((r) => r.keywordBaseline.latencyMs);

      const summary: EvalMetricsSummary = {
        totalCases: n,
        ragAccuracyPct: pct(reports.filter((r) => r.rag.answerCorrect).length, n),
        ragCitationPct: pct(reports.filter((r) => r.rag.citationCorrect).length, n),
        ragRefusalPct:
          refusalCases.length > 0
            ? pct(refusalCases.filter((r) => r.rag.refused).length, refusalCases.length)
            : pct(reports.filter((r) => r.rag.refusalCorrect).length, n),
        ragAvgLatencyMs: Math.round(ragLatencies.reduce((a, b) => a + b, 0) / n),
        ragP95LatencyMs: percentile95(ragLatencies),
        baselineAccuracyPct: pct(reports.filter((r) => r.keywordBaseline.answerCorrect).length, n),
        baselineCitationPct: pct(reports.filter((r) => r.keywordBaseline.citationCorrect).length, n),
        baselineRefusalPct:
          refusalCases.length > 0
            ? pct(refusalCases.filter((r) => r.keywordBaseline.refused).length, refusalCases.length)
            : pct(reports.filter((r) => r.keywordBaseline.refusalCorrect).length, n),
        baselineAvgLatencyMs: Math.round(baseLatencies.reduce((a, b) => a + b, 0) / n),
        baselineP95LatencyMs: percentile95(baseLatencies),
      };

      const runResult: EvalRunResponse = {
        runId: `eval_${crypto.randomUUID().slice(0, 10)}`,
        ranAt: new Date().toISOString(),
        summary,
        results: reports,
      };

      store.lastEvalRun = runResult;
      saveUserStore(store);

      res.json(runResult);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Evaluation run failed.',
      });
    }
  });

  // Vite dev middleware or production static build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CampusMemory server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
