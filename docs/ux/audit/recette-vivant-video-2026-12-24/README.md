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

## Tête 7adbb3cd : §8 et VV-01

- `vivant-video` donne 46 ok × 4 (1440 et 390 px, clair et sombre), 0 ko.
- **§8, copie fixe d’une démo guidée :**
  - l’encart gris « Vidéo non disponible dans la démo » s’affiche, avec l’icône seule à 200 × 120 et rien à 1 × 1 ;
  - les lecteurs d’écran lisent son titre, et il n’a rien de focalisable ;
  - il laisse passer le clic, et aucune requête ne part vers le service.
- **VV-01 :** dans un Sandbox, pendant l’attente, l’encart est sombre avec l’icône seule. Il ne devient gris que si la copie fixe reste. Corrigé.
- **Fondu de la couche :** 120 ms au lieu de 150, avec le jeton le plus proche, à cause de la garde MOTION-01. C’est accepté.
- **CI :** celle de 69e22a90 était rouge sur la partie 4, contrôle MOTION-01 (une durée écrite en dur). La correction est dans 7adbb3cd. La CI de 7adbb3cd tournait encore pendant cette recette.
- **Capture :** `captures/copie-fixe-et-attente.png`.
- **Verdict :** OK pour « Lire la vidéo », le §8 et VV-01, à valider définitivement quand la CI de 7adbb3cd sera verte.

**Validation finale :** la CI de 7adbb3cd est entièrement verte, vérifiée par l’UX (15 contrôles réussis, 1 ignoré). « Lire la vidéo », le §8 et VV-01 sont validés sans réserve.

## Vidéo de fond (§9) — tête e70a7b5a

- **Test du dev :** `vivant-video`, cas « vidéo de fond », donne 54 ok × 4 (1440 et 390 px, clair et sombre).
  - Les quatre décors (réglages, CSS, parent, script) ont un fond uni, caché et sans clic.
  - La vidéo normale de la même page garde « Lire la vidéo », et les décors ne comptent pas dans le bouton du lecteur.
  - Capture : `captures/video-fond-e2e.png`.
- **Vrai site :** j’ai lancé le banc des cadres admis sur la page « Cover » d’UIkit, avec le code de e70a7b5a. Pas de capture de site tiers dans le dépôt.
  - **KO : la vidéo de fond garde l’encart « Lire la vidéo »,** en 1 920 × 1 080 (rapport : `boutons: 1`). C’est le cas même qui a motivé la règle.

### VV-02 — P2 — La règle ne reconnaît pas la vraie vidéo de fond d’UIkit

**Causes, lues dans le rapport du banc :**
1. L’adresse écrite par la page est `…/embed/…?playsinline=1&rel=0&controls=0&loop=1`. Il n’y a pas d’`autoplay=1`, car UIkit lance la lecture par l’API du lecteur, donc le critère 1 ne s’applique pas.
2. L’adresse admise est nettoyée en `…/embed/c2pz2mlSfXA`. Les réglages sont perdus avant la relecture, donc même un critère juste ne pourrait pas être lu.
3. Le cadre n’a pas `pointer-events: none` : UIkit le dimensionne pour couvrir son conteneur, qui le coupe.

**Correction attendue :**
- **Décider à la capture, pas à la relecture :** l’extension pose le repère « décoratif » sur le cadre avant de nettoyer l’adresse. Sinon, le nettoyage garde les réglages `controls`, `loop`, `mute`, `autoplay` et `background`.
- **Critère 1 élargi :** `controls=0` avec au moins un de `loop=1`, `mute=1` ou `autoplay=1`.
- **Critère 4, nouveau, recouvrement :** le cadre dépasse son parent en largeur ou en hauteur, et le parent le coupe (`overflow: hidden` ou `clip`). C’est la forme générique des fonds « cover », sans règle propre à un site.
- **Critère de recette :** le banc UIkit donne `boutons: 0` et un fond uni pour la vidéo de « Cover ». Le test du dev reste vert, et la vidéo normale garde « Lire la vidéo ».

## VV-02 corrigé — tête a17f5345

- **Test du dev :** `vivant-video` donne 55 ok × 4 (1440 et 390 px, clair et sombre). Il couvre cinq décors, dont « couvre » (critère 4), et une vidéo normale qui garde « Lire la vidéo ».
- **Vrai site, banc des cadres admis,** extension construite depuis a17f5345 (pas de capture de site tiers dans le dépôt) :
  - **UIkit « Cover » :** l’adresse gardée est `…/embed/c2pz2mlSfXA?controls=0&loop=1`. Le cadre de 1 920 × 1 080 est un fond uni, `boutons: 0`. **OK.**
  - **Foundation :** les trois vraies vidéos gardent « Lire la vidéo ». **OK.**
- **Question au dev, P3 (VV-03) :** Foundation a 3 vidéos écrites et 4 cadres rejoués. Le 4ᵉ (769 × 243) a un bouton mais un texte vide, alors qu’à cette taille l’encart complet est attendu.
  - À vérifier : est-ce un doublon du même cadre, ou un texte lu avant le rendu ?
  - Ce n’est pas bloquant : le bouton y est.
- **Verdict : VV-02 OK,** à confirmer quand la CI de a17f5345 sera verte. Elle tournait encore : 11 contrôles en cours.

**VV-03 clos, sans défaut :** le 4ᵉ cadre de Foundation est une autre vidéo, le tutoriel créé par le script de la page. Une fois la page défilée, il est réduit à 201 × 113 et montre le bouton rond seul, conforme au §2. Le 769 × 243 était la mesure d’une autre vidéo, car les deux listes du banc ne suivent pas le même ordre.

**VV-02 clos :** la CI de a17f5345 est entièrement verte, vérifiée par l’UX (15 contrôles réussis, 1 ignoré). La vidéo de fond est validée sans réserve.
