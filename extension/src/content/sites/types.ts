/**
 * Ce qu'il faut savoir d'un site pour y travailler. Chaque site a son
 * adaptateur ; toute la logique commune est dans content/core.ts.
 * Les sélecteurs changent quand les sites changent : ils sont regroupés ici.
 */
export interface SiteAdapter {
  id: string;
  name: string;
  /** Zone de saisie du message (textarea ou élément contenteditable). */
  composer(): HTMLElement | null;
  /** Bouton d'envoi de la zone de saisie, s'il est affiché. */
  sendButton(): HTMLElement | null;
  /** L'élément cliqué est-il (dans) le bouton d'envoi ? */
  isSendButton(target: Element): boolean;
  /** Messages affichés dans la conversation. */
  messages(): Iterable<HTMLElement>;
  role(message: HTMLElement): 'user' | 'assistant' | null;
  /** Bouton « Copier » d'une réponse, s'il existe. */
  copyButtonSelector?: string;
  /**
   * Texte à recopier en clair après un clic sur « Copier ». Sans réponse,
   * on prend la dernière réponse du tour (turnSelector), sinon de la page.
   */
  copySource?(button: Element): HTMLElement | null;
  /** Conteneur d'un tour de conversation, pour retrouver la réponse à copier. */
  turnSelector?: string;
}
