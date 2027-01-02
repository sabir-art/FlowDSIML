# Lot F : application, menus « ⋯ » mixtes (F1), fond de la rubrique ouverte (F2), en-tête de l'éditeur (F3)

Demandé par le chef le 02/01/2027, après deux retours du propriétaire. Spec et maquette UX. Le dev principal copie
la maquette (D13).

Le fil rouge est celui du lot E : **lois de proximité et de similarité**. Ce qui va ensemble est groupé. Ce qui fait
une autre chose a une autre forme.

- **Maquette :** [`maquette.html`](maquette.html). Elle utilise les jetons réels de `packages/ui`.
- **Images :** [`img/f1.png`](img/f1.png), [`img/f2.png`](img/f2.png), et leurs versions `-sombre`.
- Données fictives seulement.

---

## 1. F1 : menus « ⋯ » qui mêlent des actions et un choix

**Constat.** Le menu d'une invitation (Espace › Équipe) contient, à la suite et sous la même forme :

1. Renvoyer l'invitation ;
2. RÔLE : Admin, Éditeur, Lecteur ;
3. Copier le lien d'invitation ;
4. Retirer l'invitation…

On ne voit pas que Admin, Éditeur et Lecteur sont **un choix**, alors que Renvoyer et Copier sont **des actions**.
Dans le code, c'est aussi vrai d'un détail : `components/Menu.tsx` enveloppe **chaque** élément d'un groupe dans
son propre `div role="group"`. Le groupe n'existe donc pas comme un bloc.

**Menus concernés** : tout menu « ⋯ » qui contient à la fois des actions et un groupe de choix (`group` +
`radio: true`). Voici ce que j'ai trouvé :

| Menu | Fichier | Groupe |
| --- | --- | --- |
| Invitation | `pages/settings/team/InviteRow.tsx` | Rôle |
| Membre actif | `pages/settings/Members.tsx` (l. 298) | Rôle |
| Fichier de la médiathèque | `pages/media/MediaPage.tsx` (l. 250) | Catégorie |

Le menu d'un lien mort du plan Sandbox (`SandboxPlan.tsx`) ne change pas non plus. Son groupe « Relier à une page »
est une liste d'actions, pas un choix avec un état.

Les **menus de pur choix** ne changent pas. Ce sont ceux de la règle CHOIX-01, avec la coche à droite : tri et
filtres des démos, filtre des commentaires, zoom, changement d'espace. Ils ne contiennent pas d'action, donc rien ne
se confond.

### 1.1 Règle : l'ordre

Dans un menu mixte, on suit toujours cet ordre :

1. **les actions** (Renvoyer, Copier le lien, Transférer la propriété, Renommer, Télécharger…) ;
2. un séparateur ;
3. **le bloc de choix** ;
4. un séparateur ;
5. **l'action qui retire ou supprime**, seule, en rouge (règle actuelle).

Pour l'invitation, cela veut dire que « Copier le lien d'invitation » **remonte** sous « Renvoyer l'invitation ».
Pour le membre actif, « Transférer la propriété » passe en haut. S'il n'y a pas d'action à ce niveau (par exemple un
membre sans droit de transfert), le bloc de choix ouvre le menu, et son séparateur du haut disparaît.

### 1.2 Règle : la forme du bloc de choix

À copier depuis la maquette (`.menu-choices`, `.menu-radio`). Le fichier à modifier est `styles/app/menus.css`.

