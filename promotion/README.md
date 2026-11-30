# Promotion

Publication LinkedIn du mardi 1er décembre 2026, 8 h (heure de Paris).

- `poterne-linkedin.mp4` : vidéo 1080x1350, 30 i/s, 58 s, sans son (animation graphique).
- `vignette.jpg` : image de couverture (étiquettes à l’écran).
- `script-video.md` : script plan par plan.
- `texte-linkedin.md` : texte de la publication et deux variantes.
- `verifications.md` : à cocher avant de publier.
- `pub/` : la vidéo actuelle. `scene.html` dessine toutes les scènes (fonction `render(t)`), `rendre.mjs` les rend image par image.
- `video/` : première version, enregistrée dans la scène 3D du site v2 (abandonnée : rendu logiciel trop grossier).

## Refaire la vidéo

```
npm install                                                          # à la racine
node promotion/pub/rendre.mjs /tmp/images promotion/poterne-linkedin.mp4   # quelques minutes
node promotion/pub/rendre.mjs /tmp/essai --at=3,12,25                      # quelques images pour vérifier
```

Ouvrir `pub/scene.html?t=25` dans Chrome montre l'image à 25 s. Textes et minutage : dans `scene.html` (objet `T`).
