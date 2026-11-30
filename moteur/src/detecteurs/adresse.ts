import type { Span } from '../types.ts';

// Types de voie courants en France (formes longues et abréviations).
const VOIES = [
  'rue', 'ruelle', 'avenue', 'av', 'boulevard', 'bd', 'bld', 'chemin', 'ch', 'impasse', 'imp',
  'allée', 'allee', 'place', 'pl', 'quai', 'route', 'rte', 'cours', 'square', 'sq', 'rond-point',
  'passage', 'voie', 'résidence', 'residence', 'lotissement', 'lieu-dit', 'hameau', 'faubourg',
  'fbg', 'promenade', 'esplanade', 'parvis', 'sentier', 'sente', 'villa', 'cité', 'cite',
  'traverse', 'montée', 'montee', 'côte', 'cote', 'chaussée', 'chaussee', 'domaine', 'square',
];

const START = new RegExp(
  `(?<![\\p{L}\\p{N}])\\d{1,4}(?:\\s?(?:bis|ter|quater|[A-Da-d])(?![\\p{L}]))?\\s*,?\\s+(?:${VOIES.join('|')})\\.?(?=\\s)`,
  'giu',
);

// Petits mots qui peuvent relier les mots d'un nom de voie.
const LINKS = new Set(['de', 'du', 'des', 'la', 'le', 'les', "l'", "d'", 'l’', 'd’', 'aux', 'au', 'sur', 'sous', 'en', 'et', 'saint', 'sainte']);

const WORD = /^[ \t ]+((?:[ldLD]['’])?[\p{L}][\p{L}'’\-]*|\d{1,4})/u;
const POSTCODE_CITY = /^[ \t ]*,?[ \t ]*\n?[ \t ]*\d{5}[ \t ]+\p{Lu}[\p{L}'’\-]*(?:[ \-]\p{Lu}[\p{L}'’\-]*){0,3}(?:[ \t ]+(?:Cedex|CEDEX)(?:[ \t ]+\d{1,2})?)?/u;
const CITY_AFTER_COMMA = /^[ \t ]*,[ \t ]*\p{Lu}[\p{L}'’\-]*(?:[ \-]\p{Lu}[\p{L}'’\-]*){0,2}(?=[ \t ]*(?:[,.;:!?)\n]|$))/u;

/**
 * Adresses postales : « 12 rue des Lilas », suivies si présents du code
 * postal et de la ville (« 69003 Lyon », ou « , Lyon »).
 */
export function detectAddresses(text: string): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(START)) {
    let end = m.index + m[0].length;
    let words = 0;
    let lowerSeen = false;
    while (words < 8) {
      const w = WORD.exec(text.slice(end));
      if (!w || !w[1]) break;
      const token = w[1];
      const lower = token.toLowerCase();
      if (/^\d{5}$/.test(token)) break;
      const isLink = LINKS.has(lower) || /^[ld]['’]/i.test(token) && token.length <= 2;
      const capital = /^(?:[ldLD]['’])?\p{Lu}/u.test(token) || /^\d/.test(token);
      if (!isLink && !capital) {
        // Un seul mot en minuscules accepté (« chemin vert »).
        if (lowerSeen || words > 0) break;
        lowerSeen = true;
      }
      end += w[0].length;
      words++;
    }
    // Retire les liaisons finales (« rue de » sans suite).
    let value = text.slice(m.index, end);
    const trimmed = value.replace(/(?:\s+(?:de|du|des|la|le|les|et|au|aux|sur|sous|en))+$/i, '');
    end -= value.length - trimmed.length;
    if (words === 0) continue;
    const pc = POSTCODE_CITY.exec(text.slice(end));
    if (pc) end += pc[0].length;
    else {
      const city = CITY_AFTER_COMMA.exec(text.slice(end));
      if (city) end += city[0].length;
    }
    value = text.slice(m.index, end);
    out.push({ kind: 'ADRESSE', start: m.index, end, value });
  }
  return out;
}
