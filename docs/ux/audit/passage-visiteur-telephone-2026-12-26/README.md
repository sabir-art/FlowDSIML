# Passage « premier visiteur sur téléphone » — 26 décembre 2026

Demande du chef, dans la ligne « améliorer l'UI/UX » du propriétaire. Un premier visiteur, sur téléphone, ouvre un lien partagé. Il suit une démo d'images, avec un formulaire de leads et un quiz, puis une démo HTML. On regarde aussi la fin de démo, l'appel à l'action et une connexion lente ou coupée.

## Méthode

- Code : `claude/dev-mvp` à 500c4c65. Lecteur sur 5174, réponses du serveur simulées, données fictives (`visiteur@example.com`, Acme).
- Écran : 390 × 844, tactile, en clair et en sombre.
- Parcours :
  - lien `#/l/…` : démo d'images de 6 étapes, formulaire à l'étape 3, quiz de 2 questions ;
  - démo HTML guidée de 2 étapes, avec un appel à l'action ;
  - ouverture lente : 6 s pour la démo, 5 s pour l'image ;
  - connexion coupée.

Planches :

- `planche-html-et-connexion.png` : démo HTML, attente en clair et en sombre, image lente, hors ligne.
- `planche-formulaire-quiz-fin.png` : formulaire en clair et en sombre, quiz en clair et en sombre, fin de la démo HTML, hors ligne en sombre.

## Ce qui est conforme

- **Démo d'images.**
  - L'image est cadrée sur l'élément, et la bulle est en bas, entière.
  - « Suivant » est bien à portée du pouce, avec le compteur « 1 / 6 ».
  - « Voir tout l'écran » est présent.
- **Formulaire de leads.**
  - Il s'ouvre en feuille basse : titre, une phrase, « E‑mail professionnel * » et le consentement.
  - Le texte « Données traitées par … Politique de confidentialité » est présent.
  - Le bouton « Continuer » est à portée, et le focus est dans le champ.
- **Quiz.**
  - On voit « Question 1 sur 2 » et le seuil.
  - La correction est claire (« Votre réponse », « Bonne réponse »), avec l'explication.
  - Le bouton pleine largeur est en bas de la carte.
