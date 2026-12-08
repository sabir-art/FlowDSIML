# Où mettre une nouvelle règle CSS

Page courte, à lire avant d'écrire du CSS dans `apps/web`. Le garde `scripts/check-css-scope.mjs` (lancé par
`pnpm lint` et par la CI) vérifie tout ce qui suit.

## En trois questions

1. **La classe existe déjà ?** La règle va dans la feuille qui définit déjà cette classe. Une classe appartient à
   une seule feuille.
2. **La classe est nouvelle ?** Son préfixe dit sa feuille. Cherche le préfixe dans `scripts/css-familles.json` :
   la carte donne, pour chaque feuille découpée, la feuille de chaque préfixe. Le plus long préfixe l'emporte
   (`insp-fold` avant `insp`). Un préfixe absent de la carte va dans la feuille marquée `*` (le reste).
3. **C'est un nouvel écran ou un nouveau composant ?** Crée sa feuille à côté de lui, avec un préfixe à lui,
   et importe-la depuis le composant.

Cas particulier : pour adapter une classe commune (`.help`, `.btn`, `.fd-btn`…) dans une zone, écris
`.ma-zone .help` dans la feuille qui définit `.ma-zone`. L'adaptation suit sa zone, pas la classe commune.

## Les feuilles découpées

Une feuille trop longue a été découpée en plusieurs feuilles, une par famille de classes. Le fichier d'origine
reste : c'est un **sommaire**, qui ne contient que des `@import`.

- N'écris jamais de règle dans un sommaire.
- Ne change pas l'ordre des `@import` : c'est l'ordre prouvé des règles. Deux règles de même force qui
  touchent la même propriété se départagent par cet ordre.
- Une feuille nommée `…-suite.css` est la suite d'une famille, placée plus loin parce que l'ordre l'exige.

Exemple : `apps/web/src/pages/demos/demos.css` importe `page.css`, `liste.css`, `nouvelle-demo.css`… Une règle
pour `.nd-source` va dans `nouvelle-demo.css`, parce que la carte range le préfixe `nd` dans cette feuille.

## Ce que le garde refuse

| Refus | Message | Que faire |
|---|---|---|
| Règle hors de la feuille de sa famille | `HORS FAMILLE …` | Déplacer la règle dans la feuille indiquée. |
| Règle dans un sommaire | `… est un sommaire` | Même chose. |
| Classe définie dans deux feuilles | `propriété : …` | Garder une seule feuille pour la classe. |
| Classe `fd-*` stylée seule hors de `packages/ui` | `socle : …` | La combiner avec une classe de la zone, ou la modifier dans `packages/ui`. |
| Élément nu (`button`, `h2`) | `élément nu …` | Ajouter une classe. |
| Classe stylée que le code ne pose pas | `morte : …` | Retirer la règle, ou poser la classe. |

## Ce que le garde signale sans refuser (règle D18)

Un fichier = un sujet ; 600 lignes n'est qu'un signal. Le garde affiche `AVERTISSEMENT` et ne bloque pas.

| Signal | Message | Que faire |
|---|---|---|
| Feuille de plus de 600 lignes | `AVERTISSEMENT taille : … fait 612 lignes` | Vérifier si elle mélange plusieurs sujets ; si oui, découper par famille (voir plus bas). |
| Feuille en cours de découpage qui grossit | `AVERTISSEMENT gel : …` | Écrire plutôt la règle dans la feuille de la sous-fonction. |

Les feuilles générées (`tokens.css`, `maquette.css`, `maquette-peau.css`) ne sont pas contrôlées en taille.

La liste des écarts connus (`scripts/css-ecarts.json`) ne peut que diminuer. Quand tu en résous un, lance
`node scripts/check-css-scope.mjs --update` et joins le fichier au commit.

## Découper une feuille qui dépasse 600 lignes

1. Choisis les familles : un préfixe de classe par sous-partie (`xx-liste`, `xx-fiche`).
2. Déplace les règles, sans en changer une seule, dans une feuille par famille. Garde l'ordre des règles à
   l'intérieur de chaque feuille.
3. Le fichier d'origine devient le sommaire : un `@import` par feuille.
4. Ajoute la carte dans `scripts/css-familles.json`.
5. Prouve qu'il n'y a aucun changement visuel : `node e2e/styles-instantane.cjs` (voir `apps/web/e2e/README.md`).
   Si deux familles se disputent une propriété, leur ordre compte : les outils et la méthode sont dans
   `docs/tech/chantier-css/README.md`.

Un déplacement de règles ne se mêle jamais à une fonctionnalité : un commit pour l'un, un commit pour l'autre.
