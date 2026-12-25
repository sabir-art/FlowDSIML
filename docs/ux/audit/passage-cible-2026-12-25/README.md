# Liste des P2 et P3 d’interface encore ouverts — passage ciblé du 25/12/2026

- **Demande :** le dev principal veut la liste triée des P2 et P3 d’interface encore ouverts (éditeur, Mes démos, partage, lecteur mobile), pour de petits lots.
- **Base testée :** `main` à `0de4fe99`. Faux Supabase, démo d’essai des tests, données fictives (Acme).
- **Largeurs :** 1440 px, 390 px en portrait et 844 × 390 en paysage, en clair et en sombre.

## État de départ

Tous les P2 et P3 de la recette r109 sont corrigés et validés, aux deux passages, ainsi que ceux des recettes suivantes :
- R2-01, CNX-01, VC-01 ;
- EXT-044-01 ;
- VV-01, VV-02 et VV-03.

Il ne restait rien d’ouvert. Ce passage ciblé ajoute trois points nouveaux, du plus visible au moins visible.

## Liste, du plus visible au moins visible

### LM-01 — P2 — Lecteur en paysage sur téléphone (844 × 390) : la bulle est coupée

- **Ce qu’on voit :** la bulle déborde du bas de la scène et y est coupée. On ne voit plus le bouton « Suivant » ni le compteur « 1 / 6 », en clair comme en sombre. Il reste les flèches de la barre du bas.
- **Ce qui est attendu :** la bulle reste entière dans la scène.
  - Si la place manque sous la cible, la bulle se place au-dessus ou à côté de la cible (placement `auto`).
  - Si la place manque partout, elle passe en bandeau collé au bas de la scène. Le bandeau va sur toute la largeur et fait 40 % de la hauteur au plus, avec défilement interne. C’est le même rendu que le portrait.
- **Critère :** à 844 × 390 et 667 × 375, « Suivant » est entier et cliquable à chaque étape, et la cible reste visible.
- **Captures :** `captures/lecteur-844-paysage.png`, `captures/lecteur-paysage-bulle-coupee.png`.

### LM-02 — P2 — Lecteur en portrait sur téléphone (390 × 844) : la scène est petite, et un grand vide la sépare de la bulle

- **Ce qu’on voit :**
  - la scène fait environ 260 px de haut ;
  - la bulle est collée en bas de l’écran ;
  - entre les deux, environ 230 px restent vides.
  - La capture est recadrée si serré que les libellés du haut sont coupés en pleine ligne (« Prospection », « Négociation »).
- **Ce qui est attendu :**
  - la scène prend la hauteur libre entre l’en-tête et la bulle, sans dépasser la taille naturelle de l’image ;
  - le recadrage autour de la cible s’élargit d’autant, pour montrer plus de contexte ;
  - la cible reste dans le tiers central ;
  - « Voir tout l’écran » reste sous la scène.
- **Critère :** à 390 × 844, il ne reste pas plus de 24 px de vide entre la scène et la bulle, et la cible est visible à chaque étape.
- **Capture :** `captures/lecteur-390-portrait.png`.

### ED-01 — P3 — Éditeur, démo sans étape (1440 px)

- **Ce qu’on voit :** « Aucune étape. Capturez un parcours avec l’extension ou ajoutez une image. » est écrit deux fois, au centre et dans le panneau de droite. L’état vide central n’a aucune action ; « Ajouter une étape » n’est qu’à gauche.
- **Ce qui est attendu :**
  - **même règle que Z1-01 :** l’état vide central porte l’action principale « Ajouter une étape », la même que celle de gauche ;
  - le panneau de droite ne répète pas la phrase. Il dit seulement « Les réglages de l’étape s’affichent ici. ».

## Points qui attendent une décision ou une maquette : ne pas commencer

- **r013, voie B** (étapes envoyées à chaque clic et vues par les collègues) : c’est au propriétaire de choisir. La voie A est faite.
- **Aucun autre point** n’attend de maquette de ma part.

## Ordre conseillé des lots

1. LM-01 ;
2. LM-02, car il touche la même mise en page du lecteur mobile et il vaut mieux le recetter juste après ;
3. ED-01.

## Recette de LM-01 et LM-02 — tête 1dc245e7

