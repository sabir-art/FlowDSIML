# Recette VIDEO-ZOOM-01 §3 : frise de l'étape vidéo

Spec : `docs/ux/specs/video-zoom-01/spec.md` §3 (planche `planche-video-zoom.png`, capture `apres-video-1280-tl.png`).
Captures de l'éditeur réel, faux Supabase, données fictives. Version sombre : suffixe `-sombre`.

| Capture | Ce qu'elle montre |
|---|---|
| `frise-1280.png` | Colonne d'étiquettes de 112 px (Pauses, Son, Sous-titres), règle des temps en haut, tête de lecture à 00:06 sur toutes les lignes ; onde jouée en couleur principale ; « Aucun sous-titre · Générer » |
| `frise-raccourcis-1280.png` | « Raccourcis » ouvert : la liste des raccourcis du montage |
| `frise-sous-titres-1920.png` | Sous-titres en pastilles sur leur durée (clic : les modifier) |
| `frise-sans-son-1280.png` | Vidéo sans piste son ni pause : « Aucun son enregistré », « Aucune pause · P pour en ajouter » sur le fond neutre des lignes vides (retouche UX) |
| `frise-muet-1280.png` | §2 : son coupé dans l'éditeur (bouton Son), onde à 40 % et « Muet » |

## Comportement

- Lignes : Pauses (32 px), Son (40 px), Sous-titres (28 px). Étiquettes en 12 px graisse 500, icônes Lucide de 14 px
  (`milestone`, `audio-lines`, `captions`).
- Son : barres de 2 px, écart de 1 px, `--fd-color-text-subtle`, partie jouée en `--fd-color-primary` ; un clic place
  la tête de lecture.
- Sous-titres vides : « Générer » ouvre le panneau Étape et lance la transcription automatique.
- Raccourcis derrière le bouton « Raccourcis » (au lieu de la ligne de texte sous la frise).
- Pas encore : ligne Webcam (§1, webcam enregistrée à part). La mention « Muet » est arrivée avec le bouton Son (§2).

## Vérifications

`e2e/frise-video.e2e.cjs` (CI, part 7), 34 contrôles (avec le bouton Son du §2) en clair et en sombre, dont : 112 px, 3 étiquettes et leurs
icônes, hauteurs 32/40/28, tête de lecture sur toutes les lignes, 142 barres sur 12 s (50 au moins), partie jouée
71/142 à 00:06, « Aucun sous-titre · Générer », Générer donne le focus à la transcription, clic sur un sous-titre,
« Aucun son enregistré ». Calcul pur : `video/waveform.test.ts` (5 tests). Tests relancés avec la nouvelle vidéo
d'essai : video-editor 28/28, video-player 22/22, export-mp4 19/19, exports 44/44.
