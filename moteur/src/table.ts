import { compactIban } from './detecteurs/iban.ts';
import { compactNir } from './detecteurs/secu.ts';
import { normalizePhone } from './detecteurs/telephone.ts';
import { fold, squash } from './text.ts';
import { KINDS, type Kind } from './types.ts';

export interface Entry {
  kind: Kind;
  /** Valeur telle qu'elle a été vue la première fois. */
  value: string;
  /** Étiquette envoyée à la place : « [NOM_1] ». */
  label: string;
}

export interface SerializedTable {
  version: 1;
  entries: Entry[];
}

/** Forme canonique d'une valeur : la même donnée reçoit la même étiquette. */
export function canonical(kind: Kind, value: string): string {
  switch (kind) {
    case 'EMAIL':
      return value.trim().toLowerCase();
    case 'TEL':
      return normalizePhone(value);
    case 'IBAN':
      return compactIban(value);
    case 'SECU':
      return compactNir(value);
    case 'NOM':
    case 'ADRESSE':
      return fold(squash(value)).replace(/[,.]/g, '');
  }
}

export const LABEL_RE = /\[\s*(NOM|EMAIL|TEL|ADRESSE|IBAN|SECU)\s*[_\- ]?\s*(\d{1,4})\s*\]/gi;

export function formatLabel(kind: Kind, n: number): string {
  return `[${kind}_${n}]`;
}

/**
 * Table de correspondance : relie chaque étiquette à sa valeur. Elle reste
 * sur l'appareil ; c'est elle qui permet de remettre la réponse en clair.
 */
export class MappingTable {
  private byKey = new Map<string, Entry>();
  private byLabel = new Map<string, Entry>();
  private counters = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;

  get size(): number {
    return this.byLabel.size;
  }

  /** Étiquette d'une valeur, créée au besoin. */
  labelFor(kind: Kind, value: string): string {
    const key = `${kind}:${canonical(kind, value)}`;
    const found = this.byKey.get(key);
    if (found) return found.label;
    this.counters[kind] += 1;
    const entry: Entry = { kind, value: value.trim(), label: formatLabel(kind, this.counters[kind]) };
    this.byKey.set(key, entry);
    this.byLabel.set(entry.label, entry);
    return entry.label;
  }

  /** Valeur d'une étiquette (forme tolérante : « [nom 1] » vaut « [NOM_1] »). */
  valueFor(label: string): string | undefined {
    LABEL_RE.lastIndex = 0;
    const m = LABEL_RE.exec(label);
    LABEL_RE.lastIndex = 0;
    if (!m || !m[1] || !m[2]) return undefined;
    return this.byLabel.get(formatLabel(m[1].toUpperCase() as Kind, Number(m[2])))?.value;
  }

  entries(): Entry[] {
    return [...this.byLabel.values()];
  }

  clear(): void {
    this.byKey.clear();
    this.byLabel.clear();
    for (const k of KINDS) this.counters[k] = 0;
  }

  toJSON(): SerializedTable {
    return { version: 1, entries: this.entries() };
  }

  static fromJSON(data: SerializedTable | null | undefined): MappingTable {
    const t = new MappingTable();
    if (!data || data.version !== 1 || !Array.isArray(data.entries)) return t;
    for (const e of data.entries) {
      if (!KINDS.includes(e.kind)) continue;
      const m = /_(\d+)\]$/.exec(e.label);
      const n = m ? Number(m[1]) : 0;
      const key = `${e.kind}:${canonical(e.kind, e.value)}`;
      const entry: Entry = { kind: e.kind, value: e.value, label: formatLabel(e.kind, n) };
      t.byKey.set(key, entry);
      t.byLabel.set(entry.label, entry);
      t.counters[e.kind] = Math.max(t.counters[e.kind], n);
    }
    return t;
  }
}
