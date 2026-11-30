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