- **Un seul conteneur** `role="group"` (`aria-labelledby` vers l'intitulé) pour tous les éléments consécutifs du
  groupe, avec la classe `.menu-choices`. C'est le changement dans `Menu.tsx`.
- **Fond du bloc** : `--fd-color-surface-sunken`, avec un rayon `--fd-radius-control`, sur toute la largeur utile du
  menu. Marge interne : 2 px en haut, 4 px en bas.
- **Intitulé** : « Rôle » (ou « Catégorie »…), en **12,5 px, graisse 700, couleur du texte**. Il n'est plus en
  majuscules grises : dans un menu mixte, l'intitulé doit se lire comme le titre du bloc. Marge interne :
  8 px 12 px 4 px.
- **Repère de choix** : un **rond de 16 px**, placé dans la colonne des icônes (à 12 px du bord). Il remplace la coche
  et l'icône vide.
  - Non choisi : un anneau de 1,5 px en `--fd-color-border-field`.
  - Choisi : l'anneau est en `--fd-color-primary`, avec un point de 8 px primaire au centre. Le libellé passe en
    **graisse 600**.
  - Le rond est dessiné en CSS (`.menu-radio`), sans icône Lucide. Il est `aria-hidden`, car l'état est déjà dans
    `aria-checked`.
- **Éléments** : 34 px de haut (au lieu de 36), pour que le bloc reste compact. Le survol et le focus ne changent
  pas (`--fd-color-surface-hover`).
- **Clavier et lecteurs d'écran** : c'est inchangé. `menuitemradio`, et les flèches parcourent tout le menu.

### 1.3 Tests

Dans `members.e2e.cjs` et `invitation-admin.e2e.cjs`, ajouter :

- l'ordre des éléments : Renvoyer, Copier le lien, séparateur, groupe Rôle (3 radios), séparateur, Retirer ;
- les trois radios ont **un seul** parent `role="group"`, qui porte la classe `.menu-choices` et le fond
  `--fd-color-surface-sunken` ;
- la radio cochée a `aria-checked="true"` et un libellé en graisse 600.

---

## 2. F2 : la rubrique ouverte des Réglages est trop sombre

**Constat, mesuré dans l'éditeur** (Réglages de la démo, rubrique Checklist ouverte) :

| Thème | Panneau | Rubrique ouverte (`--fd-color-section-open`) | Champs remplis (titre, segmenté, variable) |
| --- | --- | --- | --- |
| Clair | `#ffffff` | `#f1f4f8` | `#eef2f6` |
| Sombre | `#15191f` | `#0f1216` | `#222831` |

En clair, la rubrique et les champs sont presque identiques : le contraste champ/rubrique n'est que de **1,02**. Les
champs se fondent dans le fond.

**Décision : on ne touche pas aux champs. On change seulement les deux valeurs du jeton existant
`--fd-color-section-open`**, dans `packages/ui/src/tokens.ts` (l. 225 et 309), puis on régénère `tokens.css`. Aucun
jeton existant n'avait la bonne valeur. La plus proche, `--fd-color-surface-sunken` (`#f6f8fa`), laisse encore les
champs trop proches du fond (1,05). On garde donc le nom du jeton, et toutes ses utilisations suivent.

| Thème | Avant | **Après** | Rubrique / panneau | Champ / rubrique | Bord d'un champ / rubrique |
| --- | --- | --- | --- | --- | --- |
| Clair | `#F1F4F8` | **`#FAFBFC`** | 1,04 (à peine différent du blanc) | 1,02 → **1,09** (le même écart qu'un champ sur le panneau blanc, 1,13) | 2,96 |
| Sombre | `#0F1216` | **`#121519`** (validé par le propriétaire le 02/01) | 1,04 (à peine différent du fond sombre) | 1,27 → **1,23** (plus qu'un champ sur le panneau, 1,19) | 3,28 |

- En sombre, la rubrique reste **un ton sous** le panneau, comme aujourd'hui, mais beaucoup moins (de 1,07 à
  1,04). Un ton au-dessus aurait rapproché les champs du fond.
- Les filets et les marges de la rubrique ne changent pas. Une rubrique fermée garde le fond du panneau (r101).

**Test** (dans `reglages-rubriques.e2e.cjs`) : une rubrique ouverte a le fond `rgb(250, 251, 252)` en clair et
`rgb(18, 21, 25)` en sombre. Les champs de la rubrique gardent leur fond actuel (`rgb(238, 242, 246)` et
`rgb(34, 40, 49)`).

---

## 3. F3 : en-tête de l'éditeur, le titre et la ligne d'état se touchent

**Constat, mesuré dans l'éditeur à 1 440 px** (titre avec crayon, puis la ligne « auteur · pastille de statut ·
Enregistré ») :

- `.ed-tt` empile les deux lignes **sans aucun écart** ;
- la ligne du titre fait 19 px, mais son champ en fait 21 : au survol, son cadre déborde de 1 px en haut et en bas ;
- la ligne d'état a une hauteur de ligne de 15 px, alors que la pastille « Brouillon » (`StatusBadge`) en fait 22 ;
- au survol, le bas du cadre du titre est donc **1 px plus bas que le haut de la pastille** : ils se chevauchent.

**Décision.** Le fichier à modifier est `pages/editor/shell-entete.css` (et la règle `.ed-tt .ed-state` de
`shell-outils.css`) :

1. **Écart entre les deux lignes : `row-gap: var(--fd-space-2)`** (8 px) sur `.mk .ed-tt`. Au survol, il reste
   **7 px** entre le cadre du titre et la pastille.
2. **La pastille tient dans sa ligne.** Dans l'en-tête seulement (`.mk .ed-tt .ed-state__st` et
   `.mk .ed-tt__badge .fd-status-badge`), la pastille devient compacte :
   - hauteur de 18 px, marge interne de 0 à 6 px ;
   - texte de 11,5 px, hauteur de ligne de 18 px.
   
   La ligne d'état (`.mk .ed-tt .ed-state`) prend `line-height: 18px` et `min-height: 18px`. La pastille y est
   centrée (`align-items: center`, déjà en place) et ne dépasse plus. Le composant `StatusBadge` de `packages/ui` ne
   change pas. La liste des démos garde sa pastille de 22 px.
3. **Hauteur totale** : 19 + 8 + 18 = 45 px dans la barre de 56 px. Il reste 5 à 6 px en haut et en bas, y compris
   le cadre au survol (4 px en haut à cet instant).
4. **Repli** (colonne étroite, la pastille monte sur la ligne du titre) : la même pastille compacte de 18 px tient
   dans la ligne du titre (19 px).

**Mesures, avant puis après, au survol du titre** (clair et sombre, identiques) :

| | Bas du cadre du titre | Haut de la pastille | Écart |
| --- | --- | --- | --- |
| Avant | 27 px | 26 px | **−1 px** (chevauchement) |
| Après | 25 px | 32 px | **7 px** |

Images (à l'échelle 2) : [`img/f3-avant.png`](img/f3-avant.png), [`img/f3-apres.png`](img/f3-apres.png) et
[`img/f3-apres-sombre.png`](img/f3-apres-sombre.png).

**Test** (dans l'e2e de l'en-tête de l'éditeur, en clair et en sombre) : au survol du titre, il y a au moins 6 px
entre le bas du cadre du titre et le haut de la pastille. La pastille de la ligne d'état ne dépasse pas de cette
ligne : son haut et son bas sont compris dans ceux de `.ed-state`.

---

## 4. Recette

À la CI verte du dev principal, je vérifie :

- l'équipe : le menu d'une invitation et celui d'un membre actif ;
- la médiathèque : le menu d'un fichier ;
- les Réglages de la démo : la rubrique Checklist ouverte ;
- l'en-tête de l'éditeur, au survol du titre, à 1 440 px et en repli ;
- les thèmes clair et sombre, à 1 440 px.
