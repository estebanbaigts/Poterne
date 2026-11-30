import type { Span } from '../types.ts';
import { digits } from '../text.ts';

const SEP = '[ .\\-\\u00A0]?';
// Numéro français : 06 12 34 56 78, 06.12.34.56.78, 0612345678.
const FR = new RegExp(`(?<![\\p{N}+])0[1-9](?:${SEP}\\d{2}){4}(?!\\d)`, 'gu');
// Indicatif +33 ou 0033, avec ou sans (0) : +33 6 12 34 56 78, +33 (0)6 12…
const FR_INTL = new RegExp(`(?<![\\p{N}])(?:\\+|00)\\s?33${SEP}(?:\\(0\\)${SEP})?[1-9](?:${SEP}\\d{2}){4}(?!\\d)`, 'gu');
// Autres indicatifs : +44 20 7946 0958, +1 (415) 555-0132.
const INTL = /(?<![\p{N}\p{L}])\+[1-9]\d{0,2}(?:[ .\- ]?\(?\d{1,4}\)?){2,6}(?!\d)/gu;

export function detectPhones(text: string): Span[] {
  const out: Span[] = [];
  for (const re of [FR, FR_INTL, INTL]) {
    for (const m of text.matchAll(re)) {
      const n = digits(m[0]).length;
      if (n < 8 || n > 15) continue;
      out.push({ kind: 'TEL', start: m.index, end: m.index + m[0].length, value: m[0] });
    }
  }
  return out;
}

/** Forme canonique : chiffres seuls, +33 et 0033 ramenés au 0 national. */
export function normalizePhone(value: string): string {
  let d = digits(value);
  if (/^\s*(\+|00)\s?33/.test(value)) {
    d = d.replace(/^(00)?33/, '');
    d = '0' + d.replace(/^0/, '');
  }
  return d;
}
