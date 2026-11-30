# Poterne

**Poterne** est une extension Chrome open source qui remplace sur votre appareil les données sensibles qu'elle reconnaît avant l'envoi à ChatGPT, Claude, Gemini, etc., puis les remet en clair dans la réponse.

Le dépôt réunit trois parties :

| Dossier | Contenu |
| --- | --- |
| [`moteur/`](moteur/README.md) | Le moteur : repérage, remplacement par des étiquettes, remise en clair. TypeScript, sans réseau ni navigateur. |
| [`extension/`](extension/README.md) | L'extension Chrome (Manifest V3), qui utilise le moteur. ChatGPT d'abord. |
| `site/` | Le site vitrine en Three.js, en deux versions : `/` la muraille, `/v2/` l'histoire de Thomas. |

Le nom de travail tient dans [`marque.json`](marque.json), partagé par le site et l'extension.

```
npm install                  # une fois, à la racine
npm test                     # moteur, extension, règles de contenu du site
npm run typecheck
npm run build                # extension/dist et site/dist
npm run site                 # site en local : http://localhost:5173/ et /v2/
npm run extension:watch      # extension reconstruite à chaque modification
npm run extension:e2e        # extension chargée dans Chromium sur une page d'essai
```

Essayer l'extension : `npm run build`, puis `chrome://extensions`, mode développeur, **Charger l'extension non empaquetée**, dossier `extension/dist`.

Détails d'architecture, règles de contenu et points ouverts : [CLAUDE.md](CLAUDE.md).
