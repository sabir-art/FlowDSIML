# Mes démos : sélection multiple (r107) et vignettes (r108)

Demandes du propriétaire du 19/12, tranchées par l'UX (D24). Code relu : `claude/dev-mvp` à 132ae83e (`pages/demos/DemosPage.tsx`, `liste.css`, table `demos`).
Planche : `propositions/mes-demos-1912/planche.png` (clair et sombre, 1440 et 390 px).

Ce qui existe déjà et que l'on réutilise :
- `demos.status = 'archived'` et la vue « Archivées » de la colonne ;
- `demos.deleted_at` (suppression douce) et `demos.cover_path` (pas encore utilisé) ;
- les fenêtres « Déplacer vers… » et « Étiquettes », et `duplicate_demo`.

---

## r107 · Sélection multiple et actions groupées

### 1. Sélectionner

- **Cartes.** Une case à cocher de 24 px en haut à gauche de la vignette, sur une pastille `surface` de 32 px, avec une ombre `xs`.
  - Elle apparaît au survol et au focus de la carte.
  - Elle reste visible sur **toutes** les cartes dès qu'une démo est sélectionnée.
  - Une carte cochée prend le contour de r095 (2 px `focus`, par-dessus la vignette) et un voile `primary-soft` à 40 % sur la vignette.
- **Liste.** Une première colonne de 48 px avec une case par ligne. L'en-tête de colonne porte la case « Tout sélectionner », à trois états (rien, partiel, tout).
- **Nom accessible** de la case : « Sélectionner « Démo CRM » » (clé `select` existante).
- Un clic sur la carte hors de la case ouvre toujours la démo, même en mode sélection. Seule la case sélectionne. Il n'y a pas de mode caché.

### 2. Clavier et souris

| Geste | Effet |
| --- | --- |
| Clic ou Espace sur une case | Coche ou décoche cette démo |
| Maj + clic sur une case | Coche toute la plage depuis la dernière case touchée, dans l'ordre affiché |
| Ctrl + A (⌘ + A), le focus dans la grille ou la liste | Sélectionne toutes les démos **du filtre en cours** (dossier, statut, recherche, étiquettes). Hors d'un champ texte seulement. |
| Échap | Vide la sélection. Le focus revient sur la dernière case touchée. |

- La sélection ne garde que les démos visibles. Un changement de filtre retire de la sélection les démos qui sortent de la vue, et une annonce `aria-live` le dit : « 2 démos retirées de la sélection ».
- Changer de page ou de vue (grille ou liste) garde la sélection.

### 3. Barre d'actions

Dès la première case cochée, une barre flotte en bas, centrée :
- 56 px de haut, rayon 16, fond `surface-raised`, ombre `lg`, 16 px au-dessus du bas de l'écran ;
- `role="toolbar"`, nommée « Actions sur la sélection ».

Contenu, de gauche à droite :
1. « **3 démos sélectionnées** » (1 : « 1 démo sélectionnée »), puis le lien « Tout sélectionner (24) » si tout le filtre n'est pas déjà pris ;
2. **Dupliquer** (`copy`) ;
3. **Déplacer vers…** (`folder-input`) ;
4. **Étiquettes** (`tag`) ;
5. **Archiver** (`archive`), qui devient **Désarchiver** (`archive-restore`) si toutes les démos sélectionnées sont archivées. Avec un mélange, le bouton dit « Archiver » et ne touche que les non archivées ;
6. **Copier les liens** (`link-2`), seulement si au moins une démo sélectionnée est publiée. Il copie une adresse par ligne, celles des démos publiées seulement ;
7. un séparateur, puis **Supprimer** (`trash-2`), en danger ;
8. un bouton de fermeture (`x`), nommé « Vider la sélection ».

À 390 px :
- la barre prend la largeur moins 16 px de chaque côté ;
- elle montre le compteur, Supprimer, le menu « ⋯ » (les autres actions, avec libellés) et la fermeture ;
- les boutons font 44 px.

**Droits par rôle.**
- Un **lecteur** n'a pas de case du tout (il ne peut rien faire en groupe).
- Un **éditeur** a toutes les actions. La suppression demande le droit `demo.delete` ; sans lui, le bouton n'est pas rendu.
- On ne pré-filtre pas par démo : si une démo de la sélection n'est pas modifiable par la personne (démo d'un dossier restreint, par exemple), l'action se fait sur les autres et le refus est dit dans le résultat (§5).

### 4. Fenêtres de confirmation

Seules la suppression et l'archivage de démos publiées demandent une fenêtre (MODAL-01, focus sur « Annuler »). Le reste s'applique tout de suite et s'annule depuis le toast.

| Action | Titre | Corps | Bouton |
| --- | --- | --- | --- |
| Supprimer | « Supprimer 5 démos ? » | La liste des 5 titres au plus (« … et 3 autres »), puis : « Elles seront dépubliées et retirées de la liste : leurs liens et leurs codes d’intégration cesseront de fonctionner. Les statistiques et les leads déjà collectés sont conservés. » | « Supprimer 5 démos », danger |
| Archiver (avec au moins une publiée) | « Archiver 3 démos ? » | « 2 sont publiées : leurs liens cesseront de fonctionner. Vous les retrouverez dans « Archivées ». » | « Archiver 3 démos » |

**Pas de corbeille de 30 jours pour les démos** : elle n'existe pas, et on n'en invente pas une ici. La suppression reste douce (`deleted_at`). Elle s'annule avec le toast pendant 10 s, et l'annulation remet aussi la publication d'avant. La fenêtre ne promet donc pas de corbeille.

### 5. Résultat, partiel ou non, et annulation

