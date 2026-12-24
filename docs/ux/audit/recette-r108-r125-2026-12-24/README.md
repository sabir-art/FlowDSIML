# Recette r108 + r125 — vignettes par type (24/12)

## Partie A (e369394f) : OK

`vignettes-type` : 13 ok à chacune des 4 combinaisons (clair, sombre, 1440, 390).

Ce qui est conforme :
- **Où :** Mes démos (grille et liste), page Sandbox, Catalogue public.
- **Démo sans capture :** elle montre l'illustration de son type (Captures, HTML, Vidéo, Sandbox), avec les jetons du thème. Le point rose et le faux cadre ont disparu.
- **Illustrations :** elles n'ont aucun texte lisible, ce qui va dans le sens de l'amélioration A1 de la recette r109.
- **Démo vide :** « 0 étape · à compléter ».
- **Catalogue, bandeau plus large que 16:10 :** le dessin est entier, centré, sur le fond prolongé. **Validé**, mieux qu'un recadrage qui coupait la pastille `</>`.
- **Démo guidée vide :** elle montre l'illustration Captures. Validé, tant que ce type n'a pas son dessin.

![Vignettes par type : Mes démos (clair, sombre), Catalogue (1440 clair, 390 sombre)](vignettes-type.png)

## Réponse à la question du dev

**Modules du Centre de formation :** oui, ils prennent aussi la vignette choisie, ou l'illustration du type par défaut. Une démo doit avoir la même image partout : Mes démos, Catalogue, Centre.

## Parties B et C (c64efa49, d71213ef) : OK

`vignette-choisie` : 29 ok en clair et en sombre, avec la base à jour du lot A.

Ce qui est conforme :
- **Fenêtre « Changer la vignette » :** vignette actuelle en grand, puis une grille en 16:10. La grille commence par « Vignette par défaut », puis les étapes numérotées (« 1. Écran 1 », « 2. Écran 2 »). Le choix porte le contour r095. Les boutons sont « Annuler » et « Utiliser cette vignette ».
- **Démo sans étape :** seule la vignette par défaut est proposée, avec « Ajoutez des étapes pour choisir une image ». « Utiliser cette vignette » reste inactif. C'est juste.
- **Après le choix :** toast « Vignette de la démo mise à jour. » et la carte change.
- **Retour à la vignette par défaut :** il se fait en choisissant la tuile « Vignette par défaut » dans la grille. C'est plus simple qu'un bouton séparé : **validé** à la place du bouton de la spec.
- **Éditeur :** « Utiliser comme vignette » et « Utiliser l’image affichée comme vignette » (vidéo) sont couverts par le test.
- **Vignette publiée :** elle a les masques incrustés, et elle apparaît dans le catalogue.

**Pas de maquette nécessaire :** la fenêtre faite sur la modale commune est conforme à la spec.

![Changer la vignette : clair, sombre, carte mise à jour, démo vide](vignette-choisie.png)

## Verdict

**r108 + r125 OK en entier** (b051eb47..d71213ef). Le chef peut les intégrer avec le lot A, une fois la CI verte.
