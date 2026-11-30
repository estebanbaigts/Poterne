/**
 * Ce qu'il faut savoir d'un site pour y travailler. Chaque site a son
 * adaptateur ; toute la logique commune est dans content/core.ts.
 * Les sélecteurs changent quand les sites changent : ils sont regroupés ici.
 */
export interface SiteAdapter {
  id: string;
  name: string;
  /** Zone de saisie (textarea ou élément contenteditable). */
  composer(): HTMLElement | null;
  /** Bouton d'envoi. */
  sendButtonSelector: string;
  /** Messages affichés dans la conversation. */
  messages(): Iterable<HTMLElement>;
  role(message: HTMLElement): 'user' | 'assistant' | null;
  /** Bouton « Copier » d'une réponse, s'il existe. */
  copyButtonSelector?: string;
  /** Conteneur d'un tour de conversation, pour retrouver la réponse à copier. */
  turnSelector?: string;
}
