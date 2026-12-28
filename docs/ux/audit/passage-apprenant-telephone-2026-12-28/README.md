# Passage « apprenant » dans le Centre de formation, sur téléphone (28/12)

Demandé par le chef. Un apprenant ouvre le Centre depuis son lien personnel, reprend une formation en cours, en termine une et télécharge son attestation. Le passage se fait sur téléphone.

## Méthode

- Lecteur `claude/dev-mvp` e9145572f, à 390 × 844, tactile, en clair et en sombre. Données fictives du jeu de test : « Mission Locale Exemple », apprenant « Alex Martin ».
- Écrans vus :
  - accueil avec le lien personnel, puis sans lien ;
  - Centre vide et adresse introuvable ;
  - formation en cours, à suivre dans l'ordre ;
  - formation en ordre libre, avec un module protégé et un module expiré ;
  - formation terminée et téléchargement de l'attestation (PDF ouvert) ;
  - formation terminée quand le nom de l'apprenant n'est pas connu.
- Planches : `planche-accueil.png` (accueil en clair et en sombre, sans lien, vide, introuvable), `planche-formations.png` et `planche-fin-attestation.png`.

## Ce qui est conforme

- **Accueil avec le lien :** la carte « Ma formation en cours » montre « 1 / 4 module validé », le module suivant et « Reprendre ». C'est le bon premier geste.
- **Sans lien :** la carte « Retrouvez votre progression » explique que rien n'est enregistré, sans bloquer l'accès.
- **Formations :**
  - les états « Validé », « En cours · étape 4 sur 7 » et « Après le module 2 » se lisent bien ;
  - un module protégé dit qui donne le mot de passe ;
  - un module expiré reste listé, sans action.
- **Fin de formation :** « Formation terminée, bravo Alex », puis le bouton d'attestation. Sans nom connu, l'aide remplace le bouton.
- **Attestation PDF :** une page claire, « non certifiante » écrit deux fois, la liste des modules, un numéro et la date.
- **États vides et erreurs :** « Aucune formation pour le moment » avec « Besoin d’aide ? », et « Cette page n’est pas disponible ».
- **Sombre :** toutes les surfaces sont sombres, aucune carte blanche. Aucun débordement horizontal, aucune erreur JS.

## Liste classée pour le dev principal

### AP-01 — P2 — Aucun retour après le téléchargement de l'attestation

- **Ce qu'on voit.** Après le toucher sur « Télécharger mon attestation (PDF) », le fichier part, mais l'écran ne change pas. Sur téléphone, le téléchargement est discret : l'apprenant ne sait pas si cela a marché, touche de nouveau et obtient un deuxième fichier.
- **Attendu.** Une fois le fichier prêt :
  - la zone d'état (`#fp-cert-s`, `role="status"`, déjà présente) affiche, avec une coche `CircleCheck` de 16 px en couleur de succès : « Attestation téléchargée : attestation-agenda-partage.pdf. Retrouvez-la dans vos téléchargements. » ;
  - le bouton passe en secondaire, avec le libellé « Télécharger à nouveau » ;
  - pendant la préparation, le texte actuel (`certBusy`) reste.
- Pas de toast : le message reste sous le bouton jusqu'au départ de la page.
- **Recette.** À 390 px, en clair et en sombre :
  - après le téléchargement, le message et la coche sont visibles et annoncés une seule fois ;
  - le bouton est secondaire, et un second toucher télécharge de nouveau ;
  - en cas de refus du serveur, le message d'erreur actuel reste inchangé.

### AP-02 — P2 — Sur téléphone, les cartes de formation sont trop hautes

- **Ce qu'on voit.** Chaque carte fait environ 235 px de haut, dont 120 px d'illustration. Sans image de couverture, cette illustration est la même pour toutes les formations. À 390 × 844, l'apprenant voit deux formations et demie par écran : il doit beaucoup défiler pour un choix qui ne demande que le titre et l'état.
- **Attendu, sous 600 px de large seulement :**
  - la carte devient une ligne : à gauche, une vignette de 88 × 56 px (l'image de couverture, ou l'illustration actuelle réduite), coins de 8 px ;
  - à droite, le titre (16 px 600, sur deux lignes au plus, puis « … »), l'état (« En cours », « Terminée », « Nouveau ») et la ligne « 1 module sur 4 validé · 4 modules » ;
  - la barre de progression reste sous le texte, sur toute la largeur de la ligne ;
  - toute la ligne reste un seul lien (cible d'au moins 72 px de haut), avec le chevron à droite ;
  - l'espace entre deux lignes passe à 12 px.
- Au-dessus de 600 px, rien ne change. Même règle pour les cartes de démos du Catalogue.
- **Recette.** À 390 et 360 px, en clair et en sombre :
  - au moins quatre formations visibles sous « Formations », sans défilement horizontal ;
  - titres longs coupés après deux lignes ;
  - un toucher n'importe où sur la ligne ouvre la formation.
  - à 640 px, rien ne change.

### AP-03 — P3 — Le bandeau de fin n'a pas la tuile d'icône des autres cartes

- **Ce qu'on voit.** L'icône `Award` du bandeau « Formation terminée » flotte seule, avec un grand vide au-dessus. Les autres cartes du Centre, comme « Retrouvez votre progression » ou l'état vide, posent leur icône dans une tuile teintée de 40 px.
- **Attendu.** La même tuile de 40 px, teintée en couleur de succès (8 %), icône de 20 px. Le titre commence 12 px sous la tuile. L'espace au-dessus de la tuile est le même que dans les autres cartes.
- **Recette.** Mêmes mesures que la carte « Retrouvez votre progression », en clair et en sombre.

### AP-04 — P3 — Le texte d'aide de la recherche touche le bord à 390 px

- **Ce qu'on voit.** « Rechercher une formation, un module » remplit tout le champ à 390 px, et il est coupé à 360 px (« …, un mo »).
- **Attendu.** Sous 600 px, le texte devient « Rechercher une formation ». Au-dessus, rien ne change. La recherche porte toujours aussi sur les modules.
- **Recette.** À 360 px, le texte entier est visible dans le champ.

## Ordre conseillé

1. AP-01 et AP-04 : petits, sans risque, dans le même lot.
2. AP-02 : la seule vraie reprise de mise en page. Les mesures ci-dessus suffisent, sans maquette.
3. AP-03, avec AP-02.

## Non couvert

- Quiz d'un module, et lecture d'une démo depuis le Centre. Le lecteur a été vu dans le passage « visiteur sur téléphone » du 26/12.
- Lecteur d'écran réel sur téléphone. Seules la zone d'état et l'ordre de lecture ont été vérifiés dans le code.
