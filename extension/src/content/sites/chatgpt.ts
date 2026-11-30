import type { SiteAdapter } from './types.ts';

// Sélecteurs relevés sur chatgpt.com. Plusieurs variantes par élément : la
// page change souvent. À revérifier à chaque mise à jour du site.
const COMPOSER = ['#prompt-textarea', 'div.ProseMirror[contenteditable="true"]', 'form textarea'];
const SEND = ['button[data-testid="send-button"]', '#composer-submit-button', 'form button[type="submit"]'];

export const chatgpt: SiteAdapter = {
  id: 'chatgpt',
  name: 'ChatGPT',
  composer() {
    for (const sel of COMPOSER) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) return el;
    }
    return null;
  },
  sendButtonSelector: SEND.join(', '),
  messages() {
    return document.querySelectorAll<HTMLElement>('[data-message-author-role]');
  },
  role(el) {
    const r = el.getAttribute('data-message-author-role');
    return r === 'assistant' || r === 'user' ? r : null;
  },
  copyButtonSelector: 'button[data-testid="copy-turn-action-button"]',
  turnSelector: 'article, [data-testid^="conversation-turn"]',
};
