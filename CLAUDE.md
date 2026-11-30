# Projet Poterne

## Objectif

**Poterne** (nom de travail) est une extension Chrome open source. Elle remplace en local les données sensibles avant l'envoi à ChatGPT, Claude, Gemini ou Le Chat, puis les remet en clair dans la réponse.
Auteur : Esteban Baigts (agence Elixyre). Le nom n'est pas final (finalistes : Poterne, Azaël, Vigie). Il tient dans `marque.json`, à la racine, lu par le site (`site/src/config.js`, constante `NAME`) et par l'extension (`extension/src/shared/brand.ts`, manifest généré).

## Organisation du dépôt

Espaces de travail npm, un seul `node_modules` à la racine :

- `moteur/` : repérage, remplacement par des étiquettes, remise en clair (TypeScript, sans réseau ni DOM). Voir `moteur/README.md`.
- `extension/` : extension Chrome Manifest V3 (TypeScript, esbuild). Voir `extension/README.md`.
- `site/` : site vitrine Three.js (Vite). Le reste de ce fichier, jusqu'à « Moteur et extension », le décrit ; ses chemins sont relatifs à `site/`.
- `marque.json` : nom de travail. `tsconfig.base.json` : réglages TypeScript communs. `.github/workflows/ci.yml` : vérifications.

## Conventions

- Commits et envois au nom d'Esteban, identité GitHub `Esteban <91676362+estebanbaigts@users.noreply.github.com>` (réglée dans la config git locale). Pas de ligne `Co-Authored-By` ni `Claude-Session` dans les messages.
- Textes, commentaires et messages de commit en français.

## Site : deux versions

- **Version 1** (`index.html`, `src/main.js`, `src/scene/`) : la muraille et la poterne. La caméra traverse la porte ; les données passent un voile et ressortent masquées. Première livraison : premier commit de la branche, « Site prototype 3D de Poterne ».
- **Version 2** (`v2/index.html`, `src/v2/`) : l'histoire de Thomas. Un mardi soir, il colle la fiche d'une cliente dans un assistant IA et demande un mail. Sans Poterne, la fiche part en clair par la fenêtre jusqu'aux serveurs du service. On recommence avec Poterne : les données sont remplacées sur l'ordinateur avant l'envoi, seules des étiquettes partent, la table de correspondance reste sur place, le mail revient avec les vrais noms. Neuf étapes : 0 accueil, 1 demande, 2 mail rédigé, 3 départ des données, 4 installation, 5 remplacement avant l'envoi, 6 ce qui part, 7 retour en clair, 8 où on en est.
- Les deux pages partagent `config.js` (`NAME`), les règles de contenu, le défilement, les panneaux, les étiquettes, le vol de caméra (`rig.js`, cadrages injectables) et les polices.
- Écran de Thomas : ChatGPT (logo, nom, adresse chatgpt.com), à la demande d'Esteban ; la mise en page reste générique. Interrupteur dans `src/v2/brand.js` (`SHOW_BRAND`), ou build avec `VITE_HIDE_BRAND=1` pour une version sans marque. Usage de la marque à faire valider (règles d'OpenAI, relecture juridique). Ordinateur sans logo, plutôt que téléphone : l'extension ne fonctionne que dans Chrome sur ordinateur.

## État

- Projet Vite, `three` installé par npm (modules ES, aucun CDN). Polices auto-hébergées (`@fontsource`) : la page ne charge rien depuis un autre site.
- Vu dans Chromium (Playwright, WebGL logiciel SwiftShader). Captures de référence des étapes des deux versions (8 + 9) en 1440x900 et 390x844 dans `tests/__screenshots__/`.
- Pas encore vu sur un vrai GPU ni sur un vrai téléphone.

## Commandes du site

À lancer dans `site/` (ou depuis la racine avec `-w site`).

```
npm run dev                 # serveur de développement
npm run build               # build dans dist/
npm test                    # règles de contenu (node:test)
npm run test:visual         # captures de référence, repli sans WebGL, mouvement réduit (Playwright)
npm run test:visual:update  # régénère les captures de référence
npm run shots -- <dossier>  # captures des étapes, 2 formats (--steps=0,3 --vp=desktop --page=v2)
npm run perf                # mesure de fluidité par palier de qualité (--page=v2)
npm run live -- <dossier>   # parcours réel : ouverture puis défilement
npm run build:artifact      # v1 en un seul fichier : dist-artifact/poterne.html
npm run build:artifact:v2   # v2 en un seul fichier : dist-artifact-v2/poterne-v2.html
```

Hors de ce conteneur, installer le navigateur de Playwright une fois : `npx playwright install chromium`.
Les références visuelles dépendent du rendu SwiftShader : les régénérer si on change de machine.

## Structure

