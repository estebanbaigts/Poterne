import type { Span } from '../types.ts';
import { digits } from '../text.ts';

const SEP = '[ .\\-\\u00A0]?';
// Numéro français : 06 12 34 56 78, 06.12.34.56.78, 0612345678.
const FR = new RegExp(`(?<![\\p{N}+])0[1-9](?:${SEP}\\d{2}){4}(?!\\d)`, 'gu');
// Indicatif +33 ou 0033, avec ou sans (0) : +33 6 12 34 56 78, +33 (0)6 12…
const FR_INTL = new RegExp(`(?<![\\p{N}])(?:\\+|00)\\s?33${SEP}(?:\\(0\\)${SEP})?[1-9](?:${SEP}\\d{2}){4}(?!\\d)`, 'gu');
// Autres indicatifs, avec + ou 00 : +44 20 7946 0958, +1 (415) 555-0132,
// 0049 30 12345678, +44 (0)20 7946 0958. Une parenthèse n'est prise que si
// elle est ouverte et fermée autour de chiffres : « (ou +33 6 12 34 56 78) »
// garde sa parenthèse fermante. Avec 00, un séparateur après l'indicatif
// évite de prendre un simple nombre qui commence par 00.
const GROUP = `${SEP}(?:\\(\\d{1,4}\\)|\\d{1,4})`;
const INTL = new RegExp(
  `(?<![\\p{N}\\p{L}+])(?:\\+[1-9]\\d{0,2}|00[1-9]\\d{0,2}(?=[ .\\-\\u00A0]))(?:${GROUP}){2,7}(?!\\d)`,
  'gu',
);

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

/**
 * Forme canonique : chiffres seuls, préfixe 00 ramené au +, « (0) » retiré,
 * +33 et 0033 ramenés au 0 national. Ainsi « +33 6 12 34 56 78 » et
 * « 06 12 34 56 78 », « +44 (0)20 7946 0958 » et « 0044 20 7946 0958 »
 * donnent la même étiquette.
 */
export function normalizePhone(value: string): string {
  const v = value.trim().replace(/\(0\)/g, '');
  const intl = /^(\+|00)/.test(v);
  let d = digits(v);
  if (v.startsWith('00')) d = d.slice(2);
  if (intl && d.startsWith('33')) return '0' + d.slice(2).replace(/^0/, '');
  return intl ? `+${d}` : d;
}
