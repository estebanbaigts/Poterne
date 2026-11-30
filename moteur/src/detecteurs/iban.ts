import type { Span } from '../types.ts';
import { mod97 } from '../text.ts';

// Code pays, clé, puis groupes de quatre (espaces facultatifs).
const IBAN = /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?:[  ]?[A-Z0-9]{4}){2,7}(?:[  ]?[A-Z0-9]{1,4})?(?![\p{L}\p{N}])/gu;

export function compactIban(value: string): string {
  return value.replace(/[\s ]/g, '').toUpperCase();
}

/** Clé de contrôle ISO 13616 (reste 1 modulo 97). */
export function isValidIban(value: string): boolean {
  const c = compactIban(value);
  if (c.length < 15 || c.length > 34) return false;
  const moved = c.slice(4) + c.slice(0, 4);
  const numeric = moved.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  return mod97(numeric) === 1;
}

/**
 * IBAN complets (clé valide) et IBAN partiels ou recopiés avec une coquille :
 * on masque aussi ce qui en a la forme et au moins dix chiffres, par prudence.
 */
export function detectIbans(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(IBAN)) {
    const c = compactIban(m[0]);
    const nDigits = c.replace(/\D/g, '').length;
    if (!isValidIban(c) && nDigits < 10) continue;
    out.push({ kind: 'IBAN', start: m.index, end: m.index + m[0].length, value: m[0] });
  }
  return out;
}
