# Passage administrateur d'espace — 26 décembre 2026

Demande du chef : faire le parcours de l'administrateur d'espace. On regarde l'équipe et les invitations, les rôles et droits, les règles de partage et « mettre en conformité », et le suivi des démos de l'équipe. On regarde aussi les Leads de l'espace, l'offre et ses limites, puis la suppression d'un membre ou de l'espace.

Méthode : branche `claude/dev-mvp` à bb856c3a, faux Supabase, données fictives (Acme, `@acme.example`). Écrans en 1440 et 390 px, clair et sombre. Tests repris (tous verts) : invitation-admin, regles-partage, members.

Planches :

- `planche-retrait-membre.png` : menu ⋯ d'un membre, puis le dialogue « Retirer Bruno Petit ? ».
- `planche-suppression-limite.png` : zone de danger, « Supprimer « Acme » ? », la liste des démos à 3 sur 3, puis la fenêtre Publier à la limite.
- `planche-390.png` : Équipe et Utilisation en 390 px.

## Ce qui est conforme

- **Équipe complète (offre gratuite, 2 places).** Le texte dit : « 1 membre et 1 invitation sur 2 places : l'espace est complet. Retirez un membre ou une invitation, ou demandez plus de places à la DSI. » Il est suivi du lien « Voir l'utilisation ». Le bouton Inviter est inactif. Clair.
- **Invitations.** Le dialogue indique les places restantes. L'invitation affiche son état (Envoyée, expiration). Le menu ⋯ permet de copier le lien, de renvoyer ou de retirer.
- **Rôles.** Le menu ⋯ d'un membre montre les rôles, avec une coche sur le rôle actuel, puis « Retirer de l'espace » en rouge, séparé. La bulle « Rôle ? » renvoie au tableau des droits.
- **Règles de partage et « mettre en conformité ».** Les écrans L27 sont conformes en clair et en sombre.
- **Utilisation.** Les jauges sont lisibles. Le texte dit « Aucun paiement : pour aller au-delà, faites une demande à la DSI ». `/settings/plans` mène bien à Utilisation.
- **Analytics de l'équipe.** L'onglet Démos et la liste des démos de l'espace sont lisibles en clair et en sombre.
- **Leads.** Le tableau en 1440 et les cartes en 390 sont lisibles, avec la case « Tout sélectionner » et Exporter.
- **Retrait d'un membre.** Le dialogue dit ce que deviennent ses démos : « Les démos qu'il ou elle a créées restent dans l'espace, sans changement. » La réponse est la bonne (voir AD-03 pour la forme).
- **Suppression de l'espace.** Il faut saisir le nom de l'espace, et le bouton reste inactif tant qu'il n'est pas saisi. Le fondu à demi transparent noté plus tôt (PRM-06) était une capture prise pendant l'ouverture : une fois ouvert, le dialogue est opaque.

## Liste priorisée pour le dev principal

### P1

**AD-01 — Suppression de l'espace : proposer d'exporter les leads avant.**
Le dialogue efface les leads pour de bon (« 1 lead »), sans proposer de les garder. Pour un administrateur, c'est la seule perte de données sans retour du parcours.
À faire :

- Quand l'espace a au moins un lead, ajouter sous le texte une ligne : « Gardez une copie : Exporter les leads (CSV) ». Le lien lance l'export existant de l'onglet Leads, sur tout l'historique. Le dialogue reste ouvert.
- Sans lead, ne rien ajouter.

Recette : faux Supabase avec 1 lead ; la ligne apparaît et le CSV est téléchargé. Avec 0 lead, la ligne est absente.

### P2

**AD-02 — Suppression de l'espace : une phrase au lieu d'une liste d'un seul point.**
Aujourd'hui le dialogue montre une puce seule en minuscule (« les 2 démos, leurs statistiques et 1 lead »), puis « Cette action est définitive. ». Il ne dit rien des membres, alors que la zone de danger le dit.
Texte cible (la clé `deleteBodyCounts` existe déjà) :
« Cette action est définitive : 2 démos, leurs statistiques et 1 lead seront supprimés. Les 2 membres perdent l'accès. »
Accord du nombre : « 1 membre perd l'accès ». La ligne « Exporter les leads » d'AD-01 vient juste après.

**AD-03 — Retrait d'un membre : nommer ses démos, sans « il ou elle ».**
Texte cible : « Bruno perdra l'accès à l'espace. Ses 3 démos restent dans l'espace, sans changement. »

- 1 démo : « Sa démo reste dans l'espace, sans changement. »
- 0 démo : « Bruno perdra l'accès à l'espace. »
- Si le compte des démos par auteur n'est pas disponible sans nouvel appel lourd, garder la phrase actuelle et remplacer seulement « qu'il ou elle a créées » par « créées par Bruno ».

