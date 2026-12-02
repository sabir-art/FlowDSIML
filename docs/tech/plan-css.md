# Plan : isoler les feuilles de style

> Date : 2 décembre 2026. Base : `main` après la mise en ligne des panneaux INSPECTOR.
> Ce document est un plan. Aucun fichier de code n'est modifié tant que le propriétaire n'a pas donné son accord.
> Il traite les problèmes 1.2, 2.1 et 2.2 de `docs/tech/audit-architecture.md`.

## 1. En bref

**Le problème.** Toutes les feuilles de style de l'app sont globales. Une règle écrite pour un écran peut changer un autre écran, et le résultat dépend de l'ordre dans lequel les feuilles sont chargées. C'est la cause des refontes visuelles qui cassent les écrans voisins.

**La méthode retenue.** On garde les noms de classes tels qu'ils sont, parce que les maquettes de l'UX et 172 tests s'appuient dessus. On isole par trois moyens simples :

1. **une classe appartient à un seul fichier**, rangé à côté du composant qu'il habille ;
2. **un script de garde** dans la CI refuse qu'un fichier style une classe qui appartient à un autre ;
3. **un contrôle « aucun changement visuel »** compare, avant et après chaque étape, les styles réellement appliqués à chaque élément de chaque écran.

**Le déroulé.** Une étape d'outillage sans risque, puis l'éditeur en trois étapes courtes, puis les autres zones une par une. Chaque étape tient en une demi-journée à une journée, ne change rien à l'écran, et s'annule par un simple retour arrière.

**Ce que cela demande au dev.** Pendant une étape, un seul fichier est gelé (par exemple `editor.css`), pour une demi-journée à une journée. Le reste de `apps/web` reste libre.

## 2. État mesuré aujourd'hui

