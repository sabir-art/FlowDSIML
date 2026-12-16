# Recette r076, comportement (claude/dev-mvp d72e6f22, commit b218d1f4)

Repli silencieux du lecteur sur la copie fixe quand la page vivante n'a pas rendu l'écran capturé. La bande d'information pour l'auteur (spec `propositions/ext-038-retours/spec.md` §r076) arrive dans le commit suivant : elle n'est pas recettée ici.

| Banc | Résultat |
| --- | --- |
| Tests unitaires `liveHealth`, `liveFrame.shim` | 29 ok |
| `repli-connexion.e2e`, clair | 5 ok (A, B, D → copie fixe ; C, E → page vivante) |
| `repli-connexion.e2e`, sombre | 5 ok |

Contrôle en plus : une copie de l'e2e a relevé le texte de la page à 0,3 s, 1,2 s et 2,2 s, puis après la décision.

## Verdict : OK, avec un P2

- **OK** : la décision est juste dans les 5 cas. Une redirection qui garde l'écran reste vivante (pas de fausse alerte). Le visiteur n'est pas prévenu, comme décidé par le chef. La copie fixe est lue une seule fois.
- **P2, la page de connexion du site s'affiche 2,5 s** avant la bascule (cas A et B : « Welcome back · Sign in with Google » à 0,3, 1,2 et 2,2 s ; cas D : page blanche). Le visiteur voit la connexion d'un autre site, peut cliquer « Sign in », puis l'écran saute. Voir `r076-avant-apres-bascule.png` (à gauche 1,2 s, à droite après la bascule).

  Correction demandée : **montrer d'abord la copie fixe**, et la page vivante dès qu'elle a fait ses preuves.
  1. Au chargement, la copie fixe est affichée. La page vivante se charge dessous, invisible (`visibility: hidden`, hors de l'ordre de tabulation, `inert`).
  2. La page vivante envoie son état toutes les 300 ms, jusqu'à 2,5 s.
  3. Dès qu'elle montre au moins la moitié des mots de la copie fixe, elle prend sa place. Les deux sont identiques à l'œil, donc rien ne saute. Dans les cas C et E, c'est le cas dès 0,3 s.
  4. Si elle ne passe pas à 2,5 s, on garde la copie fixe et on retire la page vivante.

  Le visiteur ne voit jamais la page de connexion ni une page blanche, et une page saine devient interactive en moins d'une demi-seconde. Avec mouvement réduit, rien ne change : la bascule n'a pas d'animation.
- **P3** : la scène perd environ 9 px de hauteur à la bascule (la copie fixe est mesurée autrement que la page vivante). Elle doit garder la hauteur de l'écran capturé.
- **P3, à voir avec la bande** : après la bascule, l'aperçu de l'auteur ajoute la carte « Aucune zone cliquable sur cette page », car la copie fixe n'a pas de lien. Quand la bande r076 arrivera, elle passe en premier. La carte reste, puisque c'est vrai, mais son texte ne doit pas contredire la bande. Je recetterai les deux ensemble.
