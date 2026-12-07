# Recette : en-tête de page à 390 px (dette du 02/12)

Dette : « En-tête de page à 390 px : titre coupé par l'action principale ». Composant commun `PageHeader`
(`packages/ui/src/navigation.css`), accord du chef. Captures du haut de chaque page, en clair, données fictives :
`{page}-{390|1440}-{avant|apres}.png`, pour `learners` (Apprenants), `parametres` (Équipe), `page-publique`,
`centre` (Centre de formation) et `demos` (Démos, captures seulement : aucun fichier des démos touché).

## Avant

À 390 px, le titre et ses actions sont sur une seule ligne de 56 px. Sur Apprenants et Centre de formation, le titre
est réduit à 0 px (invisible) ; le compte, le statut, le lien publié et les actions sortent de l'écran.

## Après

Sous 600 px, l'en-tête passe sur plusieurs lignes : le titre garde la première ligne, entier ; le statut ou le compte
(`after`) puis les actions viennent dessous, sur toute la largeur, et passent à la ligne si besoin. Une page sans
action (Équipe, Page publique) garde son en-tête de 56 px. À 1 440 px, rien ne change.

| Page | 390 px avant | 390 px après |
| --- | --- | --- |
| Apprenants | titre invisible, actions hors de l'écran | titre, compte, puis les trois actions sur deux lignes (161 px) |
| Centre de formation | titre invisible, statut et lien hors de l'écran | titre, « Publié », lien, « 1 modification non publiée », puis « Publier les modifications » (176 px) |
| Démos | titre et « Nouvelle » sur une ligne | titre, puis la ligne des actions (97 px) |
| Équipe, Page publique | inchangé | inchangé (56 px) |

## Points à trancher par l'UX

1. L'en-tête reste collant en haut de l'écran : à 390 px, il peut prendre jusqu'à 176 px (Centre) pendant le
   défilement. Faut-il qu'il cesse d'être collant quand il passe sur plusieurs lignes ?
2. Démos : « Nouvelle » tenait à côté du titre ; la règle « actions sous le titre sous 600 px » le passe dessous.
   Faut-il garder les actions sur la ligne du titre quand elles tiennent ?
3. À 1 440 px, le titre du Centre reste raccourci (« Centre de form… ») par le statut, le lien et les deux boutons
   (inchangé, hors de cette dette).

## Vérifications

`e2e/pageheader-390.e2e.cjs` (nouveau, série de nuit) : 13/13 en clair et en sombre ; il échoue sur l'ancienne feuille
(Apprenants, Centre, Démos). Aussi verts : `barre-laterale-rail` 37/37, `demo-center` 28/28, `members` 60/60,
`dashboard` 31/31, `learners` 38/38.
