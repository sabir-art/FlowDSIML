# Recette VIDEO-ZOOM-01 §1c : bulle webcam dans le lecteur et sur le canevas

Spec : `docs/ux/specs/video-zoom-01/spec.md` §1 (option b du chef : construite d'après la spec seule, tout y est
chiffré). Vidéo d'essai de 1 440 × 900 et webcam d'essai de 320 × 320 (motif de test généré), faux Supabase, données
fictives. Chaque capture existe en clair et en sombre (`-sombre`).

| Capture | Ce qu'elle montre |
|---|---|
| `lecteur-tl-m`, `lecteur-tr-m`, `lecteur-bl-m`, `lecteur-br-m` | Lecteur à 1 280 px : les 4 coins, taille Moyenne (22 % du petit côté) |
| `lecteur-br-s`, `lecteur-br-l` | Lecteur : tailles Petite (16 %) et Grande (30 %), en bas à droite |
| `lecteur-plancher-390` | Lecteur à 390 px, taille Petite : plancher de 56 px |
| `canevas-tl-m` … `canevas-br-m`, `canevas-br-s`, `canevas-br-l` | Canevas de l'éditeur à 1 920 px : mêmes coins et tailles |

## Comportement

- Bulle composée par-dessus la vidéo, jamais incrustée : cercle, contour de 3 px blanc à 90 %, ombre
  `0 4px 16px rgb(0 0 0 / 0.25)`.
- Diamètre : 16, 22 ou 30 % du petit côté de la vidéo affichée, 56 px au moins. Marge au bord : 3 % du petit côté,
  16 px au moins. Calcul unique dans `packages/player-core/src/webcam.ts`, partagé par le lecteur et l'éditeur.
- Calée sur la vidéo : lecture, pause, déplacement et vitesse ; recalage au-delà de 0,15 s d'écart.
- Masquée quand `show` est faux ; absente sans fichier webcam (anciennes vidéos, webcam incrustée).
- Aperçu de l'éditeur : même bulle (manifeste brouillon).
- En attente de maquette : section Webcam du panneau, ligne Webcam de la frise, menu Position / Taille de la barre
  de capture.

## Vérifications

- `e2e/video-webcam.e2e.cjs` (CI, part 8), 47 contrôles, clair et sombre : diamètre ± 1 px et marge ± 1 px pour les
  4 coins et les 3 tailles, dans le lecteur et sur le canevas ; plancher de 56 px à 390 px ; cercle, contour et ombre ;
  la webcam joue avec la vidéo (écart < 0,3 s), suit la pause et le déplacement ; aucune bulle masquée ou sans
  fichier. Contre-épreuve : Moyenne faussée à 20 %, 8 contrôles en échec.
- Tests unitaires : `webcam.test.ts` (calcul, exemple de la spec : 1 920 × 1 080, Moyenne, 238 px, marge 32 px ;
  158 px affichée à 1 280 px), `videoModel.test.ts` (réglages gardés à l'enregistrement de l'étape),
  `logic.test.ts` (adresse du fichier webcam résolue).
