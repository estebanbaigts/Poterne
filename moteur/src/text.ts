/** Minuscules sans accents, pour comparer des mots. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Espaces multiples réduits à un seul, bords retirés. */
export function squash(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** Échappe une chaîne pour l'utiliser dans une expression régulière. */
export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Chiffres seuls. */
export function digits(s: string): string {
  return s.replace(/\D/g, '');
}

/** Reste de la division d'un grand nombre écrit en chiffres par 97. */
export function mod97(numeric: string): number {
  let r = 0;
  for (const ch of numeric) r = (r * 10 + (ch.charCodeAt(0) - 48)) % 97;
  return r;
}
