/** Types de données que le moteur sait repérer. */
export const KINDS = ['NOM', 'EMAIL', 'TEL', 'ADRESSE', 'IBAN', 'SECU'] as const;
export type Kind = (typeof KINDS)[number];

/** Libellés lisibles, pour l'interface. */
export const KIND_LABELS: Record<Kind, string> = {
  NOM: 'Nom',
  EMAIL: 'E-mail',
  TEL: 'Téléphone',
  ADRESSE: 'Adresse postale',
  IBAN: 'IBAN',
  SECU: 'N° de sécurité sociale',
};

/** Une donnée repérée dans un texte : [start, end[ en indices UTF-16. */
export interface Span {
  kind: Kind;
  start: number;
  end: number;
  value: string;
}

export interface DetectOptions {
  /** Types à repérer (tous par défaut). */
  kinds?: readonly Kind[];
  /** Noms ou termes à toujours masquer, saisis par l'utilisateur. */
  customNames?: readonly string[];
}
