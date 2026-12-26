# Passage d'un auteur régulier : l'éditeur (1er écran)

Date : 2026-12-25.
- Version : claude/dev-mvp a3f3bf13.
- Banc : faux Supabase, données fictives (Acme, ExampleCRM, alice@acme.example).
- Démo « Démo CRM », 3 étapes : 1440, 1280 et 1024 px, en clair et en sombre.
- Écrans vus : Édition (étape 1 avec bulle, étape 2 sans bulle), Commentaires ouverts, menu « ⋯ » de l'étape, Aperçu, Analytics de la démo.
- Aucun débordement horizontal, aucune erreur de page.

Classement : du plus gênant au moins gênant.

## ED-01 — P2 — Une donnée détectée et non floutée est invisible dans l'éditeur

- **Ce qu'on voit :** l'adresse « alice@acme.example » apparaît en clair en haut des captures 1 et 2, dans l'éditeur comme dans l'Aperçu. Seule la fenêtre Publier la signale (« 1 détection non floutée · Revoir l'étape 2 »). Sur le canevas et dans la liste des étapes, rien ne la montre.
- **Pourquoi c'est gênant :** l'auteur ne découvre le risque qu'au moment de publier, alors qu'il est sur l'étape depuis le début.
- **Attendu :**
  - sur le canevas, chaque détection non floutée est entourée d'un contour pointillé de la couleur d'avertissement, avec une petite étiquette « Adresse e‑mail · Flouter » ; un clic floute la zone ;
  - dans la liste des étapes, la vignette de l'étape porte un badge d'avertissement, avec le nom accessible « 1 donnée à flouter » ;
  - « Ignorer » reste possible, depuis l'étiquette, et le bilan de Publier en tient compte.
- **Livrable UX :** cette spec. Pas de maquette : le contour et l'étiquette reprennent le style de l'outil de flou existant.

## ED-02 — P2 — À 1024 px, le panneau de droite couvre le canevas

- **Ce qu'on voit :** à 1024 px, le panneau « Étape 1 » se pose sur le canevas. La bulle est coupée contre son bord, et le contrôle « Ajuster · 66 % » ainsi qu'une partie de « Valeurs de repli » sont cachés dessous.
- **Attendu :** de 1024 à 1279 px, le panneau pousse le canevas au lieu de le couvrir. Le canevas se réajuste à la place qui reste (zoom « Ajuster »), et tous ses contrôles restent visibles. Si la place ne suffit pas, la colonne des étapes se replie d'office à 48 px (le mode replié existe déjà).

## ED-03 — P2 — Une étape sans bulle n'offre pas d'en ajouter une

- **Ce qu'on voit :** l'étape 2 n'a pas de bulle, et Publier le signale (« Étape 2 : aucune bulle »). Mais le panneau commence directement par « Étape », sans section « Bulle » et sans action pour en ajouter une.
- **Attendu :** en tête du panneau, une section « Bulle » vide, avec le texte « Cette étape n'a pas de bulle. » et le bouton « Ajouter une bulle » (icône Lucide `message-square-plus`). Le bouton crée la bulle à l'endroit du clic capturé, s'il est connu, sinon au centre. Le lien « Voir » de Publier mène à ce bouton.

## ED-04 — P2 — L'Aperçu n'utilise pas les mêmes valeurs que l'éditeur

- **Ce qu'on voit :** dans l'éditeur, la bulle dit « Bienvenue chez Acme Formation » (« Aperçu avec : Exemples »). L'Aperçu dit « Bienvenue chez vous » (valeurs de repli), sans le dire et sans permettre de changer.
- **Attendu :** l'Aperçu reprend le choix fait dans l'éditeur. Il affiche le même sélecteur « Exemples / Valeurs de repli » dans son en-tête, à côté de « Ordinateur / Mobile ». Le bandeau précise : « Aperçu avec les valeurs d'exemple — les statistiques ne sont pas enregistrées ».

## ED-05 — P3 — Deux mots pour le même état

- **Ce qu'on voit :** l'en-tête de l'éditeur dit « Brouillon », celui de l'onglet Analytics dit « Non publiée ».
- **Attendu :** un seul mot. On garde « Brouillon », déjà employé dans la liste des démos, et on l'emploie aussi dans Analytics, Leads et Visiteurs.

## ED-06 — P3 — « Valeurs de repli » est du jargon

- **Attendu :** le sélecteur devient « Aperçu avec : Exemples · Valeurs par défaut ». L'aide de la variable dit déjà « valeur par défaut » ; on garde le même mot partout.

## Vu et conforme

- Le menu « ⋯ » de l'étape, avec ses raccourcis affichés et les actions impossibles expliquées (« Copiez d'abord une étape »).
- Commentaires : le panneau du bas pousse le canevas, avec l'état vide « Aucun commentaire sur cette étape » et un champ avec mentions.
- L'Aperçu avec « Ordinateur / Mobile » et le bandeau « les statistiques ne sont pas enregistrées ».
- Les infobulles des outils, avec leurs raccourcis (« Gras · Ctrl B »).

