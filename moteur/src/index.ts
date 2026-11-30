// Moteur de Poterne. Tout se passe en mémoire, sans réseau.
//
//   const table = new MappingTable();
//   const { text } = mask('Écris à Marie Lefèvre, 06 12 34 56 78', table);
//   // → 'Écris à [NOM_1], [TEL_1]'
//   unmask('Bonjour [NOM_1]', table).text;
//   // → 'Bonjour Marie Lefèvre'

export { detect, resolveOverlaps } from './detect.ts';
export { hasLabels, mask, unmask } from './mask.ts';
export type { MaskResult, Replacement, Restoration, UnmaskResult } from './mask.ts';
export { LABEL_RE, MappingTable, canonical, formatLabel } from './table.ts';
export type { Entry, SerializedTable } from './table.ts';
export { KINDS, KIND_LABELS } from './types.ts';
export type { DetectOptions, Kind, Span } from './types.ts';
export { isValidIban } from './detecteurs/iban.ts';
export { nirKeyMatches } from './detecteurs/secu.ts';
