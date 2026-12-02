# Recette INSPECTOR-01 v1.1 : captures de l'application

Chaque image met côte à côte la vignette de la planche v1.1 (`docs/ux/propositions/inspector-01/`) et le panneau
de l'application, ouvert à 1 440 px en thème clair, sur le faux Supabase et des données fictives.

| Panneau | Captures | Écarts connus |
| --- | --- | --- |
| 1. Voix off | `01-voix-off-voix-en-place.png`, `01-voix-off-nouvelle-voix.png` | voir `docs/tech/decisions-autonomes.md`, entrée « Voix off fidèle à la planche » |
| 2. Étape | `02-etape.png` | voir l'entrée « Étape fidèle à la planche » |
| 3. Hotspot sélectionné | `03-hotspot.png` | voir l'entrée « Hotspot fidèle à la planche » |
| 4. Points d'intérêt | `04-points-d-interet.png` | entrée « Points d'intérêt, Bouton d'action, Suite du parcours » |
| 5. Bouton d'action | `05-bouton-d-action.png` | idem |
| 6. Suite du parcours | `06-suite-du-parcours.png` | idem |
| 7. Flou (fenêtre) | `07-flou.png` | entrée « Planche Écran » |
| 8. Zoom | `08-zoom.png` | idem |
| 9. Projecteur | `09-projecteur.png` | idem |
| 10. Recadrage | `10-recadrage.png` | idem |
| 11. Image | `11-image.png` | idem |
| 12. Design | `12-design.png` | entrée « Planche Apparence et démo » |
| 13. Assistant | `13-assistant.png` | idem |
| 14. Réglages de la démo | `14-reglages.png` | idem |
| 5 bis. Bouton d'action d'un hotspot | `05-bouton-d-action-hotspot.png` | entrée « 4 derniers points » |

## L62 : ajouts arbitrés le 02/12 (source `a5ff3e93`)

| Point | Capture | Ce qu'on y voit |
| --- | --- | --- |
| Aperçu et Position | `15-l62-voix-off-apercu-position.png` | à gauche le panneau `#voix-off-nouvelle-voix` de la source, à droite l'app (voix générée en place, nouvelle voix, lecteur Orbe) |
| Orbe dans l'éditeur | `16-l62-orbe-dans-l-editeur.png` | à gauche la planche L62, à droite l'orbe dans l'aperçu (contour pointillé, mention), position Automatique |
| Texte lu, variables | `18-l62-texte-lu-variables.png` | « Texte lu » d'une voix générée, vu depuis l'onglet Micro : la variable en pastille, comme dans l'onglet IA |
| Orbe côté visiteur | `17-l62-orbe-visiteur-coin.png` | lecteur public, position « En bas à droite », à 16 px des bords de la zone du lecteur, hors de la carte |

Écarts connus : voir l'entrée « L62 : Aperçu et Position du lecteur » de `docs/tech/decisions-autonomes.md`.
| Bouton muet du visiteur | `19-l62-bouton-muet.png` | lecteur Orbe, bouton « Couper le son » enfoncé, après le filet, en premier du groupe des outils (muet, globe, plein écran) |

Les captures 02 et 03 ont été refaites le 02/12 : la variable de l'aperçu de bulle prend la pastille du catalogue L46.
