# Passage « Segments et Sondages » — 26 décembre 2026

Demande du chef : ce qui restait à voir dans le menu « Plus » d'Analytics. Écrans vus en 1440 et 390 px, en clair et en sombre.

## Méthode

- **Version testée.** `claude/dev-mvp` à 6dfb16ec, avec le faux Supabase.
- **Données fictives.**
  - Sondages et test A/B : le jeu de données d'`analytics-avance`, sur la démo Onboarding.
  - Deux segments enregistrés.
- **Tests repris.** Ils passent en clair et en sombre :
  - analytics-filtres-sondages : 13 vérifications ;
  - analytics-avance : 91 vérifications.
- **Planches.**
  - `planche-1440.png` : Sondages et tests, Segments, « Ajouter un filtre », états vides sous filtre, en clair et en sombre.
  - `planche-390.png` : Sondages, Segments, segment à deux conditions, en clair et en sombre.

## Ce qui est conforme

- **Sondages et tests (1440 px).**
  - Le choix de la démo est accompagné de la phrase qui l'explique.
  - Le test A/B affiche « En cours · jour 6 », l'objectif, les deux variantes avec leur %, « B mène de 11 points sur 412 visiteurs » et « Résultat fiable à partir d'environ 1 000 visiteurs », avec « Ouvrir dans l'éditeur ».
  - Le sondage de recommandation donne son score (+42), sa phrase et l'histogramme de 0 à 10.
  - Les réponses écrites sont accessibles par « Voir les 31 réponses écrites ».
  - Le menu de choix montre des barres.
- **Filtres.** « Ajouter un filtre » propose une recherche et des groupes (Visite, Appareil). Sous filtre, quand rien ne correspond, l'état vide propose « Retirer les filtres ». « Enregistrer comme segment » apparaît dès qu'un filtre est posé.
- **Segments (1440 px).**
  - Le constructeur offre le nom, Toutes (ET) ou Au moins une (OU), et des conditions « SI / ET ».
  - Le nombre de visiteurs qui correspondent s'affiche en direct.
  - La liste des segments enregistrés est à droite, avec leur nombre de visiteurs et un menu ⋯. Sous les filtres, des liens « Segments : … » servent de raccourcis.
  - La phrase sur le partage et le seuil de 5 visiteurs est présente.
- **390 px.**
  - Les conditions s'empilent, et le sélecteur Toutes (ET) ou Au moins une (OU) devient une liste.
  - Les boutons tiennent sur une ligne.
- **Thème sombre.** Tout est conforme.

## Liste priorisée pour le dev principal

Pas de P1.

### P2

**SG-01 — Sondages et tests : l'onglet s'ouvre sur une démo sans sondage.**

- **Ce qu'on voit.** En 390 px, l'onglet s'ouvre sur « Démo CRM », qui est la première démo, et affiche « Aucun sondage ni test pour l'instant ». Pourtant, Onboarding a un test A/B et deux sondages. Le responsable croit qu'il n'y a rien.
- **À faire.**
  - **Démo choisie à l'ouverture.** C'est, dans l'ordre :
    1. la démo du filtre du haut, s'il y en a une ;
    2. sinon, la dernière démo choisie ;
    3. sinon, la démo qui a le plus de réponses sur la période.
  - **Liste du sélecteur.** Elle affiche un nombre à côté des démos qui ont des sondages ou des tests (par exemple « Onboarding · 3 »), et les place en tête.
  - **État vide.** Si la démo choisie n'a rien, il ajoute : « 2 démos ont des sondages ou des tests : Onboarding, Accueil des usagers. » Les noms sont des liens qui changent la démo.
- **Recette.** Sans filtre ni choix mémorisé, l'onglet s'ouvre sur Onboarding, en 1440 px et en 390 px. Sur Démo CRM, l'état vide propose Onboarding.

**SG-02 — Segments en 390 px : les segments enregistrés sont sous le constructeur.**

- **Ce qu'on voit.** En 390 px, l'onglet s'ouvre sur « Nouveau segment », avec un nom vide et une condition déjà posée. Les segments enregistrés n'arrivent qu'après un long défilement. Sur téléphone, on vient surtout lire.
- **À faire, sous 640 px.**
  - Les segments enregistrés passent en premier.
  - Le constructeur est replié derrière un bouton secondaire « Nouveau segment », pleine largeur. « Annuler » le replie.
  - S'il n'y a aucun segment enregistré, le constructeur reste ouvert, comme aujourd'hui.
  - En 1440 px, rien ne change.
- **Recette.** En 390 px, avec 2 segments : la liste vient d'abord, et « Nouveau segment » ouvre le constructeur. Sans segment : le constructeur est ouvert.

### P3

**SG-03 — Bouton qui retire une condition, en 390 px.**
Le « × » est seul sur sa ligne, à gauche, sous la valeur. On le lit mal et on peut le toucher par erreur. Il passe à droite de l'étiquette « SI » ou « ET », en haut de la carte de la condition, avec le nom accessible « Retirer la condition 2 ».

## Recette de SG-01 à SG-03 — b32b8284 (26/12)

Test segments-sondages : 27 vérifications en clair et 27 en sombre. Les captures sont relues en 1440 px et en 390 px.

- **SG-01, conforme.** Sur une démo sans sondage, l'état vide ajoute « 1 démo a des sondages ou des tests : Onboarding », avec un lien qui change la démo. C'est vrai en 1440 px comme en 390 px.
  - **Choix du dev acceptés :**
    - la dernière démo choisie est gardée par espace, sur l'appareil ;
    - le nombre suit la période et ignore les autres filtres ;
    - 5 démos sont nommées au plus, puis « et n autres » ;
    - le clic change le filtre du haut quand c'est lui qui a fixé la démo.
- **SG-02, conforme.** En 390 px, « Segments enregistrés » vient en premier, puis le bouton pleine largeur « Nouveau segment ».
  - **Choix du dev acceptés :**
    - le focus va dans le nom, et « Annuler » le rend au bouton ;
    - après l'enregistrement, le constructeur se replie ;
    - venir de « Enregistrer comme segment » l'ouvre directement.
- **SG-03, conforme.** Le « × » est en haut à droite de chaque condition, à côté de « SI » ou « ET ». La disposition change dès 1 100 px, et « Retirer la condition n » est utilisé partout : accepté.
- **Visite « Flouter les données » (learn:blur), conforme.** La zone couvre l'adresse aux étapes 2 à 4, et l'étape 2 entoure cette zone. À l'étape 1, avant le flou, l'adresse fictive reste visible, ce qui est normal.

**Validé sur b32b8284 :** CI verte (19 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 14 h 15 UTC. SG-01 à SG-03 et la visite « Flouter les données » sont clos.
