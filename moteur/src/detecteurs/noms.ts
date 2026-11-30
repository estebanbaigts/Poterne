import type { Span } from '../types.ts';
import { escapeRegExp, fold } from '../text.ts';
import { FIRST_NAMES } from './prenoms.ts';

// Mot qui commence par une majuscule (noms composés et apostrophes compris).
const CAP_WORD = /(?<![\p{L}\p{N}'’\-])\p{Lu}[\p{L}'’\-]*/gu;
// Mot suivant, séparé par des espaces, avec d'éventuelles particules :
// « de La Tour », « van Damme », « Le Goff ». Une particule ne compte que si
// un mot à majuscule la suit.
const NEXT = /^[  ]+((?:(?:[dD]e|[dD]u|[dD]es|[dD]['’]|[lL]e|[lL]a|[vV]an|[vV]on|[dD]i|[dD]a|[dD]el|[bB]en|[iI]bn|[eE]l)[  ]+){0,2})(\p{Lu}[\p{L}'’\-]*)/u;

const TITLES = "(?:M\\.|Mr\\.?|Mme\\.?|Mlle\\.?|Monsieur|Madame|Mademoiselle|Dr\\.?|Docteur|Me|Maître|Maitre|Pr\\.?|Professeur)";
const TITLE = new RegExp(`(?<![\\p{L}])${TITLES}(?=[ \\u00A0]+\\p{Lu})`, 'gu');

// Sigles et mots en capitales qui ne sont pas des noms de famille.
const NOT_SURNAMES = new Set([
  'iban', 'rib', 'pdf', 'rgpd', 'cnil', 'urssaf', 'sncf', 'ceo', 'cto', 'drh', 'tva', 'siret', 'siren',
  'api', 'url', 'faq', 'cedex', 'france', 'paris', 'objet', 'urgent', 'confidentiel', 'nom', 'tel',
]);

function isFirstName(word: string): boolean {
  const f = fold(word);
  if (FIRST_NAMES.has(f)) return true;
  // Prénoms composés : « Jean-Baptiste », « Marie-Ève ».
  const parts = f.split('-');
  return parts.length > 1 && parts.every((p) => FIRST_NAMES.has(p));
}

function isUpperWord(word: string): boolean {
  return word.length >= 3 && word === word.toUpperCase() && /\p{L}{3}/u.test(word) && !NOT_SURNAMES.has(fold(word));
}

function next(text: string, pos: number): { end: number; word: string } | null {
  const m = NEXT.exec(text.slice(pos, pos + 120));
  if (!m || !m[2]) return null;
  return { end: pos + m[0].length, word: m[2] };
}

/**
 * Noms de personnes, par règles :
 * - civilité suivie d'un ou plusieurs mots à majuscule (« Mme Lefèvre ») ;
 * - prénom connu suivi d'un nom (« Marie Lefèvre », « Jean Paul Sartre ») ;
 * - nom en capitales suivi d'un prénom (« LEFÈVRE Marie ») ;
 * - termes de la liste de l'utilisateur, toujours.
 * Un prénom seul (« Bonjour Marie ») n'est pas masqué : c'est une limite.
 */
export function detectNames(text: string, customNames: readonly string[] = []): Span[] {
  const out: Span[] = [];
  const push = (start: number, end: number) => out.push({ kind: 'NOM', start, end, value: text.slice(start, end) });

  for (const m of text.matchAll(TITLE)) {
    const after = m.index + m[0].length;
    const n = next(text, after);
    if (!n) continue;
    // Le nom commence après les espaces, particules comprises (« Mme de La Tour »).
    const start = after + (/^[ \u00A0]+/.exec(text.slice(after))?.[0].length ?? 0);
    let end = n.end;
    for (let k = 0; k < 2; k++) {
      const more = next(text, end);
      if (!more) break;
      end = more.end;
    }
    push(start, end);
  }

  for (const m of text.matchAll(CAP_WORD)) {
    const word = m[0];
    const start = m.index;
    const after = start + word.length;
    if (isFirstName(word)) {
      const a = next(text, after);
      if (!a) continue;
      // Second prénom puis nom : « Jean Paul Sartre ».
      const b = isFirstName(a.word) ? next(text, a.end) : null;
      push(start, b ? b.end : a.end);
    } else if (isUpperWord(word)) {
      const a = next(text, after);
      if (a && isFirstName(a.word)) push(start, a.end);
    }
  }

  // Liste de l'utilisateur, sans tenir compte de la casse.
  for (const raw of customNames) {
    const term = raw.trim();
    if (term.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
    for (const m of text.matchAll(re)) push(m.index, m.index + m[0].length);
  }

  return out;
}
