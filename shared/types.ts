export type SourceType = 'pdf' | 'txt' | 'image' | 'paste' | 'whatsapp';

export type FactCategory = 'deadline' | 'exam_date' | 'venue' | 'task' | 'policy' | 'other';

export type LanguageCode = 'en' | 'ta';

export type UserRole = 'employee' | 'manager';

export interface PiiMaskStats {
  emails: number;
  phones: number;
  ids: number;
  total: number;
}

export interface SourceDoc {
  id: string;
  userId: string;
  name: string;
  type: SourceType;
  uploadedAt: string;
  chunkCount: number;
  factCount: number;
  piiMasked: PiiMaskStats;
  previewText: string;
}

export interface Chunk {
  id: string;
  userId: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  pageOrDate: string;
  uploadedAt: string;
  text: string;
  embedding: number[];
}

export interface MemoryFact {
  id: string;
  userId: string;
  factKey: string;
  subject: string;
  category: FactCategory;
  label: string;
  value: string;
  isoDate?: string;
  quote: string;
  sourceId: string;
  sourceName: string;
  pageOrDate: string;
  status: 'active' | 'pending_conflict' | 'superseded' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface FactConflict {
  id: string;
  userId: string;
  factKey: string;
  subject: string;
  category: FactCategory;
  label: string;
  oldFactId: string;
  oldValue: string;
  oldSourceId: string;
  oldSourceName: string;
  oldPageOrDate: string;
  oldQuote: string;
  newFactId: string;
  newValue: string;
  newSourceId: string;
  newSourceName: string;
  newPageOrDate: string;
  newQuote: string;
  status: 'pending' | 'confirmed_new' | 'kept_old';
  detectedAt: string;
  resolvedAt?: string;
}

export interface TimelineEvent {
  id: string;
  userId: string;
  factKey: string;
  label: string;
  category: FactCategory;
  eventType: 'created' | 'confirmed' | 'conflict_detected' | 'resolved_new' | 'resolved_old';
  previousValue?: string;
  newValue: string;
  sourceId: string;
  sourceName: string;
  pageOrDate: string;
  timestamp: string;
  note?: string;
}

export interface Citation {
  chunkId: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  pageOrDate: string;
  uploadedAt: string;
  quote: string;
  chunkText: string;
  score: number;
}

export interface AskResponse {
  answer: string;
  insufficientEvidence: boolean;
  citations: Citation[];
  latencyMs: number;
  cachedEmbeddingUsed: boolean;
}

export interface EvalCase {
  id: string;
  question: string;
  expectedAnswer: string;
  expectedSource?: string;
  expectRefusal: boolean;
}

export interface EvalSystemResult {
  answer: string;
  citations: string[];
  refused: boolean;
  answerCorrect: boolean;
  citationCorrect: boolean;
  refusalCorrect: boolean;
  latencyMs: number;
  gradingReason?: string;
}

export interface EvalCaseReport {
  caseId: string;
  question: string;
  expectedAnswer: string;
  expectedSource?: string;
  expectRefusal: boolean;
  rag: EvalSystemResult;
  keywordBaseline: EvalSystemResult;
}

export interface EvalMetricsSummary {
  totalCases: number;
  ragAccuracyPct: number;
  ragCitationPct: number;
  ragRefusalPct: number;
  ragAvgLatencyMs: number;
  ragP95LatencyMs: number;
  baselineAccuracyPct: number;
  baselineCitationPct: number;
  baselineRefusalPct: number;
  baselineAvgLatencyMs: number;
  baselineP95LatencyMs: number;
}

export interface EvalRunResponse {
  runId: string;
  ranAt: string;
  summary: EvalMetricsSummary;
  results: EvalCaseReport[];
}

export interface UserSession {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  consentAcceptedAt: string | null;
}

export interface SourceChunkPreview {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  pageOrDate: string;
  uploadedAt: string;
  text: string;
}

export interface SourceInspectionResponse {
  source: SourceDoc;
  chunks: SourceChunkPreview[];
  facts: MemoryFact[];
}