## Pas encore vu

- Leads et Visiteurs de la démo, versions, quiz, chapitres et embranchements : au prochain passage.
- Analytics de la démo : les chiffres du faux serveur sont fictifs, et la démo est un brouillon. L'état « brouillon avec visites » n'a donc pas été jugé.

## Ordre conseillé

ED-01, puis ED-03 (même zone du panneau), puis ED-02, ED-04, et enfin ED-05 et ED-06 en lot de textes.

## Arbitrage des 13 points du dev (parcours d'un auteur régulier)

Ses corrections déjà faites seront recettées à la livraison. Ses deux textes sont acceptés :
- suppression d'une étape : « Son écran, sa bulle et ses hotspots sont supprimés. Cette action est définitive. » Ce texte ne sert plus que dans les cas du point 1 où une fenêtre reste ;
- clés : « Lisez vos démos, leurs statistiques et leurs leads depuis vos scripts. »

1. **P1 — Supprimer, dupliquer, ajouter une étape, et Ctrl Z.** D'accord.
   - Le comportement du menu vaut partout : l'étape part tout de suite, avec le toast « Étape 2 supprimée » et « Annuler » pendant 6 s. Le panneau n'ouvre plus de fenêtre.
   - Ctrl Z défait la dernière action, quelle qu'elle soit (suppression, duplication, ajout, déplacement, texte), dans l'ordre où elles ont été faites. Il ne saute jamais une action.
   - Chaque Ctrl Z annonce ce qu'il défait, par un toast et pour les lecteurs d'écran : « Annulé : suppression de l'étape 2 ». Ctrl Maj Z refait.
   - Une fenêtre de confirmation ne reste que pour supprimer plusieurs étapes à la fois, ou la démo entière.
2. **P2 — Tester le quiz avec une question vide.** D'accord : le bouton est grisé, avec la raison « Ajoutez le texte de la question 1 pour tester le quiz. ». Le texte cite la première question vide.
3. **P2 — Export d'Analytics.** D'accord. Pas de barre de filtres dans Alertes. « Exporter » n'apparaît que là où il exporte ce qu'on voit, et son nom accessible dit quoi (« Exporter les sessions (CSV) »).
4. **P3 — Titres du panneau des étapes texte, pop-up ou fenêtre.** D'accord : des titres de section ordinaires, sans icône ronde. La section s'appelle « Affichage », et sa valeur dit le mode choisi (pop-up, plein écran…).
5. **P2 — Tableaux des leads.** D'accord : le tableau des Leads de l'espace devient la référence (cadre, cases à cocher, corbeille grise). Le rouge ne sert qu'au bouton de confirmation de la fenêtre de suppression.
6. **P2 — Fenêtres anciennes.** D'accord : gabarit MODAL-01, avec le focus sur le premier champ.
7. **P3 — Titre en double dans Paramètres à 390 px.** D'accord : on garde celui de la barre.
8. **P3 — Phrase en double dans Confidentialité.** On la garde une fois, sous « Mesure des visites », la section qu'elle explique. On la retire du haut de la page.
9. **P3 — Nom de la page des clés.** D'accord : « Clés d'accès » partout (menu, Intégrations, titre de page, aide).
10. **P3 — Choix segmenté à 390 px.** Autre choix que le tien : sous 480 px, le choix segmenté devient une liste déroulante, avec la même étiquette. Une ligne qui défile cacherait des options sans le dire, et des onglets ne sont pas un choix de valeur.
11. **P3 — Icônes du rail des étapes.** D'accord : trois icônes, puis « +2 ». Le nom accessible et l'infobulle de « +2 » listent tout (« Aussi : embranchement, quiz »).
12. **P3 — Parcours étape par étape.** D'accord : des barres pleine largeur, comme dans la vue d'ensemble.
13. **P3 — Raccourcis.** D'accord : pas de raccourci affiché sur un écran tactile (`pointer: coarse`), et une seule écriture partout, « Ctrl D », comme dans le menu de l'étape.

