// Version 2 : l'histoire de Thomas. Mêmes règles de contenu que la version 1
// (voir src/content.js et tests/content.test.js) : jamais « anonyme »,
// « conforme au RGPD », « rien ne peut fuiter », « sécurisé », « audité » ;
// toujours les limites ; aucun chiffre sans source ; installation désactivée.

import { NAME } from '../config.js';
import { SAMPLES } from '../content.js';
import { ASSISTANT } from './brand.js';

const clear = (t) => `<span class="tok tok--clear">${t}</span>`;
const mask = (t) => `<span class="tok tok--mask">${t}</span>`;

// Fiche de la cliente (fictive), collée par Thomas dans l'assistant.
export const DOSSIER = {
  title: 'Fiche client · CONFIDENTIEL',
  rows: [
    { k: 'Nom', ...SAMPLES[0] },
    { k: 'E-mail', ...SAMPLES[1] },
    { k: 'Téléphone', ...SAMPLES[2] },
    { k: 'Adresse', ...SAMPLES[3] },
    { k: 'IBAN', ...SAMPLES[4] },
  ],
  note: 'Colis jamais reçu, remboursement accordé.',
};

export const PROMPT = 'Rédige-moi un mail pour la cliente avec ces infos.';

export const STEPS_V2 = [
  {
    id: 'accueil',
    nav: 'Accueil',
    eyebrow: 'Extension Chrome open source · en préparation',
    title: NAME,
    hero: true,
    body: [
      'Mardi soir, Thomas doit encore répondre à une cliente. Il a son dossier sur le bureau et un assistant IA ouvert dans Chrome. Suivez-le deux fois : sans Poterne, puis avec.',
    ],
    hint: 'Faites défiler pour suivre Thomas',
  },
  {
    id: 'demande',
    nav: 'La demande',
    eyebrow: 'Sans Poterne',
    title: '« Rédige-moi un mail avec ces infos. »',
    body: [
      `Thomas ouvre son ordinateur, colle la fiche de la cliente dans ${ASSISTANT.inText} et demande un mail. Nom, e-mail, téléphone, adresse, IBAN : tout est dans le message.`,
    ],
  },
  {
    id: 'reponse',
    nav: 'Le mail',
    eyebrow: 'Sans Poterne',
    title: 'Le mail est parfait. La fiche est partie avec.',
    body: [
      'Pour l’écrire, l’assistant a reçu toutes les données de la cliente, en clair.',
    ],
  },
  {
    id: 'depart',
    nav: 'Où elles vont',
    eyebrow: 'Sans Poterne',
    title: 'Elles arrivent telles quelles sur les serveurs du service.',
    body: [
      'Ce que le service en fait ensuite dépend de ses conditions et des réglages de Thomas. Une fois le message envoyé, on ne peut plus le rappeler.',
    ],
  },
  {
    id: 'installation',
    nav: 'Avec Poterne',
    eyebrow: 'Avec Poterne',
    title: 'Même soirée, même dossier. Cette fois, Poterne est installée.',
    body: [
      'C’est une extension pour Chrome sur ordinateur. Son icône s’ajoute à côté de la barre d’adresse, et Thomas écrit comme avant.',
    ],
  },
  {
    id: 'remplacement',
    nav: 'Avant l’envoi',
    eyebrow: 'Avec Poterne',
    title: 'Avant l’envoi, les données sont remplacées sur l’ordinateur.',
    body: [
      `${NAME} repère les noms, e-mails, téléphones, adresses et IBAN dans le message et met une étiquette à leur place : ${clear('Marie Lefèvre')} devient ${mask('[NOM_1]')}.`,
    ],
    limit: 'Elle peut en rater une : Thomas relit avant d’envoyer. Les PDF et les images joints ne sont pas masqués.',
  },
  {
    id: 'etiquettes',
    nav: 'Ce qui part',
    eyebrow: 'Avec Poterne',
    title: 'L’assistant ne reçoit que des étiquettes.',
    body: [
      'La table qui relie chaque étiquette à la vraie valeur reste sur l’ordinateur de Thomas.',
    ],
    limit: 'C’est de la pseudonymisation. Le reste du texte part tel quel, et le contexte peut suffire à reconnaître quelqu’un.',
  },
  {
    id: 'retour',
    nav: 'Le retour',
    eyebrow: 'Avec Poterne',
    title: 'Le mail revient avec les vrais noms.',
    body: [
      `L’assistant répond avec les étiquettes. ${NAME} remet les valeurs en clair dans la réponse, sur l’ordinateur. Thomas relit son mail et l’envoie à sa cliente.`,
    ],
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
