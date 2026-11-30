import type { MappingTable } from '@poterne/moteur';
import { LIMITS, NAME, SITES, siteForUrl } from '../shared/brand.ts';
import { requestClear, requestTabStatus } from '../shared/messages.ts';
import { loadSettings, saveSettings, type Settings } from '../shared/settings.ts';
import { loadTable, onTableChange } from '../shared/table-store.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let revealed = false;

function renderTable(table: MappingTable): void {
  const list = $('entries');
  const entries = table.entries();
  $('count').textContent = String(entries.length);
  list.replaceChildren();
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Rien de remplacé pour l’instant.';
    list.appendChild(li);
  }
  for (const e of entries) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = e.label;
    const value = document.createElement('span');
    value.className = revealed ? 'value' : 'value hidden';
    value.textContent = e.value;
    li.append(label, value);
    list.appendChild(li);
  }
  $<HTMLButtonElement>('reveal').textContent = revealed ? 'Masquer les valeurs' : 'Afficher les valeurs';
  $<HTMLButtonElement>('clear').disabled = entries.length === 0;
}

function renderSite(url: string | undefined, settings: Settings): void {
  const site = siteForUrl(url);
  const dot = $('dot');
  const status = $('site-status');
  const toggle = $<HTMLButtonElement>('toggle');
  dot.className = 'dot';
  toggle.hidden = true;
  if (!site) {
    const actifs = SITES.filter((s) => s.status === 'actif').map((s) => s.name).join(', ');
    const prevus = SITES.filter((s) => s.status === 'prévu').map((s) => s.name).join(', ');
    status.textContent = `Ce site n’est pas pris en charge. Actif sur ${actifs} ; prévus : ${prevus}.`;
    return;
  }
  if (site.status === 'prévu') {
    status.textContent = `${site.name} n’est pas encore pris en charge.`;
    return;
  }
  const paused = !settings.enabled || settings.pausedSites.includes(site.id);
  dot.classList.add(paused ? 'paused' : 'on');
  status.textContent = paused ? `En pause sur ${site.name}.` : `Actif sur ${site.name}.`;
  toggle.hidden = false;
  toggle.textContent = paused ? 'Reprendre sur ce site' : 'Mettre en pause sur ce site';
  toggle.className = paused ? 'primary' : '';
  toggle.onclick = async () => {
    const next = paused ? settings.pausedSites.filter((id) => id !== site.id) : [...settings.pausedSites, site.id];
    const saved = await saveSettings({ pausedSites: next, enabled: true });
    renderSite(url, saved);
  };
}

function ago(at: number): string {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return `il y a ${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
}

/** Ce que le script de l'onglet dit de lui-même : diagnostic quand rien ne se passe. */
async function renderChecks(tabId: number | undefined, url: string | undefined): Promise<void> {
  const site = siteForUrl(url);
  if (tabId === undefined || !site || site.status !== 'actif') return;
  const list = $('checks');
  const add = (ok: boolean | null, text: string) => {
    const li = document.createElement('li');
    li.className = ok === null ? 'neutral' : ok ? 'ok' : 'bad';
    li.textContent = text;
    list.appendChild(li);
  };
  list.replaceChildren();
  list.hidden = false;
  let status;
  try {
    status = await requestTabStatus(tabId);
  } catch {
    status = undefined;
  }
  if (!status) {
    add(false, 'L’extension ne tourne pas dans cet onglet. Rechargez la page.');
    return;
  }
  add(status.composerFound, status.composerFound ? 'Zone de saisie reconnue.' : 'Zone de saisie introuvable : le site a peut-être changé.');
  if (status.last) add(null, `Dernier envoi (${ago(status.last.at)}) : ${status.last.outcome}`);
  else add(null, 'Aucun envoi vu depuis le chargement de la page.');
}

async function main(): Promise<void> {
  document.title = NAME;
  for (const el of document.querySelectorAll('[data-name]')) el.textContent = NAME;
  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  const limits = $('limits');
  for (const l of LIMITS) {
    const li = document.createElement('li');
    li.textContent = l;
    limits.appendChild(li);
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const settings = await loadSettings();
  renderSite(tab?.url, settings);
  void renderChecks(tab?.id, tab?.url);

  let table = await loadTable();
  renderTable(table);
  onTableChange((t) => {
    table = t;
    renderTable(table);
  });

  $('reveal').addEventListener('click', () => {
    revealed = !revealed;
    renderTable(table);
  });

  // Vider : deux clics, pour éviter un effacement par mégarde.
  const clear = $<HTMLButtonElement>('clear');
  let armed = 0;
  clear.addEventListener('click', async () => {
    if (!armed) {
      clear.textContent = 'Confirmer : tout effacer';
      armed = window.setTimeout(() => {
        armed = 0;
        clear.textContent = 'Vider la table';
      }, 3000);
      return;
    }
    clearTimeout(armed);
    armed = 0;
    clear.textContent = 'Vider la table';
    await requestClear();
  });

  $('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
}

void main();
