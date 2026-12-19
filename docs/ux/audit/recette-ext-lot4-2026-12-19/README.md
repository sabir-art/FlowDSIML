# Recette extension, lot 4 : « Vérifier les données avant l'envoi » à 390 px (claude/dev-extension 03cf9fd5) · 19/12

Banc : build `WXT_E2E=1` et faux Supabase. J'ai lancé l'e2e `cadre` moi-même : **47 ok, 0 échec**, dont le nouveau contrôle à 390 px. Il vérifie :
- le titre sur 2 lignes au plus ;
- l'état sous le titre ;
- les captures au-dessus de l'image, qui fait 318 px de large ;
- aucun défilement horizontal ;
- le pied sans chevauchement.

**Verdict : OK, la disposition choisie par le dev est validée.** Elle devient la règle à 390 px. La planche est `lot4-verification-390.png`, avant à gauche et après à droite.

- **Une colonne, dans l'ordre de lecture** : le titre (2 lignes au plus) et sa ligne d'information, la pastille d'état, l'encart des données personnelles, la rangée des captures qui défile, puis l'image et sa légende.
- **La rangée des captures défile en ligne**, et la carte suivante est coupée au bord droit : cela montre qu'on peut faire défiler. On le garde.

**P3, à faire au fil de l'eau :** le logo de l'en-tête est centré sur la hauteur du bloc titre et sous-titre, et paraît flotter. Il faut l'aligner sur le haut du titre (`align-items: flex-start`, décalage de 4 px).

**Reprises des lots 1 et 2, toujours absentes** de `frStrings.ts` dans ce commit :
- « Clics non capturés » ;
- `errEmailUnconfirmed` ;
- `errLoad`.
