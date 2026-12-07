# Recette CHOIX-01 : « Type de centre » et sélecteur d'espace

Spec : `docs/ux/specs/choix-01.md` (§ Règle, points 2 et 3). Référence visuelle : `docs/tech/recettes/choix-01-t5/`.
Captures produites par les e2e (`SHOTS_DIR=… [THEME=dark]`), données fictives.

## 1. Centre de formation › « Type de centre » (règle « texte seul »)

| Capture (clair / sombre) | Ce qu'elle montre |
| --- | --- |
| `centre-type.png` / `-sombre.png` | « Catalogue de démos » choisi au clavier (flèche droite) : fond teinté prune 8 %, coche de 16 px en couleur principale à droite du titre, sans contour de couleur principale |
| `centre-type-390.png` / `-sombre.png` | même carte à 390 px : les deux choix l'un sous l'autre |

- Le rond du bouton radio disparaît : le radio reste, invisible, sur toute la carte (flèches, focus, état lu).
- Focus au clavier : anneau de 2 px de la couleur de focus (ce n'est pas un contour de sélection).
- e2e `demo-center` : 28/28 en clair et en sombre (fond attendu, aucune ligne de couleur principale hors focus,
  coche de 16 px seulement sur la carte choisie, titres alignés, radio couvrant la carte, flèche droite).

## 2. Sélecteur d'espace (tuile de 20 px : règle « texte seul »)

Verdict UX du 07/12 sur 95214257 : sous 28 px de tuile, pas de pastille. L'espace actif suit la règle « texte seul ».

| Capture (clair / sombre) | Ce qu'elle montre |
| --- | --- |
| `espace-menu.png` / `-sombre.png` | menu ouvert à 1 440 px : « Acme » choisi, fond teinté, coche de 16 px en couleur principale à droite, initiale entière |
| `espace-menu-390.png` / `-sombre.png` | même menu à 390 px, tiroir de navigation ouvert |

- L'espace actif est un choix unique : `menuitemradio` avec `aria-checked` (avant : `menuitem` avec `aria-current`).
- Aucune colonne réservée : l'ancienne coche `ws-check` est retirée, la coche de fin n'apparaît que sur la ligne choisie.
- e2e `changement-espace` : 20/20 en clair et en sombre (une seule ligne cochée, fond attendu, coche de fin de 16 px
  à droite du nom en couleur principale, aucune pastille, initiale entière, tuiles alignées, à 1 440 et à 390 px).
