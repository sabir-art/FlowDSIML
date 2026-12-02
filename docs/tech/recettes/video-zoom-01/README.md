# Recette VIDEO-ZOOM-01 : zoom du canevas (§5)

Spec : `docs/ux/specs/video-zoom-01/spec.md` §5. Captures de l'éditeur réel, faux Supabase, données fictives.

| Capture | Ce qu'elle montre |
|---|---|
| `zoom-ajuster-1920.png` | 1 920 px : « Ajuster · 110 % », cadre de 1 208 px (avant : 980 px au plus) ; la capture remplit tout le cadre, sans bande vide |
| `zoom-200-1280.png` | 1 280 px à 200 % : tout le contenu est 2 fois plus grand qu'à 100 % (image, cible du hotspot) ; la zone défile, le bord gauche reste atteignable |

## Comportement

- `[−] [Ajuster · 74 % ▾] [+]` à droite du fil d'Ariane du canevas ; le bouton dit toujours le pourcentage réel ;
  nom « Zoom : Ajuster, 74 % » ; chaque changement est annoncé (« Zoom 150 % »).
- Ajuster : la capture entière dans la zone, sans plafond fixe (largeur `min(100 %, plafond de hauteur)` : elle suit la
  zone sans attendre quand un panneau s'ouvre). 100 % : largeur de la capture divisée par sa densité d'écran.
- Niveaux : Ajuster, 50, 75, 100, 125, 150, 200 %. Ctrl (ou Cmd) + `+` / `−` / `0` / `1`. Ctrl + molette ou
  pincement : ± 10 %, de 25 à 400 %, centré sur le pointeur. Espace + glisser et bouton du milieu pour se déplacer.
- Tout le contenu de la capture suit le zoom : image, Avant / Après, cible du hotspot, page HTML (sa taille réelle est
  la fenêtre capturée). La bulle d'étape garde sa taille, comme dans le lecteur.
- Le niveau choisi reste en changeant d'étape. Changement animé (jeton rapide), immédiat en mouvement réduit.

## Vérifications

`e2e/zoom-canevas.e2e.cjs` (CI, part 6), 25 contrôles, dont, depuis la retouche UX (be99d7fb) : rapport 200 % / 100 %
de l'image, de la cible du hotspot et du titre d'une page HTML (2,000 pour 2 ± 0,02), aucune bande vide en Ajuster
(image et page HTML 1 208 / 1 208 px), bulle inchangée (300 px). Tests de l'éditeur relancés : commentaires-dock 40/40,
l48e-editeur 46/46, inspecteur 277/277, ab-editor 20/20, video-editor 28/28, capture-cadre 20/20, mouvement 136/136
(5 passes). Calcul pur : `zoom/zoomMath.test.ts`.

## Reste

- La liste des raccourcis cite ceux du zoom depuis eaec3dba (capture dans `../gel-a1-d3/`).
- §1 à §4 (webcam, son, frise, image) : lots suivants.
