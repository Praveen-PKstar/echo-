import crypto from 'node:crypto';
import type {
  Chunk,
  FactConflict,
  MemoryFact,
  PiiMaskStats,
  SourceDoc,
  SourceType,
  TimelineEvent,
} from '../shared/types.ts';
import {
  detectFactConflictsBatch,
  embedBatchWithCache,
  extractFactsWithGemini,
  extractMediaTextWithGemini,
} from './gemini.ts';
import {
  chunkTextSegments,
  extractPdfTextLocally,
  parseWhatsAppChat,
  type TextSegment,
} from './parser.ts';
import { maskPII } from './pii.ts';
import { loadUserStore, saveUserStore } from './store.ts';

export interface IngestInput {
  user: { userId: string; name: string; email: string };
  sourceName: string;
  sourceType: SourceType;
  rawText?: string;
  fileBuffer?: Buffer;
  mimeType?: string;
  pageOrDateLabel?: string;
}

export interface IngestResult {
  source: SourceDoc;
  chunksAdded: number;
  factsExtracted: number;
  conflictsDetected: number;
  embeddingCacheHits: number;
}

function mergeStats(list: PiiMaskStats[]): PiiMaskStats {
  return list.reduce(
    (acc, cur) => ({
      emails: acc.emails + cur.emails,
      phones: acc.phones + cur.phones,
      ids: acc.ids + cur.ids,
      total: acc.total + cur.total,
    }),
    { emails: 0, phones: 0, ids: 0, total: 0 }
  );
}

