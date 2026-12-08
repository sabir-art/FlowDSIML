# Recette : « Raccourcis » de la frise vidéo en popover (VIDEO-ZOOM-01 §3)

Dette du 02/12 : la liste des raccourcis s'ouvrait sur place, sous la barre du montage, et poussait la frise vers le
bas. Elle s'ouvre maintenant dans un popover (portail), avec l'aspect du menu « Plus d'actions » du PageHeader :
`fd-pop`, rayon `md`, surface relevée, texte de 13 px atténué. Aucun texte nouveau.

Captures à 1 280 px, données fictives : `frise-raccourcis-1280.png` (clair), `frise-raccourcis-1280-sombre.png`.

## Comportement

- Le popover s'ouvre sous le bouton « Raccourcis », calé à sa droite (`bottom-end`), au-dessus s'il n'y a pas la
  place.
- La frise ne bouge pas : le haut des pistes est au même pixel avant et après l'ouverture.
- `aria-expanded` sur le bouton, `aria-controls` vers le popover (`role="dialog"`, nommé « Raccourcis »).
- Échap ferme et rend le focus au bouton ; un clic en dehors ferme.
- Les raccourcis restent annoncés avec les pistes (`aria-describedby`), popover ouvert ou non.

`usePopover` est maintenant exporté par `packages/ui` (une ligne dans `index.ts`), comme la dette le prévoyait.

## Vérifications

`e2e/frise-video.e2e.cjs` : 37/37 en clair et en sombre. `video-editor` vert.
