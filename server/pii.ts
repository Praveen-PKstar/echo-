import type { PiiMaskStats } from '../shared/types.ts';

/**
 * Masks emails, phone numbers, and student/government ID numbers BEFORE storing
 * or sending user text to AI models.
 */
export function maskPII(input: string): { maskedText: string; stats: PiiMaskStats } {
  let emails = 0;
  let phones = 0;
  let ids = 0;

  let text = input;

  // 1. Mask email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  text = text.replace(emailRegex, () => {
    emails += 1;
    return '[EMAIL_REDACTED]';
  });

  // 2. Mask phone numbers (international +91/+1, spaced/dashed 10-digit numbers, parentheses)
  // Carefully avoid matching ISO dates like 2026-11-18 or times like 10:00-12:00
  const phonePatterns = [
    /(?<!\d)\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)|\d{2,5})[\s.-]?\d{3,5}[\s.-]?\d{3,5}(?!\d)/g,
    /(?<!\d)(?:\(\d{3}\)\s*\d{3}[-.\s]?\d{4})(?!\d)/g,
    /(?<!\d)(?:\b[6-9]\d{4}[\s.-]?\d{5}\b)/g,
    /(?<!\d)(?:\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g,
  ];
  for (const regex of phonePatterns) {
    text = text.replace(regex, () => {
      phones += 1;
      return '[PHONE_REDACTED]';
    });
  }

  // 3. Mask ID numbers:
  //    - SSN-like: 123-45-6789
  //    - Aadhaar-like: 1234 5678 9012
  //    - Labeled Student/Roll/Reg/Employee/ID numbers: e.g., "Roll No: 22CS1042", "ID #A99382", "Reg No 21BCE0412"
  //    - Standalone alphanumeric campus roll/reg codes like 21CS1042, 2024BT0192 (2-4 digits + 2-4 uppercase letters + 3-5 digits)
  const idPatterns = [
    /\b\d{3}-\d{2}-\d{4}\b/g,
    /\b\d{4}\s\d{4}\s\d{4}\b/g,
    /\b(?:employee\s*id|emp\s*id|staff\s*id|student\s*id|roll\s*(?:no|number)?|reg(?:istration)?\s*(?:no|number)?|id\s*(?:no|number)?|matric\s*no|uid|ssn|aadhaar|passport)\s*[:#-]?\s*[A-Za-z0-9-]{4,20}\b/gi,
    /\b\d{2,4}[A-Z]{2,4}\d{3,5}\b/g,
    /\b\d{9,16}\b/g,
  ];

  for (const regex of idPatterns) {
    text = text.replace(regex, (match) => {
      // Preserve label prefix if it was a labeled match, masking only the value
      const labeledMatch = match.match(
        /^((?:employee\s*id|emp\s*id|staff\s*id|student\s*id|roll\s*(?:no|number)?|reg(?:istration)?\s*(?:no|number)?|id\s*(?:no|number)?|matric\s*no|uid|ssn|aadhaar|passport)\s*[:#-]?\s*)([A-Za-z0-9-]{4,20})$/i
      );
      ids += 1;
      if (labeledMatch) {
        return `${labeledMatch[1]}[ID_REDACTED]`;
      }
      return '[ID_REDACTED]';
    });
  }

  return {
    maskedText: text,
    stats: {
      emails,
      phones,
      ids,
      total: emails + phones + ids,
    },
  };
}
