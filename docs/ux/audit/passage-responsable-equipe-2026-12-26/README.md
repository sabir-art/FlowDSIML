# Passage « responsable d'équipe qui suit l'usage » — 26 décembre 2026

Demande du chef, dans la ligne « améliorer l'UI/UX » du propriétaire. Un responsable d'équipe regarde :

- les Analytics de l'espace et d'une démo ;
- les Leads et l'export ;
- les commentaires ;
- la formation des apprenants.

Les écrans sont vus en 1440 px, et en 390 px pour la lecture, en clair et en sombre.

## Méthode

- **Version testée.** `main` à 74b3cee6, après l'intégration du chef. Faux Supabase, offre Enterprise.
- **Données fictives.**
  - Apprenants : jeu de données des tests (`learners-data.cjs`, domaines `.example`).
  - Un membre fictif, Bob Martin, et trois commentaires ouverts sur une démo.
- **Écrans vus.**
  - Analytics de l'espace : Vue d'ensemble, Démos, Sessions, Leads, menu « Plus », Exporter.
  - Analytics et Leads d'une démo.
  - Apprenants.
  - Commentaires dans l'éditeur, cloche de notifications.
- **Planches.**
  - `planche-1440.png` : 12 écrans.
  - `planche-390.png` : 10 écrans.
  - `planche-sombre.png` : 4 écrans en sombre.

## Ce qui est conforme

- **Analytics de l'espace.**
  - Quatre onglets, puis « Plus » (Temps réel, Sondages et tests, Segments, Alertes, Mesure des visites).
  - Les filtres Démo et Source, la période, Exporter.
  - Les tuiles et le graphique sont lisibles en clair et en sombre.
  - En 390 px : « Filtres », la période et « Exporter » tiennent sur une ligne. La barre d'onglets défile avec son fondu.
- **Démos, Sessions, Leads.**
  - Les tableaux sont clairs en 1440 px. En 390 px, ils passent en cartes : Sessions, Leads.
  - L'onglet Démos se trie en 390 px avec « Trier par : Vues ».
- **Analytics d'une démo.** Les tuiles, la courbe et « Par moyen de partage » sont lisibles. En 390 px, les tuiles sont en grille de 2 × 2.
- **Leads d'une démo.** On a la recherche par e‑mail, « Exporter » et « 1 lead ». En 390 px, ce sont des cartes.
- **Apprenants (1440 px).**
  - Les compteurs Terminé, En cours, À relancer et Score moyen au quiz.
  - Les filtres Formation, Statut et Structure.
  - Le tableau, avec sa progression, son score, sa dernière activité et son statut.
  - Les actions « Gérer les formations », « Exporter CSV » et « Inviter des apprenants ».
- **Commentaires.** Le panneau du bas de l'éditeur montre « Commentaires 3 », avec l'auteur, l'heure et le champ « Écrire un commentaire, @ pour mentionner ».
- **Thème sombre.** Analytics, Leads, Apprenants et l'éditeur avec ses commentaires sont conformes.

## Liste priorisée pour le dev principal

Pas de P1 : rien n'empêche le responsable de suivre l'usage.

### P2

**RE-01 — Apprenants en 390 px : le tableau est coupé à droite.**

- **Ce qu'on voit.** En 390 px, la liste des 41 apprenants reste un tableau. On ne voit que la colonne « Apprenant », et les adresses sont coupées (« emma.modele27@mission-locale.examp »). La formation, la progression, le score et le statut sont hors de l'écran, à atteindre par défilement horizontal. Or le statut (« À relancer ») est l'information utile.
- **À faire sous 640 px**, une carte par apprenant, comme les Leads et les Sessions :
  - nom en gras, puis l'adresse coupée en fin de ligne ;
  - ligne 2 : formations suivies ;
  - ligne 3 : barre de progression avec son %, puis score au quiz s'il y en a un ;
  - en haut à droite : la pastille de statut (« À relancer », « Quiz non validé ») et le menu ⋯ ;
  - en bas : « il y a 12 j », gris.
- **Ce qui ne change pas.** La case à cocher reste à gauche pour les actions groupées.
- **Recette.** En 390 px, en clair et en sombre : pas de défilement horizontal, le statut est visible sans défiler de côté, axe à 0.

**RE-02 — Commentaires : le responsable ne voit pas ceux qui attendent.**

- **Ce qu'on voit.** Trois commentaires de Bob Martin sont ouverts sur « Démo CRM ». Pourtant la cloche dit « Rien de nouveau », parce qu'elle ne parle que des mentions et des réponses. La carte de la démo, dans la liste, ne montre rien non plus. Pour les trouver, il faut ouvrir chaque démo.
- **À faire, sans nouvelle page.**
  - **Carte et ligne de la démo.** Une pastille avec l'icône Lucide `message-square` et le nombre de commentaires ouverts, par exemple « 3 ». Son nom accessible est « 3 commentaires ouverts ». Rien quand il n'y en a aucun.
  - **Filtre de la liste.** « Avec commentaires ouverts » s'ajoute aux filtres existants.
  - **Clic sur la pastille.** Il ouvre l'éditeur avec le panneau des commentaires déplié, sur le premier commentaire ouvert.