**Ordre conseillé, avec mes points ED :**
1. le point 1 ;
2. ED-01 et ED-03 ;
3. les points 2, 3, 5 et 6 ;
4. ED-02 et ED-04 ;
5. les points P3 en lot, avec ED-05 et ED-06.

## Suite du passage : Leads, Visiteurs, Paramètres, Équipe (a3f3bf13)

- **Pages vues :**
  - Leads et Visiteurs de la démo ;
  - Leads de l'espace ;
  - Paramètres : Équipe, Profil, Général, Sécurité, Thème et couleurs, Variables, Clés d'accès, Confidentialité, Notifications.
- **Conditions :** 1440 et 390 px, en clair et en sombre. Aucun débordement, aucune erreur de page.
- **Déjà dans la liste du dev :**
  - le titre en double à 390 px (son point 7) ;
  - la phrase en double dans Confidentialité (point 8) ;
  - le nom des clés (point 9).

### AU-01 — P2 — Visiteurs de la démo : état vide pauvre, tableau coupé à 390 px

- **Ce qu'on voit :**
  - à 1440 px, un tableau vide avec la ligne « Aucune session sur la période. » et la pagination « 0–0 sur 0 · Précédent · Suivant » ;
  - à 390 px, les filtres de source (« Tous, Lien, Intégration, Liens personnalis… ») et les colonnes (« Dat… ») sont coupés.
- **Attendu :**
  - un état vide comme celui des Leads de la démo, avec l'illustration, « Aucune visite sur cette période », et l'action « Élargir à 90 jours » seulement s'il y a des visites plus anciennes ;
  - pas de pagination quand il n'y a rien ;
  - à 390 px, les filtres de source suivent la règle du point 10 (liste déroulante), et chaque session devient une carte (visiteur, source, durée, date), comme les lignes de l'Équipe à 390 px.
  - La règle des cartes vaut aussi pour le tableau des Leads de l'espace à 390 px, qui ne montre que 2 colonnes sur 6.

### AU-02 — P3 — Deux boutons pleins pour la même action

- **Ce qu'on voit :** « Inviter » apparaît deux fois en bouton plein dans l'Équipe (en-tête et état vide), et « Créer une clé » deux fois dans Clés d'accès.
- **Attendu :** c'est la même règle qu'ON-03. Tant que l'état vide est affiché, le bouton de l'en-tête passe en style secondaire.

### AU-03 — P3 — Trois mots pour la valeur d'une variable inconnue

- **Ce qu'on voit :** la colonne s'appelle « Si inconnu » dans Variables, l'éditeur dit « Valeurs de repli » (ED-06), et l'aide de la variable dit « valeur par défaut ».
- **Attendu :** « Valeur par défaut » partout. La colonne devient « Valeur par défaut », et ED-06 applique le même mot dans l'éditeur.

### Vu et conforme

- Leads de la démo vide, avec l'illustration, le texte et « Ajouter un formulaire ».
- Profil, Général, Sécurité et Thème et couleurs : sections claires, aide sous chaque réglage, ratios de contraste des couleurs affichés.
- Notifications : interrupteurs nommés, et « Démos coupées » avec son état vide.
- La barre de Paramètres à 390 px, avec retour et titre.

### Ordre conseillé, mis à jour

1. Le point 1 du dev.
2. ED-01 et ED-03.
3. Les points 2, 3, 5 et 6 du dev, puis AU-01.
4. ED-02 et ED-04.
5. Tous les P3 en un lot, avec ED-05, ED-06, AU-02 et AU-03.

## Versions publiées, vidéo, lecteur public (a3f3bf13)

- **Banc :** nouvelle-video (77 ok), frise-video (37), lecteur-mobile (98) et player-ux (16), en clair et en sombre, avec captures. S'y ajoutent le menu « ⋯ » de l'éditeur et le panneau « Historique ».

### VE-01 — P2 — L'auteur ne voit pas ses versions publiées

