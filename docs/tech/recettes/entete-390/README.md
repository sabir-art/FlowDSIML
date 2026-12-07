# Recette : en-tête de page à 390 px (COMP-01 §12.1, règle UX du 07/12)

Dette : « En-tête de page à 390 px : titre coupé par l'action principale ». Règle : `docs/ux/specs/comp-01-composants.md`
§12.1 (6b3a4407). Composant commun `PageHeader` (`packages/ui/src/navigation.tsx` et `navigation.css`), accord du chef.
Captures du haut de chaque page, en clair, données fictives : `{page}-{390|1440}-{avant|apres}.png` pour `learners`
(Apprenants), `parametres` (Équipe), `page-publique`, `centre` (Centre de formation, cas témoin) et `demos` (Démos :
captures seulement, aucun fichier des démos touché). `entete-plus-actions(-sombre).png` : menu « Plus d'actions »
ouvert sur Apprenants à 390 px.

## Avant

À 390 px, une seule ligne de 56 px. Sur Apprenants et le Centre, le titre est réduit à 0 px (invisible) ; le compte,
le statut, le lien publié et les actions sortent de l'écran.

## Après (règle COMP-01 §12.1)

Quand la barre fait moins de 600 px de large et qu'elle a des actions ou des informations secondaires, elle passe
sur deux lignes (padding de 12 × 16 px, filet gardé). Sur deux lignes, elle n'est plus collante : elle défile avec la
page, la barre mobile du haut reste collante (retouche UX 13649830). Sans action ni information, elle garde sa ligne
de 56 px, collante :

- **ligne 1** : retour, titre (deux lignes au plus, puis « … », titre entier en infobulle), statut collé au titre ;
  puis les informations secondaires (lien public, « 1 modification non publiée », compte) sur une ligne de 13 px
  atténuée, coupée par « … » ;
- **ligne 2** : les actions, à 8 px, alignées à droite, primaire à droite ; boutons de 40 px au contenu ; ce qui ne
  tient pas passe dans « Plus d'actions » (40 px, `ellipsis`), juste avant le primaire. Jamais de troisième ligne.
  « Plus d'actions » ouvre le Menu commun : `role="menu"`, lignes de 36 px, icône de 16 px, sans contour par ligne,
  flèches haut et bas, Début et Fin.

| Page à 390 px | Avant | Après |
| --- | --- | --- |
| Apprenants | titre invisible, actions hors de l'écran | titre, compte ; « Plus d'actions » (Gérer les formations, Exporter CSV) puis « Inviter des apprenants » (125 px) |
| Centre de formation | titre invisible, statut et lien hors de l'écran | titre et « Publié » collé ; lien coupé par « … » ; « Ouvrir » puis « Publier les modifications » (125 px) |
| Démos | titre et actions sur une ligne | titre, puis Rechercher (40 px), l'anneau « Prise en main » (40 px visibles, cible de 44 px) et « Nouvelle », à droite (97 px) ; tout tient, rien n'est regroupé |
| Équipe, Page publique | 56 px | 56 px, une ligne, sans action : inchangé |

À 1 440 px, une ligne de 56 px, collante, comme avant.

## Ordre de rétrécissement (toutes largeurs)

Quand la place manque sur la ligne du titre : d'abord le lien public (coupé par « … », puis masqué ; son adresse reste
en infobulle), puis les autres informations secondaires, le titre en dernier. À 1 440 px, « Centre de formation »
s'affiche donc en entier (`centre-1440-apres.png`) ; c'est le lien qui est raccourci.

## Écarts et points à signaler

- **Mesure de la barre plutôt que requête de conteneur** : la largeur mesurée est bien celle du PageHeader
  (ResizeObserver, avant l'affichage, sans clignotement). Une vraie requête de conteneur demande un élément enveloppant
  le contenu de la barre ; il casserait les sélecteurs des pages, dont `.demos-main > .fd-page-header > …` (Démos,
  gelé pour D4).
- **Démos** : la page passe son propre `PageHeader` ; le libellé « Plus d'actions » y est branché depuis la levée du
  gel. Ses actions tiennent à 390 px, rien n'est regroupé.
- **Hauteur des boutons** : 40 px au moins (`min-height`). L'anneau « Prise en main » de Démos est dessiné à 40 px
  comme les autres boutons de la ligne ; sa cible reste de 44 × 44 px, par une zone de clic invisible
  (pseudo-élément `::after`). La ligne d'actions coupe son débordement avec `overflow: clip` et 2 px de marge, pour
  ne pas rogner cette zone. L'e2e `prise-en-main` mesure la cible (44 px) et le dessin (40 px).

## Vérifications

`e2e/pageheader-390.e2e.cjs` (série de nuit) : 32/32 en clair et en sombre, à 390 et 1 440 px. Il vérifie que rien ne
recouvre le titre (deux lignes au plus, infobulle), les actions en ligne 2, alignées à droite, primaire à droite, à
40 px, jamais pleine largeur, sur une seule ligne, la ligne d'informations de 13 px coupée par « … », le statut collé
au titre (Centre), « Plus d'actions » juste avant le primaire (menu sans le primaire, focus dedans, Échap le ferme et
rend le focus), le Menu commun (role menu, lignes de 36 px sans contour, flèche bas), 56 px sans action, non
collante sous 600 px et collante à 1 440 px, le titre entier à 1 440 px, et aucun défilement horizontal. Aussi verts : `navigation` 270/270, `page-header` 46/46 (mis à jour : la barre est collante sur une ligne, en
`static` sur deux lignes),
`barre-laterale-rail` 37/37, `center` 67/67, `demo-center` 28/28, `members` 60/60, `dashboard` 31/31, `learners`
38/38, `page-publique` 46/46, `console` 56/56, `parametres-entete` 15/15, `l40-barres` 36/36, `l48g-types` 56/56,
`etats-vides` 5/5, `prise-en-main` 55/55, `l50-transverses` 10/10, `modeles` 31/31, `changement-espace` 20/20.
