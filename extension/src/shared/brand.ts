import marque from '../../../marque.json' with { type: 'json' };
import sites from './sites.json' with { type: 'json' };

/** Nom de travail, partagé avec le site (marque.json à la racine du dépôt). */
export const NAME: string = marque.nom;

export interface SiteInfo {
  id: string;
  name: string;
  matches: string[];
  script?: string;
  status: 'actif' | 'prévu';
}

export const SITES = sites as SiteInfo[];

/** Site pris en charge pour une adresse donnée, s'il y en a un. */
export function siteForUrl(url: string | undefined): SiteInfo | undefined {
  if (!url) return undefined;
  return SITES.find((s) =>
    s.matches.some((pattern) => {
      const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
      return re.test(url);
    }),
  );
}

/** Limites, montrées dans le bandeau, la fenêtre de l'extension et les réglages. */
export const LIMITS = [
  'Elle peut rater une donnée : relisez avant d’envoyer.',
  'C’est de la pseudonymisation. Le reste du texte part tel quel.',
  'Les PDF et les images ne sont pas masqués.',
  'Chrome sur ordinateur seulement.',
];