**AD-04 — Équipe en 390 px : montrer le rôle dans chaque carte.**
En 390, la colonne Rôle disparaît. Pour un membre, il faut ouvrir le menu ⋯ pour voir son rôle. Pour une invitation, le rôle n'est visible nulle part.
À faire : sous le nom (ou l'adresse, pour une invitation), ajouter une ligne secondaire avec le rôle, par exemple « Éditeur » ou « Lecteur · expire le 5 janv. ». Le texte est en gris secondaire, sans pastille.

**AD-05 — Publier à la limite de l'offre : la limite d'abord, le reste en retrait.**
À 3 démos publiées sur 3, la fenêtre Publier affiche bien la limite en haut, et le bouton Publier est inactif. Mais elle montre encore « À compléter », le choix d'accès et les vérifications, alors qu'on ne peut pas publier.
À faire quand la limite est atteinte :

- garder le bandeau de limite, avec « Voir l'utilisation » ;
- masquer le choix d'accès et « À compléter » ;
- remplacer le bouton Publier inactif par « Voir mes démos publiées », qui ouvre la liste filtrée sur Publiées. C'est là qu'on dépublie.

Le bouton secondaire reste Annuler. En 390, même ordre.

### P3

**AD-06 — Prévenir avant la limite.**
La liste des démos ne dit rien à 3 sur 3. Ajouter « 3 sur 3 » dans la pastille de filtre « Publiées » (par exemple « Publiées · 3 sur 3 ») quand l'offre fixe une limite. Rien sur les offres sans limite.

**AD-07 — Analytics en 390 px : barre d'onglets et Exporter.**
Quand l'onglet Leads est actif, la barre défile et coupe « Vue d'ensemble » (« e d'ensemble »), sans signe qu'on peut défiler. Ajouter le fondu de bord déjà utilisé ailleurs pour les barres qui défilent. Par ailleurs, Exporter passe seul sous « 30 jours ». Le placer sur la ligne de « Filtres », aligné à droite.

**AD-08 — Utilisation : date de remise à zéro.**
Avec les données fictives, on lit « Remise à zéro le 1er décembre » le 26 décembre. Vérifier avec de vraies données que `renewsOn` donne bien le mois suivant (1er janvier). Si c'est seulement la donnée fictive, rien à faire.

## AD-09 — Transfert de propriété (décision du chef, 26 déc.)

À faire après AD-01 et les P2. Le dev l'ajoute à decisions-autonomes.

Aujourd'hui l'entrée existe dans `Members.tsx`, mais elle est cachée (`SHOW_SOON`), avec l'icône Star.

### Qui la voit

- Seul le **propriétaire** la voit, dans le menu ⋯ d'un **membre** de l'équipe.
- Elle n'apparaît pas pour une invitation en attente, ni sur sa propre ligne.
- Un administrateur ne voit pas l'entrée.

### L'entrée dans le menu

Elle se place après les rôles et le séparateur, avant « Retirer de l'espace ».

- Libellé : « Transférer la propriété ». Icône Lucide `Crown` (au lieu de `Star`).
- **Membre administrateur** : l'entrée est active.
- **Éditeur ou lecteur** : l'entrée est inactive (grisée, `aria-disabled`), avec une ligne secondaire sous le libellé : « Nommez d'abord ce membre administrateur ». Les rôles sont juste au-dessus dans le même menu, donc la marche à suivre est à portée.
- En 390 px, c'est le même menu en feuille, avec le même texte.

### La fenêtre de confirmation (MODAL-01, composants.md §19)

- Tuile d'icône `Crown`, aux couleurs neutres prune (ce n'est pas une suppression).
- Titre : « Transférer la propriété à Bruno Petit ? »
- Texte, trois phrases courtes :
  1. « Bruno Petit devient propriétaire de l'espace « Acme ». »
  2. « Vous devenez administrateur : vous gardez l'accès, mais vous ne pourrez plus supprimer l'espace ni le transférer. »
  3. « L'offre de l'espace et sa facturation suivent le nouveau propriétaire. »
- Champ : « Saisissez **Acme** pour confirmer ». C'est le même motif que la suppression de l'espace : même composant, même comportement, insensible aux espaces en début et en fin.
- Boutons : « Annuler » (secondaire) et « Transférer la propriété » (principal prune, pas rouge). Le bouton principal reste inactif tant que le nom saisi ne correspond pas.
- Pendant l'envoi : le bouton montre « Transfert… » et la fenêtre ne se ferme pas.

### Après

- Message : « Bruno Petit est maintenant propriétaire de l'espace. »
- Le tableau se met à jour sans recharger la page :
  - Bruno affiche Propriétaire ;
  - vous affichez Administrateur, avec « Vous » ;
  - le bas de la barre latérale affiche « Administrateur ».
- La zone de danger de Général disparaît pour l'ancien propriétaire, parce que la suppression est réservée au propriétaire.
- En cas d'échec, l'erreur s'affiche dans la fenêtre (« Le transfert n'a pas abouti. Réessayez. »), et rien ne change.

### Recette

Faux Supabase : Alice est propriétaire, Bruno éditeur, Chloé administratrice (`@acme.example`).

