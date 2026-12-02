# Outils du chantier CSS (étapes E1 à E3)

Ces scripts ont servi une fois, depuis un dossier de travail hors du dépôt. Ils sont gardés ici comme référence pour
les zones suivantes. Ils contiennent des chemins absolus de la session d'origine : à adapter avant de les relancer.
Le garde (`scripts/check-css-scope.mjs`) et l'instantané (`apps/web/e2e/styles-instantane.cjs`) sont, eux, dans le
dépôt et se lancent tels quels.

| Fichier | Rôle |
|---|---|
| `css.mjs` | Lecture d'une feuille, force d'un sélecteur, propriétés qui se recouvrent, « deux règles peuvent-elles se disputer un style ? » |
| `oracle.mjs`, `dom-oracle.cjs` | Classes posées sur un même élément d'après le code, puis d'après les écrans ouverts |
| `regroup.mjs` | E1 : regroupe les règles par préfixe sans inverser deux règles à risque (tri topologique) |
| `verify.mjs` | Preuve : mêmes règles avant et après, aucune paire à risque inversée |
| `contig.mjs` | Vérifie que chaque préfixe et chaque futur fichier forment un seul bloc |
| `split.mjs` | E2 : écrit une feuille par bloc et le sommaire d'`@import` |
| `move-insp.mjs`, `virt.sh` | E3 lot 2 : déplace les règles d'`inspector.css` et reconstitue l'ordre réel des feuilles de l'écran Éditeur |
| `carte-fichiers.json` | Préfixe de classe → feuille de l'éditeur |
| `relectures.json` | Les paires de règles relues à la main dans le code, avec la raison, et les classes mortes |
| `regles-gardees-inspecteur.json` | Les 20 règles laissées dans `inspector.css` au lot 2 |
