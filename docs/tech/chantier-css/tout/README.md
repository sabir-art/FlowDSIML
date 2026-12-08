# Rangement de toutes les feuilles de plus de 600 lignes (8 décembre 2026)

Outils, cartes et preuves du lot « tout ranger d'un coup » : 18 feuilles d'`apps/web` découpées, une feuille par
famille de classes, chacune dans son commit. Le mode d'emploi pour la suite est dans
`docs/tech/css-ou-ranger.md` ; ce dossier garde ce qui a servi, pour refaire ou vérifier.

Comme les outils du dossier parent, ces scripts ont tourné depuis un dossier de travail hors du dépôt : ils
contiennent des chemins absolus de la session, à adapter avant de les relancer.

## La méthode, en bref

1. **Relevés** : quelles classes se rencontrent sur un même élément, ou l'une dans l'autre ?
   - d'après le code : `oracle.mjs` (corrigé ce jour : une classe écrite `ed${…}` est lue en entier, et les
     classes des parties calculées sont comptées) ;
   - d'après les écrans : les 195 écrans de l'instantané, puis les 188 e2e de l'app (`oracle-e2e.cjs`,
     fusion par `oracle-merge.mjs`) ;
   - d'après une relecture du code quand un relevé est trop prudent : `relectures.json` (54 paires, avec la raison).
2. **Carte des familles** : préfixe de classe → feuille.
   - à la main pour les feuilles simples (`cartes/voice.json`…) ;
   - `autocarte.mjs` : d'après les sections de la feuille d'origine ;
   - `scc-carte.mjs` : pour les feuilles où des familles se croisent. Les familles dont les contraintes
     d'ordre forment une boucle restent dans la même feuille ; les autres suivent la carte souhaitée
     (`souhaits/*.json`). Une famille coupée en deux par l'ordre donne une feuille `…-suite.css`.
3. **Regroupement et découpe** : `regroup.mjs` (ne change jamais l'ordre de deux règles qui peuvent se disputer
   une propriété), puis `split-gen.mjs` (une feuille par famille, le fichier d'origine devient un sommaire).
4. **Preuves**, pour chaque feuille : `verify.mjs` deux fois (après regroupement, puis après mise en forme) :
   mêmes règles, contenu identique, aucune paire à risque inversée. Puis le garde, puis l'instantané des styles.

`feuille.sh` enchaîne 3 et 4 ; `commit-feuille.sh` ajoute le contrôle du garde et le commit ; `sheets.txt` donne,
pour chaque feuille, son chemin, son titre, le préfixe ou le sous-dossier de ses nouvelles feuilles.

## Deux règles de placement à connaître

- Une règle va dans la feuille de sa **cible** (la première classe de son dernier maillon).
- Une règle qui **adapte une classe commune** (`.wh-table .badge`, `.nt-table .fd-switch`) suit sa première
  classe, pour rester dans la feuille qui définit cette classe : c'est ce que le garde permet déjà.

`fam.mjs` porte ces règles ; `scripts/check-css-scope.mjs` les vérifie avec `scripts/css-familles.json`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `sheets.txt`, `cartes/`, `souhaits/` | Les 17 feuilles de ce lot (demos.css est dans `../demos`), leurs cartes et descriptions |
| `fam.mjs` | Famille d'une règle d'après une carte |
| `autocarte.mjs`, `scc-carte.mjs`, `scc-all.sh`, `passe-scc.sh` | Construction des cartes |
| `regroup.mjs`, `split-gen.mjs`, `verify.mjs`, `css.mjs` | Regroupement, découpe, preuve |
| `oracle.mjs`, `oracle-e2e.cjs`, `oracle-merge.mjs`, `relectures.json` | Relevés et relectures |
| `feuille.sh`, `poser.sh`, `commit-feuille.sh`, `deplace-ecarts.mjs` | Enchaînement, et suivi des écarts connus du garde quand une règle change de fichier |
| `familles.mjs` | Écrit `scripts/css-familles.json` à partir des cartes |
| `coupes.mjs`, `fams.mjs` | Mesures (coupes possibles sans classe à cheval, lignes par famille) |
| `retire-mortes.mjs` | Retire les règles d'une liste de classes mortes |

## Suite du 8 décembre : socle, lecteur, extension, classes mortes

- **`packages/ui/src/base.css`** : `tranches.mjs` coupe la feuille en tranches consécutives, là où aucune classe n'est
  à cheval (`coupes.mjs` donne ces endroits). Aucune règle ne bouge : le CSS construit est identique à l'octet.
- **Lecteur** (`apps/player`) : il n'a pas d'instantané des styles. Deux précautions le remplacent :
  - un relevé du code plus prudent (`PX=player node oracle.mjs`) : une classe citée hors d'une expression de
    classes (variable, `classList`, HTML écrit à la main) peut rencontrer toutes celles de son fichier ; et, avec
    `LIN_PRUDENT=1`, deux maillons peuvent toujours être sur une même lignée ;
  - `styles-e2e.cjs` et `styles-run.sh` : pendant les 51 e2e qui ouvrent le lecteur, on relève les styles calculés
    de chaque élément de ses pages (signature de l'élément et propriétés décidées par la cascade), avant et après
    la découpe, puis on compare les deux ensembles.
- **Extension** : découpes posées (`cartes/ext-*.json`, relevé `PX=ext` : toutes les classes citées dans un même
  fichier comptées ensemble) ; preuve visuelle par `ext-styles.cjs` (styles calculés des pages construites).
- **Classes mortes** : `verif-mortes.mjs` cherche chaque classe dans tout le dépôt ; `retire-mortes.mjs` retire les
  règles des classes sûres ; `mortes-en-doute.md` donne la raison de celles qui restent.