Les chiffres viennent de scripts lancés sur `main` le 2 décembre (méthode : annexe A de l'audit).

| Mesure | Valeur |
|---|---|
| Fichiers CSS (apps et paquets) | 73 fichiers, 45 787 lignes |
| Classes distinctes | 3 772 |
| Classes stylées dans plus d'un fichier | 502, dont 401 dans l'app web |
| `apps/web/src/pages/editor/editor.css` | 5 290 lignes, 894 règles, 541 classes, 54 préfixes |
| Classes de `editor.css` aussi stylées ailleurs | 163 |
| `apps/web/src/components/inspector/inspector.css` | 2 271 lignes (931 avant INSPECTOR) |
| `@layer`, `@scope`, modules CSS | aucun |
| Tests e2e de l'app qui ciblent des classes | 172 sur 181, environ 1 200 noms de classes cités |

Trois faits décident de la méthode.

**Fait 1. Dans `editor.css`, les règles d'une même sous-fonction sont éparpillées.** Les 894 règles forment 164 blocs contigus pour 54 préfixes. Les commentaires (`cm-`) occupent 525 lignes en 11 blocs séparés ; le canevas (`canvas-`) 371 lignes en 14 blocs ; la voix (`vo-`) 369 lignes en 3 blocs. Découper le fichier « par préfixe » change donc l'ordre des règles. L'ordre compte quand deux règles de même force visent le même élément : il faut une preuve, pas une relecture.

| Préfixe | Lignes | Blocs séparés | Dossier qui l'utilise |
|---|---:|---:|---|
| `cm` (commentaires) | 525 | 11 | `pages/editor/comments` |
| `ed` (coque de l'éditeur) | 477 | 10 | `pages/editor`, `html`, `video` |
| `canvas` | 371 | 14 | `pages/editor` |
| `vo` (voix) | 369 | 3 | `pages/editor/voice` |
| `vp` (aperçu) | 285 | 1 | `pages/editor` |
| `ba` (avant / après) | 243 | 3 | `pages/editor`, lecteur |
| `rail` | 233 | 8 | `pages/editor`, `components` |
| `steplist` | 204 | 6 | `pages/editor` |
| `editor` | 202 | 13 | `pages/editor`, `analytics`, `demos` |
| `cap` (capture) | 144 | 5 | `pages/editor/capture` |
| 44 autres préfixes | 2 237 | 98 | divers |

**Fait 2. Les noms de classes ne nous appartiennent pas entièrement.** La règle D13 fait reprendre le CSS des maquettes à l'identique : `maquette.css` est générée depuis `docs/ux/maquettes/assets/mockup.css` (146 classes, préfixées par `.mk` au moment de la génération), et les propositions de l'UX utilisent des noms courts (`v`, `tr`, `val`, `wide`). Les tests citent environ 1 200 noms de classes. Renommer les classes casserait les deux.

**Fait 3. Des classes « communes » sont re-stylées par les zones.** `fd-btn` est stylée dans 15 fichiers, `fd-input` dans 13. `editor.css` contient aussi des préfixes utilisés hors de l'éditeur : `mode` (partage, présentateur, lecteur), `preview` (partage, démo), `logo`, `frame`, `step`.

## 3. Méthode retenue, et pourquoi

### Les options écartées

| Option | Pourquoi elle est écartée |
|---|---|
| **Modules CSS** (noms de classes générés) | Les noms changent à la construction. Les 172 tests qui ciblent des classes et le CSS des maquettes repris tel quel ne fonctionneraient plus. Coût : réécrire 235 composants. |
| **`@scope`** | Trop récent pour des postes d'entreprise dont le navigateur n'est pas toujours à jour. À revoir dans un an. |
| **Tout envelopper dans la classe de la zone** (`.editor .cm-x`) | Augmente la force de chaque sélecteur : l'ordre de priorité change partout, donc l'apparence aussi. |
| **`@layer` tout de suite** | Une règle hors couche l'emporte sur toute règle en couche. Passer en couches fichier par fichier changerait l'apparence à chaque étape. `@layer` n'a de sens qu'à la fin, d'un seul bloc par application (étape Z7). |
| **Un outil de CSS utilitaire** (Tailwind ou autre) | Contredit la règle D13 : les maquettes sont écrites en CSS classique. |

### La méthode : propriété des classes, garde automatique, preuve visuelle

**Règle 1 : une classe, un fichier propriétaire.** Chaque classe est définie dans un seul fichier CSS. Ce fichier est à côté du composant : `pages/editor/comments/comments.css` pour les classes `cm-*`. Les noms ne changent pas.

**Règle 2 : trois familles de fichiers, avec des droits différents.**

| Famille | Fichiers | Ce qu'ils ont le droit de styler |
|---|---|---|
| Socle | `packages/ui/src/*.css` | Les classes `fd-*` et les éléments HTML nus. Seule source des `fd-*`. |
| Maquette | `styles/maquette.css`, `styles/maquette-peau.css` (générés) | Les classes des maquettes, sous `.mk`. Jamais édités à la main. |
| Zone | Un fichier par zone ou sous-fonction | Uniquement ses propres classes. Pour adapter une classe du socle, il la combine avec une des siennes : `.cm-bar .fd-btn`, jamais `.fd-btn` seule. |

**Règle 3 : adapter sans peser.** Quand une zone doit adapter une classe commune, elle écrit `:where(.cm-bar) .fd-btn`. La partie entre `:where()` ne compte pas dans la force du sélecteur : l'adaptation reste locale sans gagner en priorité sur le reste. `:where()` est pris en charge par tous les navigateurs depuis 2021.

**Règle 3 bis, décidée par le propriétaire le 2 décembre 2026 : l'adaptation locale est permise.** Une zone peut
adapter une classe commune des maquettes (`help`, `field`, `btn`…) dans sa propre feuille, à condition que le
sélecteur commence par une classe de cette zone : `.cap-anim .help` dans la feuille qui définit `cap-anim`. Le garde
ne compte plus ce cas comme un écart. Il reste strict sur le reste : `.help` seule dans une feuille de zone, ou une
zone qui style la classe d'une autre zone, sont refusées. Les classes communes sont celles de `packages/ui` et des
feuilles générées depuis les maquettes (`maquette.css`, `maquette-peau.css`).

**Règle 4 : les maquettes restent intactes.** Les fichiers générés ne sont pas touchés, les noms de classes de l'UX non plus. Quand une maquette apporte un nom déjà pris (par exemple `mode`), la collision est signalée par le garde et se règle à la source, avec l'UX, pas par une retouche dans l'app.

**Ce que la méthode ne fait pas.** Elle ne renomme aucune classe, ne change aucun sélecteur existant pendant les déplacements, et n'introduit aucun outil de construction nouveau.

## 4. Les deux outils à écrire d'abord

### 4.1 Le garde : `scripts/check-css-scope.mjs`

Dans l'esprit des scripts de garde existants, lancé par `pnpm lint` et par la CI.

| Contrôle | Ce qu'il refuse |
|---|---|
| Propriété | Une classe définie (sélecteur dont elle est la cible finale) dans deux fichiers |
| Socle | Une classe `fd-*` stylée seule hors de `packages/ui` |
| Éléments nus | Un sélecteur sans classe (`button`, `h2`) dans un fichier de zone |
| Taille | Un fichier CSS de plus de 1 500 lignes, ou un fichier « en cours de découpage » qui grossit |
| Générés | Une modification manuelle de `maquette.css` ou `maquette-peau.css` (comparaison avec la sortie du générateur) |

Il fonctionne avec une **liste des écarts connus**, `scripts/css-ecarts.json`, produite une fois par `--update` : les 502 classes partagées d'aujourd'hui y sont inscrites. Le garde n'échoue que sur un écart **nouveau**. La liste ne peut que diminuer : un écart résolu en sort, et le script échoue si l'on tente d'en rajouter. Le script a ses tests (`scripts/check-css-scope.test.mjs`), comme les autres.

Effet immédiat, avant tout découpage : `editor.css` ne peut plus grossir, et aucune nouvelle classe ne peut être stylée à deux endroits.

### 4.2 La preuve : l'instantané des styles

Un script e2e, `apps/web/e2e/styles-instantane.cjs`, qui s'appuie sur ce qui existe déjà (faux Supabase, liste des pages de `a11y.e2e.cjs`, ouverture des outils par `editor-rail.cjs`).

- Il ouvre chaque écran de la liste, en thème clair et sombre, à 1 440 et 390 px, avec les panneaux, menus et fenêtres ouverts que les tests savent déjà ouvrir.
- Pour chaque élément visible, il relève tous les styles calculés par le navigateur, animations arrêtées, et en garde une empreinte.
- En mode comparaison, il prend deux instantanés (la base et la branche) et échoue en listant les éléments dont un style diffère, avec la propriété, la valeur avant et la valeur après.

C'est plus strict qu'une comparaison d'images : une différence d'un pixel caché ou d'une couleur proche est vue, et il n'y a pas de faux positifs dus au rendu des polices. Une tâche dédiée de la CI le lance sur les branches d'étape (durée estimée : 5 à 8 minutes, à mesurer).

Limite connue : l'instantané ne voit que les états qu'il ouvre. Les états rares (erreurs, survols) sont couverts par les tests existants, d'où la liste de contrôles de la section 6.

## 5. Les étapes

Chaque étape est un lot à part, sans fonctionnalité. Elle est acceptée si les quatre conditions de la section 6 sont remplies.

### Étape 0 : outillage (aucun CSS de l'app modifié)

| | |
|---|---|
| Contenu | Le garde et sa liste d'écarts ; l'instantané des styles et sa tâche de CI ; mesure de l'ordre de chargement des feuilles (voir risque R2) |
| Fichiers touchés | `scripts/check-css-scope.mjs` et son test, `scripts/css-ecarts.json`, `apps/web/e2e/styles-instantane.cjs`, `.github/workflows/ci.yml`, `package.json` (commande `lint`) |
| Fichiers gelés pour le dev | Aucun |
| Durée | 1 jour |
| Preuve | L'instantané comparé à lui-même sur `main` donne zéro différence, deux fois de suite (stabilité). Le garde passe sur `main` et échoue sur une classe dupliquée d'essai |

### Éditeur

**Étape E1 : regrouper, sans découper.** Dans `editor.css`, déplacer les règles pour que chaque préfixe forme un seul bloc, à l'intérieur du même fichier. C'est l'étape qui porte le risque d'ordre : elle est faite en cinq lots, un par famille, chacun prouvé par l'instantané.

| Lot | Familles regroupées | Lignes |
|---|---|---:|
| E1a | Commentaires : `cm`, `mi` | 630 |
| E1b | Voix et aperçu : `vo`, `voice`, `vp` | 720 |
| E1c | Canevas : `canvas`, `crop`, `blurm`, `browser`, `hs`, `frame` | 730 |
| E1d | Coque : `ed`, `editor`, `rail`, `steplist`, `panel`, `step` | 1 260 |
| E1e | Le reste : `cap`, `ba`, `gdpr`, `publish`, `fmt`, `ds`, `hsec`, `xlinks`, etc. | 1 950 |

Les 16 blocs `@media` qui mélangent plusieurs préfixes sont scindés : chaque famille reçoit son propre bloc `@media`, avec la même condition. Les 6 animations `@keyframes` gardent leur nom.

| | |
|---|---|
| Fichiers touchés | `apps/web/src/pages/editor/editor.css` seulement |
| Fichiers gelés pour le dev | `editor.css`. Les styles nouveaux de l'éditeur vont dans le fichier de la sous-fonction (`voice/voice.css`, etc.), créé pour l'occasion |
| Durée | 1 jour (cinq lots d'une à deux heures) |
| Preuve | Instantané identique après chaque lot ; même nombre de règles avant et après |

**Étape E2 : découper.** Chaque bloc devenu contigu part dans son fichier, à côté de son composant. `editor.css` devient un sommaire de quelques lignes qui importe les morceaux dans l'ordre exact des blocs.

```
pages/editor/editor.css            sommaire : @import dans l'ordre d'origine
pages/editor/shell.css             ed, editor, rail, steplist, panel, step
pages/editor/canvas.css            canvas, crop, blurm, browser, hs, frame
pages/editor/comments/comments.css cm, mi
pages/editor/voice/voice.css       vo, voice, vp
pages/editor/capture/capture.css   cap
…                                   un fichier par sous-dossier existant
```

| | |
|---|---|
| Fichiers touchés | `editor.css` et les nouveaux fichiers. Aucun composant : les trois imports de `editor.css` restent |
| Fichiers gelés pour le dev | `editor.css` |
| Durée | Une demi-journée |
| Preuve | Le CSS construit est identique à celui d'après E1, à l'octet près (même ordre, mêmes règles). Instantané identique |

**Étape E3 : rendre à chacun ses classes.** Traiter les 163 classes de l'éditeur aussi stylées ailleurs, par petits lots :

- les classes utilisées hors de l'éditeur (`mode`, `preview`, `logo`, `frame`, `step`, `notes`) partent dans un fichier partagé de `components/`, importé par ceux qui s'en servent ;
- les adaptations de classes du socle (`.fd-btn`, `.fd-input`) sont réécrites avec la règle 3, ou remontées dans `packages/ui` comme variantes quand elles se répètent ;
- la frontière avec `inspector.css` est fixée : l'inspecteur possède les classes des panneaux, l'éditeur n'y touche plus.

| | |
|---|---|
| Fichiers gelés pour le dev | Le fichier du lot en cours (un morceau de l'éditeur à la fois) |
| Durée | 1,5 jour, en lots d'une heure, étalables entre deux lots de fonctionnalités |
| Preuve | Instantané identique ; la liste des écarts du garde diminue à chaque lot |

### Autres zones

Même recette (regrouper, découper, rendre les classes), dans cet ordre, du plus risqué au moins risqué. Une zone par étape.

| Étape | Fichier | Lignes | Particularité | Durée |
|---|---|---:|---|---|
| Z1 | `components/inspector/inspector.css` | 2 271 | Vient de changer : à faire quand l'UX a validé les panneaux en ligne. Un fichier par composant de `components/inspector/` | 1 jour |
| Z2 | `pages/demos/demos.css` | 2 331 | Re-style 20 classes des contrôles du socle | 1 jour |
| Z3 | `styles/maquette-ajouts.css` | 3 180 | Devait rester « minimal ». Chaque règle repart dans la feuille de son écran ; ce qui manque à la maquette est signalé à l'UX | 1,5 jour |
| Z4 | `app.css` | 2 904 | Séparer la coque (barre latérale, en-tête, mise en page) des morceaux qui appartiennent à des écrans | 1 jour |
| Z5 | `settings.css`, `integrations.css`, `share-dialog.css`, `present.css`, `console.css`, `learners.css` | 6 100 | Déjà rangés par zone : surtout rendre les classes communes | 2 jours, un fichier par lot |
| Z6 | `apps/player/src/player.css`, `center.css` | 4 680 | Application à part, 250 couleurs écrites en dur : découpage d'abord, couleurs ensuite | 1,5 jour |
| Z7 | `@layer` | | Optionnel, en dernier, d'un bloc par application. Rend l'ordre de priorité explicite : socle, maquette, application, zone | 1 jour |

**Importer les trois feuilles « maquette » une seule fois** (problème 2.2) se fait avec Z3 : aujourd'hui elles sont importées depuis huit fichiers, ce qui change leur place dans l'ordre de chargement selon l'écran ouvert en premier.

**Total estimé** : 4 jours pour l'outillage et l'éditeur, 9 jours pour le reste, étalés. Ce sont des journées d'agent, hors attente de la CI.

## 6. Ce qui prouve qu'une étape n'a rien changé

Une étape est intégrée seulement si les quatre conditions sont vraies.

1. **Instantané des styles identique** entre la base et la branche : zéro différence.
2. **CI complète verte.** Elle tourne en entier à chaque push (20 minutes). Les contrôles les plus sensibles au CSS sont nommés ici pour la relecture :

   | Contrôle | Ce qu'il attrape |
   |---|---|
   | Audit axe-core, clavier | Contrastes, focus, structure |
   | Espacements mesurés §18.6 (1 440 et 390 px) | Marges et écarts entre blocs |
   | FIELD-01, un seul indicateur de focus (`champs-focus`) | États des champs |
   | Aucun défilement horizontal | Débordements |
   | Contrôles natifs, boutons natifs, chevrons | Styles du socle perdus |
   | Inspecteur, langage commun des panneaux | Panneaux de l'éditeur |
   | MOTION-01 | Transitions et animations |

3. **Garde vert**, et sa liste d'écarts n'a pas grandi.
4. **Aucun fichier `.tsx` modifié** dans les étapes E1 et E2. Dans les autres, seules des lignes `import '….css'` changent.

Si l'instantané signale une différence, l'étape n'est pas « presque bonne » : la règle déplacée est remise à sa place, ou la différence est comprise et corrigée avant de continuer.

## 7. Coordination avec le dev

Le dev travaille en continu sur `apps/web`. Le principe : geler peu, peu de temps, et prévenir.

**Avant chaque étape.** Le lead intègre sur `main` tout ce que le dev a en attente sur le fichier concerné. L'étape part de ce point propre.

**Pendant l'étape.**

| Étape | Fichier gelé | Durée du gel | Ce que le dev peut faire |
|---|---|---|---|
| 0 | Aucun | | Tout |
| E1 | `pages/editor/editor.css` | 1 jour | Tout le reste, y compris les `.tsx` de l'éditeur. Un style nouveau va dans le fichier de la sous-fonction |
| E2 | `pages/editor/editor.css` | Une demi-journée | Idem |
| E3 | Un morceau de l'éditeur par lot | 1 heure par lot | Tout le reste |
| Z1 | `components/inspector/inspector.css` | 1 jour | Tout le reste |
| Z2 à Z6 | Le fichier de l'étape | 1 jour au plus | Tout le reste |
| Z7 | Tous les CSS de l'application concernée | Une demi-journée | Les `.tsx` et la logique |

**Après l'étape.** Le lead intègre l'étape sur `main` dès que la CI est verte, puis le dev repart de `main`. Le gel est levé.

**Règles simples pour éviter les conflits.**

- Une étape CSS ne contient aucune fonctionnalité, et un lot de fonctionnalité ne déplace aucune règle CSS.
- Pas d'étape CSS sur une zone pendant qu'un lot visuel de l'UX y est en cours : c'est le lead qui choisit le moment.
- Dès l'étape 0, le garde empêche `editor.css` de grossir : le dev prend l'habitude d'écrire dans le fichier de la sous-fonction, ce qui prépare E2 sans effort.
- Si le dev doit absolument toucher un fichier gelé (correctif urgent), l'étape en cours est abandonnée et reprise après : elle est courte, la refaire coûte peu.

## 8. Risques et retour arrière

| N° | Risque | Probabilité | Parade |
|---|---|---|---|
| R1 | Un regroupement change l'ordre entre deux règles de même force, et un style bascule | Moyenne à l'étape E1 | Lots par famille ; instantané après chaque lot ; la règle fautive retourne à sa place |
| R2 | L'ordre de chargement des feuilles dépend de l'écran ouvert en premier, car chaque page chargée à la demande apporte ses feuilles. Un style peut donc déjà varier selon le parcours | À mesurer à l'étape 0 | L'instantané est pris selon deux parcours (arrivée directe sur l'écran, arrivée depuis la liste des démos). Les étapes E3 et Z réduisent ce risque en supprimant les re-définitions |
| R3 | L'instantané ne couvre pas un état rare | Faible | Les tests existants couvrent ces états ; une différence trouvée plus tard ajoute l'état à l'instantané |
| R4 | L'instantané est instable (dates, données, animations) | Moyenne au début | Étape 0 : deux passages identiques exigés avant toute étape ; animations arrêtées, données fixes du faux Supabase |
| R5 | Conflit avec le travail du dev | Faible avec les gels courts | Section 7 ; une étape abandonnée se refait vite |
| R6 | Une maquette apporte un nom de classe déjà pris | Faible | Le garde le signale à l'intégration ; réglé avec l'UX à la source, sans retouche dans l'app |
| R7 | Le découpage multiplie les petits fichiers | Faible | Un fichier par sous-dossier existant, pas plus ; aucun nouveau dossier |
| R8 | Passage à `@layer` (Z7) : toute règle restée hors couche l'emporte | Moyenne | Étape optionnelle, en dernier, d'un bloc ; décidée seulement si les étapes précédentes ne suffisent pas |

**Revenir en arrière.** Chaque étape est un petit nombre de commits qui ne changent aucun comportement. L'annuler se fait par `git revert` de ces commits, sans effet sur les autres étapes puisqu'elles ne dépendent pas les unes des autres. Après un retour arrière, `node scripts/check-css-scope.mjs --update` remet la liste des écarts en accord avec le code. Aucune étape ne touche la base de données ni le déploiement.

## 9. Ce qui est demandé au propriétaire

1. **Accord sur la méthode** : garder les noms de classes, une classe par fichier, garde automatique, preuve par instantané.
2. **Accord pour l'étape 0 et les étapes E1 à E3** (4 jours d'agent). Les autres zones se décideront après, au vu du résultat sur l'éditeur.
3. **Qui écrit quoi.** L'instantané est un fichier de `apps/web/e2e/`, et les étapes modifient des CSS de `apps/web` : ce sont des zones du dev. Deux possibilités : la session d'audit réalise les étapes avec un périmètre étendu à ces seuls fichiers, ou le dev les réalise d'après ce plan. La première évite de détourner le dev de ses lots.

## Annexe : hypothèses

- Les durées sont des estimations d'agent, non mesurées. La première étape réelle (E1a) servira d'étalon.
- Le risque R2 est déduit du fonctionnement du chargement à la demande ; je ne l'ai pas observé sur un build. L'étape 0 le mesure.
- La durée de la tâche d'instantané (5 à 8 minutes) est une estimation d'après les durées des tests qui parcourent toutes les routes.
- Le classement des préfixes par famille (E1a à E1e) vient d'une analyse automatique des noms ; quelques classes changeront de famille à la relecture.
