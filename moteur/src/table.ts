import { compactIban } from './detecteurs/iban.ts';
import { compactNir } from './detecteurs/secu.ts';
import { normalizePhone } from './detecteurs/telephone.ts';
import { fold, squash } from './text.ts';
import { KINDS, type Kind } from './types.ts';

export interface Entry {
  kind: Kind;
  /**
   * Valeur remise en clair. Celle vue la première fois ; pour un nom, la
   * forme la plus complète (« Marie Lefèvre » plutôt que « Lefèvre »).
   */
  value: string;
  /** Étiquette envoyée à la place : « [NOM_1] ». */
  label: string;
  /** Autres écritures rattachées à la même étiquette (formes canoniques). */
  aliases?: string[];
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
    const canon = canonical(kind, value);
    const key = `${kind}:${canon}`;
    const found = this.byKey.get(key) ?? (kind === 'NOM' ? this.samePerson(canon, value) : undefined);
    if (found) {
      this.byKey.set(key, found);
      return found.label;
    }
    this.counters[kind] += 1;
    const entry: Entry = { kind, value: value.trim(), label: formatLabel(kind, this.counters[kind]) };
    this.byKey.set(key, entry);
    this.byLabel.set(entry.label, entry);
    return entry.label;
  }

  /**
   * Un nom seul et un prénom + nom désignent la même personne quand il n'y
   * a qu'un candidat : « Mme Lefèvre » puis « Marie Lefèvre » (ou l'inverse)
   * reçoivent la même étiquette, remise en clair avec la forme complète.
   * S'il y a deux personnes du même nom (Marie et Paul Lefèvre), « Mme
   * Lefèvre » est ambigu : il garde son étiquette à lui.
   */
  private samePerson(canon: string, value: string): Entry | undefined {
    const words = (c: string) => c.split(/[\s-]+/).filter(Boolean);
    const mine = words(canon);
    const names = [...this.byLabel.values()].filter((e) => e.kind === 'NOM');
    const keyOf = (e: Entry) => canonical('NOM', e.value);
    if (mine.length === 1) {
      const fuller = names.filter((e) => words(keyOf(e)).length > 1 && words(keyOf(e)).includes(mine[0] ?? ''));
      return fuller.length === 1 ? this.alias(fuller[0], canon) : undefined;
    }
    // Nom complet : rattache un nom seul déjà vu, s'il n'est pas déjà relié
    // à une autre personne.
    const shorter = names.filter((e) => {
      const w = words(keyOf(e));
      return w.length === 1 && mine.includes(w[0] ?? '');
    });
    const fullerSameName = names.filter((e) => {
      const w = words(keyOf(e));
      return w.length > 1 && w.some((x) => mine.includes(x));
    });
    const target = shorter.length === 1 && fullerSameName.length === 0 ? shorter[0] : undefined;
    if (!target) return undefined;
    target.aliases = [...(target.aliases ?? []), keyOf(target)];
    target.value = value.trim();
    return target;
  }

  private alias(entry: Entry | undefined, canon: string): Entry | undefined {
    if (entry && !(entry.aliases ?? []).includes(canon)) entry.aliases = [...(entry.aliases ?? []), canon];
    return entry;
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
      const aliases = Array.isArray(e.aliases) ? e.aliases.filter((a) => typeof a === 'string') : [];
      const entry: Entry = { kind: e.kind, value: e.value, label: formatLabel(e.kind, n) };
      if (aliases.length > 0) entry.aliases = aliases;
      t.byKey.set(key, entry);
      for (const a of aliases) t.byKey.set(`${e.kind}:${a}`, entry);
      t.byLabel.set(entry.label, entry);
      t.counters[e.kind] = Math.max(t.counters[e.kind], n);
    }
    return t;
  }
}
