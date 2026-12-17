# Recette · agent : projecteur, zones floutées, variable (17/12)

Code : `claude/dev-mvp` à 0417ae60. Je n'ai lancé en local, en clair et en sombre, que les e2e `agent-reglages` et `agent-medias` : 0 échec, aucune erreur JS. La CI de 0417ae60 tournait encore au moment de la recette. Les données sont fictives.

| Outil | Verdict | Ce que j'ai vu |
| --- | --- | --- |
| `set_spotlight` | **OK** | Carte « Projecteur de la démo · Projecteur réglé », une ligne par réglage : « Projecteur : Éteint → Allumé », « Taille du halo : 220 px → 300 px », « Assombrissement : 55 % → 70 % ». Les valeurs barrées gardent leur contraste en clair et en sombre. « Allumé / Éteint » est validé : l'accord avec « projecteur » est juste. |
| `add_blur_zones` | **OK** | Carte « Étape 1 · Zones floutées ajoutées », ligne « Zones floutées : aucune → 1 zone ». Sur le canevas, la zone apparaît là où était l'adresse e-mail. « Tout annuler » retire bien la zone. |
| `apply_variable` | **OK, avec 1 P2** | La variable s'affiche en puce dans la carte, jamais en `{{…}}`. |

## P2 · Libellé de la puce (réponse à la question du dev)

La puce doit prendre le **libellé de la variable de l'espace** (« Entreprise »), pas celui du catalogue (« Nom de l'entreprise »). Deux raisons :
- c'est le nom que la personne voit dans le panneau Variables ;
- `set_variable` peut le renommer (§1 quater), et la carte doit suivre ce renommage.

Le libellé du catalogue ne sert que si la variable de l'espace n'a pas de libellé.

## Hors recette, déjà présent avant l'outil

- **P2 :** la liste des étapes, le fil « Étape 1 · … » et la checklist du canevas montrent « {{company}} 1 » en brut. Ces vues n'ont jamais formaté les variables dans les titres (`StepName` affiche `s.title` tel quel) : ce n'est pas l'agent qui l'a introduit. À traiter à part : puce ou valeur d'exemple, selon le réglage « Aperçu avec ».

## Captures

`agent-projecteur(-sombre).png`, `agent-flou(-sombre).png`, `agent-variable(-sombre).png`.
