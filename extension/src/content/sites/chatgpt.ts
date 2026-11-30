import type { SiteAdapter } from './types.ts';

// Sélecteurs relevés sur chatgpt.com (connecté, novembre 2026), avec les
// anciennes variantes en repli : la page change souvent. À revérifier à
// chaque mise à jour du site.
//
// Ce qu'on a vu sur le vrai site :
// - la zone de saisie est un éditeur ProseMirror sans identifiant ;
// - les réponses peuvent contenir un bloc d'écriture modifiable (mail rédigé,
//   data-testid="chatgpt-writing-block"), lui aussi en ProseMirror : il ne
//   faut pas le prendre pour la zone de saisie ;
// - les messages sont marqués data-conversation-role (autrefois
//   data-message-author-role) ; les tours, data-turn-key ;
// - les boutons n'ont presque plus de data-testid : on les reconnaît par
//   leur libellé (aria-label), en français ou en anglais.

/** Tout ce qui appartient à la conversation affichée, pas à la saisie. */
const IN_THREAD =
  '[data-conversation-role], [data-message-author-role], [data-turn-key], [data-virtualized-turn], [data-testid="chatgpt-writing-block"], article';

const MESSAGE = '[data-conversation-role], [data-message-author-role]';

const SEND_KNOWN = ['button[data-testid="send-button"]', '#composer-submit-button'];
/** Libellés du bouton d'envoi (« Envoyer le prompt », « Send prompt »…). */
const SEND_LABEL = /^\s*(envoyer|send|submit)\b/i;

function composer(): HTMLElement | null {
  const byId = document.querySelector<HTMLElement>('#prompt-textarea');
  if (byId) return byId;
  const editors = [...document.querySelectorAll<HTMLElement>('.ProseMirror[contenteditable="true"], form textarea')].filter(
    (el) => !el.closest(IN_THREAD),
  );
  // Plusieurs candidats : celui d'un formulaire d'abord, sinon le dernier de la page.
  return editors.find((el) => el.closest('form')) ?? editors.at(-1) ?? null;
}

/** Zone qui entoure la saisie et ses boutons. */
function composerBox(input: HTMLElement): Element {
  const form = input.closest('form');
  if (form) return form;
  let box: Element = input;
  for (let i = 0; i < 6 && box.parentElement; i++) box = box.parentElement;
  return box;
}

function looksLikeSend(button: Element): boolean {
  if (SEND_KNOWN.some((s) => button.matches(s))) return true;
  if (SEND_LABEL.test(button.getAttribute('aria-label') ?? '')) return true;
  return button.matches('button[type="submit"]');
}

export const chatgpt: SiteAdapter = {
  id: 'chatgpt',
  name: 'ChatGPT',
  composer,
  sendButton() {
    const input = composer();
    if (!input) return null;
    const buttons = composerBox(input).querySelectorAll<HTMLElement>('button');
    return [...buttons].find(looksLikeSend) ?? null;
  },
  isSendButton(target) {
    const button = target.closest('button');
    if (!button || !looksLikeSend(button)) return false;
    const input = composer();
    return !!input && composerBox(input).contains(button);
  },
  messages() {
    // Un seul élément par message, même si les deux attributs sont imbriqués.
    return [...document.querySelectorAll<HTMLElement>(MESSAGE)].filter((el) => !el.parentElement?.closest(MESSAGE));
  },
  role(el) {
    const r = el.getAttribute('data-conversation-role') ?? el.getAttribute('data-message-author-role');
    if (r === 'assistant' || r === 'user') return r;
    const inner = el.querySelector(MESSAGE);
    const r2 = inner?.getAttribute('data-conversation-role') ?? inner?.getAttribute('data-message-author-role');
    return r2 === 'assistant' || r2 === 'user' ? r2 : null;
  },
  copyButtonSelector:
    'button[data-testid="copy-turn-action-button"], button[aria-label="Copier"], button[aria-label="Copy"], button[aria-label="Copier la réponse"], button[aria-label="Copy response"]',
  copySource(button) {
    // « Copier » du bloc d'écriture (mail rédigé) : seulement ce bloc.
    const block = button.closest('[data-testid="chatgpt-writing-block"]');
    return block?.querySelector<HTMLElement>('.ProseMirror, [contenteditable]') ?? null;
  },
  turnSelector: '[data-turn-key], [data-virtualized-turn], article, [data-testid^="conversation-turn"]',
};
