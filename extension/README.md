# Extension Chrome Poterne

Avant l'envoi d'un message à ChatGPT, l'extension remplace sur l'ordinateur les données qu'elle reconnaît par des étiquettes (`[NOM_1]`, `[IBAN_1]`…). La réponse revient avec ces étiquettes : l'extension remet les vraies valeurs à l'affichage. La table qui relie étiquettes et valeurs reste sur l'ordinateur.

Prototype : pas encore publiée sur le Chrome Web Store. ChatGPT d'abord ; Claude, Gemini et Le Chat sont prévus.

| Avant l'envoi | Réponse remise en clair | Fenêtre de l'extension |
| --- | --- | --- |
| ![Bandeau après remplacement](docs/1-avant-envoi.png) | ![Réponse en clair](docs/2-reponse-en-clair.png) | ![Fenêtre](docs/3-fenetre.png) |

Captures faites sur une page d'essai qui reproduit la structure de chatgpt.com (`tests/e2e/fixtures/chatgpt.html`).

## Essayer

```
npm install          # à la racine du dépôt
npm run build -w extension
```

Puis dans Chrome : `chrome://extensions`, activer le **mode développeur**, **Charger l'extension non empaquetée**, choisir `extension/dist`. Après chaque mise à jour ou rechargement de l'extension, **recharger les onglets ChatGPT ouverts** : l'ancien script reste dans la page, coupé de l'extension, et retient l'envoi en demandant de recharger. Pendant le développement, `npm run watch -w extension` reconstruit à chaque modification (recharger l'extension dans `chrome://extensions`).

## Ce qui se passe

1. Vous écrivez dans ChatGPT et appuyez sur Entrée (ou sur le bouton d'envoi).
2. Si le message contient des données repérées, l'envoi est retenu. Elles sont remplacées dans la zone de saisie et un bandeau bleu les liste, valeur par valeur (« Marie Lefèvre → [NOM_1] »).
3. Vous relisez, puis appuyez de nouveau sur Entrée : le message part avec les étiquettes. Dans les réglages, on peut choisir l'envoi direct.
4. Une fois le message affiché dans la conversation, l'extension le relit : bandeau vert « message vérifié » s'il ne contient que des étiquettes, bandeau rouge avec la liste des données s'il est parti en clair (envoi non retenu : site changé, raccourci non reconnu).
5. Dans la réponse, les étiquettes connues sont remplacées par les vraies valeurs, surlignées en ambre, et un bandeau dit combien. Dans votre message envoyé, les étiquettes restent (c'est ce qui est parti), surlignées en bleu. Un bandeau orange signale les étiquettes que la table ne connaît pas.
6. Le bouton « Copier » de ChatGPT copie la réponse remise en clair ; un bandeau le confirme.
7. Mail rédigé dans le bloc d'écriture : il garde les étiquettes (voir Limites). Ses boutons « Ouvrir dans la messagerie » sont retenus : l'extension propose de l'ouvrir en clair dans Gmail ou l'application mail, ou de le copier en clair. Si l'assistant a écrit « À : … » en tête du mail, ce destinataire est repris.

## Données et autorisations

- **Aucun appel réseau.** Le repérage et le remplacement se font dans l'extension (moteur dans `../moteur`).
- **Table de correspondance** : dans `chrome.storage.session`, en mémoire, effacée à la fermeture du navigateur. Seul le service worker l'écrit ; la fenêtre de l'extension l'affiche et permet de la vider.
- **Réglages et noms personnels** : dans `chrome.storage.local`, sur cet ordinateur.
- **Autorisations** : `storage` (réglages et table), `activeTab` (savoir, quand on ouvre la fenêtre, si l'onglet est un site pris en charge). Le script ne s'exécute que sur `chatgpt.com` et `chat.openai.com`.

## Limites

- Elle peut rater une donnée : relisez avant d'envoyer.
- C'est de la pseudonymisation. Le reste du texte part tel quel.
- Les PDF et les images ne sont pas masqués.
- Chrome sur ordinateur seulement.
- Mails rédigés par ChatGPT dans son bloc d'écriture (éditeur modifiable) : ils gardent les étiquettes à l'écran, car le site peut enregistrer ce que contient l'éditeur. Le bouton « Copier » du bloc donne le mail en clair ; ses boutons d'ouverture passent par l'extension, qui propose la version en clair.
- Les sélecteurs de chatgpt.com changent avec le site : `src/content/sites/chatgpt.ts` est à revérifier à chaque mise à jour.

## Organisation

```
src/
  background/index.ts     service worker : file de masquage, table, badge
  content/core.ts         logique commune : interception de l'envoi, bandeau, remise en clair
  content/composer.ts     lire et réécrire la zone de saisie (textarea ou éditeur riche)
  content/restore.ts      remise en clair à l'affichage (texte des nœuds + CSS Highlights)
  content/banner.ts       bandeau (Shadow DOM)
  content/sites/          un adaptateur par site (sélecteurs)
  popup/, options/, ui/   fenêtre de l'extension et réglages
  shared/                 nom, sites, réglages, table, messages
scripts/                  build (esbuild + manifest), icônes, archive zip, captures
tests/unit/               remise en clair, zone de saisie, règles de contenu (Vitest)
tests/e2e/                extension chargée dans Chromium sur la page d'essai (Playwright)
```

Ajouter un site : un adaptateur dans `src/content/sites/`, un point d'entrée `src/content/<site>.entry.ts`, l'entrée correspondante dans `build.mjs`, puis passer le site à `"actif"` dans `src/shared/sites.json` (le manifest suit).

## Commandes

```
npm run build -w extension       # dist/
npm run watch -w extension       # reconstruit à chaque modification
npm test -w extension            # tests unitaires
npm run e2e -w extension         # build de test (dist-e2e/) + tests de bout en bout
npm run typecheck -w extension
npm run pack -w extension        # poterne-<version>.zip pour le Chrome Web Store
npm run icons -w extension       # régénère les PNG depuis icons/icon.svg
node scripts/captures.mjs docs   # captures de la documentation (après un build)
```
