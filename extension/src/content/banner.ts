// Bandeau de l'extension, au-dessus de la zone de saisie. Il dit ce que fait
// l'extension à chaque étape : remplacement avant l'envoi, vérification du
// message parti, remise en clair de la réponse, copie, et les erreurs.
// Dans un Shadow DOM : ni le site ni l'extension ne se marchent sur les styles.

import { KIND_LABELS, type Kind, type Replacement } from '@poterne/moteur';
import { LIMITS, NAME } from '../shared/brand.ts';

export type Tone = 'info' | 'ok' | 'warn' | 'error';

export interface NoticeItem {
  kind?: Kind;
  value?: string;
  label?: string;
}

export interface NoticeAction {
  label: string;
  run: () => void;
  primary?: boolean;
}

export interface Notice {
  tone: Tone;
  title: string;
  text?: string;
  items?: NoticeItem[];
  actions?: NoticeAction[];
  /** Disparaît seul après ce délai (ms). Sans délai, reste jusqu'à fermeture. */
  ttl?: number;
  /** Rappelle la limite « elle peut rater une donnée ». */
  limit?: boolean;
}

const CSS = `
:host { all: initial; }
.box {
  position: fixed; z-index: 2147483646; box-sizing: border-box;
  max-width: min(720px, calc(100vw - 24px));
  padding: 12px 14px; border-radius: 14px;
  background: #0f1b2d; color: #e8eef6; border: 1px solid var(--c);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  display: grid; grid-template-columns: 26px 1fr auto; gap: 4px 10px; align-items: start;
  opacity: 0; transform: translateY(6px); transition: opacity .18s ease, transform .18s ease;
  pointer-events: none;
  --c: #9ad7ff;
}
.box.on { opacity: 1; transform: none; pointer-events: auto; }
.box[data-tone="ok"] { --c: #7ee0a1; }
.box[data-tone="warn"] { --c: #ffb35c; }
.box[data-tone="error"] { --c: #ff7a6b; background: #2a1414; }
.icon { width: 22px; height: 22px; margin-top: 1px; color: var(--c); }
.title { font-weight: 600; color: var(--c); }
.list { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 2px; padding: 0; list-style: none; max-height: 30vh; overflow: auto; }
.list li { display: inline-flex; gap: 6px; align-items: center; padding: 2px 8px; border-radius: 6px; background: rgba(154, 215, 255, 0.1); font-size: 12.5px; }
.kind { color: #9fb0c4; }
.value { color: #ffd29a; }
.arrow { color: #6f8197; }
.label { font: 600 12px ui-monospace, "SF Mono", Menlo, Consolas, monospace; color: #9ad7ff; }
.hint, .limit, .actions { grid-column: 2 / 4; }
.hint { color: #c9d4e2; font-size: 13px; white-space: pre-line; }
.limit { color: #8d9bb0; font-size: 12px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.actions button { font-size: 13px; padding: 5px 10px; border: 1px solid rgba(255,255,255,.18); color: #e8eef6; }
.actions button.primary { background: var(--c); color: #0f1b2d; border-color: var(--c); font-weight: 600; }
button { all: unset; cursor: pointer; color: #9fb0c4; font-size: 18px; line-height: 1; padding: 2px 6px; border-radius: 6px; }
button:hover, button:focus-visible { color: #fff; background: rgba(255,255,255,.08); }
.actions button.primary:hover, .actions button.primary:focus-visible { color: #0f1b2d; filter: brightness(1.1); }
@media (prefers-reduced-motion: reduce) { .box { transition: none; } }
`;

const ICONS: Record<Tone, string> = {
  info: '<path d="M8 28V15a8 8 0 0 1 16 0v13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  ok: '<path d="M8 28V15a8 8 0 0 1 16 0v13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".45"/><path d="M10 17l5 5 9-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  warn: '<path d="M16 4 30 28H2Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 13v7M16 24v.5" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  error: '<circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M11 11l10 10M21 11 11 21" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
};

// Fermé : la page du site ne peut pas lire les valeurs affichées dans le
// bandeau. Ouvert seulement dans le build des tests (dist-e2e/).
declare const __E2E__: boolean;
const SHADOW_MODE: ShadowRootMode = typeof __E2E__ !== 'undefined' && __E2E__ ? 'open' : 'closed';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Une ligne par étiquette, dans l'ordre d'apparition. */
export function uniqueItems(replacements: Replacement[]): NoticeItem[] {
  // Deux écritures pour une étiquette (« Lefèvre » et « Marie Lefèvre ») :
  // on montre la plus complète, à la place de la première.
  const byLabel = new Map<string, NoticeItem>();
  for (const r of replacements) {
    const prev = byLabel.get(r.label);
    if (!prev || (prev.value ?? '').length < r.value.length) byLabel.set(r.label, { kind: r.kind, value: r.value, label: r.label });
  }
  return [...byLabel.values()];
}

