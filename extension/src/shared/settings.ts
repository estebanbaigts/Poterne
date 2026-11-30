import { KINDS, type Kind } from '@poterne/moteur';

export interface Settings {
  /** Interrupteur général. */
  enabled: boolean;
  /** Sites où l'utilisateur a mis l'extension en pause (identifiants). */
  pausedSites: string[];
  /** Après remplacement, l'utilisateur relit puis envoie lui-même. */
  reviewBeforeSend: boolean;
  /** Noms ou termes à toujours masquer. Restent sur cet ordinateur. */
  customNames: string[];
  /** Types de données repérés. */
  kinds: Kind[];
}

export const SETTINGS_KEY = 'poterne.settings';

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  pausedSites: [],
  reviewBeforeSend: true,
  customNames: [],
  kinds: [...KINDS],
};

function sanitize(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) } as Settings;
  return {
    enabled: s.enabled !== false,
    pausedSites: Array.isArray(s.pausedSites) ? s.pausedSites.filter((x) => typeof x === 'string') : [],
    reviewBeforeSend: s.reviewBeforeSend !== false,
    customNames: Array.isArray(s.customNames) ? s.customNames.filter((x) => typeof x === 'string' && x.trim()) : [],
    kinds: Array.isArray(s.kinds) ? s.kinds.filter((k): k is Kind => (KINDS as readonly string[]).includes(k)) : [...KINDS],
  };
}

export async function loadSettings(): Promise<Settings> {
  const r = await chrome.storage.local.get(SETTINGS_KEY);
  return sanitize(r[SETTINGS_KEY]);
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = sanitize({ ...(await loadSettings()), ...patch });
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export function onSettingsChange(cb: (s: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[SETTINGS_KEY]) cb(sanitize(changes[SETTINGS_KEY].newValue));
  });
}
