import { detectAddresses } from './detecteurs/adresse.ts';
import { detectEmails } from './detecteurs/email.ts';
import { detectIbans } from './detecteurs/iban.ts';
import { detectNames } from './detecteurs/noms.ts';
import { detectNirs } from './detecteurs/secu.ts';
import { detectPhones } from './detecteurs/telephone.ts';
import { KINDS, type DetectOptions, type Kind, type Span } from './types.ts';

// En cas de chevauchement, le type le plus sûr l'emporte, puis le plus long.
const PRIORITY: Record<Kind, number> = { EMAIL: 6, IBAN: 5, SECU: 4, TEL: 3, ADRESSE: 2, NOM: 1 };

/** Repère les données sensibles d'un texte. Spans triés, sans chevauchement. */
export function detect(text: string, options: DetectOptions = {}): Span[] {
  const kinds = new Set<Kind>(options.kinds ?? KINDS);
  const candidates: Span[] = [];
  if (kinds.has('EMAIL')) candidates.push(...detectEmails(text));
  if (kinds.has('IBAN')) candidates.push(...detectIbans(text));
  if (kinds.has('SECU')) candidates.push(...detectNirs(text));
  if (kinds.has('TEL')) candidates.push(...detectPhones(text));
  if (kinds.has('ADRESSE')) candidates.push(...detectAddresses(text));
  if (kinds.has('NOM')) candidates.push(...detectNames(text, options.customNames));
  return resolveOverlaps(candidates);
}

export function resolveOverlaps(spans: readonly Span[]): Span[] {
  const sorted = [...spans].sort(
    (a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || b.end - b.start - (a.end - a.start) || a.start - b.start,
  );
  const kept: Span[] = [];
  for (const s of sorted) {
    if (s.end <= s.start) continue;
    if (kept.some((k) => s.start < k.end && k.start < s.end)) continue;
    kept.push(s);
  }
  return kept.sort((a, b) => a.start - b.start);
}
