// Service worker : seul à écrire la table de correspondance. Les demandes de
// masquage passent par une file, pour que deux onglets ne donnent jamais la
// même étiquette à deux valeurs différentes. Rien ne sort de l'ordinateur.

import { mask } from '@poterne/moteur';
import type { ClearResponse, MaskResponse, Request } from '../shared/messages.ts';
import { loadSettings } from '../shared/settings.ts';
import { loadTable, saveTable } from '../shared/table-store.ts';

// Les scripts de contenu peuvent lire la table (pour remettre en clair).
void chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' });

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

async function updateBadge(size: number): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ color: '#2b5f86' });
  await chrome.action.setBadgeText({ text: size > 0 ? String(size) : '' });
}

async function handleMask(text: string): Promise<MaskResponse> {
  const settings = await loadSettings();
  const table = await loadTable();
  const result = mask(text, table, { kinds: settings.kinds, customNames: settings.customNames });
  if (result.replacements.length > 0) {
    await saveTable(table);
    await updateBadge(table.size);
  }
  return { ok: true, text: result.text, replacements: result.replacements };
}

async function handleClear(): Promise<ClearResponse> {
  await chrome.storage.session.remove('poterne.table');
  await updateBadge(0);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg: Request, sender, sendResponse) => {
  // Seules les pages de l'extension et ses scripts de contenu parlent ici.
  if (sender.id !== chrome.runtime.id) return false;
  const fail = (e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
  if (msg?.type === 'mask' && typeof msg.text === 'string') {
    serial(() => handleMask(msg.text)).then(sendResponse, fail);
    return true;
  }
  if (msg?.type === 'clear-table') {
    serial(handleClear).then(sendResponse, fail);
    return true;
  }
  return false;
});

chrome.runtime.onStartup.addListener(() => {
  void loadTable().then((t) => updateBadge(t.size));
});
