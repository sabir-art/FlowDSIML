# Recette VIDEO-ZOOM-01 §2 : son

Spec : `docs/ux/specs/video-zoom-01/spec.md` §2 (planche `planche-video-zoom.png`, capture `apres-barre.png`).
Captures réelles, données fictives (faux Supabase, banc de l'extension sur un faux flux d'onglet).

| Capture | Ce qu'elle montre |
|---|---|
| `extension-reglages-son-onglet.png` | Réglages de capture : « Son de l'onglet », activé par défaut, juste après Micro |
| `extension-barre-son-onglet.png` | Barre vidéo pendant l'enregistrement : bouton « Son de l'onglet » (volume-2), enfoncé |
| `lecteur-activer-le-son.png` | Lecteur, vidéo avec le son de l'onglet et sans voix : « Activer le son » est proposé |
| `../video-zoom-01-frise/frise-1280.png` | Éditeur : bouton Son après Lire, enfoncé (son activé par défaut) |
| `../video-zoom-01-frise/frise-muet-1280.png` | Éditeur, son coupé : onde à 40 % et « Muet » |

## Comportement

- Capture : le son de l'onglet (même flux tabCapture, aucune autorisation de plus) et le micro sont mixés en une seule
  piste Son, à 64 kb/s. L'onglet reste audible pendant la capture. Le bouton de la barre retire le son de l'onglet de
  la vidéo (pas des oreilles). Un onglet qui n'a jamais sonné n'apporte pas de son : la vidéo est marquée sans son.
- Contrat : `step.video.hasSound` (manifeste, base, publication), avec repli sur `hasVoice` pour les vidéos d'avant.
- Éditeur : bouton Son juste après Lire (`aria-pressed`, infobulle « Couper le son » / « Activer le son »), son activé
  par défaut, choix gardé par personne.
- Lecteur : « Activer le son » dès que la vidéo a une piste son, plus seulement quand une voix existe.

## Vérifications

- Base : pgTAP `video_son` 8/8 ; `run.sh` (migrations rejouées deux fois) tout vert ; types et RPC conformes.
- Extension : banc `son-onglet` 10/10 (enregistrement réel sur un faux flux qui sonne : piste son audible, crête
  0,31 ; bouton de la barre coupé puis rétabli ; sans son de l'onglet : aucune piste, vidéo sans son) ; `video` 37,
  `popup` 129, `video-revue` 39, `video-masque` 9, `burn-audio` 4, `etat-video` 8, `micro-autorisation` 30 ; build
  du store : `permissions` 14/14, manifeste figé 9/9.
- Éditeur : `frise-video` 34/34 (clair et sombre). Lecteur : `video-player` 25/25.
- Unitaires : `audioMix.test.ts` (3), `videoModel.test.ts`, manifeste (2 de plus).
