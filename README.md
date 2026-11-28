# Poterne · site prototype 3D

Site vitrine en Three.js de **Poterne**, extension Chrome open source qui remplace sur votre appareil les données sensibles qu'elle reconnaît avant l'envoi à ChatGPT, Claude, Gemini ou Le Chat, puis les remet en clair dans la réponse.

Au défilement, la caméra traverse une muraille par sa poterne. Les données partent du village en ambre (en clair), passent un voile et ressortent en glace (masquées) vers quatre balises. La réponse revient par le même chemin et redevient claire.

Deux versions :

- `/` : la muraille. Huit étapes : accueil, problème, fonctionnement, ce qu'elle repère, moteur et offres, traité chez vous, chemin, où on en est.
- `/v2/` : l'histoire de Thomas. Il colle la fiche d'une cliente dans un assistant IA et demande un mail, d'abord sans Poterne (la fiche part en clair jusqu'aux serveurs), puis avec (seules des étiquettes partent, le mail revient avec les vrais noms).

```
npm install
npm run dev          # puis http://localhost:5173/ et http://localhost:5173/v2/
```

Tests : `npm test` (règles de contenu) et `npm run test:visual` (captures de référence, repli sans WebGL, mouvement réduit).

Détails d'architecture, règles de contenu et points ouverts : [CLAUDE.md](CLAUDE.md).