- `src/config.js` : `NAME`, nombre d'étapes, palette, dimensions de la porte et du mur.
- `src/content.js` : tous les textes (module pur, sans DOM). `src/render-content.js` les rend en HTML au build (plugin dans `vite.config.js`) : le texte est dans la page même sans JavaScript.
- `src/main.js` : choix 3D ou repli texte, boucle, étiquettes, qualité adaptative.
- `src/core/` : `scroll.js` (SmoothDamp, plateaux), `quality.js` (paliers), `math.js` (bruit, aléatoire déterministe).
- `src/camera/rig.js` : vol de caméra.
- `src/scene/` : `world.js` (assemblage, lumières, post-traitement), `layout.js` (plan du monde, relief), `stones.js` (maçonnerie), `terrain.js` (sol, arbres, village), `props.js` (torches, étendards, balises, table, lanternes), `flow.js` (flux de données, jetons, voile), `sky.js`, `textures.js` (canvas).
- `src/ui/` : `panels.js` (panneaux et rail), `labels.js` (étiquettes projetées), `intro.js`.
- `src/v2/` : `content.js` (textes, fiche cliente, demande), `keys.js` (cadrages), `world.js`, `office.js` (pièce, bureau, ordinateur, lampe, dossiers), `person.js` (Thomas, bras en IK à deux os), `screen.js` (écran en canvas piloté par la progression), `city.js` (immeubles, fenêtres procédurales, serveurs), `stream.js` (flux, jetons, halo autour des serveurs, table de correspondance), `main.js`.

## Architecture

- Un seul vol de caméra : `CatmullRomCurve3` (centripète) par les 8 points d'étape plus des points de passage (traversée de la porte, survol du mur). Orientation par `slerp` entre les quaternions de chaque point. Vitesse régulière par longueur d'arc entre deux étapes. Plateau de lecture à chaque étape (smootherstep).
- Navigation par étapes (`src/ui/stepnav.js`) : un geste (molette, pavé tactile avec son inertie, glissé du doigt, flèches, Page suivante, Espace, Début/Fin) mène à l'étape voisine par un défilement animé de 0,76 s ; un geste pendant une animation enchaîne passé la moitié. La barre de défilement reste libre et se recale sur l'étape la plus proche à l'arrêt.
- La progression vient du scroll, lissée par un amortissement critique (SmoothDamp, 0,3 s). Plateau de lecture court (0,1).
- Transitions : les lignes d'un panneau arrivent et repartent en cascade (`--d`, `--ad`) ; le champ de vision s'ouvre légèrement pendant les déplacements de caméra.
- Panneaux de texte fixes : opacité et décalage suivent la progression.
- Étiquettes : HTML projeté depuis des points 3D, réduit avec la distance, retourné près du bord droit.
- Flux : points calculés dans le shader (même chemin en JS pour les jetons). Ambre en clair côté intérieur, glace masqué après le voile ; `maskAmt` vaut 0 à l'étape « problème ». Le retour (la réponse) suit le chemin inverse et redevient clair.
- Scène décalée à droite (ordinateur) ou vers le haut (mobile) avec `camera.setViewOffset`. Cadrages propres au portrait dans `rig.js`.
- Étapes : 0 accueil, 1 problème, 2 fonctionnement, 3 ce qu'elle repère, 4 moteur et trois offres, 5 traité chez vous, 6 chemin, 7 où on en est.
- Paramètres d'URL : `?capture&step=N` (image figée pour les tests), `?debug` (cadence, appels, triangles), `?perf`, `?q=high|medium|low`, `?nowebgl`, `?reduced`.

## Qualité et fluidité

