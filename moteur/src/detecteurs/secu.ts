import type { Span } from '../types.ts';
import { mod97 } from '../text.ts';

const S = '[ .\\u00A0]?';
// Numéro de sécurité sociale (NIR) : sexe, année, mois, département (2A et 2B
// compris), commune, ordre, puis la clé facultative.
const NIR = new RegExp(
  `(?<![\\p{N}])[12]${S}\\d{2}${S}(?:0[1-9]|1[0-2]|[2-9]\\d)${S}(?:\\d{2}|2[ABab])${S}\\d{3}${S}\\d{3}(?:${S}\\d{2})?(?![\\p{N}])`,
  'gu',
);

export function compactNir(value: string): string {
  return value.replace(/[\s. ]/g, '').toUpperCase();
}

/** Clé = 97 - (13 premiers chiffres modulo 97) ; Corse : 2A → 19, 2B → 18. */
export function nirKeyMatches(value: string): boolean | null {
  const c = compactNir(value);
  if (c.length !== 15) return null;
  const body = c.slice(0, 13).replace('2A', '19').replace('2B', '18');
  return 97 - mod97(body) === Number(c.slice(13));
}

/** Tout numéro qui en a la structure est masqué, clé juste ou non (coquilles). */
export function detectNirs(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(NIR)) {
    out.push({ kind: 'SECU', start: m.index, end: m.index + m[0].length, value: m[0] });
  }
  return out;
}
