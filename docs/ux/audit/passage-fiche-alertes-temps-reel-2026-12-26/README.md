# Passage « fiche d'un apprenant, Alertes, Temps réel » — 26 décembre 2026

Demande du chef : ce que le passage « responsable d'équipe » n'avait pas couvert. Écrans vus en 1440 et 390 px, en clair et en sombre.

## Méthode

- **Version testée.** `claude/dev-mvp` à b6b93da8, avec le faux Supabase et l'offre Enterprise.
- **Données fictives.**
  - Apprenants : `learners-data.cjs`.
  - Temps réel : jeu de données d'`analytics-avance` (7 visiteurs).
  - Deux alertes : « Nouveau lead », active, et « Taux de complétion sous 40 % », en pause.
- **Planches.**
  - `planche-1440.png` : fiche, fiche en bas, Alertes, Nouvelle alerte, Temps réel.
  - `planche-390.png` : les mêmes écrans en 390 px.
  - `planche-sombre.png` : fiche, Alertes et Temps réel en sombre.
  - `fiche-390-ouverture.png` : la fiche à l'ouverture, en 390 px.

## Ce qui est conforme

- **Fiche d'un apprenant (1440 px).**
  - Le panneau de droite montre le nom, l'adresse, la structure, l'origine et le statut.
  - On y trouve aussi le choix de la structure, les formations suivies avec leur progression, le quiz avec le détail des tentatives, et l'activité datée.
  - La note sur la vie privée est en bas.
  - Le pied du panneau garde « Relancer par e‑mail », « Accorder une tentative », « Exporter ses données » et « Supprimer ses données ». La suppression est en rouge et à part.
- **Alertes.**
  - La liste montre le titre, la portée, le canal et la fréquence, avec le statut « Active » ou « En pause » et un interrupteur.
  - La fenêtre « Nouvelle alerte » propose Quand, Démo, Segment, puis Prévenir par (app, Webhook, Slack, avec « Configurer dans Intégrations ») et la fréquence. Elle explique le regroupement des alertes.
  - En 390 px, la fenêtre passe en pleine page et la fréquence devient une liste.
- **Temps réel.**
  - Le filtre « Toutes les démos », « En direct · actualisé à l'instant » avec la pause, et Exporter.
  - 4 tuiles, « Sur les démos maintenant » (visiteur, démo, étape, depuis) et le fil d'activité.
  - La phrase sur l'adresse IP non conservée est présente.
  - En 390 px, les tuiles sont en 2 × 2 et le tableau tient en 3 colonnes.
- **Thème sombre.** La fiche, les Alertes et le Temps réel sont conformes.

## Liste priorisée pour le dev principal

### P1

**FA-01 — Fiche d'un apprenant en 390 px : la barre de l'application cache son en-tête.**

- **Ce qu'on voit.** La fiche s'ouvre en pleine page, à partir de `top: 0`. La barre du haut de l'application (`header.topbar`) passe par-dessus : le nom de l'apprenant et le bouton Fermer ne se voient pas. On ne lit que le bas de l'en-tête, c'est-à-dire l'adresse et « Quiz non validé ». La personne ne sait pas de qui il s'agit, et ne trouve pas comment fermer. Voir `fiche-390-ouverture.png`.
- **À faire.** En 390 px, la fiche passe au-dessus de la barre de l'application. Elle prend la couche des fenêtres (MODAL-01), comme les autres feuilles pleine page, par exemple « Nouvelle alerte ». Le nom et « Fermer » sont visibles dès l'ouverture, et l'en-tête de la fiche reste fixe quand on fait défiler son contenu.
- **Recette.** En 390 px, en clair et en sombre :
  - le nom et le bouton Fermer sont visibles à l'ouverture, et rien ne les recouvre (`elementFromPoint` sur le titre renvoie la fiche) ;
  - le focus va au titre ;
  - « Échap » et Fermer rendent le focus à la ligne de l'apprenant.

### P3

