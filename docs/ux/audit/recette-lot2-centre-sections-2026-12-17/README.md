# Recette · Lot 2, Centre de formation : sections Collection et Automatique (F4 §3) · 17/12

Code : `claude/dev-mvp` à d6805622. J'ai lancé en local, en clair et en sombre, les e2e `centre-sections` et `centre-sections-admin` : 0 échec. Les données sont fictives.

**Verdict : OK, avec 1 P2 et 4 P3.** Rien de bloquant.

## Conforme

- **Admin.** La carte « Sections » a, sur chaque ligne :
  - la poignée et la case à cocher ;
  - le badge du type ;
  - les flèches (Monter est désactivé sur la première ligne, Descendre sur la dernière) ;
  - le menu ⋯.

  Les aides disent bien qu'une Collection ne donne pas d'attestation et qu'une Automatique vide est masquée.
- **Page publique.**
  - Les sections suivent l'ordre de l'admin.
  - La hiérarchie des titres est h1 → h2 (sections) → h3 (modules).
  - La carte entière est un seul lien. Un module expiré n'a pas de lien.
  - À 390 px, la page ne défile pas en largeur.
- **Les décisions du dev sont validées :**
  - le titre « Sections » ;
  - le bouton « Gérer les formations » gardé à côté (un Parcours se crée là) ;
  - une Collection suit l'ordre des coches ;
  - une Automatique affiche par défaut les 30 derniers jours et 12 modules.
- **Lot 1 :** `VAR_ELSEWHERE` et `VAR_USED` utilisent bien « › » (U+203A). Ce P3 est levé.

## P2 · Deux titres « Formations » sur la même page

Quand une Collection se place entre deux Parcours, la page publique montre deux h2 « Formations ». Pour une personne qui parcourt la page au lecteur d'écran, les deux titres sont identiques. Règle :
- le premier groupe de parcours garde « Formations » ;
- chaque groupe suivant s'appelle « Autres formations » ;
- le compteur à côté reste celui du groupe (« 1 formation · 4 modules »).

## P3

1. **Aide de la carte Sections.** « Une formation masquée n’apparaît pas sur la page… » devient « Une section masquée n’apparaît pas sur la page, mais une formation masquée reste accessible à ceux qui ont son lien personnel. Les démos en brouillon ne sont jamais montrées. »
2. **États des modules.** « Expiré » et « Mot de passe » sont écrits comme du texte ordinaire : la carte d'un module expiré ressemble à celle d'un module ouvert. Il faut :
   - un badge sur la vignette, comme pour « Validé » et « En cours » dans la maquette : `clock` + « Expiré », `lock` + « Mot de passe » ;
   - pour un module expiré, la vignette à 60 % d'opacité (le texte garde son contraste).
3. **Admin à 390 px.** Les contrôles d'une ligne se répartissent sur 2 ou 3 lignes, et le ⋯ de « Nouveautés » tombe seul sur une troisième ligne. Sous 600 px, il faut :
   - ligne 1 : poignée, case, titre et méta ;
   - ligne 2 : le badge à gauche ; à droite, Monter, Descendre et ⋯ ;
   - le nombre d'apprenants passe dans la méta (« 4 modules · ordre imposé · 35 apprenants »).
4. **Ligne « Automatique ».** Sa méta ne dit pas combien de modules seront montrés. Ajouter « 12 modules au plus » : « Automatique · étiquettes : Bureautique · 12 modules au plus ».

## Non vérifié

- Les fenêtres Collection et Automatique, ouvertes : l'e2e ne les capture pas. Je les verrai dans la prochaine passe si le dev ajoute leurs captures.
- La CI du 2c tournait encore pendant la recette.

## Captures

`centre-sections-1440.png`, `centre-sections-390-sombre.png`, `centre-sections-admin(-sombre).png`, `centre-sections-admin-390(-sombre).png`.
