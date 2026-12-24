# Zone 4 — Centre de formation, Apprenants et formations (24/12)

Version : `claude/dev-mvp` fd3be2bb, sur le banc avec le faux Supabase.

Écrans testés :
- Centre de formation, en brouillon et sans formation ;
- Apprenants, vide ;
- éditeur d'une étape « Avant / Après » ;
- lecteur d'une formation, avec le glossaire et la bascule Avant / Maintenant.

Tests rejoués, en clair et en sombre : learners-manage 24 ok, formation-player 24 ok, formation-editor 30 ok. Le walker ne relève aucune erreur JS ni débordement.

## Ce qui marche bien

- **Guide du Centre en 3 étapes :** l'étape à faire est mise en avant (« À faire maintenant », « Créer une formation »). Le bouton « Publier le centre » est désactivé, et sa raison est dite à côté : « Créez une formation pour publier ».
- **Glossaire du lecteur :** un tiroir avec recherche. L'« ancien terme » est barré, avec sa définition. C'est parlant pour un changement d'outil.
- **Avant / Maintenant dans le lecteur :** deux écrans côte à côte, avec une étiquette au-dessus de chacun et la note sous les captures.

## Constats

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| R109-Z4-01 | **P2** | Éditeur, réglages d'une étape « Avant / Après » (1440 px) | La colonne des réglages est trop étroite pour ses deux colonnes internes (libellé à gauche, champ à droite) : <ul><li>« Libellés » : champs Avant et Après de 40 px, on lit « Av » et « Nc » ;</li><li>vignette « Image in… » recouverte par « Changer » ;</li><li>alerte « Cette image n’est pas vérifiée… » coupée en une colonne d'un mot par ligne ;</li><li>notes « Avant » et « Nouvel outil » coupées.</li></ul> | Dans cette section, le libellé passe **au-dessus** du champ, qui prend toute la largeur. Cela vaut pour Capture « Avant », Capture « Maintenant », Libellés et Note sous les captures. Le nom du fichier passe sous la vignette, et « Changer » à droite sur sa propre ligne. L'alerte prend toute la largeur de la colonne. Il faut vérifier aussi les autres sections à deux colonnes de cette colonne. |
| R109-Z4-02 | **P2** | Apprenants vide | C'est la même règle que R109-Z1-01. L'état vide « Aucune formation pour l’instant » n'a pas d'action : il faut remonter à « Gérer les formations », en haut. | L'état vide porte « Créer une formation » (primaire), qui ouvre la même fenêtre que « Gérer les formations ». La section Sections du Centre vide suit la même règle. |
| R109-Z4-03 | P3 | Apprenants | « Exporter CSV » est actif avec 0 apprenant. | Le bouton est désactivé tant qu'il n'y a aucun apprenant. La raison est dite en info-bulle : « Aucun apprenant à exporter ». |
| R109-Z4-04 | P3 | Apprenants à 390 px | Les onglets sont coupés net (« Pilotage par stru… »). | C'est la même correction que R109-Z1-07 : un fondu au bord, et l'onglet actif ramené dans la vue. |
| R109-Z4-05 | P3 | Centre › Pied de page, type Centre de formation | L'aide dit « Affiché « Accessibilité : non évaluée » tant qu’aucun audit n’a été fait ». En type Catalogue, l'aide dit que « Non évaluée » s'affiche « non conforme ». Le même réglage affiche deux règles. | Une seule règle pour les deux types, celle du RGAA retenue au Catalogue : « non évaluée » s'affiche « Accessibilité : non conforme ». La même aide aux deux endroits. |
| R109-Z4-06 | P3 | Centre de formation (2 870 px de haut à 1440) | 8 cartes l'une sous l'autre. Pour aller au Pied de page ou à l'Accès, il faut tout faire défiler. | Un sommaire collant dans la colonne de l'aperçu, sous l'aperçu : Type, Adresse, Identité, Style, Sections, Pied de page, Accès. Chaque lien amène à sa carte. |

![Réglages Avant / Après écrasés](captures/z4-avant-apres-reglages.png)
![Apprenants vide](captures/z4-apprenants.png)
![Centre de formation, 1440](captures/z4-centre-1440.png)
![Formation : éditeur, glossaire, zones vides, lecteur Avant / Maintenant](captures/z4-formation.png)

## Choix UX faits seul

- **Z4-01 :** le libellé passe au-dessus du champ dans les réglages étroits. On ne pousse pas la colonne à droite.
- **Z4-05 :** la règle du Catalogue (« non conforme ») devient celle des deux types, car c'est celle du RGAA.
