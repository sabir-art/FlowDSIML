# Recette r107 + r113 (9f9d267a) et démo HTML guidée en copie fixe (8dedb7cd), 20/12

## r107, sélection multiple dans Mes démos, et r113 « Archiver » : OK avec 1 P2

`demos-selection` : 51 ok à 1440, 40 ok à 390, en clair et en sombre.

Ce qui est conforme :
- **Cases :** elles apparaissent sur toutes les cartes dès la première sélection.
- **Barre :** elle affiche « n démos sélectionnées » et « Tout sélectionner (2) » quand une seule démo est cochée. « Copier les liens » n'apparaît qu'avec des démos publiées. À 390 px, la barre se réduit à « ⋯ » et « Supprimer ».
- **Fenêtre Archiver :** elle prévient pour les démos publiées et dit où les retrouver.
- **Fenêtre Supprimer :** elle liste les démos et dit que les statistiques et les leads sont gardés.
- **Fenêtre Étiquettes :** l'état mixte s'affiche en tiret, et « Appliquer » reste inactif tant que rien ne change.
- **Résultat partiel :** « 1 démo supprimée. 1 refusée : droits insuffisants. » avec « Annuler ». La démo refusée reste seule sélectionnée.

Les 4 écarts du dev sont **validés** :
- une seule action dans le toast ;
- les icônes dans la barre ;
- les toasts au-dessus de la barre ;
- la raison sous le libellé grisé du menu.

### P2 — à 1440 px, la barre recouvre le bas de la colonne Dossiers

La barre est centrée sur toute la zone de contenu, colonne Dossiers comprise. Son bord gauche cache l'entrée « Archives » du bas de cette colonne : on voit l'icône et « A… » sous la barre (`r107-barres.png`).
- **Demande :** quand la colonne Dossiers est affichée, la barre se centre sur la zone de la grille (à droite de la colonne) et ne la recouvre jamais. Sans la colonne, ou sous 1024 px, rien ne change.

![1440 clair : une, deux, Archiver, Supprimer, partiel, Étiquettes](r107-1440-clair.png)
![390 sombre](r107-390-sombre.png)
![Barres à 390 et 1440 px](r107-barres.png)

## Démo HTML guidée en copie fixe (8dedb7cd) : OK

Tests rejoués :
- html-player 34 ok ;
- player-sandbox-vivant 21 ok ;
- l49-rapport 25 ok.

Ce qui est conforme :
- **Démo guidée :** elle montre la copie fixe, dans l'état capturé, et la bulle est ancrée sur l'élément de la copie.
- **Clic à côté de la cible :** la bulle rebondit et aucun message ne s'affiche.
- **Écritures :** aucune ne sort vers le site du client.
- **Sandbox :** il reste vivant.
- **Bande r076 et ligne « n scripts rejoués » :** elles ne s'affichent plus pour une démo guidée, c'est validé (Sandbox seulement).

![Démo guidée en copie fixe](copie-fixe-guidee.png)

### Texte du rappel de l'outil Étape (démo guidée) : à reprendre

Le texte du dev est trop technique (« servie depuis le domaine des contenus ») et trop long. Le remplacer par :
> « Capture HTML : la page telle qu’elle était à la capture, champs vidés et données personnelles remplacées. Vos modifications ne touchent jamais le vrai site. »

### Rebond pour les démos par captures

**Oui**, dans ce lot, avec le même composant et la même règle. C'est déjà décidé dans la spec (3c5d5881).

## Suites — 44c26bf1 et 1a44e984 (20/12)

Tests rejoués :
- demos-selection : 52 ok en clair à 1440, 43 ok en sombre à 390 ;
- player-ux 16 ok, dont « captures : clic hors de l’élément montré, la bulle rebondit, même étape » ;
- player-sandbox-vivant 21 ok.

Ce qui est conforme :
- **Rebond des démos par captures (44c26bf1) :** OK.
- **Rappel de l'outil Étape :** OK, c'est mon texte.
- **Barre à 390 px :** OK. Une ligne de 56 px : « 2 sélectionnées », « Supprimer », « ⋯ » et la fermeture.
- **Barre à 1440 px avec la colonne :** elle ne recouvre plus la colonne Dossiers, et « Archivées » est visible.

![Barre à 1440 avec la colonne, et à 390](r107-barres-v2.png)

### Décision — la barre reste sur une ligne, le surplus passe dans « ⋯ »

Sur deux lignes, la barre est lourde : « Copier les liens » et « Supprimer » tombent seuls à la ligne, avec la croix isolée à droite. On ne passe pas non plus aux icônes seules, qui seraient moins lisibles et moins accessibles. Règle :
- La barre tient **toujours sur une ligne**, dans la largeur de la liste.
- **Toujours visibles :** le compteur, « Supprimer » et la fermeture.
- Les autres actions gardent **icône et libellé**. Celles qui ne tiennent pas passent dans « ⋯ », de la moins utilisée à la plus utilisée :
  1. Copier les liens ;
  2. Déplacer vers… ;
  3. Dupliquer ;
  4. Étiquettes ;
  5. Archiver.
- **Ordre affiché :** compteur, actions visibles, « ⋯ » s'il sert, séparateur, « Supprimer », fermeture.
- « ⋯ » porte `aria-label="Autres actions"`. Le menu reprend les libellés et les icônes des boutons.
- C'est la même logique qu'à 390 px, où tout sauf « Supprimer » est déjà dans « ⋯ ».

## Barre sur une ligne — 977fdc38, f91e00bc, bddc7beb (20/12) : OK

`demos-selection` : 52 ok à 1440, 43 ok à 390, en clair et en sombre.

Ce qui est conforme :
- La barre fait une ligne de 56 px, dans la largeur de la liste. À 1440 px avec la colonne, « Déplacer vers… » et « Copier les liens » passent dans « ⋯ », comme prévu.
- Le compteur, « Supprimer » et la fermeture restent toujours visibles.
- « Tout sélectionner » est le dernier replié, et il se place en tête du menu, suivi d'un filet.

**Case de 18 px :** l'écart est validé. COMP-01 (taille du système) prime. Toute la pastille de 32 px coche la démo, ce qui dépasse le minimum de 24 px de WCAG 2.5.8. Pas d'exception à demander.

### P3

- Le séparateur entre « ⋯ » et « Supprimer » ne se voit pas : il manque le filet de 1 px `--fd-color-border` prévu dans l'ordre affiché. On le voyait dans la version d'avant, entre « Copier les liens » et « Supprimer ».

![Barre sur une ligne, 1440 clair et sombre](r107-barre-une-ligne.png)

## 20e034f1 et fd3be2bb : OK, r107 est clos

- **Séparateur (20e034f1) :** `demos-selection` passe à 52 ok en clair et en sombre à 1440. Le contrôle « séparateur visible avant Supprimer, 1 × 24 px » passe aussi. À l'œil, le filet se voit dans les deux thèmes.
- **Espaces insécables (fd3be2bb) :** « Supprimer n démos ? » et « Archiver n démos ? » ont maintenant U+202F avant le « ? ». OK.
