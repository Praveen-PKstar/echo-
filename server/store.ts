import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Chunk,
  EvalCase,
  EvalRunResponse,
  FactConflict,
  MemoryFact,
  SourceDoc,
  TimelineEvent,
  UserRole,
  UserSession,
} from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const USERS_DIR = path.join(DATA_DIR, 'users');

// Ephemeral fallback secret kept strictly in server memory (never written to disk)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SECRET;
}

export interface UserStoreData {
  profile: UserSession;
  sources: SourceDoc[];
  chunks: Chunk[];
  facts: MemoryFact[];
  conflicts: FactConflict[];
  timeline: TimelineEvent[];
  evalCases: EvalCase[];
  lastEvalRun: EvalRunResponse | null;
}

function sanitizeUserId(raw: string): string {
  const safe = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (safe.length < 4 || safe.length > 48) {
    throw new Error('Invalid user identifier.');
  }
  return safe;
}

function getUserFilePath(userId: string): string {
  const safeId = sanitizeUserId(userId);
  fs.mkdirSync(USERS_DIR, { recursive: true });
  const resolved = path.resolve(USERS_DIR, `${safeId}.json`);
  if (!resolved.startsWith(USERS_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  return resolved;
}

export function deriveUserIdFromEmail(email: string, role: UserRole = 'employee'): string {
  const normalized = `${email.trim().toLowerCase()}:${role}`;
  const hash = crypto.createHash('sha256').update(normalized).digest('hex');
  const prefix = role === 'manager' ? 'mgr' : 'emp';
  return `${prefix}_${hash.slice(0, 16)}`;
}

export function createSignedToken(session: {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
}): string {
  const payload = Buffer.from(
    JSON.stringify({
      userId: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
      iat: Date.now(),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedToken(
  token: string
): { userId: string; name: string; email: string; role: UserRole } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      userId?: string;
      name?: string;
      email?: string;
      role?: string;
    };
    if (!parsed.userId || !parsed.email) return null;
    const role: UserRole = parsed.role === 'manager' ? 'manager' : 'employee';
    return {
      userId: sanitizeUserId(parsed.userId),
      name: String(parsed.name || (role === 'manager' ? 'Manager' : 'Employee')).slice(0, 80),
      email: String(parsed.email).slice(0, 120),
      role,
    };
  } catch {
    return null;
  }
}

export function loadUserStore(user: {
  userId: string;
  name: string;
  email: string;
  role?: UserRole;
}): UserStoreData {
  const filePath = getUserFilePath(user.userId);
  const resolvedRole: UserRole = user.role === 'manager' ? 'manager' : 'employee';
  if (!fs.existsSync(filePath)) {
    const initial: UserStoreData = {
      profile: {
        userId: user.userId,
        name: user.name,
        email: user.email,
        role: resolvedRole,
        consentAcceptedAt: null,
      },
      sources: [],
      chunks: [],
      facts: [],
      conflicts: [],
      timeline: [],
      evalCases: [],
      lastEvalRun: null,
    };
    saveUserStore(initial);
    return initial;
  }

  const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as UserStoreData;
  return {
    profile: {
      userId: user.userId,
      name: data.profile?.name || user.name,
      email: data.profile?.email || user.email,
      role: data.profile?.role === 'manager' ? 'manager' : resolvedRole,
      consentAcceptedAt: data.profile?.consentAcceptedAt ?? null,
    },
    sources: Array.isArray(data.sources) ? data.sources : [],
    chunks: Array.isArray(data.chunks) ? data.chunks : [],
    facts: Array.isArray(data.facts) ? data.facts : [],
    conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
    timeline: Array.isArray(data.timeline) ? data.timeline : [],
    evalCases: Array.isArray(data.evalCases) ? data.evalCases : [],
    lastEvalRun: data.lastEvalRun ?? null,
  };
}

export function saveUserStore(data: UserStoreData): void {
  const filePath = getUserFilePath(data.profile.userId);
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function wipeUserStore(userId: string): void {
  const filePath = getUserFilePath(userId);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
