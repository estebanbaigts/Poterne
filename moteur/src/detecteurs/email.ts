import type { Span } from '../types.ts';

const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}-])/gu;

export function detectEmails(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(EMAIL)) {
    out.push({ kind: 'EMAIL', start: m.index, end: m.index + m[0].length, value: m[0] });
  }
  return out;
}
