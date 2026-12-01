# Centre de formation : nom, place, cycle et vocabulaire (retour client du 01/12)

> « C'est quoi, je ne comprends pas l'utilité de cette page. » (client, à propos de l'entrée « Parcours de formation »)

**Planche** : `planche-centre-formation.png`. Ce sont les vraies pages de l'app, captures à DSF 2 en 1440 px, avec la proposition injectée dans la page. Les captures sont dans `captures/` : `avant-*` et `apres-*`, en FR, en EN et en sombre.

## 1. Constat (mesuré dans le code, main 4829576)

- **Trois noms pour une seule chose** :
  - la barre latérale dit « Parcours de formation » (`nav.paths`, en EN « Learning paths ») ;
  - la page qu'elle ouvre s'appelle « Centre de formation » (`center.title`, en EN « Training centre ») ;
  - ses réglages parlent de « Formations visibles » (EN « Visible courses »).
- **L'entrée est mal placée** : elle est dans le groupe principal, entre Sandbox et Médiathèque, alors que la section « Formation » existe juste dessous et ne contient qu'« Apprenants ».
- **Le cycle est invisible** :
  - les formations se créent dans « Gérer les formations », depuis Apprenants ou depuis la carte « Formations visibles » du centre ;
  - le centre ne dit nulle part qu'il faut d'abord une formation ;
  - à l'état vide, seul l'avertissement « Ajoutez au moins une formation visible pour publier le centre » apparaît, sans dire comment.
- **Vocabulaire dispersé**. Dans `fr.json` :
  - « formation » 70 fois ;
  - « parcours » 22 fois, avec deux sens : le chemin d'un visiteur dans une démo, et 4 fois une formation ;
  - « module » 55 fois.

  Dans `en.json`, une formation s'appelle « Course » 56 fois, mais aussi « Learning paths », « Training paths » et « Training path ». Les articles d'aide disent « parcours » (FR) et « paths » (EN) pour les formations.

## 2. Proposition

### 2.1 Navigation

- L'entrée s'appelle **« Centre de formation »** (EN : **« Training centre »**). C'est le titre de la page.
- Elle passe **dans la section « Formation »**, en tête, avant « Apprenants ». La section regroupe alors tout le domaine, et le groupe principal reste celui des démos (Démos, Sandbox, Médiathèque, Analytics).
- **Icône** : Lucide `school`, à la place de `route`, qui évoque un chemin et entretient la confusion avec « parcours ». « Apprenants » garde `graduation-cap`.
- **Droits inchangés** : l'entrée est visible pour les propriétaires et les admins (`members.manage`).
- L'entrée est active (`aria-current="page"`) sur `/center`. La maquette injectée ne montre pas cet état ; le dev reprend celui des autres entrées.

### 2.2 Vocabulaire unique

| FR | EN | Définition (à reprendre dans l'aide et le glossaire) | Ne plus employer |
| --- | --- | --- | --- |
| **Formation** | **Course** | Suite ordonnée de démos publiées, que l'apprenant suit et valide | « parcours de formation », « learning path », « training path », « programme » |
| **Module** | **Module** | Une démo dans une formation | « leçon », « chapitre » (le chapitre est un découpage dans une démo) |
| **Centre de formation** | **Training centre** | Page publique de l'espace qui présente les formations visibles ; l'apprenant s'y inscrit et y suit sa progression | « parcours de formation », « learning paths » |
| **Apprenant** | **Learner** | Personne inscrite qui suit une formation | (ne pas confondre avec **Visiteur / Visitor** : il regarde une démo sans compte) |
| **Parcours** | **Journey** | Réservé au chemin d'un visiteur **dans une démo** : règles de suite, entonnoir | Jamais pour une formation |

**Clés à changer** (FR | EN) :
- `nav.paths` : « Centre de formation » | « Training centre ». La clé est à renommer en `nav.center`.
- `distribute.tab.training` : « Formation » | « Course ».
- `analytics.adv.al.path` : « Formation » | « Course ».
- `analytics.adv.al.noPath` : « Aucune formation » | « No course ».
- `analytics.adv.al.pathRequired` : « Choisissez une formation. » | « Choose a course. ».
- Nouvelles clés pour le guide (§2.4) : `center.guide.*`.

**À harmoniser dans un second temps, hors de ce lot** : en EN, le chemin d'un visiteur se dit aujourd'hui « tour », « flow », « path » ou « journey » (`editor.form.position`, `editor.rules.*`, `demos.newHint`, `ctype.line.captures`). Le glossaire fixe « Journey ».

**Aide** : les articles `centre-formation` et `suivre-apprenants` sont corrigés en FR et en EN (`aide/` de ce dossier, à copier dans `apps/web/src/aide/` et `aide/en/`). `reglages-demo` garde « parcours » au sens du chemin du visiteur ; en EN, « Set up the path » devient « Set up the journey ».

### 2.3 Où l'on crée les formations, et le lien avec le centre

**On garde la structure de base** : pas de nouvelle page. Les formations se créent toujours dans la fenêtre « Formations et structures » (« Gérer les formations »), qui reste **un seul composant** ouvert depuis deux endroits (§20) :
- **Apprenants** › **Gérer les formations** : c'est le cas aujourd'hui ;
- **Centre de formation** › carte **Formations visibles** › **Gérer les formations** : le bouton existe déjà. Il est repris dans le guide de l'étape 1.

**Le cycle que la personne doit comprendre** :

`Créer une formation (démos publiées → modules)` → `la rendre visible dans le centre` → `publier le centre` → `les apprenants la suivent (Apprenants)`

### 2.4 Guide en tête de la page du centre

- **Carte** en tête de colonne, avant « Type de centre ».
  - Phrase d'explication (15 px) : « Votre centre de formation est la page publique où vos apprenants trouvent vos formations et suivent leur progression. »
  - Puis **3 étapes** côte à côte : pastille numérotée de 28 px, titre en 15 px 600, aide en 13,5 px atténuée.

| # | Titre | Aide | Action |
| --- | --- | --- | --- |
| 1 | Créez une formation | Choisissez des démos publiées : chacune devient un module. | **Gérer les formations** (secondaire), ou **Créer une formation** (principal) à l'état vide |
| 2 | Rendez-la visible ici | Dans **Formations visibles**, cochez-la et choisissez l'ordre. | — |
| 3 | Publiez le centre | Les apprenants s'inscrivent et la suivent. Leur progression est dans **Apprenants**. | — |

- **État de chaque étape**, calculé :
  - « Fait » : coche verte ;
  - « À faire maintenant » : fond de marque léger, numéro plein, mention « À faire maintenant » ;
  - « Plus tard » : numéro gris.
- **État vide** (aucune formation) :
  - l'étape 1 est « À faire maintenant », avec le bouton principal **Créer une formation**, qui ouvre la même fenêtre sur « Nom de la nouvelle formation » ;
  - l'avertissement jaune disparaît, car le guide le remplace : on ne dit pas deux fois la même chose.
- **Les 3 étapes faites** :
  - le guide se replie en une ligne ;
  - le bouton **Masquer le guide** (fantôme) apparaît ; le choix est gardé par personne, et le guide se rouvre depuis l'aide de la page (?).
- **EN** : « Your training centre is the public page where your learners find your courses and track their progress. », puis « Create a course » / « Make it visible here » / « Publish the centre », et « Manage courses », « Create a course », « Hide the guide ».
- **Accessibilité** :
  - liste ordonnée (`ol`) ;
  - l'état est écrit en texte (« Fait », « À faire maintenant ») et pas seulement en couleur ;
  - le bouton garde le focus FIELD-01 ;
  - à 390 px, les 3 étapes passent l'une sous l'autre.

### 2.4 bis Disposition et largeurs (retour du client du 01/12 : « garder un œil sur la carte »)

Sur la première planche, la carte était posée **dans la colonne des réglages** (700 px) : chaque étape n'avait que 210 px, le titre « Créez une formation » passait sur deux lignes, l'aide sur trois, et le bouton débordait de l'étape. Corrigé ainsi (planche `planche-guide-v2.png`, captures `captures-v2/`, injectées dans la vraie page) :

- **Place** : la carte est **au-dessus des deux colonnes** (réglages et aperçu), sur toute la largeur du contenu de la page. Elle ne partage plus la colonne des réglages.
- **Largeur minimale d'une étape : 280 px.** Les 3 étapes sont côte à côte seulement si la carte fait **au moins 880 px** de large (3 × 280 + 2 × 12 d'écart + marges) ; en dessous, elles passent **l'une sous l'autre**. Le seuil se règle par une requête de conteneur sur la carte, pas sur la largeur de l'écran.
- **Mesuré** :

| Fenêtre | Largeur de la carte | Disposition | Étape |
| --- | --- | --- | --- |
| 1 024 px | ≈ 895 px, moins les marges : sous le seuil | **Liste** : une ligne par étape (pastille, titre et aide, bouton à droite) | toute la largeur |
| 1 280 px | ≈ 1 150 px | **3 colonnes** | ≈ 360 px |
| 1 440 px | ≈ 1 120 px (barre latérale dépliée) | **3 colonnes** | ≈ 350 px |

- **Hiérarchie des textes** (de haut en bas) :
  1. phrase d'explication, 15 px, 70 caractères par ligne au plus ;
  2. dans chaque étape : pastille numérotée de 28 px, **titre 15 px 600, toujours sur une ligne** à ces largeurs ;
  3. état en **pastille** de 12 px 600 sous le titre (« À faire maintenant », « Fait »), et pas en texte coloré seul ;
  4. aide 13,5 px atténuée, **2 lignes au plus** en colonnes, 1 ligne en liste ;
  5. bouton sous l'aide en colonnes, à droite de l'étape en liste ; **jamais plus large que l'étape**.
- **Étape « à faire maintenant »** : fond de marque léger sur toute l'étape, bouton compris. Les autres étapes ont un filet de 1 px.
- **3 étapes faites** : la carte se replie en **une ligne** (coche, « Les 3 étapes sont faites. Votre centre est publié ; la progression des apprenants est dans Apprenants. », « Gérer les formations », « Masquer le guide »). EN : « All 3 steps are done. Your centre is published; learner progress is in Learners. »
- **e2e** à ajouter : à 1 024, 1 280 et 1 440 px, aucun titre d'étape sur deux lignes, aide sur 2 lignes au plus, bouton entièrement dans son étape, disposition en liste sous 880 px de carte.

### 2.5 Grille de décision (AGENT-01 §0, appliquée ici)

| Changement | Valeur | Risque pour l'expérience | Clarté | Décision |
| --- | --- | --- | --- | --- |
| Renommer l'entrée en « Centre de formation » | Forte : un seul nom, le même que le titre | Faible : les habitués lisent un nom plus juste | ✓ | **Oui** |
| Déplacer l'entrée dans la section Formation | Forte : le domaine est regroupé | Faible : on la déplace de 3 lignes, dans la même barre | ✓ | **Oui** |
| Guide en 3 étapes en tête du centre | Forte : il répond au « c'est quoi ? » et montre le cycle | Faible : il se replie une fois fait et peut se masquer | ✓ | **Oui** |
| Nouvelle page « Formations » dans la barre | Moyenne | **Élevé** : la structure change, le contenu existe déjà en double | — | **Non** : on garde la structure de base |
| Vocabulaire unique FR et EN, avec l'aide | Forte | Nul | ✓ | **Oui** |
| Renommer « parcours » partout en EN (« journey ») | Moyenne | Faible | ✓ | **Plus tard**, lot séparé |

## 3. Pour le dev

- La barre (`Layout.tsx`) : déplacer l'entrée `/center` sous `nav.training`, avant `/learners` ; icône `School` ; clé `nav.center`.
- `CenterSettings.tsx` : la carte guide, avec ses états calculés à partir des formations, des formations visibles et du statut de publication. Elle remplace l'avertissement à l'état vide. Le choix « Masquer » est gardé par personne.
- `PathsDialog` : le même composant, ouvert depuis le guide, en mode création à l'état vide.
- Les clés i18n du §2.2, et les 2 articles d'aide en FR et en EN (`aide/` de ce dossier).
- e2e :
  - entrée dans la section Formation ;
  - libellés FR et EN ;
  - guide vide (étape 1 active, bouton qui ouvre la fenêtre) ;
  - guide complet replié ;
  - pas d'avertissement en double ;
  - 390 px.

Demandes concernées : retour du client sur « Parcours de formation » (nom, place dans la navigation, vocabulaire unique, cycle, en-tête explicatif et état vide).
