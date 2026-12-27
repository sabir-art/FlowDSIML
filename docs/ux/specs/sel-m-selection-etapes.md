# SEL-M — Sélectionner plusieurs étapes dans la liste

27/12/2026 · UX · programmé par le chef pour le dev principal, après « Page interactive ». Suite de P2-3 (masquer) et d'AG3-6 (corbeille), qui ont laissé de côté les actions sur plusieurs étapes.

Règles communes : textes en français, icônes Lucide seulement, clair et sombre, éditeur sur ordinateur seulement, chaque action au clavier.

## 0. Ce qui existe aujourd'hui (main)

- La liste est une `<ol>` de boutons `.step`. L'étape ouverte sur le canevas porte `aria-current="step"`.
- **Clavier :**
  - les flèches changent d'étape ;
  - Espace saisit l'étape pour la déplacer, puis la flèche la déplace, et Espace ou Échap la pose ;
  - Alt + flèche la déplace directement ;
  - Ctrl C, X, V, D, Ctrl Maj H et Suppr agissent sur l'étape qui a le focus.
- Chaque ligne a aussi un bouton « Lire depuis ici » et un menu ⋯. Une ligne ne peut donc pas devenir une `option` de `listbox` : on garde les boutons.

## 1. Principe

- **La sélection est distincte de l'étape ouverte.** Sélectionner ne change pas le canevas. Le canevas montre toujours l'étape courante.
- **La sélection se voit par une case à cocher dans chaque ligne,** comme dans une boîte mail. La case donne une sémantique native (« Sélectionner l’étape 4 »), sans détourner `aria-selected`.
- **Ce qu'on peut sélectionner :** les étapes seulement.
  - Ni l'écran de fin (« Merci ! »), qui ne se supprime pas.
  - Ni les formulaires placés entre deux étapes.
  - En lecture seule et quand la liste est réduite en pastilles : pas de sélection.

## 2. La case à cocher

- **Place :** à gauche du numéro, à la place de la poignée `grip-vertical`. La poignée reste au survol quand rien n'est sélectionné.
- **Visibilité :**
  - au repos, la case n'apparaît qu'au survol de la ligne ou quand la ligne a le focus ;
  - dès qu'une étape est sélectionnée, toutes les cases restent visibles.
- **Nom accessible :** « Sélectionner l’étape 4 : Écran 4 ». Pour une étape masquée : « Sélectionner l’étape 4 : Écran 4, masquée ».
- **Taille :** la case standard du système de design, 18 × 18 px (contrôle des contrôles natifs), dans une cible de 24 × 24 px au moins. Corrigé le 27/12 : la première version disait 16 px, ce qui contredisait le système de design.
- **Ligne sélectionnée :** fond `--fd-color-primary-soft` et case cochée. On n'ajoute ni barre colorée à gauche ni nouvelle bordure : la bordure de l'étape courante reste la seule.

## 3. Sélectionner

