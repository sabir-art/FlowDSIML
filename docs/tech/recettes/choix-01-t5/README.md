# Recette CHOIX-01 (delta T5) : carte choisie de « Nouvelle démo »

Spec : `docs/ux/specs/choix-01.md`. Arbitrage du chef d'orchestre : la carte de type choisie prend le fond teinté
prune (`color-mix(--fd-prune-500 8 %)`), garde l'état exposé (bouton radio coché) et un repère sans décalage.

| Capture | Ce qu'elle montre |
|---|---|
| `nouvelle-demo-clair.png`, `nouvelle-demo-sombre.png` | « Démo HTML » choisie : fond teinté, pastille cochée de 16 px sur la tuile, sans contour de couleur principale |
| `nouvelle-demo-390-clair.png` | même fenêtre à 390 px |

Le bord plus foncé de la carte choisie sur les captures est son survol (la souris vient de la choisir).

## Changements

- Plus de colonne de bouton radio à droite (18 px) : le bouton radio couvre la carte, invisible, et garde le clavier
  (flèches), le focus et l'état lu par les lecteurs d'écran.
- Pastille cochée en bas à droite de la tuile, à −3 px de son bord extérieur, contour de 2 px de la couleur de la carte.
- Couleurs de la pastille : celles du sélecteur de voix (CHOIX-01 déjà validé), couleur principale et texte sur
  couleur principale. En sombre, la coche est donc foncée.

## Vérifications

`e2e/l48g-types.e2e.cjs` (CI) : fond teinté égal au mélange attendu, pas de contour ni de trait de couleur principale,
une seule pastille de 16 px décalée de 3 px, tuiles alignées choisies ou non, état porté par le bouton radio coché et
invisible. 56 contrôles sur 56. `e2e/l49-reglage.e2e.cjs` (types désactivés par un admin) : 25 sur 25.
