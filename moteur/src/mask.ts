import { detect } from './detect.ts';
import { LABEL_RE, type MappingTable } from './table.ts';
import type { DetectOptions, Kind } from './types.ts';

export interface Replacement {
  kind: Kind;
  value: string;
  label: string;
  /** Position de l'étiquette dans le texte masqué. */
  start: number;
  end: number;
}

export interface MaskResult {
  text: string;
  replacements: Replacement[];
}

/**
 * Remplace les données repérées par des étiquettes. La table est complétée :
 * une valeur déjà vue garde son étiquette.
 */
export function mask(text: string, table: MappingTable, options: DetectOptions = {}): MaskResult {
  const spans = detect(text, options);
  const replacements: Replacement[] = [];
  let out = '';
  let cursor = 0;
  for (const s of spans) {
    out += text.slice(cursor, s.start);
    const label = table.labelFor(s.kind, s.value);
    replacements.push({ kind: s.kind, value: s.value, label, start: out.length, end: out.length + label.length });
    out += label;
    cursor = s.end;
  }
  out += text.slice(cursor);
  return { text: out, replacements };
}

export interface Restoration {
  label: string;
  value: string;
  /** Position de la valeur remise dans le texte rendu. */
  start: number;
  end: number;
}

export interface UnmaskResult {
  text: string;
  restored: Restoration[];
}

/** Remet en clair les étiquettes connues de la table ; les autres restent. */
export function unmask(text: string, table: MappingTable): UnmaskResult {
  const restored: Restoration[] = [];
  let out = '';
  let cursor = 0;
  for (const m of text.matchAll(LABEL_RE)) {
    const value = table.valueFor(m[0]);
    if (value === undefined) continue;
    out += text.slice(cursor, m.index);
    restored.push({ label: m[0], value, start: out.length, end: out.length + value.length });
    out += value;
    cursor = m.index + m[0].length;
  }
  out += text.slice(cursor);
  return { text: out, restored };
}

/** Le texte contient-il des étiquettes (déjà masqué) ? */
export function hasLabels(text: string): boolean {
  LABEL_RE.lastIndex = 0;
  const found = LABEL_RE.test(text);
  LABEL_RE.lastIndex = 0;
  return found;
}
