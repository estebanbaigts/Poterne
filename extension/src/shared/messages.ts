import type { Replacement } from '@poterne/moteur';

// Messages entre les pages (scripts de contenu, fenêtre, réglages) et le
// service worker. Tout reste dans l'extension : aucun appel réseau.

export type Request = { type: 'mask'; text: string } | { type: 'clear-table' };

export type MaskResponse = { ok: true; text: string; replacements: Replacement[] } | { ok: false; error: string };
export type ClearResponse = { ok: true } | { ok: false; error: string };

export function requestMask(text: string): Promise<MaskResponse> {
  return chrome.runtime.sendMessage({ type: 'mask', text } satisfies Request);
}

export function requestClear(): Promise<ClearResponse> {
  return chrome.runtime.sendMessage({ type: 'clear-table' } satisfies Request);
}

/** État du script de contenu d'un onglet, demandé par la fenêtre de l'extension. */
export interface TabStatus {
  site: string;
  active: boolean;
  composerFound: boolean;
  /** Dernier envoi vu (Entrée ou bouton) : quand, et ce que l'extension a fait. */
  last: { at: number; outcome: string } | null;
}

export type TabRequest = { type: 'status' };

export function requestTabStatus(tabId: number): Promise<TabStatus | undefined> {
  return chrome.tabs.sendMessage(tabId, { type: 'status' } satisfies TabRequest);
}