- **Ce qui ne change pas.** La cloche garde sa règle (mentions et réponses). C'est la bonne, pour ne pas noyer les auteurs.
- **Recette.** Une démo avec 3 commentaires ouverts et une sans commentaire. La pastille et le filtre sont justes, et le clic mène au premier commentaire. En 1440 px et en 390 px, en clair et en sombre.

### P3

**RE-03 — Apprenants, colonne Statut serrée.**
« Quiz non validé », « Tentatives épuisées » et « Accorder une tentative » s'empilent sur quatre lignes, et le lien se coupe en deux. La pastille doit rester sur une ligne. La phrase et le lien passent dans le menu ⋯ de la ligne (« Accorder une tentative »). Le détail reste lisible au survol et au focus de la pastille.

**RE-04 — Leads de l'espace sans recherche.**
Les Leads d'une démo ont « Rechercher un e‑mail ». L'onglet Leads de l'Analytics de l'espace ne l'a pas. Il faut le même champ, à gauche des filtres.

**RE-05 — Export : retour à vérifier.**
Le texte « Fichier téléchargé. Il n'est pas conservé sur nos serveurs. » existe. Mais après « Exporter » dans l'onglet Leads, ma capture ne montre ni message ni choix de format. C'est à vérifier : le message doit s'afficher, avec le nombre de lignes, par exemple « 1 lead exporté ».

## Non couvert

- **Fiche détaillée d'un apprenant.** Mon clic a visé la case de la ligne : la fiche n'a pas été vue. Elle a des tests à elle (`learners.e2e.cjs`).
- **Alertes et Temps réel**, dans le menu « Plus ».

## Recette de RE-01 à RE-05 — 591a9ecb (26/12)

Test responsable-equipe : 25 vérifications en clair et 25 en sombre. Les captures sont relues en 1440 px et en 390 px.

- **RE-01, conforme.**
  - En 390 px, les apprenants sont en cartes : nom, adresse sur sa ligne, formation, barre et %, « Score au quiz : 90 % », « il y a 10 j ». Le statut est en haut à droite, avec ⋯, et la case à gauche.
  - Les actions groupées (Relancer, Exporter, Désélectionner) sont en tête.
  - « Trier par : Apprenant » remplace les en-têtes : accepté. Le tri suit l'alphabet français : bien.
- **RE-02, conforme.**
  - La pastille `message-square` « 3 » s'affiche sur la carte et sur la ligne de la démo.
  - Le filtre est un bouton à icône avec infobulle « Avec commentaires ouverts » en 1440 px, et du texte dans « Filtres » en 390 px. Il n'apparaît que s'il y a des commentaires ouverts : accepté.
  - Le clic ouvre l'éditeur sur le plus ancien commentaire de la première étape qui en a : accepté.
- **RE-03, conforme.** Les tentatives restantes ou épuisées s'affichent au survol et au focus de la pastille, et sont lues par les lecteurs d'écran.
- **RE-04, accepté.** « Rechercher un e‑mail » est là, et le fichier des leads suit la recherche. En 1440 px, « Ajouter un filtre » passe sur une deuxième ligne : accepté tel quel. La barre reste lisible, et la recherche passe avant.
- **RE-05, conforme.** « 2 leads exportés » s'affiche, avec l'équivalent pour Sessions et Démos, et « Fichier téléchargé. » pour la Vue d'ensemble.

Observation hors lot, P3 : dans l'éditeur en 390 px, un commentaire dont l'auteur n'est plus dans l'espace montre un tiret, et un avatar rouge avec un signe moins. Il faudrait « Ancien membre » et un avatar neutre (initiales grises). Le rouge laisse croire à une erreur. C'est peut-être dû aux données fictives : à vérifier.

**Validé sur 591a9ecb :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 11 h 18 UTC. RE-01 à RE-05 sont clos. « Ancien membre » (P3) a été poussé à part (b6b93da8), et sa recette est faite ci-dessous.

### Recette « Ancien membre » — b6b93da8 (26/12)

Test responsable-equipe : 28 vérifications en clair et 28 en sombre, axe à 0 en 390 px.

Conforme. Une personne retirée de l'espace, dont le compte existe toujours, s'affiche « Ancien membre », avec les initiales « AM » sur fond neutre. Il n'y a plus de rouge ni de tiret. C'est vrai dans l'éditeur, en 1440 px comme en 390 px, en clair comme en sombre.

**Validé sur b6b93da8 :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 11 h 46 UTC. « Ancien membre » est clos.
