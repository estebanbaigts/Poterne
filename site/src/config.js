// Nom de travail du moteur (finalistes : Poterne, Azaël, Vigie). Il tient
// dans marque.json, à la racine du dépôt, partagé avec l'extension.
// Tout le site (titres, textes, étiquettes 3D) lit cette constante.
import marque from '../../marque.json' with { type: 'json' };

export const NAME = marque.nom;

// Nombre d'étapes du récit : 0 accueil … 7 où on en est.
export const STEP_COUNT = 8;

// Hauteur de défilement d'une étape, en hauteurs d'écran.
export const STEP_SCROLL = 1.15;

// Couleurs partagées entre la scène et la page.
// Ambre = donnée en clair (votre côté). Glace = donnée masquée (dehors).
export const PALETTE = {
  night: 0x060913,
  horizon: 0x1a2440,
  clear: 0xffb35c,
  masked: 0x9ad7ff,
  stone: 0x8a8f9c,
  dawn: 0xff9b70,
};

// Géométrie de la porte (poterne) : ouverture large de 3, haute de 4,1.
export const GATE = {
  halfWidth: 1.5,
  spring: 2.6, // naissance de l'arc
  thickness: 4, // épaisseur du mur
};

export const WALL = {
  height: 15,
  thickness: 4,
};
