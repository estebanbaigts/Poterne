import { MappingTable, type SerializedTable } from '@poterne/moteur';

// La table de correspondance vit dans chrome.storage.session : en mémoire,
// sur cet ordinateur, effacée à la fermeture du navigateur. Seul le service
// worker l'écrit ; les pages la lisent pour remettre les réponses en clair.
export const TABLE_KEY = 'poterne.table';

export async function loadTable(): Promise<MappingTable> {
  const r = await chrome.storage.session.get(TABLE_KEY);
  return MappingTable.fromJSON(r[TABLE_KEY] as SerializedTable | undefined);
}

export async function saveTable(table: MappingTable): Promise<void> {
  await chrome.storage.session.set({ [TABLE_KEY]: table.toJSON() });
}

export function onTableChange(cb: (t: MappingTable) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes[TABLE_KEY]) cb(MappingTable.fromJSON(changes[TABLE_KEY].newValue as SerializedTable | undefined));
  });
}
