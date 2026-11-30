// Bandeau affiché au-dessus de la zone de saisie après un remplacement.
// Dans un Shadow DOM : ni le site ni l'extension ne se marchent sur les styles.

import { KIND_LABELS, type Replacement } from '@poterne/moteur';
import { LIMITS, NAME } from '../shared/brand.ts';

const CSS = `
:host { all: initial; }
.box {
  position: fixed; z-index: 2147483646; box-sizing: border-box;
  max-width: min(720px, calc(100vw - 24px));
  padding: 12px 14px 12px 14px; border-radius: 14px;
  background: #0f1b2d; color: #e8eef6; border: 1px solid rgba(154, 215, 255, 0.55);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  display: grid; grid-template-columns: 26px 1fr auto; gap: 4px 10px; align-items: start;
  opacity: 0; transform: translateY(6px); transition: opacity .18s ease, transform .18s ease;
}
.box.on { opacity: 1; transform: none; }
.icon { width: 22px; height: 22px; margin-top: 1px; }
.title { font-weight: 600; color: #9ad7ff; }
.list { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 2px; padding: 0; list-style: none; }
.list li { display: inline-flex; gap: 6px; align-items: center; padding: 2px 8px; border-radius: 6px; background: rgba(154, 215, 255, 0.1); font-size: 12.5px; }
.kind { color: #9fb0c4; }
.label { font: 600 12px ui-monospace, "SF Mono", Menlo, Consolas, monospace; color: #9ad7ff; }
.hint, .limit { grid-column: 2 / 4; color: #b9c6d6; font-size: 13px; }
.limit { color: #8d9bb0; font-size: 12px; }
.error { color: #ffb35c; }
button { all: unset; cursor: pointer; color: #9fb0c4; font-size: 18px; line-height: 1; padding: 2px 6px; border-radius: 6px; }
button:hover, button:focus-visible { color: #fff; background: rgba(255,255,255,.08); }
@media (prefers-reduced-motion: reduce) { .box { transition: none; } }
`;

const ICON = `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M8 28V15a8 8 0 0 1 16 0v13" fill="none" stroke="#9ad7ff" stroke-width="3" stroke-linecap="round"/></svg>`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export class Banner {
  private host: HTMLElement;
  private box: HTMLElement;
  private anchor: HTMLElement | null = null;
  private hideTimer = 0;

  constructor() {
    this.host = document.createElement('div');
    this.host.setAttribute('data-poterne-ui', '');
    const root = this.host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><div class="box" role="status" aria-live="polite"></div>`;
    this.box = root.querySelector('.box') as HTMLElement;
    this.box.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.hide();
    });
    window.addEventListener('resize', () => this.place());
  }

  private mount(): void {
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
  }

  private place(): void {
    const r = this.anchor?.getBoundingClientRect();
    const s = this.box.style;
    if (r && r.width > 0) {
      s.left = `${Math.max(12, r.left)}px`;
      s.width = `${Math.min(r.width, window.innerWidth - 24)}px`;
      s.bottom = `${Math.max(12, window.innerHeight - r.top + 10)}px`;
    } else {
      s.left = '50%';
      s.bottom = '96px';
      s.transform = 'translateX(-50%)';
    }
  }

  show(replacements: Replacement[], review: boolean, anchor: HTMLElement | null): void {
    clearTimeout(this.hideTimer);
    this.anchor = anchor;
    const n = replacements.length;
    const seen = new Set<string>();
    const items = replacements
      .filter((r) => !seen.has(r.label) && seen.add(r.label))
      .slice(0, 8)
      .map((r) => `<li><span class="kind">${esc(KIND_LABELS[r.kind])}</span><span class="label">${esc(r.label)}</span></li>`)
      .join('');
    this.box.innerHTML = `${ICON}
      <div class="title">${esc(NAME)} · ${n} ${n > 1 ? 'données remplacées' : 'donnée remplacée'} sur cet ordinateur</div>
      <button type="button" aria-label="Fermer">×</button>
      <ul class="list">${items}</ul>
      <div class="hint">${review ? 'Relisez le message, puis appuyez sur Entrée pour l’envoyer.' : 'Message envoyé avec les étiquettes.'}</div>
      <div class="limit">${esc(LIMITS[2] ?? '')}</div>`;
    this.mount();
    this.place();
    requestAnimationFrame(() => this.box.classList.add('on'));
  }

  error(message: string, anchor: HTMLElement | null): void {
    this.anchor = anchor;
    this.box.innerHTML = `${ICON}<div class="title error">${esc(NAME)} n’a pas pu remplacer les données</div><button type="button" aria-label="Fermer">×</button><div class="hint">${esc(message)} Le message n’a pas été envoyé.</div>`;
    this.mount();
    this.place();
    requestAnimationFrame(() => this.box.classList.add('on'));
  }

  hide(): void {
    this.box.classList.remove('on');
  }

  get visible(): boolean {
    return this.box.classList.contains('on');
  }

  /** Le message vient de partir : on le dit, puis le bandeau s'efface. */
  markSent(): void {
    if (!this.visible) return;
    const hint = this.box.querySelector('.hint');
    if (hint) hint.textContent = 'Envoyé avec les étiquettes. La réponse sera remise en clair ici.';
    this.hideSoon(2200);
  }

  hideSoon(ms = 2500): void {
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), ms);
  }
}