- **Ce qu'on voit :** le menu « ⋯ » de l'éditeur propose « Historique ». Le panneau ne liste que les modifications de l'assistant (« Aucune modification de l'assistant »). Nulle part l'auteur ne voit ce qui est en ligne, depuis quand et par qui, ni ce qui a changé depuis. Les versions existent pourtant : Diffuser affiche « version n, publiée le … », et Publier affiche « Depuis la version en ligne ».
- **Attendu, partie UX, décidée :**
  - l'entrée actuelle devient « Historique de l'assistant » ;
  - une nouvelle entrée, « Versions publiées » (icône Lucide `history`), ouvre un panneau du même gabarit ;
  - le panneau liste une ligne par version, de la plus récente à la plus ancienne : « Version 3 · en ligne », la date, qui l'a publiée, le nombre d'étapes et l'accès choisi ;
  - chaque ligne a « Voir », qui ouvre l'Aperçu de cette version en lecture seule, avec le bandeau « Version 2 du 20 déc. · lecture seule » ;
  - en tête du panneau, si le brouillon diffère de la version en ligne, une ligne « Brouillon · modifications non publiées », avec « Voir les différences » (l'encart de Publier).
- **À décider par le chef (fonction nouvelle) :** « Revenir à cette version », qui remplacerait le brouillon par une ancienne version.
  - Si c'est oui : l'action est dans la ligne et ouvre une fenêtre de confirmation, « Le brouillon actuel sera remplacé par la version 2. La version en ligne ne change pas avant votre prochaine publication. ».
  - Elle est annulable avec Ctrl Z, comme au point 1.

### Vidéo : conforme

- **Nouvelle démo vidéo,** à 1440 et 390 px :
  - les sources sont claires (extension ou import) ;
  - les erreurs sont nommées et donnent la solution : format, 53 Mo pour 50 Mo, stockage plein avec « Voir l'utilisation » ;
  - l'envoi interrompu propose « Reprendre » ou « Arrêter l'envoi ».
- **Frise :** pistes Pauses, Son et Sous-titres ; états vides explicites (« Aucune pause · P pour en ajouter », « Aucun son enregistré ») ; raccourcis listés dans une infobulle.

### Lecteur public à 390 px : conforme

- En portrait, avec ou sans cadre, et en paysage à 667 et 844 px : la bulle est en bas, entière, la scène reste visible, et « Voir tout l'écran » est proposé.
- Formulaire : la bulle est retirée, la navigation est inactive, la case de consentement fait 20 px dans une ligne de 44 px, et la phrase sur le traitement des données est présente. La case est décochée au départ : c'est le test qui la coche avant la capture.
- Long titre de démo : il passe sur 2 lignes sans couper le bouton.
- Rappel d'ED-01 : l'adresse en clair de la capture se voit aussi dans le lecteur publié. ED-01 corrige le problème à la source.

### VE-02 — P2 — « Revenir à cette version » (accord du chef, 25/12)

- **Les trois limites posées par le chef :**
  1. l'action ne remplace que le brouillon, jamais la version en ligne : rien n'est publié sans passer par Publier ;
  2. une confirmation, puis Ctrl Z possible ;
  3. les flous et masquages de la version reprise sont gardés tels quels, et la vérification de Publier s'applique de nouveau.
- **Interface :**
  - dans chaque ligne du panneau « Versions publiées », sauf celle du brouillon, se trouve le bouton secondaire « Revenir à cette version » (icône Lucide `undo-2`) ;
  - la fenêtre de confirmation (gabarit MODAL-01) a pour titre « Revenir à la version 2 ? » et pour texte « Le brouillon actuel sera remplacé par la version 2 du 20 déc. La version en ligne ne change pas avant votre prochaine publication. » ;
  - ses boutons sont « Annuler » et « Remplacer le brouillon », ce dernier en plein, non rouge, car l'action est annulable ;
  - après l'action, le toast dit « Brouillon remplacé par la version 2 », avec « Annuler » pendant 6 s. Ctrl Z défait aussi l'action, avec l'annonce « Annulé : retour à la version 2 » ;
  - la ligne « Brouillon · modifications non publiées » s'affiche ensuite en tête du panneau, si le brouillon diffère de la version en ligne ;
  - à la prochaine publication, Publier refait tout son bilan, détections comprises, sans rien reprendre de l'ancienne validation.
- **Ordre :** après les P2 en cours.

## Recette de a3f3bf13..2a86f3f6 (ED-01, F-01, rouge de l'étape 5, accrocs de l'auteur)

- **Banc :** tous les tests passent en clair et en sombre : donnees-reperees (16), auteur-regulier (15), onboarding-import (64), onb-02 (115 en clair, 147 en sombre). Captures relues.
- **ED-01 : conforme à la spec et aux choix validés.**
  - Le contour pointillé de la couleur d'avertissement entoure la donnée. L'étiquette « Adresse e‑mail · Flouter · Ignorer » est placée dessous.
  - La vignette de l'étape porte un badge.
  - Après « Flouter », la zone grise est posée, le badge disparaît, et l'étape 2 garde le sien.
  - Avec 5 données, on ne voit que les contours, et l'étiquette s'ouvre sur la donnée active.
- **F-01, étape 5, accrocs :** la base est couverte par les tests ci-dessus. Je les recette à l'écran à la prochaine passe.
- **Validation :** quand la CI de 2a86f3f6 sera verte. Elle vaudra aussi pour les lots B, C, E et F, dont le rouge est corrigé.

## Recette de 2a86f3f6..9d061276 (point 1, ED-02, ED-03, ED-04, ED-06, points 2, 3, 5, 6, AU-01)

- **Banc :** tous ces tests passent, en clair et en sombre :
  - annuler-etapes (39), etape-sans-bulle (9), stats-listes (34) ;
  - panneau-pousse (9), apercu-valeurs (10), acces-dossiers (11).
  - Les captures sont relues.
- **Conforme :**
  - **Point 1 :** le toast « Étape 1 supprimée · Annuler ». Ctrl Z annonce « Annulé : suppression de l'étape 1 ».
  - **ED-03 :** « Cette étape n'a pas de bulle. » avec « Ajouter une bulle ». La bulle est créée sur le clic capturé.
  - **ED-02 :** à 1024 px, la colonne des étapes est repliée et le canevas a toute sa place.
  - **ED-04 et ED-06 :** l'Aperçu a son sélecteur « Exemples / Valeurs par défaut », et le bandeau dit quelles valeurs il utilise.
  - **AU-01 :**
    - Visiteurs vides : « Aucune visite sur cette période » et « Élargir à 90 jours » ;
    - à 390 px, des cartes avec le nom de chaque colonne, et les filtres en liste déroulante.
  - **Point 5 :** le tableau des Leads de la démo, avec cadre, cases et corbeille grise.
  - **Point 6 :** « Ajouter un filtre » et « Nouvelle alerte » passent au gabarit MODAL-01.
- **R6-01 (P3) :** à 390 px, l'Aperçu reste blanc environ une seconde avant d'apparaître. Mettre le squelette de chargement du lecteur à la place du blanc.
- **R6-02 (P3) :** à 390 px, l'Aperçu s'ouvre sur « Ordinateur » alors qu'il affiche la mise en page mobile. Sous 768 px, il s'ouvre sur « Mobile ».
- **Validation :** quand la CI de 9d061276 sera verte. Elle vaudra aussi pour ED-01, F-01, l'étape 5 et les lots B, C, E et F (depuis 2a86f3f6).

## Recette de VE-01 et des correctifs de CI (c5f4bd2a)

- **Banc :** tous ces tests passent, en clair et en sombre : versions-publiees (15), agent-historique (20), demo-vues (35), a11y-clavier (80). Captures relues.
- **VE-01 : conforme.**
  - Le menu « ⋯ » propose « Versions publiées » et « Historique de l'assistant ».
  - En tête du panneau : la ligne « Brouillon · modifications non publiées », avec l'encart des différences.
  - Puis une ligne par version : « Version 2 · en ligne », la date, l'auteur (ou « Ancien membre »), le nombre d'étapes, l'accès, et « Voir ».
  - « Voir » ouvre l'Aperçu avec le bandeau « Version 1 du 20 janv. · lecture seule ».
  - L'en-tête de la démo dit « Modifiée » quand le brouillon diffère de la version en ligne.
- **Correctifs de la CI :**
  - le test de Visiteurs lit la liste déroulante, remontée à 44 px ;
  - Démos compte 45 arrêts de focus, tous visibles, et aucun seuil n'a baissé.
- **Actions de l'assistant :** elles sont dans Ctrl Z, une à une et nommées. Accepté.

## Validation sur c5f4bd2a (CI verte, 15 succès, vérifiée par l'UX le 25/12 à 19 h 35 UTC)

Sont validés et clos :
- **Lots du compte neuf :** lots B, C, E et F, F-01 et la correction de l'étape 5.
- **Points du dev :** le point 1 (suppression annulable et Ctrl Z, y compris les actions de l'assistant), et les points 2, 3, 5 et 6.
- **Mes points :** ED-01 à ED-04, ED-06, AU-01 et VE-01.
- **Correctifs de CI :** acces-dossiers, demo-vues et a11y-clavier.

Restent ouverts :
- VE-02 (en cours) ;
- le lot P3 : les points 4, 7 à 13, ED-05, AU-02, AU-03, R6-01 et R6-02.

## Recette de VE-02 (ac6409d4)

- **Banc :** tous ces tests passent, en clair et en sombre : revenir-version (19), versions-publiees (15), annuler-etapes (42), agent-structure (21).
- **Conforme :**
  - la fenêtre MODAL-01 « Revenir à la version 1 ? », avec le texte de la spec, « Annuler » et « Remplacer le brouillon » en primaire ;
  - le toast « Brouillon remplacé par la version 1 · Annuler » ;
  - la ligne « Brouillon » qui disparaît quand le brouillon redevient identique.
  - Les 6 choix du dev sont acceptés (lignes, versions anciennes, vidéo ou voix off purgées, détections ignorées, lecteur).
- **VE-02-a (P3) :** après le retour à la version en ligne, l'en-tête dit encore « Modifiée », alors que le brouillon est identique à cette version.
  - Attendu : le statut suit l'état réel, ici « Publiée ».
  - À vérifier : ce n'est peut-être qu'un défaut de mise à jour sur la capture.
- **VE-02-b (P3) :** « Revenir à cette version » reste proposé sur la version identique au brouillon. Il devient inactif dans ce cas, avec la raison « Le brouillon est déjà identique à cette version. ».
- **Validation :** quand la CI de ac6409d4 sera verte.
- **Validé sur ac6409d4 :** CI verte (15 succès), vérifiée par l'UX le 25/12 à 20 h 17 UTC. VE-02 est clos. VE-02-a et VE-02-b passent au lot P3.

## Recette du lot P3, de VE-02-a et de VE-02-b (0e0cdb3a)

- **Banc :** tous ces tests passent, en clair et en sombre : finitions-p3 (20), revenir-version (22), statut-modifiee (7). Captures relues à 1440 et 390 px.
- **Conforme :**
  - **VE-02-a :** « Publiée » revient après un retour à la version en ligne. La correction du dev va plus loin : tout changement d'étape, de bulle, de chapitre, de formulaire ou de quiz passe la démo en « Modifiée ».
  - **VE-02-b :** le bouton est inactif sur la version identique au brouillon.
  - **Point 4 :** une section « Affichage » (Plein écran, Pop-up, Fenêtre), et « Question à choix » devient une section ordinaire.
  - **Point 11 :** « +2 » est sur la ligne des icônes.
  - **Point 7 :** sous 768 px, le titre n'apparaît plus que dans la barre.
  - **Point 8 :** la phrase de Confidentialité n'apparaît plus qu'une fois.
  - **Point 10 :** les listes déroulantes sous 480 px (filtre des Démos, Aperçu).
  - **R6-01 :** le squelette du lecteur s'affiche pendant le chargement.
  - **R6-02 :** l'Aperçu s'ouvre sur « Mobile », avec « Fermer » en haut à droite.
  - **AU-02 :** à 390 px, le bouton de l'en-tête est secondaire quand l'état vide est affiché.
- **Les 6 choix du dev sont acceptés.**
- **P3-a (P3) :** à 1440 px, dans Clés d'accès, le bouton « Créer une clé » de l'en-tête est un aplat rose pâle. Il ressemble à un bouton primaire désactivé. Attendu : le même style secondaire en contour que « Nouvelle démo » de l'en-tête (ON-03), pour toutes les pages où l'état vide porte l'action pleine.
- **Validation :** quand la CI de 0e0cdb3a sera verte.
- **Validé sur 64a87bc7 :** CI verte (15 succès), vérifiée par l'UX le 25/12 à 22 h 05 UTC. Sont clos : le lot P3, P3-a (bouton en contour vu à 1440 px, en clair et en sombre), VE-02-a, VE-02-b, le statut « Modifiée » et le correctif de l'Aperçu. Le passage de l'auteur régulier est entièrement clos.

## ED-07 — P2 — « Ignorer » pour un nom repéré dans le texte d'une page HTML (25/12, question du dev via le chef)

- **Constat :** un nom repéré dans le texte d'une page HTML peut être masqué, mais pas ignoré. Il revient donc à chaque publication tant qu'il est lisible, même quand c'est un faux positif (un nom de produit, par exemple).
- **Décision :** oui, « Ignorer » comme pour les détections des captures (ED-01). Mêmes règles, même vocabulaire :
  - dans l'éditeur, l'étiquette de la détection propose « Masquer » et « Ignorer » ;
  - « Ignorer » affiche le message « Détection ignorée : Nom », annulable avec Ctrl Z ;
  - la détection ignorée sort de l'alerte, et Publier dit « n détections ignorées » dans son bilan, avec « Voir » pour les revoir ;
  - une détection ignorée le reste aux publications suivantes, tant que le texte qui l'a déclenchée ne change pas. Si ce texte change, elle redevient à vérifier ;
  - dans le panneau, une détection ignorée peut être rétablie avec « Ne plus ignorer ».
- **Garde-fous :**
  - on ne propose pas « Tout ignorer » pour les noms ;
  - les détections de forme sûre (e‑mail, téléphone, numéro de sécurité sociale) gardent « Ignorer », mais Publier les liste à part, sous le titre « Données ignorées à vérifier », dépliées d'office.

## Recette d'ED-07 et VR-11a (bb856c3a, 26/12)

- **Banc :** donnees-reperees (34) et vivant-vide (44) passent, en clair et en sombre.
- **ED-07 : conforme.** Les captures ont été relues :
  - l'étiquette « Nom · Masquer · Ignorer » s'affiche sur le nom repéré dans la page HTML ;
  - le panneau « Flou ou masque » montre « Détections ignorées 1 », avec « Ne plus ignorer » ;
  - Publier dit « 2 détections ignorées · Voir », et « Données ignorées à vérifier » liste l'adresse e‑mail avec « Revoir l'étape 1 ».
- **VR-11a : conforme.** « Zones cliquables 0 » n'apparaît plus en copie fixe.
- **Les 6 choix du dev sont acceptés.** Trois améliorations sont notées pour plus tard, en P3 :
  - **ED-07-a :** « Masquer » cache tout le paragraphe. À terme, masquer seulement le nom, en le remplaçant par une valeur fictive, garderait la phrase lisible ;
  - **ED-07-b :** « Voir » dans Publier ouvre l'étape. Il devrait aussi mettre le focus sur l'étiquette de la détection ;
  - **ED-07-c :** « Ne plus ignorer » n'existe que pour les pages HTML. À terme, il faudrait le même bouton pour les captures image, et pas seulement Ctrl Z.
- **Limite acceptée :** la vignette ne porte pas de badge pour un nom repéré dans une page HTML. Publier le rattrape.
- **Validation :** quand la CI de bb856c3a sera verte. Elle vaudra aussi pour §11 (1c34ca6e).
- **Validé sur bb856c3a :** CI verte (15 succès), vérifiée par l'UX le 26/12 à 1 h 25 UTC. Sont clos : vivant-repli §11, VR-11a et ED-07. ED-07-a, ED-07-b et ED-07-c restent en P3, à placer par le chef.

### Recette d'ED-07-a, b et c — d451638b, dans eabc7861 (26/12)

Test donnees-reperees : 41 vérifications réussies en clair et en sombre, axe 0 violation, aucune erreur JS. Captures relues.

- **ED-07-a, conforme.** « Masquer » remplace le nom par un nom fictif, le même partout pour un même nom : « Suivi par Dominique Exemple ». La phrase reste lisible. Un élément qui contient aussi un lien ou du gras est masqué en entier, comme avant. « Nom remplacé par « … » » est annoncé aux lecteurs d'écran seulement.
- **ED-07-b, conforme, avec un écart accepté.** Le focus va sur l'action (« Flouter » pour une capture, « Masquer » pour une page HTML, qui défile jusqu'au nom), et non sur l'étiquette. C'est mieux : l'étiquette est lue dans le nom accessible du groupe, et on arrive directement là où l'on agit. « Voir » une détection ignorée met le focus sur « Ne plus ignorer ».
- **ED-07-c, conforme.** « Ne plus ignorer » existe pour les captures image. La liste dit la nature de la donnée (« Adresse e‑mail »), jamais son texte. Ctrl Z remet la détection en « ignorée ».

**Validé sur 500c4c65 :** CI verte (15 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 4 h 37 UTC. ED-07-a, b et c sont clos.