- **Fin de démo.**
  - « Tutoriel terminé » est suivi d'une phrase.
  - L'appel à l'action est le bouton principal (« Demander un essai », avec l'icône de lien externe).
  - Viennent ensuite « Recommencer » et « Revoir la dernière étape ».
- **Connexion coupée.** On lit « Connexion impossible », la cause et quoi faire, avec « Réessayer ». C'est correct en clair et en sombre.

## Liste priorisée pour le dev principal

### P1

**VT-01 — La démo HTML est illisible sur téléphone.**

- **Ce qu'on voit.** La page est rendue en 1280 px, puis réduite à la largeur de l'écran, soit environ 0,28. Le texte fait 4 à 5 px, et le bouton visé (« Exporter ») est un trait de quelques pixels.
- **Les écarts avec la démo d'images.**
  - Le cadre ne prend que le tiers haut de l'écran, avec un grand vide jusqu'à la bulle.
  - Il n'y a pas de « Voir tout l'écran ».
  - La démo d'images, elle, cadre l'élément montré au centre (LM‑02).
- **Ce qu'il faut sous 768 px**, le même principe que LM‑02 :
  - **Cadrage sur l'élément visé.** On agrandit la page pour que l'élément visé (`sel` du hotspot, sinon sa zone x/y/w/h) occupe au moins 40 % de la largeur. Le zoom est plafonné à 1 : jamais plus grand que la page réelle. L'élément est centré dans la place libre entre l'en-tête et la bulle.
  - **Hauteur.** Le cadre prend toute la hauteur libre jusqu'à la bulle, comme pour les images.
  - **Sans élément visé** (étape de lecture) : on cadre le haut de la page au zoom 0,5, et la page défile dans le cadre.
  - **« Voir tout l'écran »** est présent, comme pour les images. Il montre la page entière, et on peut la zoomer avec deux doigts.
  - **Défilement.** Les gestes dans le cadre font défiler la page. Ils ne changent pas d'étape.
- **Recette.** Démo HTML à 390 px, en clair et en sombre :
  - le texte de l'élément visé fait au moins 12 px à l'écran, l'élément est entier et au centre de la place libre ;
  - pas de défilement horizontal du lecteur ;
  - « Voir tout l'écran » est présent.

### P2

**VT-02 — Connexion lente : un écran d'attente qui ressemble au lecteur.**

- **Ouverture.** Aujourd'hui, on ne voit que « Chargement de la démo… » au milieu d'un écran vide. En sombre, cet écran est clair : on a un éclair blanc avant le lecteur sombre.
  - À faire : un squelette du lecteur (bande d'en-tête, cadre, bulle grisés, sans animation si `prefers-reduced-motion`).
  - Il doit être dans le thème du visiteur dès la première image : le fond vient de `prefers-color-scheme` dans le CSS posé dans le HTML, pas du JS.
  - Après 8 s, une ligne s'ajoute sous le squelette : « La connexion est lente. La démo arrive. »
- **Image lente.** Aujourd'hui, la bulle et le point pulsant s'affichent sur un cadre blanc vide, et le point montre un endroit qui n'existe pas encore.
  - À faire : un fond grisé dans le cadre tant que l'image n'est pas décodée.
  - Le point et le contour n'apparaissent qu'avec l'image. La bulle peut s'afficher tout de suite.
- **Recette.** Démo retardée de 6 s, image de 5 s, en clair et en sombre :
  - pas d'écran clair en sombre ;
  - la phrase « connexion lente » apparaît après 8 s ;
  - aucun point sur un cadre vide.

**VT-03 — Thème sombre : les surfaces du lecteur restent blanches.**

- **Ce qu'on voit.** En sombre, l'en-tête, le fond et la feuille « Connexion impossible » sont sombres. Mais la feuille du formulaire, la carte du quiz et la feuille de fin restent blanches sur fond noir.
- **À faire.** Ces surfaces suivent le thème sombre, comme la feuille d'erreur.
- **Ce qui ne change pas.** La bulle de l'étape garde les couleurs choisies par l'auteur. C'est son thème, pas celui du lecteur.
- **Recette.** Formulaire, quiz et fin en sombre, avec un contraste AA (axe à 0) et pas de surface blanche, sauf la bulle quand l'auteur l'a choisie claire.

**VT-04 — En-tête : l'appel à l'action devient une icône seule.**

- **Ce qu'on voit.** Sur téléphone, le bouton prune en haut à droite ne montre qu'une icône de lien externe. Le visiteur ne sait pas ce qu'il fait : le `title` ne se voit pas au doigt.
- **À faire sous 480 px.**
  - Pendant les étapes, l'appel à l'action n'est pas dans l'en-tête. Il reste à la fin, où il est bien posé.
  - Si l'auteur l'a voulu visible pendant toute la démo (réglage existant, s'il y en a un), on garde son libellé en texte, coupé à une ligne, avec l'icône à la suite.
- **Recette.** À 390 px, aucun bouton d'en-tête sans texte visible, à part l'information (i), qui porte un nom accessible.

### P3

**VT-05 — Quiz à 390 px : le repère « Bonne réponse » serre la réponse.**
« Avec « + Ajouter » » passe sur deux lignes, et le « » » se retrouve seul. Sous 480 px, le repère (« Bonne réponse », « Votre réponse ») passe sous le libellé, aligné à gauche. Le libellé garde toute la largeur.

**VT-06 — Guillemets sans espace visible.**
Dans « Vous avez parcouru les 2 étapes de «Découvrir le tableau de bord» », l'espace fine insécable (U+202F) ne se voit pas avec la police du lecteur. On voit le même défaut dans l'application (« Supprimer «Acme» ? »). À faire : utiliser l'espace insécable U+00A0, ou vérifier que la police a la glyphe U+202F avec une chasse. Une seule correction dans les deux textes `i18n` qui servent ce motif, puis un test qui mesure la largeur de l'espace.

## Non couvert dans ce passage

- Démo vidéo et Sandbox sur téléphone.
- Paysage (déjà traité en LM‑01).
- Formulaire avec plusieurs champs et clavier ouvert.

À faire dans un prochain passage si le chef le souhaite.
