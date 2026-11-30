import type { MailDraft, SiteAdapter } from './types.ts';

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

const WRITING_BLOCK = '[data-testid="chatgpt-writing-block"]';
const EDITOR = '.ProseMirror, [contenteditable]:not([contenteditable="false"])';
/** « Ouvrir l’e-mail dans l’application », « Ouvrir dans la messagerie », « Open in… ». */
const MAIL_OPEN_LABEL = /^\s*(ouvrir|open)\b/i;
const MAIL_LIKE = /@|\[\s*e-?mail[\s_-]*\d+\s*\]/i;

/** Corps du mail : la plus longue des zones modifiables du bloc. */
function bodyEditor(block: Element): HTMLElement | null {
  const editors = [...block.querySelectorAll<HTMLElement>(EDITOR)].filter((e) => !e.parentElement?.closest(EDITOR));
  return editors.sort((a, b) => b.innerText.length - a.innerText.length)[0] ?? null;
}

/**
 * Mail du bloc d'écriture : le corps est l'éditeur ; le destinataire et
 * l'objet sont les autres lignes du bloc (titre, destinataire, objet),
 * champs de formulaire compris.
 */
function mailDraft(block: HTMLElement): MailDraft {
  const editors = [...block.querySelectorAll<HTMLElement>(EDITOR)].filter((e) => !e.parentElement?.closest(EDITOR));
  const editor = bodyEditor(block);
  const body = editor?.innerText.trim() ?? '';
  const copy = block.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(`${EDITOR}, button, [role="button"], svg`).forEach((el) => el.remove());
  // Destinataire et objet peuvent être des champs : on prend leur valeur.
  const fields = [
    ...[...block.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])')].map((i) => i.value.trim()),
    ...editors.filter((e) => e !== editor).map((e) => e.innerText.trim()),
  ];
  // Un clone détaché n'a pas de mise en page : une ligne par nœud de texte.
  const lines: string[] = [];
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) lines.push(n.textContent?.trim() ?? '');
  lines.push(...fields);
  for (let i = lines.length - 1; i >= 0; i--) if (!lines[i] || lines.indexOf(lines[i] ?? '') !== i) lines.splice(i, 1);
  const toIndex = lines.findIndex((l) => MAIL_LIKE.test(l) && l.length < 200);
  const to = (toIndex >= 0 ? lines[toIndex] : '') ?? '';
  const others = lines.filter((_, i) => i !== toIndex);
  // L'objet suit le destinataire ; sinon le titre du bloc.
  const subject = (toIndex >= 0 ? lines.slice(toIndex + 1).find((l) => l) : undefined) ?? others[0] ?? '';
  return { to, subject, body };
}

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
    // « Copier » du bloc d'écriture (mail rédigé) : seulement le corps du mail.
    const block = button.closest(WRITING_BLOCK);
    return block ? bodyEditor(block) : null;
  },
  mailBlock(el) {
    return el.closest<HTMLElement>(WRITING_BLOCK);
  },
  isMailOpenButton(button) {
    return !!button.closest(WRITING_BLOCK) && MAIL_OPEN_LABEL.test(button.getAttribute('aria-label') ?? '');
  },
  mailDraft,
  turnSelector: '[data-turn-key], [data-virtualized-turn], article, [data-testid^="conversation-turn"]',
};
