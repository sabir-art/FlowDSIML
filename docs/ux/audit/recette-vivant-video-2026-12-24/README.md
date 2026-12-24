# Recette UX — « Lire la vidéo » dans la page vivante (69e22a90)

- **Date :** 24/12/2026.
- **Branche :** `claude/dev-mvp`, tête `69e22a90`.
- **Spec :** `docs/ux/specs/vivant-video.md`, §1 à §7.
- **Banc :** faux Supabase, vidéo simulée et données fictives. Le vrai service YouTube a été essayé par le dev (§7).

## Verdict

**OK sur le fond, 0 P1, 0 P2.** La validation sera définitive quand la CI sera verte : au moment de cette recette, 6 contrôles étaient réussis, 1 ignoré, et 9 tournaient encore.

## Ce qui a été vérifié

Le test `vivant-video` donne 38 ok × 4 (1440 et 390 px, clair et sombre), 0 ko.

- **Encarts :**
  - le grand cadre montre l’icône, « Vidéo YouTube » et « Lire la vidéo » ;
  - le cadre moyen, le bouton rond seul ;
  - une vidéo non reconnue, l’encart gris « Vidéo non disponible dans la démo », sans bouton ;
  - le bouton « Autre bouton » de la page reste utilisable.
- **Couche de lecture :**
  - fenêtre modale nommée « Vidéo YouTube », avec le focus sur « Fermer » à l’ouverture ;
  - Échap, « Fermer » et le fond voilé la ferment, retirent le cadre de la vidéo et rendent le focus au bouton ;
  - barre sombre en thème sombre ;
  - « La vidéo n’a pas pu être chargée. » s’affiche avec « Fermer ».
- **Petit écran :**
  - à 390 px, le bouton du lecteur fait 44 px ;
  - « Lire la vidéo » pour une vidéo, « Vidéos · 3 » avec son menu « Vidéo 1 » à « Vidéo 3 » pour plusieurs ;
  - Échap ferme le menu, et le focus revient au bouton.
- **Vidéo écrite dans la page :** elle est lue par-dessus, et le focus est rendu.

Captures :
- `captures/encarts-couche-1440.png`
- `captures/petit-ecran-390.png`

## Point P3 à suivre (§8, encart dans la copie fixe)

**VV-01 — P3.** Dans un Sandbox, la copie fixe s’affiche un instant avant la page vivante. Avec le §8, l’encart gris « Vidéo non disponible dans la démo » y passerait juste avant « Lire la vidéo ». Il annoncerait une panne qui n’en est pas une.
- **Correction :** quand la copie fixe n’est qu’un passage avant la page vivante, le même composant affiche l’encart vidéo sombre, avec l’icône `circle-play` seule, sans texte ni bouton.
- L’encart gris « Vidéo non disponible » est réservé à la copie fixe qui reste à l’écran : démo guidée, ou page vivante qui n’a pas pu se charger.
