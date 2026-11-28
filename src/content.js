// Textes du site. Module pur (aucun accès au DOM) : il sert au rendu
// de la page au moment du build, à la scène 3D et aux tests de contenu.
//
// Règles (cahier des charges V1) :
// - jamais « anonyme », « conforme au RGPD », « rien ne peut fuiter »,
//   « sécurisé », « audité » ;
// - toujours montrer les limites ;
// - aucun chiffre sans source ;
// - boutons d'installation désactivés tant que l'extension n'existe pas ;
// - textes à faire relire par un juriste avant publication.

import { NAME } from './config.js';

const clear = (t) => `<span class="tok tok--clear">${t}</span>`;
const mask = (t) => `<span class="tok tok--mask">${t}</span>`;

export const SITES = ['ChatGPT', 'Claude', 'Gemini', 'Le Chat'];

// Exemples fictifs. Chaque paire montre la valeur en clair et l'étiquette
// qui part à sa place. Le format des étiquettes est provisoire.
export const SAMPLES = [
  { type: 'Nom', clear: 'Marie Lefèvre', mask: '[NOM_1]' },
  { type: 'E-mail', clear: 'marie.lefevre@example.com', mask: '[EMAIL_1]' },
  { type: 'Téléphone', clear: '06 12 34 56 78', mask: '[TEL_1]' },
  { type: 'Adresse', clear: '12 rue des Lilas, Lyon', mask: '[ADRESSE_1]' },
  { type: 'IBAN', clear: 'FR76 3000 6000 0112 3456', mask: '[IBAN_1]' },
  { type: 'N° de sécurité sociale', clear: '2 84 05 75 123 456', mask: '[SECU_1]' },
  { type: 'Nom', clear: 'Paul Martin', mask: '[NOM_2]' },
  { type: 'E-mail', clear: 'p.martin@example.com', mask: '[EMAIL_2]' },
];

export const LIMITS = [
  'Elle peut rater une donnée : relisez avant d’envoyer.',
  'C’est de la pseudonymisation. Le reste du texte part tel quel.',
  'Les PDF et les images ne sont pas masqués.',
  'Chrome sur ordinateur seulement.',
  `Quatre sites : ${SITES.slice(0, 3).join(', ')} et ${SITES[3]}.`,
];

export const OFFERS = [
  {
    id: 'extension',
    name: 'Extension',
    line: 'Pour vous, dans Chrome sur ordinateur.',
  },
  {
    id: 'equipe',
    name: 'Équipe',
    line: 'Les mêmes réglages pour tout un service.',
  },
  {
    id: 'integration',
    name: 'Intégration',
    line: 'Le moteur dans vos propres outils, avec l’agence Elixyre.',
  },
];

export const MILESTONES = [
  { title: 'Maquette du site', status: 'en cours' },
  { title: 'Première version de l’extension', status: 'à venir' },
  { title: 'Essais avec un premier groupe de testeurs', status: 'à venir' },
  { title: 'Relecture juridique, choix de la licence', status: 'à venir' },
  { title: 'Publication sur le Chrome Web Store', status: 'à venir' },
];

export const STEPS = [
  {
    id: 'accueil',
    nav: 'Accueil',
    eyebrow: 'Extension Chrome open source · en préparation',
    title: NAME,
    hero: true,
    body: [
      `La petite porte dans la muraille. Avant que votre message parte vers ${SITES.slice(0, 3).join(', ')} ou ${SITES[3]}, ${NAME} remplace sur votre appareil les données qu’elle reconnaît. Dans la réponse, elle les remet en clair.`,
    ],
    hint: 'Faites défiler pour passer la porte',
  },
  {
    id: 'probleme',
    nav: 'Le problème',
    eyebrow: 'Sans elle',
    title: 'Tout part tel quel.',
    body: [
      'Un mail client, un contrat, un compte rendu RH. On colle le texte dans l’assistant pour aller plus vite. Les noms, adresses, numéros de téléphone et IBAN partent avec, en clair.',
      'Ils arrivent sur les serveurs du service. Ce qu’il en fait ensuite dépend de ses conditions et de vos réglages.',
    ],
  },
  {
    id: 'fonctionnement',
    nav: 'Fonctionnement',
    eyebrow: 'Comment elle s’y prend',
    title: 'Masqué à l’aller, en clair au retour.',
    steps: [
      'Vous écrivez votre message comme d’habitude.',
      `Avant l’envoi, ${NAME} remplace sur votre appareil les données qu’elle reconnaît. ${clear('Marie Lefèvre')} devient ${mask('[NOM_1]')}.`,
      'L’assistant travaille et répond avec ces étiquettes.',
      `${NAME} remet les vraies valeurs à leur place dans la réponse.`,
    ],
  },
  {
    id: 'reperes',
    nav: 'Ce qu’elle repère',
    eyebrow: 'Ce qu’elle repère',
    title: 'Ce qui désigne une personne.',
    chips: ['Noms et prénoms', 'Adresses e-mail', 'Numéros de téléphone', 'Adresses postales', 'IBAN', 'Numéros de sécurité sociale'],
    limit: 'Elle peut en rater une. Un surnom, une coquille ou un format inhabituel peuvent passer tels quels : relisez avant d’envoyer. Les PDF et les images joints ne sont pas masqués.',
  },
  {
    id: 'moteur',
    nav: 'Le moteur',
    eyebrow: 'Le moteur',
    title: 'Un moteur ouvert, trois façons de s’en servir.',
    body: [
      `Le repérage et le remplacement tiennent dans un moteur, ${NAME}. Son code est public : chacun peut lire ce qu’il fait.`,
    ],
    offers: true,
    note: 'Les offres Équipe et Intégration sont à l’étude.',
  },
  {
    id: 'chez-vous',
    nav: 'Chez vous',
    eyebrow: 'Traité chez vous',
    title: 'La table de correspondance reste sur votre appareil.',
    body: [
      `Le lien entre ${clear('Marie Lefèvre')} et ${mask('[NOM_1]')} est noté dans votre navigateur. L’assistant ne reçoit que l’étiquette. Pour remettre la réponse en clair, ${NAME} relit cette table sur place.`,
    ],
    limit: 'C’est de la pseudonymisation. Le reste du texte part tel quel, et le contexte peut suffire à reconnaître quelqu’un.',
  },
  {
    id: 'chemin',
    nav: 'Le chemin',
    eyebrow: 'Le chemin',
    title: 'D’ici à votre navigateur.',
    milestones: true,
  },
  {
    id: 'etat',
    nav: 'Où on en est',
    eyebrow: 'Où on en est',
    title: 'Pas encore installable.',
    body: [
      'L’extension n’existe pas encore. Ce site est un prototype et ses textes seront relus par un juriste avant publication.',
      'Licence en cours de choix : Apache-2.0 ou AGPL-3.0.',
    ],
    install: true,
    limits: true,
  },
];

export const FOOTER = {
  credit: `Un projet d’Esteban Baigts, agence Elixyre. ${NAME} est un nom de travail.`,
  privacy: 'Cette page ne charge ni police, ni script, ni mesure d’audience depuis un autre site.',
};

export const META = {
  title: NAME,
  description: `${NAME}, extension Chrome open source : elle remplace en local les données sensibles qu’elle reconnaît avant l’envoi à ChatGPT, Claude, Gemini ou Le Chat, puis les remet en clair dans la réponse.`,
};

// Mots interdits par le cahier des charges (vérifiés par les tests).
export const FORBIDDEN = [/anonym/i, /rgpd/i, /fuiter/i, /sécuris/i, /audité/i];
