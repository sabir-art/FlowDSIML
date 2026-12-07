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
| `barre-webcam-light`, `barre-webcam-dark` | §1b, barre de capture : vignette de 32 px (image de la fausse caméra de Chromium) et chevron, après « Son de l’onglet » |
| `barre-webcam-menu-light`, `barre-webcam-menu-dark` | §1b : menu Webcam ouvert, au-dessus de la barre, centré sur le bouton |
| `barre-webcam-indisponible` | §1b : pas de caméra, vignette grise, le menu dit pourquoi |
| `panneau-webcam`, `panneau-webcam-masquee` | Éditeur, section Webcam du panneau (maquette D et E) : Afficher, Position, Taille ; masquée : lignes inactives et note |
| `frise-webcam`, `frise-webcam-masquee` | Frise, ligne Webcam de 20 px (maquette F et G) ; masquée : barre hachurée, « Masquée » sous l'étiquette |
| `exports/mp4-tl-m` … `exports/mp4-br-m` | §1d : image extraite du MP4 en « Taille d’origine · 720p » (640 × 400, rapport de la vidéo, sans bande), bulle incrustée aux 4 coins, taille Moyenne |
| `exports/gif-tl-m` … `exports/gif-br-m` | §1d : image extraite du GIF (640 px), étape vidéo : première image avec la bulle |
| `exports/mp4-masquee` | §1d : webcam masquée, aucune bulle dans le MP4 |

## Comportement

- Bulle composée par-dessus la vidéo, jamais incrustée : cercle, contour de 3 px blanc à 90 %, ombre
  `0 4px 16px rgb(0 0 0 / 0.25)`.
- Diamètre : 16, 22 ou 30 % du petit côté de la vidéo affichée, 56 px au moins. Marge au bord : 3 % du petit côté,
  16 px au moins. Calcul unique dans `packages/player-core/src/webcam.ts`, partagé par le lecteur et l'éditeur.
- Calée sur la vidéo : lecture, pause, déplacement et vitesse ; recalage au-delà de 0,15 s d'écart.
- Masquée quand `show` est faux ; absente sans fichier webcam (anciennes vidéos, webcam incrustée).
- Aperçu de l'éditeur : même bulle (manifeste brouillon).

## Vérifications

- `e2e/export-webcam.e2e.cjs` (CI, part 4 ; ffmpeg), 36 contrôles : MP4 en taille d'origine au rapport de la source
  (± 0,01) et sans colonne ni ligne de bord unie ; pour chaque coin, une image extraite du MP4 et
  une du GIF ; disque de la webcam d'essai (violet uni) au coin choisi, diamètre de 22 % du petit côté (± 4 px),
  marge de 3 %, contour blanc, rien aux trois autres coins ; webcam masquée : aucune bulle. Contre-épreuve : bulle
  non dessinée, 8 contrôles en échec.

- Banc `e2e/banc/webcam-barre.cjs` (CI, étape du banc), 25 contrôles en clair et en sombre : place et taille du
  bouton, vignette réelle, menu de 264 px centré au-dessus de la barre, groupes radio au clavier (flèches, Tab), effet
  immédiat et gardé, nom du bouton à jour, Échap et clic à l'extérieur, webcam absente. `video.e2e` : webcam envoyée
  à part, coin et taille choisis dans la barre dans l'étape.

- `e2e/video-webcam.e2e.cjs` (CI, part 8), 60 contrôles, clair et sombre : diamètre ± 1 px et marge ± 1 px pour les
  4 coins et les 3 tailles, dans le lecteur et sur le canevas ; plancher de 56 px à 390 px ; cercle, contour et ombre ;
  la webcam joue avec la vidéo (écart < 0,3 s), suit la pause et le déplacement ; aucune bulle masquée ou sans
  fichier ; panneau : section après Sous-titres et avant Lecture, valeurs de départ, coin et taille appliqués tout
  de suite au canevas et enregistrés dans l'étape, flèches du clavier, masquage (lignes inactives à 45 %, note,
  plus de bulle) ; frise : ligne de 20 px, texte à jour, barre hachurée, clic qui donne le focus à « Afficher » ; ni
  section ni ligne sans webcam. Contre-épreuve : Moyenne faussée à 20 %, 8 contrôles en échec.
- Tests unitaires : `webcam.test.ts` (calcul, exemple de la spec : 1 920 × 1 080, Moyenne, 238 px, marge 32 px ;
  158 px affichée à 1 280 px), `videoModel.test.ts` (réglages gardés à l'enregistrement de l'étape),
  `logic.test.ts` (adresse du fichier webcam résolue).
