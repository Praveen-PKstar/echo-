import { extractText } from 'unpdf';
import { maskPII } from './pii.ts';
import type { PiiMaskStats } from '../shared/types.ts';

export interface TextSegment {
  pageOrDate: string;
  text: string;
}

export interface ChunkDraft {
  pageOrDate: string;
  text: string;
}

/**
 * Extracts text per page locally from a digital PDF buffer using unpdf.
 * Returns empty pages if the PDF is scanned/image-only so Gemini OCR can take over.
 */
export async function extractPdfTextLocally(
  buffer: Buffer
): Promise<{ segments: TextSegment[]; hasText: boolean }> {
  try {
    const result = await extractText(new Uint8Array(buffer), { mergePages: false });
    const rawPages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
    const segments: TextSegment[] = [];
    let totalChars = 0;

    rawPages.forEach((pageText, idx) => {
      const cleaned = (pageText || '').replace(/\s+/g, ' ').trim();
      if (cleaned.length > 0) {
        totalChars += cleaned.length;
        segments.push({
          pageOrDate: `Page ${idx + 1}`,
          text: cleaned,
        });
      }
    });

    return {
      segments,
      hasText: totalChars >= 30,
    };
  } catch {
    return { segments: [], hasText: false };
  }
}

/**
 * Normalizes various WhatsApp date strings (DD/MM/YYYY, MM/DD/YY, YYYY-MM-DD) into YYYY-MM-DD when unambiguous,
 * or keeps a clean readable date string.
 */
function normalizeWhatsAppDate(rawDate: string): string {
  const trimmed = rawDate.trim();
  const ymd = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const dmyOrMdy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyOrMdy) {
    const p1 = Number(dmyOrMdy[1]);
    const p2 = Number(dmyOrMdy[2]);
    let yr = dmyOrMdy[3];
    if (yr.length === 2) yr = `20${yr}`;
    // If p1 > 12 it is definitely DD/MM/YYYY; default to DD/MM/YYYY if <= 12 (common campus format)
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }
    return `${yr}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return trimmed;
}

/**
 * Parses an exported WhatsApp .txt file (supports both Android "DD/MM/YYYY, HH:MM - Name: Msg"
 * and iOS "[DD/MM/YYYY, HH:MM:SS] Name: Msg" formats, including multi-line messages).
 * Masks PII before returning segments grouped by date.
 */
export function parseWhatsAppChat(rawText: string): {
  segments: TextSegment[];
  piiStats: PiiMaskStats;
  messageCount: number;
} {
  const { maskedText, stats } = maskPII(rawText);
  const lines = maskedText.split(/\r?\n/);

  // Pattern 1 (iOS): [14/11/2026, 9:15:22 AM] Sender: Message
  const iosRegex = /^\[(\d{1,4}[/-]\d{1,2}[/-]\d{2,4}),\s*([^\]]+)\]\s*([^:]+):\s*(.*)$/;
  // Pattern 2 (Android): 14/11/2026, 09:15 - Sender: Message
  const androidRegex = /^(\d{1,4}[/-]\d{1,2}[/-]\d{2,4}),\s*([^-]+?)\s*-\s*([^:]+):\s*(.*)$/;
  // System message without colon
  const systemRegex = /^(?:\[)?(\d{1,4}[/-]\d{1,2}[/-]\d{2,4}),\s*([^\]-]+?)(?:\]|\s*-)\s*(.*)$/;

  interface ParsedMsg {
    date: string;
    time: string;
    sender: string;
    body: string;
  }

  const messages: ParsedMsg[] = [];
  let current: ParsedMsg | null = null;

  for (const line of lines) {
    const ios = line.match(iosRegex);
    const andr = !ios ? line.match(androidRegex) : null;
    const match = ios || andr;

    if (match) {
      if (current) messages.push(current);
      current = {
        date: normalizeWhatsAppDate(match[1]),
        time: match[2].trim(),
        sender: match[3].trim(),
        body: match[4].trim(),
      };
    } else if (systemRegex.test(line)) {
      // Skip WhatsApp encryption/system notices unless they have content
      const sys = line.match(systemRegex);
      if (sys && !/end-to-end encrypted/i.test(sys[3])) {
        if (current) messages.push(current);
        current = {
          date: normalizeWhatsAppDate(sys[1]),
          time: sys[2].trim(),
          sender: 'System',
          body: sys[3].trim(),
        };
      }
    } else if (current && line.trim()) {
      current.body += `\n${line.trim()}`;
    }
  }
  if (current) messages.push(current);

  // Fallback if format didn't match WhatsApp header lines
  if (messages.length === 0) {
    return {
      segments: [{ pageOrDate: 'Chat Export', text: maskedText.trim() }],
      piiStats: stats,
      messageCount: 1,
    };
  }

  // Group by date
  const byDate = new Map<string, string[]>();
  for (const m of messages) {
    const entry = `[${m.date} ${m.time}] ${m.sender}: ${m.body}`;
    const list = byDate.get(m.date) ?? [];
    list.push(entry);
    byDate.set(m.date, list);
  }

  const segments: TextSegment[] = [];
  for (const [date, entries] of byDate.entries()) {
    segments.push({
      pageOrDate: date,
      text: entries.join('\n'),
    });
  }

  return {
    segments,
    piiStats: stats,
    messageCount: messages.length,
  };
}

/**
 * Splits segments into overlapping semantic chunks (~550 chars with ~100 char overlap)
 * while preserving pageOrDate attribution.
 */
export function chunkTextSegments(
  segments: TextSegment[],
  maxChunkChars = 580,
  overlapChars = 100
): ChunkDraft[] {
  const chunks: ChunkDraft[] = [];

  for (const seg of segments) {
    const clean = seg.text.trim();
    if (!clean) continue;

    if (clean.length <= maxChunkChars) {
      chunks.push({ pageOrDate: seg.pageOrDate, text: clean });
      continue;
    }

    // Prefer splitting along sentence/newline boundaries
    const sentences = clean.split(/(?<=[.!?\n])\s+/);
    let buffer = '';

    for (const sentence of sentences) {
      if (sentence.length > maxChunkChars) {
        if (buffer.trim()) {
          chunks.push({ pageOrDate: seg.pageOrDate, text: buffer.trim() });
          buffer = '';
        }
        // Hard-slice very long sentences
        for (let i = 0; i < sentence.length; i += maxChunkChars - overlapChars) {
          const slice = sentence.slice(i, i + maxChunkChars).trim();
          if (slice) chunks.push({ pageOrDate: seg.pageOrDate, text: slice });
        }
        continue;
      }

      if ((buffer + ' ' + sentence).trim().length > maxChunkChars && buffer.trim()) {
        chunks.push({ pageOrDate: seg.pageOrDate, text: buffer.trim() });
        const tail = buffer.trim().slice(-overlapChars);
        buffer = `${tail} ${sentence}`.trim();
      } else {
        buffer = `${buffer} ${sentence}`.trim();
      }
    }

    if (buffer.trim()) {
      chunks.push({ pageOrDate: seg.pageOrDate, text: buffer.trim() });
    }
  }

  return chunks;
}