- Trois paliers (`src/core/quality.js`). Ordinateur : `high` (ombres, bloom, MSAA). Mobile : `medium` (bloom, pas d'ombres, DPR 1,5). `low` : pas de bloom, pierres sans chanfrein, DPR 1.
- Qualité adaptative : si la moyenne dépasse 24 ms par image, on descend d'un palier (deux fois au plus).
- Mesures (`npm run perf`, SwiftShader) : v1, temps JavaScript par image 2 à 4 ms en moyenne, 95e centile sous 6,5 ms ; 92 à 150 appels de dessin ; 282 k à 666 k triangles (ombres comprises en `high`). v2 : mise à jour de la scène sous 1 ms, envoi des commandes de rendu 5 à 8 ms sous SwiftShader ; 110 à 170 appels ; moins de 35 k triangles. L'écran de l'ordinateur (canvas 1280x800) est redessiné 25 fois par seconde au plus, seulement quand il change. Les intervalles entre images en conteneur ne valent rien pour un vrai GPU : 60 i/s sur ordinateur et un mobile milieu de gamme restent à vérifier sur appareil.
- `prefers-reduced-motion` : pas d'inertie, plans fixes avec coupe entre étapes, temps figé, pas de parallaxe ni d'animation d'ouverture.
- Sans WebGL (ou sans JavaScript) : page texte complète avec une illustration fixe.

## Règles de contenu (issues du cahier des charges V1)

Vérifiées par `site/tests/content.test.js` et, pour les textes de l'extension, par `extension/tests/unit/content-rules.test.ts`.

- Ne jamais écrire « anonyme », « conforme au RGPD », « rien ne peut fuiter », « sécurisé » ni « audité ».
- On peut écrire : remplace en local les données qu'elle reconnaît avant l'envoi ; la table de correspondance reste sur votre appareil ; le code est public.
- Toujours montrer les limites : elle peut rater une donnée, c'est de la pseudonymisation, les PDF et les images ne sont pas masqués, Chrome sur ordinateur seulement, quatre sites.
- Aucun chiffre sans source. Les textes sont à faire relire par un juriste avant publication.
- Les boutons d'installation du site restent désactivés tant que l'extension n'est pas publiée sur le Chrome Web Store.

## Contenus provisoires (à valider)

- Les trois offres (Extension, Équipe, Intégration) et leurs phrases : inventées pour la maquette.
- Types repérés et format des étiquettes : définis par `moteur/` (`[NOM_1]`, `[EMAIL_1]`, `[TEL_1]`, `[ADRESSE_1]`, `[IBAN_1]`, `[SECU_1]`) ; le site doit rester aligné.
- Les cinq jalons de la feuille de route.
- « Son code est public » (étape 4) : à garder seulement une fois le dépôt ouvert.
- v2 : Thomas, la cliente et sa fiche sont fictifs ; le bandeau Poterne et la fenêtre d'installation sont des maquettes ; le logo ChatGPT est à valider.

## Moteur et extension

- Moteur (`moteur/src`) : un détecteur par type (`detecteurs/`), résolution des chevauchements par priorité (e-mail, IBAN, sécurité sociale, téléphone, adresse, nom), `MappingTable` (même valeur, même étiquette ; formes canoniques), `mask` / `unmask` (remise en clair tolérante : `[nom 1]`, `[ NOM-1 ]`). Noms : civilité + nom, prénom connu (`detecteurs/prenoms.ts`) + nom, NOM en capitales + prénom, liste de l'utilisateur. Un prénom seul n'est pas masqué.
- Extension : le service worker est le seul à écrire la table (file d'attente, `chrome.storage.session`, effacée à la fermeture du navigateur) ; réglages dans `chrome.storage.local`. Le script de contenu retient l'envoi (Entrée ou bouton, en capture) si le message contient des données, demande le masquage au service worker, réécrit la zone de saisie (collage simulé, puis `insertText`), affiche un bandeau (Shadow DOM fermé, ouvert seulement dans le build de test `dist-e2e/`). Le bandeau dit chaque étape : remplacement (valeur → étiquette), vérification du message affiché après l'envoi (alerte rouge si des données sont parties en clair), bilan de la remise en clair, copie, étiquettes inconnues. Par défaut l'utilisateur relit puis renvoie ; option « envoyer directement ». Remise en clair à l'affichage : texte des nœuds modifié sans toucher à la structure, surlignage par l'API CSS Highlights (ambre dans les réponses, bleu pour les étiquettes des messages envoyés). Le bouton « Copier » du site recopie la réponse en clair. Mail rédigé (bloc d'écriture) : jamais réécrit ; ses boutons « Ouvrir » sont retenus, l'extension propose Gmail ou l'application mail en clair.
- Sites : `extension/src/shared/sites.json` (ChatGPT actif ; Claude, Gemini, Le Chat prévus). Un adaptateur par site dans `extension/src/content/sites/` : les sélecteurs de chatgpt.com sont à revérifier quand le site change.
- Autorisations : `storage`, `activeTab`. Aucun appel réseau.
- Tests : moteur (Vitest, 61 cas), extension (Vitest + happy-dom ; Playwright avec l'extension chargée dans Chromium, chatgpt.com servi par `extension/tests/e2e/fixtures/chatgpt.html`, qui reproduit la structure du site relevée en novembre 2026). Essai validé par Esteban sur le vrai chatgpt.com (connecté) le 30 novembre 2026 : remplacement avant l'envoi, vérification après l'envoi, remise en clair, « Copier », mail rédigé ouvert en clair dans Gmail et l'application mail. Après une mise à jour de l'extension, recharger les onglets ChatGPT (l'ancien script retient l'envoi et le demande). Les zones modifiables (bloc d'écriture des mails) ne sont jamais réécrites : le site peut les enregistrer.

```
npm test                     # racine : moteur, extension, contenu du site
npm run typecheck
npm run build                # extension/dist et site/dist
npm run extension:e2e        # build + Playwright
npm run pack -w extension    # extension/poterne-<version>.zip
```

## Décisions ouvertes

- Nom du moteur.
- Licence : Apache-2.0 ou AGPL-3.0.
- Qui sont les 20 testeurs.

## Suite

1. Claude, Gemini, Le Chat (un adaptateur chacun, même démarche que ChatGPT : diagnostic de structure sur le vrai site, page d'essai, tests).
2. Voir le site sur un vrai GPU et sur un téléphone milieu de gamme ; ajuster les paliers.
3. Remplacer les contenus provisoires, faire relire les textes (site et extension).
4. Captures de référence du site dans la CI, sur une image Docker fixe.