### À la souris
- **Clic sur la case :** coche ou décoche, sans ouvrir l'étape.
- **Ctrl + clic** (⌘ + clic sur Mac) sur une ligne : coche ou décoche cette étape, sans ouvrir l'étape.
- **Maj + clic :** sélectionne la plage depuis la dernière étape cochée (l'ancre) jusqu'à celle-ci.
- **Clic simple :** ouvre l'étape, comme aujourd'hui, et **ne touche pas** à la sélection.

### Au clavier (focus sur une ligne)
- **Maj + ↑ / ↓ :** étend la sélection à l'étape au-dessus ou au-dessous, et y met le focus. La première fois, l'étape de départ est sélectionnée aussi.
- **Ctrl + Entrée** (⌘ + Entrée) : coche ou décoche l'étape qui a le focus. Espace reste réservé à la saisie pour déplacer.
- **Ctrl + A** (⌘ + A), quand le focus est dans la liste : sélectionne toutes les étapes sélectionnables.
- **Échap :** vide la sélection. Pendant une saisie pour déplacer, Échap pose d'abord l'étape, comme aujourd'hui.
- **La case elle-même** est atteinte par Tab dans la ligne, comme « Lire depuis ici » et ⋯, et Espace la coche.
- Ces raccourcis s'ajoutent à la fenêtre des raccourcis, rubrique « Liste des étapes ».

## 4. La barre de sélection

Elle apparaît dès qu'**au moins une étape** est cochée. Elle prend la place de « Ajouter une étape », en haut de la liste, sans décaler les lignes : même hauteur, et elle colle en haut au défilement.

| Élément | Texte | Icône | Remarque |
| --- | --- | --- | --- |
| Compteur | « 3 étapes sélectionnées » (« 1 étape sélectionnée ») | — | `aria-live="polite"` sur ce texte seulement |
| Masquer | « Masquer » | `eye-off` | Voir §5.1 |
| Afficher | « Afficher » | `eye` | Seulement si au moins une étape cochée est masquée |
| Supprimer | « Supprimer » | `trash-2` | Bouton de danger, discret. Voir §5.2 |
| Fermer | — | `x` | Nom accessible : « Tout désélectionner (Échap) » |

- **Nom accessible des boutons :** « Masquer les 3 étapes », « Afficher les 3 étapes », « Supprimer les 3 étapes ». À l'écran, on garde le verbe seul.
- **Région :** `role="toolbar"` et `aria-label="Étapes sélectionnées"`. Les flèches gauche et droite passent d'un bouton à l'autre.
- **Clavier :** Ctrl Maj H et Suppr, sur une ligne cochée, agissent sur **toute la sélection**. Sur une ligne non cochée, ils n'agissent que sur cette ligne, comme aujourd'hui.

## 5. Actions groupées

### 5.1 Masquer / Afficher
- **Masquer :** masque toutes les étapes cochées qui ne le sont pas déjà. Toast : « 3 étapes masquées. » · « Annuler ». Ctrl Z annule tout le groupe d'un coup.
- **Afficher :** affiche toutes les étapes cochées masquées. Toast : « 2 étapes affichées. » · « Annuler ».
- **Il reste au moins une étape visible** (règle de P2-3). Si l'action masquerait toutes les étapes visibles, le bouton passe en `aria-disabled="true"`, avec l'infobulle et `aria-describedby` : « Au moins une étape doit rester visible. »
- **La sélection reste en place** après l'action, pour enchaîner.

### 5.2 Supprimer
- **Comportement :** suppression immédiate, sans fenêtre de confirmation (décision du chef pour AG3-6).
- **Un seul toast :**
  - démo jamais publiée : « 3 étapes supprimées. » · « Annuler » ;
  - démo publiée : « 3 étapes supprimées. Encore en ligne jusqu’à la prochaine publication. » · « Annuler ».
- **Une seule ligne d'Historique :** « 3 étapes supprimées », avec « Rétablir les 3 » et « Voir », qui déplie le détail étape par étape. C'est ce que prévoit AG3-6 §3, et la base du groupe est déjà prête.
- **Annulation :** « Annuler » ou Ctrl Z rendent les 3 étapes à leur place, sans laisser de ligne.
- **Rétablissement :** « Rétablir les 3 » les remet à leur place d'origine. Si une partie ne peut plus revenir (délai passé), on rétablit le reste avec un toast : « 2 étapes rétablies sur 3. ».
- **Fenêtre Publier :** « 3 étapes supprimées : elles ne seront plus en ligne · Voir ».
- **Après la suppression :**
  - la sélection est vide ;
  - le focus va sur l'étape qui suivait la dernière supprimée, sinon sur la précédente ;
  - si l'étape ouverte a été supprimée, le canevas ouvre celle qui a le focus.

### 5.3 Déplacer (si c'est simple, sinon dans un second temps)
- **À la souris :** glisser une ligne cochée emporte toute la sélection. Les étapes se posent **ensemble, dans leur ordre**, à l'endroit du dépôt, même si elles n'étaient pas voisines. Le fantôme du glisser porte un badge « 3 ».
- **Au clavier :** Alt + ↑ / ↓ sur une ligne cochée déplace le bloc d'un rang. Si les étapes ne sont pas voisines, le premier Alt + flèche les regroupe autour de l'étape qui a le focus.
- **Annonce :** « 3 étapes déplacées, position 5 à 7 sur 12. »
- **Une seule entrée d'annulation** pour tout le déplacement.

### 5.4 Hors de ce lot
Copier, couper, dupliquer et changer de chapitre sur plusieurs étapes. La barre est faite pour les accueillir plus tard dans un menu ⋯.

## 6. Annonces pour les lecteurs d'écran

Une seule zone `aria-live="polite"`, qui est le compteur de la barre. Pas d'annonce `assertive`.

| Événement | Annonce |
| --- | --- |
| Première étape cochée | « 1 étape sélectionnée » |
| Étapes cochées ou décochées ensuite | « 3 étapes sélectionnées » |
| Ctrl + A | « 12 étapes sélectionnées » |
| Échap ou bouton Fermer | « Sélection effacée » |
| Masquer, afficher, supprimer | Le texte du toast, comme aujourd'hui (pas de doublon dans le compteur) |

- **Ligne cochée :** la case dit « cochée », et c'est tout. Le bouton de l'étape garde son nom actuel.
- **Barre :** quand elle apparaît, le focus **ne bouge pas**. On l'atteint par Tab, depuis le haut de la liste.

## 7. États limites

- **Aucune étape sélectionnable** (démo avec le seul écran de fin) : pas de case, et Ctrl + A ne fait rien.
- **Une étape sélectionnée disparaît** (supprimée par l'assistant ou par un collègue) : elle sort de la sélection, et le compteur se met à jour sans annonce.
- **Recherche dans les étapes active :** la sélection ne porte que sur les étapes visibles dans la liste filtrée. Ctrl + A coche les résultats, pas toute la démo, et le compteur dit « 3 étapes sélectionnées (résultats de la recherche) ».
- **Changement de démo ou fermeture de l'éditeur :** la sélection est perdue. Elle n'est pas gardée.

## 8. Recette attendue

- Sélection à la souris (case, Ctrl + clic, Maj + clic) et au clavier (Maj + flèches, Ctrl + Entrée, Ctrl + A, Échap). Le canevas ne change pas.
- Masquer puis afficher 3 étapes, avec le blocage « Au moins une étape doit rester visible ».
- Supprimer 3 étapes non voisines :
  - un toast et une ligne d'Historique ;
  - « Annuler » et Ctrl Z les rendent à leur place ;
  - « Rétablir les 3 » aussi ;
  - Publier compte « 3 étapes supprimées ».
- Déplacer un bloc à la souris et au clavier, s'il est livré.
- Annonces : les textes du §6, et aucune annonce en double.
- axe à 0, en clair et en sombre. Cibles de 24 px au moins, à 1440 et 1280 px de large.

## 9. Ajustements convenus avec le dev (27/12)

Ces quatre points remplacent ce qui est écrit plus haut quand ils s'y opposent.

1. **Place de la case (§2) :**
   - la case va dans la colonne de 16 px de la poignée et du numéro, en haut, avec une cible de 24 px ;
   - dessous viennent la poignée au survol, ou le numéro dès qu'une étape est cochée ;
   - les lignes ne bougent pas, et le titre n'est pas rogné.
2. **Barre (§4) :** sur deux rangs, sans décaler aucune ligne.
   - le compteur et ✕ prennent la place de « Étapes 12 » ;
   - les boutons prennent celle de « Ajouter une étape ».
3. **Recherche (§7) :** la recherche de l'éditeur ne filtre pas la liste, elle marque les étapes trouvées. Le cas « résultats de la recherche » est retiré : Ctrl + A coche toute la démo.
4. **Masquer et Afficher :**
   - « Masquer » n'apparaît que si une étape cochée est visible, et « Afficher » que si une étape cochée est masquée ;
   - si le bouton utilisé disparaît, le focus passe à l'autre, sinon au compteur.

Le déplacement en bloc (§5.3) est livré dans ce lot, à la souris et au clavier.