- **Test :** `lecteur-mobile` donne 79 ok en clair et 79 ok en sombre. J’ai regardé moi-même les captures du sombre.
- **LM-01, OK :**
  - à 844 × 390 et 667 × 375, « Suivant » est entier à chaque étape, et l’élément reste visible ;
  - **choix validé :** le bandeau passe en haut quand l’élément est dans la moitié basse.
  - Capture : `captures/lm01-paysage-apres.png`.
- **LM-02, OK :**
  - la scène passe d’environ 245 px à 417–484 px, et il reste 12 px de vide ;
  - **choix validé :** l’étape arrive déjà cadrée, sans zoom animé. C’est plus calme, et c’est aussi juste pour le mouvement réduit.
  - Capture : `captures/lm02-portrait-apres.png`.
- **Zoom réglé par l’auteur (question du dev) :** on respecte l’échelle choisie par l’auteur, mais la scène grandit avec la même échelle tant que la capture a du contenu autour.
  - Si la capture ne suffit pas à remplir la hauteur, la bulle suit la scène directement, sans vide entre elles. La place restante va sous la barre de navigation, pas entre la scène et la bulle.

### LM-03 — P2 — Bandeau en paysage : un texte long est coupé sans signe

- **Ce qu’on voit :** à 667 × 375, le texte long « Un texte bien plus long pour cette étape : il… » s’arrête après deux lignes. Rien ne montre qu’il continue ni qu’on peut le faire défiler. L’apprenant perd la consigne.
- **Ce qui est attendu :**
  - quand le texte dépasse, un fondu de 16 px en bas de la zone de texte, vers le fond de la bulle ;
  - la zone de texte reçoit le focus au clavier (`tabindex="0"`, nom « Texte de l’étape ») et défile au doigt comme à la molette ;
  - le fondu disparaît en bas du texte.
- **Critère :** à 667 × 375, avec le texte long, le fondu est visible. Le texte se lit en entier par défilement, au doigt et au clavier.
- **Capture :** `captures/lm03-texte-coupe.png`.

**CI de 1dc245e7 :** en cours pendant cette recette (14 contrôles). LM-01 et LM-02 seront validés définitivement quand elle sera verte.

**Décision du 25/12, après le retour du dev (zoom de l’auteur en portrait) :** la barre de navigation (précédent, avancement, suivant) **reste fixe en bas de l’écran**, juste au-dessus de « Créé avec TutoClick ».
- **Pourquoi :** on touche les flèches au même endroit d’une étape à l’autre. Une barre qui monte et descend fait rater le geste.
- La bulle suit la scène, à 12 px. La place restante va entre la bulle et la barre.
- Avec le cadrage automatique, ce vide reste de 12 px ou moins, comme mesuré pour LM-02.

## Recette de ED-01, LM-03 et du zoom de l’auteur — tête 9aac74fa

- **Tests :** `lecteur-mobile` donne 98 ok en clair et en sombre ; `panneau-vide` donne 46 ok en clair et en sombre.
- **LM-03, OK :**
  - le fondu est visible en bas d’un texte long, à 667 × 375 ;
  - **au doigt :** vérifié en émulation tactile, avec un vrai glissé (`touchStart`, `touchMove`, `touchEnd`). Le texte défile de 0 à 53 px, sur une hauteur de texte de 172 px et une zone de 69 px.
  - Capture : `captures/lm03-fondu.png`.
- **Zoom de l’auteur et barre fixe, OK :**
  - la barre de navigation est au même endroit aux étapes 1 à 4 ;
  - la bulle suit la scène, et la place restante est entre la bulle et la barre.
  - Capture : `captures/zoom-auteur-barre-fixe.png`.
- **ED-01, OK :**
  - « Aucune étape » s’affiche avec « Ajouter une étape » en primaire au centre ;
  - à droite, seulement « Les réglages de l’étape s’affichent ici. » ;
  - en clair et en sombre.
  - Capture : `captures/ed01-editeur-vide.png`.
- **CI :** celle de 1dc245e7 était rouge sur le test du projecteur à 390 px. C’était le test qui cherchait l’ancienne place de l’élément, pas un défaut du lecteur ; il est corrigé dans 9aac74fa.
- **Verdict :** LM-01, LM-02, LM-03, ED-01 et la barre fixe sont OK, à valider définitivement quand la CI de 9aac74fa sera verte.

**Validation finale :** la CI de 9aac74fa est entièrement verte (15 contrôles réussis, 1 ignoré, vérifiés le 25/12). LM-01, LM-02, LM-03, ED-01, la barre fixe et le zoom de l’auteur sont clos sans réserve.
