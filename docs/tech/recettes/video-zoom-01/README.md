# Recette VIDEO-ZOOM-01 : zoom du canevas (§5)

Spec : `docs/ux/specs/video-zoom-01/spec.md` §5. Captures de l'éditeur réel, faux Supabase, données fictives.

| Capture | Ce qu'elle montre |
|---|---|
| `zoom-ajuster-1920.png` | 1 920 px : « Ajuster · 110 % », cadre de 1 208 px (avant : 980 px au plus) |
| `zoom-200-1280.png` | 1 280 px à 200 % : la capture dépasse, la zone défile, le bord gauche reste atteignable |

## Comportement

- `[−] [Ajuster · 74 % ▾] [+]` à droite du fil d'Ariane du canevas ; le bouton dit toujours le pourcentage réel ;
  nom « Zoom : Ajuster, 74 % » ; chaque changement est annoncé (« Zoom 150 % »).
- Ajuster : la capture entière dans la zone, sans plafond fixe (largeur `min(100 %, plafond de hauteur)` : elle suit la
  zone sans attendre quand un panneau s'ouvre). 100 % : largeur de la capture divisée par sa densité d'écran.
- Niveaux : Ajuster, 50, 75, 100, 125, 150, 200 %. Ctrl (ou Cmd) + `+` / `−` / `0` / `1`. Ctrl + molette ou
  pincement : ± 10 %, de 25 à 400 %, centré sur le pointeur. Espace + glisser et bouton du milieu pour se déplacer.
- Le niveau choisi reste en changeant d'étape. Changement animé (jeton rapide), immédiat en mouvement réduit.

## Vérifications

`e2e/zoom-canevas.e2e.cjs` (CI, part 6), 18 contrôles. Tests de l'éditeur relancés : commentaires-dock 40/40,
l48e-editeur 46/46, inspecteur 277/277, ab-editor 20/20, video-editor 28/28, capture-cadre 20/20, mouvement 136/136
(5 passes). Calcul pur : `zoom/zoomMath.test.ts`.

## Reste

- La liste des raccourcis (`ShortcutsDialog.tsx`, sous le gel A1) ne cite pas encore les raccourcis du zoom.
- §1 à §4 (webcam, son, frise, image) : lots suivants.
