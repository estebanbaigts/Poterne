// Remise en clair à l'affichage. Dans les réponses de l'assistant, les
// étiquettes connues de la table sont remplacées par les vraies valeurs, sur
// la page seulement. Dans les messages envoyés, les étiquettes restent (c'est
// ce qui est parti) et sont surlignées.
//
// On modifie le texte des nœuds sans en créer ni en retirer : le site garde
// la main sur sa structure. Le surlignage passe par l'API CSS Highlights.

import { LABEL_RE, unmask, type MappingTable, type Restoration } from '@poterne/moteur';
import type { SiteAdapter } from './sites/types.ts';

const CLEAR = 'poterne-clair';
const LABEL = 'poterne-etiquette';
const IGNORE = 'script, style, textarea, input, [contenteditable]:not([contenteditable="false"]), [data-poterne-ui]';

interface Done {
  text: string;
  restored: Restoration[];
}

/**
 * Nœuds de texte d'un message. On ne touche jamais une zone modifiable
 * (zone de saisie, bloc d'écriture des mails rédigés par ChatGPT) : son
 * contenu appartient à l'éditeur du site, qui peut l'enregistrer chez le
 * service. Y écrire les vraies valeurs les ferait partir.
 */
function textNodes(root: Node): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p || p.closest(IGNORE)) return NodeFilter.FILTER_REJECT;
      return n.nodeValue && n.nodeValue.length > 2 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

function rangeOf(node: Text, start: number, end: number): Range {
  const r = document.createRange();
  r.setStart(node, start);
  r.setEnd(node, end);
  return r;
}

/**
 * Traite un message. Renvoie les plages à surligner. Fonction pure vis-à-vis
 * du site : seul le texte des nœuds change, et seulement dans les réponses.
 */
export function processMessage(
  message: HTMLElement,
  role: 'user' | 'assistant',
  table: MappingTable,
  memo: WeakMap<Text, Done>,
): { clear: Range[]; labels: Range[] } {
  const clear: Range[] = [];
  const labels: Range[] = [];
  for (const node of textNodes(message)) {
    const data = node.nodeValue ?? '';
    if (role === 'assistant') {
      const prev = memo.get(node);
      if (prev && prev.text === data) {
        for (const r of prev.restored) clear.push(rangeOf(node, r.start, r.end));
        continue;
      }
      if (!LABEL_RE.test(data)) {
        LABEL_RE.lastIndex = 0;
        continue;
      }
      LABEL_RE.lastIndex = 0;
      const { text, restored } = unmask(data, table);
      if (restored.length === 0) continue;
      node.nodeValue = text;
      memo.set(node, { text, restored });
      for (const r of restored) clear.push(rangeOf(node, r.start, r.end));
    } else {
      for (const m of data.matchAll(LABEL_RE)) {
        if (table.valueFor(m[0]) !== undefined) labels.push(rangeOf(node, m.index, m.index + m[0].length));
      }
    }
  }
  return { clear, labels };
}

/**
 * Étiquettes restées dans un message : celles des zones modifiables (qu'on ne
 * réécrit pas) et celles que la table ne connaît pas (table vidée, autre
 * navigateur, étiquette inventée par l'assistant).
 */
export function remainingLabels(message: HTMLElement, table: MappingTable): { editable: string[]; unknown: string[] } {
  const editable: string[] = [];
  const unknown: string[] = [];
  const walker = document.createTreeWalker(message, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      return !p || p.closest('script, style, [data-poterne-ui]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const inEditable = !!n.parentElement?.closest(IGNORE);
    for (const m of (n.nodeValue ?? '').matchAll(LABEL_RE)) {
      if (table.valueFor(m[0]) === undefined) unknown.push(m[0]);
      else if (inEditable) editable.push(m[0]);
    }
  }
  return { editable, unknown };
}

const STYLE = `
::highlight(${CLEAR}) { background-color: rgba(255, 179, 92, 0.22); text-decoration: underline 2px rgba(255, 179, 92, 0.85); text-underline-offset: 3px; }
::highlight(${LABEL}) { background-color: rgba(154, 215, 255, 0.24); }
`;

export class Restorer {
  private memo = new WeakMap<Text, Done>();
  private observer: MutationObserver | null = null;
  private timer = 0;
  private last = 0;
  private restoredIn = new WeakMap<HTMLElement, number>();
  /** Appelé après chaque passe (vérifications, retours à l'utilisateur). */
  onPass: (() => void) | null = null;

  constructor(
    private site: SiteAdapter,
    private getTable: () => MappingTable,
  ) {}

  start(): void {
    if (!document.getElementById('poterne-style')) {
      const style = document.createElement('style');
      style.id = 'poterne-style';
      style.textContent = STYLE;
      (document.head ?? document.documentElement).appendChild(style);
    }
    this.observer = new MutationObserver(() => this.schedule());
    this.observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    this.schedule();
  }

  /** À appeler quand la table change. */
  refresh(): void {
    this.memo = new WeakMap();
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) return;
    // Au plus une passe toutes les 120 ms pendant qu'une réponse s'écrit.
    const wait = Math.max(0, 120 - (performance.now() - this.last));
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.last = performance.now();
      this.process();
    }, wait);
  }

  process(): void {
    const table = this.getTable();
    const clear: Range[] = [];
    const labels: Range[] = [];
    if (table.size > 0) {
      for (const msg of this.site.messages()) {
        const role = this.site.role(msg);
        if (!role) continue;
        const r = processMessage(msg, role, table, this.memo);
        this.restoredIn.set(msg, r.clear.length);
        clear.push(...r.clear);
        labels.push(...r.labels);
      }
    }
    if ('highlights' in CSS) {
      CSS.highlights.set(CLEAR, new Highlight(...clear));
      CSS.highlights.set(LABEL, new Highlight(...labels));
    }
    this.onPass?.();
  }

  /** Nombre de valeurs remises en clair dans un message, à la dernière passe. */
  restoredCount(message: HTMLElement): number {
    return this.restoredIn.get(message) ?? 0;
  }

  stop(): void {
    this.observer?.disconnect();
    clearTimeout(this.timer);
  }
}