1. Pour Bruno, l'entrée est inactive avec la raison. Pour Chloé, elle est active.
2. Le bouton reste inactif tant que le nom saisi n'est pas « Acme ».
3. Après le transfert : Chloé est Propriétaire, Alice est Administrateur, le message s'affiche et la zone de danger a disparu.
4. Connecté en Chloé (administratrice, avant le transfert), l'entrée est absente.
5. Tout cela en 1440 et 390 px, en clair et en sombre.

## Recette du lot AD-01 à AD-09 — eabc7861..a209d8dc (26/12)

Test administrateur-espace : tout passe en clair et en sombre, axe 0 violation, aucune erreur JS. plan-01 passe aussi (AD-05). Captures relues en 1440, 390 et 320 px, plus une capture de la fenêtre Publier à la limite.

- **AD-01, conforme.** « Gardez une copie : Exporter les leads (CSV) » apparaît sous le texte, et la fenêtre reste ouverte. Sans lead, la ligne est absente. Le fichier contient aussi les leads des démos en corbeille, avec un champ par colonne : c'est un bon choix, puisque la suppression les efface aussi.
- **AD-02, un accord à corriger.** Sans lead, le texte dit « 2 démos et leurs statistiques seront supprimés ». Il faudrait « supprimées », mais avec des leads le masculin est juste. Pour ne plus dépendre de l'accord, la phrase devient : « Cette action est définitive et supprime {{what}}. ». Par exemple : « Cette action est définitive et supprime 2 démos, leurs statistiques et 2 leads. » Pour les clés `deleteBodyCounts_one` et `_other`, la même phrase convient. Le reste est conforme : une seule phrase, puis « Les 2 membres perdent l'accès. »
- **AD-03, conforme.** Les cas 0, 1 et 3 démos, et la phrase de repli si le compte échoue.
- **AD-04, conforme.** Le rôle s'affiche sous le nom en 390 px, avec « Lecteur · expire le 5 janv. » pour une invitation. Pas de défilement horizontal, et en 1440 px le rôle reste dans sa colonne.
- **AD-05, conforme avec un écart accepté.** Le bandeau de limite est en tête, le choix d'accès et « À compléter » sont masqués, et « Voir mes démos publiées » a le focus et ouvre la liste filtrée. Les « Vérifications » restent visibles : j'accepte, elles ne gênent pas et servent pour plus tard.
- **AD-06, conforme, avec une limite acceptée.** « Publiées · 3 sur 3 » ne s'affiche que si la liste montre toutes les démos publiées de l'espace. Le cas « 2 démos et 1 Sandbox publiés » n'est pas prévenu dans la liste. On ne change rien : la fenêtre Publier le dit au moment utile (AD-05), et un autre texte compliquerait la pastille pour un cas rare.
- **AD-07, conforme.** Le fondu de bord est là, et « Filtres », la période et « Exporter » tiennent sur une ligne en 390 px. En 320 px, « Exporter » passe dessous, à droite : c'est accepté.
- **AD-08, corrigé.** Avec le fuseau de New York, la page affiche « Remise à zéro le 1er janvier ».
- **AD-09, conforme, avec deux écarts acceptés.**
  - Le rôle s'affiche « Admin », comme partout. Le texte de la fenêtre garde « vous devenez administrateur », en phrase.
  - En 390 px, c'est un menu flottant et non une feuille, puisqu'il n'a que 5 entrées.
  - L'entrée est inactive pour un éditeur, avec la marche à suivre, et active pour un administrateur. Elle n'apparaît ni sur sa propre ligne, ni pour une invitation, ni pour un administrateur connecté.
  - La fenêtre a l'icône `Crown` en prune, un titre et trois phrases, un bouton prune inactif avant la saisie, et les espaces autour du nom sont ignorés.
  - En cas d'échec, l'erreur s'affiche dans la fenêtre et rien ne change. Après le transfert, un message s'affiche, le tableau et le bas de la barre latérale se mettent à jour, le focus va au menu de sa propre ligne, et la zone de danger disparaît.

**Validé sur 500c4c65 :** CI verte (15 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 4 h 37 UTC. AD-02 est corrigé (« Cette action est définitive et supprime … »), et AD-04 et AD-09 suivent les arbitrages ci-dessous (vérifiés en local). AD-01 à AD-09 sont clos.

### Arbitrages après la recette (26/12, 3 h 30)

- **AD-09, 3e phrase.** La règle L48-A interdit le mot « facturation » dans l'application, et il n'y a pas de facturation aujourd'hui. La phrase devient : « L'offre de l'espace suit le nouveau propriétaire. » La règle prime sur le mot de la décision, et le sens reste le même.
- **AD-04, ligne secondaire en 390 px.** Sous 768 px, la ligne sous le nom **passe à la ligne au lieu d'être coupée** : pas de points de suspension, au plus 2 lignes. Ainsi « Éditeur · service indisponible » et « Lecteur · renvoi demandé à 02:11 » se lisent en entier, au doigt, sans infobulle et sans texte raccourci propre au téléphone. La carte grandit d'une ligne dans ces cas rares. Au-dessus de 768 px, rien ne change, puisque la raison est dans sa colonne.