export class Banner {
  private host: HTMLElement;
  private box: HTMLElement;
  private anchor: HTMLElement | null = null;
  private hideTimer = 0;
  private actions: NoticeAction[] = [];
  /** Ton du bandeau affiché (pour les tests et pour ne pas masquer une erreur). */
  tone: Tone | null = null;

  constructor() {
    this.host = document.createElement('div');
    this.host.setAttribute('data-poterne-ui', '');
    const root = this.host.attachShadow({ mode: SHADOW_MODE });
    root.innerHTML = `<style>${CSS}</style><div class="box" role="status" aria-live="polite"></div>`;
    this.box = root.querySelector('.box') as HTMLElement;
    this.box.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      const i = btn.dataset.action;
      if (i !== undefined) this.actions[Number(i)]?.run();
      this.hide();
    });
    window.addEventListener('resize', () => this.place());
  }

  private mount(): void {
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
  }

  private place(): void {
    const r = this.anchor?.isConnected ? this.anchor.getBoundingClientRect() : null;
    const s = this.box.style;
    if (r && r.width > 0) {
      s.left = `${Math.max(12, r.left)}px`;
      s.width = `${Math.min(r.width, window.innerWidth - 24)}px`;
      s.bottom = `${Math.max(12, window.innerHeight - r.top + 10)}px`;
      s.transform = '';
    } else {
      s.left = '50%';
      s.width = '';
      s.bottom = '96px';
      s.transform = 'translateX(-50%)';
    }
  }

  /** Affiche un bandeau. Remplace le précédent. */
  notify(n: Notice, anchor: HTMLElement | null): void {
    clearTimeout(this.hideTimer);
    this.anchor = anchor;
    this.actions = n.actions ?? [];
    this.tone = n.tone;
    const items = (n.items ?? [])
      .map((it) => {
        const parts = [];
        if (it.kind) parts.push(`<span class="kind">${esc(KIND_LABELS[it.kind])}</span>`);
        if (it.value) parts.push(`<span class="value">${esc(it.value)}</span>`);
        if (it.value && it.label) parts.push('<span class="arrow">→</span>');
        if (it.label) parts.push(`<span class="label">${esc(it.label)}</span>`);
        return `<li>${parts.join('')}</li>`;
      })
      .join('');
    const actions = this.actions
      .map((a, i) => `<button type="button" data-action="${i}"${a.primary ? ' class="primary"' : ''}>${esc(a.label)}</button>`)
      .join('');
    this.box.dataset.tone = n.tone;
    // Reflété sur l'hôte (le Shadow DOM est fermé) : utile aux tests.
    this.host.dataset.tone = n.tone;
    this.host.dataset.title = n.title;
    this.box.setAttribute('role', n.tone === 'error' || n.tone === 'warn' ? 'alert' : 'status');
    this.box.innerHTML = `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${ICONS[n.tone]}</svg>
      <div class="title">${esc(NAME)} · ${esc(n.title)}</div>
      <button type="button" aria-label="Fermer">×</button>
      ${items ? `<ul class="list">${items}</ul>` : ''}
      ${n.text ? `<div class="hint">${esc(n.text)}</div>` : ''}
      ${actions ? `<div class="actions">${actions}</div>` : ''}
      ${n.limit ? `<div class="limit">${esc(LIMITS[0] ?? '')}</div>` : ''}`;
    this.mount();
    this.place();
    requestAnimationFrame(() => this.box.classList.add('on'));
    if (n.ttl) this.hideSoon(n.ttl);
  }

  /** Après remplacement dans la zone de saisie, avant l'envoi. */
  show(replacements: Replacement[], review: boolean, anchor: HTMLElement | null): void {
    const n = uniqueItems(replacements).length;
    this.notify(
      {
        tone: 'info',
        title: `${plural(n, 'donnée remplacée', 'données remplacées')} sur cet ordinateur, avant l’envoi`,
        items: uniqueItems(replacements),
        text: review
          ? 'Rien n’est encore parti. Relisez le message, puis appuyez sur Entrée pour l’envoyer avec les étiquettes.'
          : 'Envoi avec les étiquettes.',
        limit: true,
      },
      anchor,
    );
  }

  error(message: string, anchor: HTMLElement | null): void {
    this.notify(
      { tone: 'error', title: 'remplacement impossible', text: `${message}\nLe message n’a pas été envoyé.` },
      anchor,
    );
  }

  hide(): void {
    clearTimeout(this.hideTimer);
    this.box.classList.remove('on');
    this.tone = null;
    delete this.host.dataset.tone;
    delete this.host.dataset.title;
  }

  /** Retire le bandeau de la page (script remplacé par une version plus récente). */
  destroy(): void {
    clearTimeout(this.hideTimer);
    this.host.remove();
  }

  get visible(): boolean {
    return this.box.classList.contains('on');
  }

  hideSoon(ms = 2500): void {
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), ms);
  }
}

export { plural };