export async function ingestKnowledgeSource(input: IngestInput): Promise<IngestResult> {
  const store = loadUserStore(input.user);
  if (!store.profile.consentAcceptedAt) {
    throw new Error('Privacy consent must be accepted before uploading or processing sources.');
  }

  const now = new Date().toISOString();
  const sourceId = `src_${crypto.randomUUID().slice(0, 12)}`;
  const cleanName = input.sourceName.trim().slice(0, 140) || 'Untitled Note';

  let maskedSegments: TextSegment[] = [];
  let piiStats: PiiMaskStats = { emails: 0, phones: 0, ids: 0, total: 0 };

  if (input.sourceType === 'whatsapp') {
    const raw = input.rawText ?? input.fileBuffer?.toString('utf8') ?? '';
    if (!raw.trim()) throw new Error('WhatsApp export text is empty.');
    const parsed = parseWhatsAppChat(raw);
    maskedSegments = parsed.segments;
    piiStats = parsed.piiStats;
  } else if (input.sourceType === 'pdf') {
    if (!input.fileBuffer) throw new Error('PDF file buffer is missing.');
    const localPdf = await extractPdfTextLocally(input.fileBuffer);
    let rawSegments: TextSegment[];
    if (localPdf.hasText) {
      rawSegments = localPdf.segments;
    } else {
      // Fallback for scanned PDFs without embedded text layer
      rawSegments = await extractMediaTextWithGemini(
        input.fileBuffer.toString('base64'),
        'application/pdf',
        true
      );
    }
    const statList: PiiMaskStats[] = [];
    maskedSegments = rawSegments.map((seg) => {
      const m = maskPII(seg.text);
      statList.push(m.stats);
      return { pageOrDate: seg.pageOrDate, text: m.maskedText };
    });
    piiStats = mergeStats(statList);
  } else if (input.sourceType === 'image') {
    if (!input.fileBuffer || !input.mimeType) {
      throw new Error('Image file buffer or MIME type is missing.');
    }
    const ocrSegments = await extractMediaTextWithGemini(
      input.fileBuffer.toString('base64'),
      input.mimeType,
      false
    );
    const statList: PiiMaskStats[] = [];
    maskedSegments = ocrSegments.map((seg) => {
      const m = maskPII(seg.text);
      statList.push(m.stats);
      return { pageOrDate: seg.pageOrDate, text: m.maskedText };
    });
    piiStats = mergeStats(statList);
  } else {
    // txt or paste
    const raw = input.rawText ?? input.fileBuffer?.toString('utf8') ?? '';
    if (!raw.trim()) throw new Error('Text content is empty.');
    const m = maskPII(raw);
    piiStats = m.stats;
    maskedSegments = [
      {
        pageOrDate: input.pageOrDateLabel?.trim() || now.slice(0, 10),
        text: m.maskedText,
      },
    ];
  }

  if (maskedSegments.length === 0 || maskedSegments.every((s) => !s.text.trim())) {
    throw new Error('No readable text could be extracted from this source.');
  }

  // Chunk masked segments
  const chunkDrafts = chunkTextSegments(maskedSegments);
  if (chunkDrafts.length === 0) {
    throw new Error('Source produced zero indexable text chunks.');
  }

  // Embed chunks (with SHA-256 embedding cache)
  const { embeddings, cacheHits } = await embedBatchWithCache(chunkDrafts.map((c) => c.text));

  const newChunks: Chunk[] = chunkDrafts.map((draft, idx) => ({
    id: `chk_${crypto.randomUUID().slice(0, 12)}`,
    userId: input.user.userId,
    sourceId,
    sourceName: cleanName,
    sourceType: input.sourceType,
    pageOrDate: draft.pageOrDate,
    uploadedAt: now,
    text: draft.text,
    embedding: embeddings[idx],
  }));

  // Extract structured campus facts from masked segments
  const extracted = await extractFactsWithGemini(maskedSegments, cleanName);

  const activeFacts = store.facts.filter((f) => f.status === 'active');
  const conflictMatches = await detectFactConflictsBatch(extracted, activeFacts);

  const addedFacts: MemoryFact[] = [];
  const addedConflicts: FactConflict[] = [];
  const addedTimeline: TimelineEvent[] = [];

  for (let i = 0; i < extracted.length; i++) {
    const cand = extracted[i];
    const match = conflictMatches[i];
    const factId = `fct_${crypto.randomUUID().slice(0, 12)}`;

    if (match.matchedExistingFactId && match.isConflict) {
      const oldFact = activeFacts.find((f) => f.id === match.matchedExistingFactId);
      if (oldFact) {
        const pendingFact: MemoryFact = {
          id: factId,
          userId: input.user.userId,
          factKey: oldFact.factKey,
          subject: cand.subject || oldFact.subject,
          category: cand.category || oldFact.category,
          label: cand.label || oldFact.label,
          value: cand.value,
          isoDate: cand.isoDate,
          quote: cand.quote,
          sourceId,
          sourceName: cleanName,
          pageOrDate: cand.pageOrDate,
          status: 'pending_conflict',
          createdAt: now,
          updatedAt: now,
        };
        addedFacts.push(pendingFact);

        const conflict: FactConflict = {
          id: `cnf_${crypto.randomUUID().slice(0, 12)}`,
          userId: input.user.userId,
          factKey: oldFact.factKey,
          subject: pendingFact.subject,
          category: pendingFact.category,
          label: pendingFact.label,
          oldFactId: oldFact.id,
          oldValue: oldFact.value,
          oldSourceId: oldFact.sourceId,
          oldSourceName: oldFact.sourceName,
          oldPageOrDate: oldFact.pageOrDate,
          oldQuote: oldFact.quote,
          newFactId: pendingFact.id,
          newValue: pendingFact.value,
          newSourceId: sourceId,
          newSourceName: cleanName,
          newPageOrDate: cand.pageOrDate,
          newQuote: cand.quote,
          status: 'pending',
          detectedAt: now,
        };
        addedConflicts.push(conflict);

        addedTimeline.push({
          id: `tml_${crypto.randomUUID().slice(0, 12)}`,
          userId: input.user.userId,
          factKey: oldFact.factKey,
          label: oldFact.label,
          category: oldFact.category,
          eventType: 'conflict_detected',
          previousValue: oldFact.value,
          newValue: pendingFact.value,
          sourceId,
          sourceName: cleanName,
          pageOrDate: cand.pageOrDate,
          timestamp: now,
          note: `Conflicting update spotted against ${oldFact.sourceName}`,
        });
        continue;
      }
    }

    if (match.matchedExistingFactId && match.isSameFactUpdate && !match.isConflict) {
      const existing = activeFacts.find((f) => f.id === match.matchedExistingFactId);
      if (existing) {
        addedTimeline.push({
          id: `tml_${crypto.randomUUID().slice(0, 12)}`,
          userId: input.user.userId,
          factKey: existing.factKey,
          label: existing.label,
          category: existing.category,
          eventType: 'confirmed',
          newValue: cand.value,
          sourceId,
          sourceName: cleanName,
          pageOrDate: cand.pageOrDate,
          timestamp: now,
          note: `Re-confirmed in ${cleanName}`,
        });
        continue;
      }
    }

    // New standalone fact
    const newFact: MemoryFact = {
      id: factId,
      userId: input.user.userId,
      factKey: cand.factKey,
      subject: cand.subject,
      category: cand.category,
      label: cand.label,
      value: cand.value,
      isoDate: cand.isoDate,
      quote: cand.quote,
      sourceId,
      sourceName: cleanName,
      pageOrDate: cand.pageOrDate,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    addedFacts.push(newFact);

    addedTimeline.push({
      id: `tml_${crypto.randomUUID().slice(0, 12)}`,
      userId: input.user.userId,
      factKey: newFact.factKey,
      label: newFact.label,
      category: newFact.category,
      eventType: 'created',
      newValue: newFact.value,
      sourceId,
      sourceName: cleanName,
      pageOrDate: cand.pageOrDate,
      timestamp: now,
    });
  }

  const sourceDoc: SourceDoc = {
    id: sourceId,
    userId: input.user.userId,
    name: cleanName,
    type: input.sourceType,
    uploadedAt: now,
    chunkCount: newChunks.length,
    factCount: addedFacts.length,
    piiMasked: piiStats,
    previewText: maskedSegments[0].text.slice(0, 260),
  };

  store.sources.unshift(sourceDoc);
  store.chunks.push(...newChunks);
  store.facts.push(...addedFacts);
  store.conflicts.unshift(...addedConflicts);
  store.timeline.unshift(...addedTimeline);
  saveUserStore(store);

  return {
    source: sourceDoc,
    chunksAdded: newChunks.length,
    factsExtracted: addedFacts.length,
    conflictsDetected: addedConflicts.length,
    embeddingCacheHits: cacheHits,
  };
}
