# Re-recette du 13/12 : claude/dev-mvp f55e2cc7 (commit 2a874c2f)

**Verdict : KO.** L'interrupteur « Thème sombre » s'affiche comme une case à cocher. Voir `repos-*.png` et `focus-*.png`.

- **Mesures**
  - La case native mesure 18 × 18 px, alors que la piste devrait faire 28 × 16 px.
  - En sombre, elle s'affiche cochée, avec une coche.
  - Elle est collée au libellé, à 49 px du bord droit, au lieu d'être poussée à droite.
- **Cause**
  - Le style global `input[type='checkbox']` de `packages/ui/src/base-champs.css` (l. 153 à 197) s'applique.
  - Sa spécificité (0,1,1) l'emporte sur `.nav-theme__sw` (0,1,0) dans `apps/web/src/styles/app/coque.css` (l. 469 à 485). Les valeurs perdues sont la taille, le fond, la coche et `margin-left: auto`.
- **Correctif**
  - Écrire `.nav-theme .nav-theme__sw` (spécificité 0,2,0), y compris pour `:checked` et `:focus-visible`.
  - Remettre aussi à zéro ce que le style global ajoute : `border: 0`, `box-shadow: none`, `background-image` de la coche.
- **Ce qui est OK**
  - Fonctionnement : Espace bascule le thème et `checked` suit.
  - Rôle `switch` lu, axe vert.
  - Anneau de focus : 2 px, décalé de 2 px, mais autour de la case. Il tombera juste une fois la piste rétablie.
  - Éditeur : 8 px de chaque côté du filet, et le bouton thème est actif une fois la page chargée.

## Re-recette sur 4e4df90f : OK

Captures : `4e4df90f/`.

- **Piste**
  - 28 × 16 px, à 12 px du bord droit de l'entrée.
  - Éteinte en clair, allumée en sombre.
  - Le dessin est identique à la recette a23cc15d.
- **Focus**
  - Anneau extérieur de 2 px, décalé de 2 px, autour de la piste, en clair comme en sombre.
  - Pas de trait intérieur.
- **Fonctionnement et accessibilité**
  - Espace bascule le thème, `checked` suit, et le rôle `switch` est lu.
  - axe vert.
- **Éditeur** : toujours 8 px de chaque côté du filet.