**FA-02 — Fiche, textes de l'activité et du quiz.**
- « 3 tentative(s) sur 3 » devient « 3 tentatives sur 3 », au pluriel correct : « 1 tentative sur 3 ».
- « Quiz « Quiz final » non réussi (55 %) » devient « « Quiz final » non réussi (55 %) ». Le mot « Quiz » est déjà dans le titre du module.
- Les points de l'activité ont tous la même couleur. Le type se lit mieux avec une icône Lucide de 12 px : `circle-check` pour terminé, `circle-x` pour non réussi, `user-check` pour identifié. Le texte ne change pas.

**FA-03 — Temps réel, fil vide à côté de 7 visiteurs.**
Avec 7 visiteurs en ce moment, le fil dit « Rien dans la dernière heure ». C'est peut-être dû aux données fictives (le jeu de données n'a pas de `feed`). À vérifier avec de vraies données : le fil doit montrer les entrées des visiteurs présents.

## Non couvert

Les Segments et les Sondages et tests, dans le menu « Plus ».

**FA-03, réponse du dev (26/12) :** c'était bien les données fictives. La base remplit le fil (test pgTAP), et le faux Supabase est complété. Le point est clos.

## Recette de FA-01 et FA-02 — 04799d43 (26/12)

- **FA-01, conforme.**
  - En 390 px, la fiche passe au-dessus de la barre de l'application. Le nom, l'adresse et « Fermer » sont visibles dès l'ouverture, en clair et en sombre.
  - Le focus va au titre, et `elementFromPoint` sur le titre renvoie bien la fiche. En 1440 px, rien ne change.
  - Choix du dev acceptés : pas de coins arrondis en pleine page, et l'en-tête défile avec le reste quand l'écran fait moins de 480 px de haut.
- **FA-02, conforme.**
  - On lit « 3 tentatives sur 3 » et « « Quiz final » non réussi (55 %) », avec la forme « « … » réussi (…) » par symétrie.
  - Les icônes sont `circle-x`, `circle-check` et `user-check`.
  - Un module ouvert, un formulaire et une relance gardent le point : accepté. Ce sont des faits neutres, et le point les distingue bien des résultats.

**Validé sur 04799d43 :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 12 h 38 UTC. FA-01 et FA-02 sont clos.

## Relectures demandées par le dev (26/12)

- **Note de « Flou ou masque » (`editor.blur.info`)** : acceptée telle quelle. Elle est juste et dit quoi faire pour une donnée sensible.
- **Aide intégrée** (flouter-donnees, membres-roles, lire-statistiques, partager-lien, ranger-demos, modifier-etape, capturer-html) : textes justes et clairs, avec une correction.
  - *ranger-demos, « Démos à republier », étape 1* : le bouton dit le nombre (« Voir les 2 démos », ou « Voir la démo »). L'aide devient : « Cliquez sur le bouton **Voir les démos** du bandeau (il donne leur nombre). »
  - *capturer-html* : la phrase sur le Sandbox (« garde les scripts de la page… isolée… ne modifie rien dans votre logiciel ») est juste si elle décrit bien la page vivante. Le dev la confirme, puisqu'il l'a écrite d'après le code.
- **Message après une relance** (`doneSkipped_one`, `doneSkipped_other`) : il ne doit plus avoir de « (s) ». Le nombre d'apprenants non relancés est un second nombre, qui a besoin de sa propre forme au singulier et au pluriel.

  | Cas | Texte |
  | --- | --- |
  | 1 non relancé | Relance préparée pour 3 apprenants. 1 apprenant n'a pas été relancé : relancé il y a moins de 72 h, ou sans adresse e‑mail. |
  | plusieurs non relancés | Relance préparée pour 3 apprenants. 2 apprenants n'ont pas été relancés : relancés il y a moins de 72 h, ou sans adresse e‑mail. |
  | 1 relancé | Relance préparée pour 1 apprenant. … (même seconde phrase) |

**Recette 6dfb16ec :** le message de relance et l'aide (ranger-demos, capturer-html) sont conformes aux textes ci-dessus. **Validé sur 6dfb16ec :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 13 h 27 UTC.
