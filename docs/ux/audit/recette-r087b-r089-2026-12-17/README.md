# Recette r087 (b), correctifs du panneau Flou et r089 (claude/dev-mvp fdde37d0 et a4c121d0)

Référence : planches `propositions/editeur-retours-1612/`. Faux Supabase, données fictives, en clair et en sombre, sur a4c121d0, qui contient fdde37d0.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `flou-html.e2e` (r087 b) | 23 ok | 23 ok |
| `flou-panneau.e2e` (r087 a et ses correctifs) | 15 ok | 15 ok |
| `reglages-rubriques.e2e` (r089) | 10 ok | 10 ok |
| `l45-espacements.e2e` | 24 ok | 24 ok |

## r087 (b) Flou d'une étape HTML en mode éléments (cbd3ecce) : OK, avec un P3

Captures `r087b-flou-html-{clair,sombre}.png`, prises en mode Flou, avec un élément choisi.

- Sur une étape HTML, Flou est actif. La barre « Étape HTML » dit « Flou : cliquez sur un élément pour le flouter. Échap pour terminer. », et un clic floute l'élément, sans barre d'actions.
- Le panneau suit la planche :
  - l'aide `mouse-pointer-click` ;
  - « Éléments de cette étape » et leur nombre ;
  - une ligne par élément, avec `droplet` pour un flou ou `eye-off` pour un masquage, le texte entre guillemets et une corbeille ;
  - « Élément choisi », avec Effet (Flouter / Masquer) et Appliquer à (Cette étape / Toutes) ;
  - la note « « Masquer » retire l'élément… » et le pied.
- Échap termine le mode, et la barre d'actions revient ; le panneau reste ouvert. Ctrl + Z annule en une fois.
- **P3** : les guillemets des lignes n'ont pas leurs espaces fines (« «312» », « «Camille Fictive» »). Il faut « 312 » et « Camille Fictive », avec une espace fine insécable après « et avant ».

## Correctifs du panneau Flou (0a8223b5, fdde37d0) : 2 P3 sur 4 levés

Capture : `r087a-flou-panneau-clair.png`.

| P3 de la recette r087 (a) | État |
| --- | --- |
| 2. Titre « Zones de cette étape » en 13 px, graisse 600 | **Levé** (le pied est aussi en bas du panneau, et la pastille a ses 14 px) |
| Écart de 8 px entre « Effet » et « Intensité » (rouge d'espacements) | **Levé** |
| 1. Contenu décalé de 16 px de plus que le titre du panneau (texte à x = 1105, titre à x = 1089) | **Ouvert**, et présent aussi sur l'étape HTML |
| 3. Étiquette de la zone au canevas : « Flou » au-dessus de la zone, qui cache la capture | **Ouvert** : il faut « Zone 1 · Flou », sous le coin droit de la zone |
| 4. Le résumé de « Forme et position » doit annoncer « Toutes les étapes » quand l'interrupteur est actif | **Ouvert** : le résumé reste « Rectangle · Aucune » |

## r089 Réglages de la démo, une rubrique par bloc (a4c121d0) : OK

`r089-planche-vs-app.png` : dans l'ordre, planche en clair, app en clair, planche en sombre, app en sombre.

- Il y a 10 rubriques, séparées par un filet pleine largeur (aucun sur la première), sur toute la largeur du panneau (319 px). Le titre est le même partout, avec les icônes `languages` et `proportions`. Les rubriques repliées font 48 px.
- Le rendu est identique à la planche.
- **E3 de `l45-espacements` à 10 px au lieu de 8 : confirmé.** Ma planche demande 10 px entre le titre d'une rubrique ouverte et son premier champ (README r089, « 10 px entre le titre et le premier champ »). La règle est limitée à `.st-panel` : les autres panneaux gardent 8 px.

---

## Re-recette ae561a4e : les P3 du panneau Flou sont tous clos

- Bancs, en clair comme en sombre : `flou-panneau` 18 ok, `flou-html` 23 ok, `l12` 26 ok.
- **Levé** : le contenu du panneau s'aligne sur son titre (x = 1089), sur les captures comme sur l'étape HTML (`r087a-flou-panneau-ae561a4e-clair.png`).
- **Levé** : l'étiquette au canevas dit « Zone 1 · Flou » (ou Pixels, Masque) et se place sous le coin droit de la zone ; elle ne cache plus la capture.
- **Levé** : le résumé de « Forme et position » finit par « · Toutes les étapes » quand la zone est copiée sur toutes les étapes. L'e2e le vérifie, avec une contre-épreuve rouge.
- **Clos par décision du chef (17/12)** : les guillemets de « 312 ». L'espace fine U+202F est bien dans le texte, mais Plus Jakarta Sans la dessine sur 1,1 px. La règle typographique de l'app reste la même partout, sans exception locale. Si l'on veut élargir cette espace, ce sera une proposition séparée, pour toute l'app.

Plus aucun point ouvert sur r087.
