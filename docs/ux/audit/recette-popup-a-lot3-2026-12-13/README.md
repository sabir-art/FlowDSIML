# Recette du 13/12 : lot 3, popup A (D19) — focus du titre des Réglages (7dceb21a..750afdc0, HEAD b8e9980e)

- Extension construite pour l'e2e, avec le faux Supabase.
- `popup.e2e` : 157 ok, avec mes captures en plus, en clair et en sombre.

**Verdict : OK.**

- **Titre « Réglages de capture »**
  - Il reçoit le focus (`tabindex="-1"`) quand on ouvre les Réglages, par Entrée sur l'engrenage comme par le menu ⋯.
  - Il n'a pas d'anneau, au clavier comme à la souris (`reglages-clavier-*`, `reglages-souris-*`).
  - Il est annoncé, car c'est un titre de niveau 2 qui nomme la section.
- **Échap**
  - Depuis l'engrenage, Échap ramène à l'accueil, avec le focus sur l'engrenage.
  - Depuis le menu ⋯, le focus revient sur ⋯. C'est voulu : le focus revient au bouton qui a ouvert les Réglages.
- **Dessin** : conforme à la maquette popup A, avec l'engrenage enfoncé, le titre et la flèche de retour.
- La bannière « Cette page ne peut pas être capturée » vient de l'état du banc de test, pas du lot.
