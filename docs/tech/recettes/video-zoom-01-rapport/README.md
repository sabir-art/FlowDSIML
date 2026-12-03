# Recette VIDEO-ZOOM-01 §4 : rapport réel de la vidéo

Spec : `docs/ux/specs/video-zoom-01/spec.md` §4 (capture `apres-lecteur.png`). Vidéo d'essai de 1 440 × 900, fond clair
jusqu'aux bords. Faux Supabase, données fictives.

| Capture | Ce qu'elle montre |
|---|---|
| `editeur-rapport-1280.png`, `editeur-rapport-1920.png` | Éditeur : le cadre prend le rapport 16:10 de la vidéo, plus de 16:9 imposé, sans bande |
| `lecteur-rapport-1280x900.png` | Lecteur : cadre au rapport de la vidéo, pleine largeur |
| `lecteur-rapport-1440x640.png` | Lecteur, écran bas : cadre rétréci à 72 % de la hauteur, centré, sans bande ; la barre prend la largeur de la vidéo, « Pas de son » à son bord gauche |
| `lecteur-rapport-1440x380.png` | Écran bas : la vidéo se réduit (213 × 133) pour que titre, vidéo, barre, « Pas de son », navigation et pied tiennent sans se toucher ; la barre garde 480 px, centrée |
| `lecteur-rapport-1440x320.png`, `…-1440x320-bas.png` | Sous le plancher : la vidéo garde 120 px de haut (192 × 120) et la page défile ; en haut puis défilée jusqu'en bas (navigation et pied) |

Chaque capture existe en clair et en sombre (`-sombre`).

## Comportement

- Capture : la vidéo a la taille de la page en pixels de l'écran (largeur × densité), réduite au rapport près au-delà
  de 1 080 px de haut, dimensions paires. Plus de bande ajoutée par Chromium.
- Éditeur et lecteur : rapport lu dans la vidéo ; 16:9 seulement le temps de lire ses dimensions.
- Lecteur, hauteur de la vidéo : 72 % de l'écran au plus, et jamais plus que la scène moins la barre (52 px), son
  écart et « Pas de son » ; plancher de 120 px (arbitrage UX), sous lequel la page défile.
- **Débit (1,5 Mb/s en 1 080 p, 1 Mb/s en 720 p) : pas encore appliqué.** Avec la limite d'envoi actuelle (50 Mo par
  fichier), une vidéo de plus de 4 min 20 en 1 080 p ne pourrait plus être envoyée. Décision demandée au chef.

## Vérifications

- `e2e/video-rapport.e2e.cjs` (CI, part 8), 41 contrôles : à 1 280 × 900, 1 440 × 640, 1 440 × 380 et 1 440 × 320,
  titre, vidéo, barre, « Pas de son », navigation et pied sans chevauchement (de haut en bas, écarts mesurés),
  vidéo de 120 px au moins, page qui défile sous le plancher ; rapport ± 0,01, barre à la largeur de la vidéo (480 px au
  moins), « Pas de son » au bord gauche, règle des temps d'une vidéo de 3 s (une graduation par seconde, libellés
  uniques), aucune bande (écart entre la boîte de la
  vidéo et l'image dessinée), aucun pixel noir sur les bords du cadre (capture décodée dans la page). Avant le
  correctif : 44 px de bande à 1 280 px, 105 px à 1 920 px dans l'éditeur.
- Extension : `captureSize.test.ts` (4) ; banc `etat-video` : vidéo de 1 280 × 800 pour une fenêtre de 1 280 × 800.
