# Promotion

Publication LinkedIn du mardi 1er décembre 2026, 8 h (heure de Paris).

- `poterne-linkedin.mp4` : vidéo 1080x1350, 30 i/s, 60 s, sans son.
- `vignette.jpg` : image de couverture (plan 6).
- `script-video.md` : script plan par plan.
- `texte-linkedin.md` : texte de la publication et deux variantes.
- `verifications.md` : à cocher avant de publier.
- `video/` : fabrication de la vidéo à partir du site v2, sans le modifier.

## Refaire la vidéo

```
npm install                                            # à la racine
node promotion/video/enregistrer.mjs /tmp/images       # ~1800 images (SwiftShader, compter un quart d'heure)
promotion/video/assembler.sh /tmp/images promotion/poterne-linkedin.mp4
```

Textes et durées : `video/plans.mjs`. Style des textes : `video/overlay.css`.
`--brand` enregistre la version avec le logo ChatGPT à l'écran (à valider avant tout usage public).
`--every=60` donne une image par seconde pour vérifier vite.