Un toast unique résume, avec « Annuler » pendant 10 s (au lieu de 5) :
- « 5 démos supprimées » · Annuler ;
- « 5 copies créées » · Annuler (Annuler supprime les copies) ;
- « 4 démos déplacées vers « Formation » » · Annuler ;
- « 3 démos archivées » · Annuler ;
- « 3 liens copiés » (pas d'annulation).

**Résultat partiel.** Le toast passe en attention :
- texte : « 8 démos supprimées. 2 refusées : droits insuffisants. » ;
- actions : « Voir » (laisse les 2 refusées sélectionnées, et elles seules) et « Annuler » (pour les 8 faites) ;
- raisons possibles, en mots : « droits insuffisants », « démo modifiée par quelqu’un d’autre », « erreur réseau ».

Après une action réussie, la sélection est vidée, sauf après Étiquettes, où elle reste pour enchaîner.

**Limites.** 200 démos au plus par action. Au-delà, le bouton reste actif et un toast dit : « 200 démos au plus à la fois. Affinez le filtre. » Pour Dupliquer : 20 au plus.

### 6. Étiquettes en groupe

La fenêtre Étiquettes existante, avec des cases à trois états par étiquette : toutes les démos l'ont (coché), certaines (tiret), aucune (vide). Un clic fait passer de partiel à coché, puis à vide. Le bouton « Appliquer » ne touche que les étiquettes changées.

### 7. Menu « ⋯ » d'une carte (corrigé en même temps)

- **Archiver** n'est plus « Bientôt » : il marche, pour une démo seule, avec la même règle que §4. Une démo archivée affiche « Désarchiver ».
- **« Afficher sur la page publique » grisé** : la raison s'affiche **sous le libellé**, en 12 px atténué, dans le menu lui-même. Exemples : « Publiez la démo d’abord », « La page publique de l’espace est hors ligne ». Ces textes existent déjà dans `publicPageWhy`. Une info-bulle seule ne suffit pas.

---

## r108 · Vignettes

### 1. Vignette par défaut, une par type

Quand la démo n'a pas de vignette choisie ni de première capture, la carte montre l'illustration de son type. Chaque illustration est dessinée en SVG sur la grille de la vignette (16:10), avec des aplats de jetons et un seul accent `primary`. Elle existe en clair et en sombre (jetons du thème, pas de filtre CSS).

| Type | Ce qu'on voit |
| --- | --- |
| **Captures** | Un cadre de navigateur avec trois blocs de page, un anneau de clic `primary` et une petite bulle d'explication à côté |
| **HTML** | Le même cadre, avec des lignes de texte et un bloc sélectionné en pointillés, et une pastille `</>` (`code-xml`) en bas à droite |
| **Vidéo** | Un cadre 16:9 foncé, un bouton lecture rond `primary` au centre et une barre de progression en bas |
| **Sandbox** | Trois petites pages reliées par des flèches, dont une encadrée `primary` |

Le badge de type existant (`TypeBadge`) reste en haut à gauche, par-dessus.

**Avant la première capture** (démo vide, ou capture pas encore reçue) :
- la carte montre l'illustration du type ;
- la méta dit « 0 étape · à compléter » au lieu des vues ;
- le point rose aléatoire (`dotPosition`) et le faux cadre blanc d'aujourd'hui disparaissent.

### 2. Choisir sa vignette

La vignette choisie est enregistrée dans `demos.cover_path` : c'est un fichier, copié au moment du choix, pas un lien vers l'étape. Supprimer ou modifier l'étape ensuite ne la casse pas.

Priorité d'affichage :
1. la vignette choisie ;
2. sinon, la capture de la première étape (comme aujourd'hui) ;
3. sinon, l'illustration du type.

**Depuis l'éditeur.**
- Menu « ⋯ » d'une étape (liste des étapes) : « **Utiliser comme vignette** » (`image`). Toast : « Vignette de la démo mise à jour. »
- Étape vidéo ou démo vidéo : « **Utiliser l'image affichée comme vignette** ». L'image est prise à la position de lecture.
- La médiathèque n'entre pas dans ce lot (on prend ce qui est dans la démo).

**Depuis le menu « ⋯ » de la carte** : « **Changer la vignette…** » ouvre une fenêtre de 640 px :
- en tête, la vignette actuelle, en grand ;
- une grille des étapes de la démo (miniatures 16:10, numéro et titre), à sélection simple, avec le contour de r095 sur l'étape choisie. En premier, la case « **Vignette par défaut** », qui montre l'illustration du type ;
- le pied : « Annuler », « Utiliser cette vignette » ;
- une démo sans étape n'a que la case « Vignette par défaut », avec l'aide : « Ajoutez des étapes pour choisir une image. »

**Revenir à la vignette par défaut.** Quand une vignette est choisie, le menu « ⋯ » de la carte ajoute « **Revenir à la vignette par défaut** ». Dans l'éditeur, le menu « ⋯ » de l'étape qui sert de vignette remplace « Utiliser comme vignette » par cette même entrée. Le retour efface `cover_path` (l'affichage reprend la règle 2 ou 3), et le toast propose « Annuler ».

**Droits** : seulement avec `demo.edit`. Pour un lecteur, l'entrée n'est pas rendue.

### 3. Recette

- Les 4 types sans capture, en clair et en sombre, à 1440 et 390 px : illustration juste, sans point rose.
- Une vignette choisie depuis l'éditeur, puis depuis la carte : elle se voit dans la grille et dans la liste.
- Revenir à la vignette par défaut, puis Annuler.
- Supprimer l'étape choisie : la vignette reste.
