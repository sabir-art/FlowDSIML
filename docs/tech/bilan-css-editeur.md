# Bilan : isolation des feuilles de style de l'éditeur

> Date : 2 décembre 2026. Plan : `docs/tech/plan-css.md`. Étapes faites : 0, E1, E2, E3.
> Aucune autre zone n'a été touchée. La suite demande un nouvel accord du propriétaire.

## 1. En bref

- La feuille de l'éditeur (5 300 lignes, 54 préfixes mélangés) est devenue onze feuilles, chacune à côté de son
  composant. `editor.css` n'est plus qu'un sommaire de 14 lignes.
- Un garde, dans la CI et dans `pnpm lint`, empêche le chevauchement entre fichiers d'augmenter.
- Aucun sélecteur ni aucune déclaration n'a été modifié, aucun composant n'a été touché. Les règles ont seulement
  changé de place.
- Chaque étape a sa preuve « zéro changement visuel » (section 3).
- **Réserve** : à l'heure où ce bilan est écrit, aucune CI complète n'a fini sur les commits d'E1 à E3. Chaque
  nouvelle intégration a annulé la CI précédente. Les contrôles d'accessibilité, d'espacements, de focus et de
  défilement horizontal restent donc à confirmer par la CI du dernier commit (`1ce8f403`).

## 2. Mesures avant et après

| Mesure | Avant | Après |
|---|---:|---:|
| `pages/editor/editor.css` | 5 300 lignes, 897 règles | 14 lignes (11 `@import`) |
| Feuilles de l'éditeur issues du découpage | 0 | 11 (de 49 à 1 466 lignes) |
| Plus grosse feuille de l'éditeur | 5 300 lignes | 1 466 lignes (`shell.css`) |
| `components/inspector/inspector.css` | 2 271 lignes | 1 675 lignes |
| Classes définies dans plusieurs fichiers (garde) | 295 | 266 |
| dont classes qui touchent l'éditeur | 106 (après découpage) | 80 |
| Classes `fd-*` stylées seules hors de `packages/ui` | 71 | 71 |
| Éléments nus stylés hors de `packages/ui` | 29 | 29 |
| Fichiers CSS de plus de 1 500 lignes | 6 | 5 |
| Composants (`.tsx`) modifiés | | 0 |

Le chiffre de 295 est celui du garde sur `main` à l'étape 0. Le plan annonçait 502 : il comptait toute classe citée
dans deux fichiers, sur tout le dépôt. Le garde compte la classe réellement visée par la règle, par application.

Le chiffre est monté à 298 après le découpage (E2) : le CSS produit était identique, mais des classes communes que
`editor.css` stylait dans un seul fichier l'étaient désormais dans plusieurs. E3 l'a fait redescendre à 266.

Les onze feuilles : `shell.css` (coque), `canvas.css`, `divers.css`, `capture/capture.css`, `data/data.css`,
`comments/comments.css`, `presence/presence.css`, `format/format.css`, `panels/panels.css`,
`html/html-panneaux.css`, `voice/voice.css`.

## 3. Ce qui est fait, et la preuve de chaque étape

| Étape | Contenu | Preuve |
|---|---|---|
| 0 | Garde `scripts/check-css-scope.mjs` et sa liste d'écarts ; instantané `apps/web/e2e/styles-instantane.cjs` | Instantané d'un build comparé à sa copie : 0 différence sur 416 états, deux fois. Une règle modifiée exprès est vue. Le garde échoue sur une classe dupliquée d'essai |
| E1 | Règles de `editor.css` regroupées par préfixe, en 5 lots | Après chaque lot : instantané identique sur 416 états (188 000 styles) ; 897 règles identiques ; sur 130 000 paires de règles dont l'ordre a changé, aucune ne peut se disputer un style |
| E2 | Découpage en 11 feuilles | Build de production identique à l'octet (279 fichiers, dont les 33 CSS) |
| E3 lot 1 | Chaque règle de l'éditeur dans la feuille de sa classe | Instantané identique sur 416 états ; aucune paire à risque inversée |
| E3 lot 2 | 106 règles d'`inspector.css` reviennent dans les feuilles de l'éditeur | Instantané identique sur 416 états, plus 90 états en arrivant par la liste des démos ; aucune paire à risque inversée dans l'ordre réel des feuilles ; e2e de l'inspecteur vert |

L'instantané ouvre chaque écran de `a11y.e2e.cjs` en clair et en sombre, à 1 440 et 390 px, plus chaque outil de
l'éditeur et les commentaires. Il compare tous les styles calculés de chaque élément entre deux builds. Un passage
dure 6 minutes.

La preuve sur l'ordre des règles couvre ce que l'instantané ne voit pas (survols, états rares). Elle repose sur une
hypothèse : deux règles ne se disputent un style que si leurs éléments peuvent coïncider. Les éléments « qui peuvent
coïncider » viennent du code (classes posées ensemble) et des 195 écrans ouverts. Quand l'outil hésitait, la paire a
été relue à la main dans le code : 25 paires, toutes consignées avec leur raison dans
`docs/tech/chantier-css/relectures.json`.

## 4. Écarts par rapport au plan

- **Le premier lot d'E3 prévu par le plan était vide.** Le plan disait que `mode`, `preview`, `logo`, `frame`, `step`
  et `notes` servaient hors de l'éditeur. Dans le code, aucune de ces classes de l'éditeur n'est utilisée ailleurs.
  Le lot a été remplacé par « chaque règle dans la feuille de sa classe ».
- **Un préfixe n'a pas pu être isolé** : `gdpr` et `publish` restent mêlés dans `divers.css`, leurs règles se croisent
  (même fenêtre).
- **20 règles sont restées dans `inspector.css`** au lot 2. Pour 17, le déplacement aurait inversé leur ordre face à
  une règle de même force. Un premier essai « tout déplacer » inversait 25 paires à risque : il n'a pas été gardé.
- **`divers.css` (853 lignes) est un fourre-tout assumé** : il réunit les petits préfixes qui n'ont pas de dossier
  (`ba`, `ck`, `gdpr`, `publish`, `preview`, `svt`…).
- **Le contrôle « fichiers générés » n'est pas écrit** : `maquette.css` et `maquette-peau.css` ne sont plus la sortie
  de leur générateur. Inscrit dans `docs/tech/dettes.md`.
- **L'instantané n'est pas dans la CI** : il se lance à la main, sur deux builds.
- **Durée** : le plan prévoyait 4 jours d'agent. Les quatre étapes ont tenu en une seule session de quelques heures.

## 5. Risques restants

| Risque | Niveau | Pourquoi, et quoi faire |
|---|---|---|
| CI complète pas encore verte sur E1 à E3 | À lever tout de suite | Laisser finir la CI de `1ce8f403` sans rien intégrer par-dessus. Si une part rougit, la corriger avant toute autre étape |
| Un état que ni l'instantané ni la relecture ne couvrent | Faible | Un survol ou un état d'erreur, dans un écran jamais ouvert par les tests, où deux zones s'emboîtent sans que le code le montre. S'il apparaît : `git revert` du lot, puis ajouter l'état à l'instantané |
| Relectures à la main (25 paires) | Faible | Chaque raison est écrite avec le fichier et la ligne. Une refonte qui emboîterait ces éléments ne casserait rien d'ancien : l'ordre des règles est maintenant figé par les fichiers |
| 5 classes mortes laissées en place | Nul à l'écran | `editor-right`, `voice-actions`, `vo-voice`, `sp-url`, `choice-block__dest` ne sont plus dans le code. Le chantier ne supprime rien. À nettoyer dans un lot à part |
| `shell.css` à 1 466 lignes | Faible | La limite du garde est 1 500. Le prochain ajout dans la coque devra aller dans une feuille plus précise |
| L'instantané rouvre parfois un écran | Faible | 1 à 3 écrans par passage chargent trop lentement au premier essai. Seule une différence qui se répète est un échec. À surveiller si on le met en CI |
| Le dev écrit dans la mauvaise feuille | Faible | Le garde refuse toute ligne dans `editor.css` et toute classe stylée dans un fichier de plus |

Retour arrière : chaque lot est un commit qui ne change aucun comportement. `git revert` du commit, puis
`node scripts/check-css-scope.mjs --init` pour remettre la liste des écarts en accord.

## 6. Ce qui reste dans la liste, et la question pour le propriétaire

80 classes en écart touchent encore l'éditeur. Elles se répartissent ainsi (une classe peut être dans deux lignes) :

| Famille | Classes | Pourquoi elle reste |
|---|---:|---|
| Partagées avec `maquette-ajouts.css`, `app.css`, `skeleton.css` | 52 | Ces fichiers sont les zones Z3 et Z4 du plan, non accordées |
| Encore partagées avec `inspector.css` | 23 | Les 20 règles gardées, et des classes communes que l'inspecteur habille |
| Classes communes des maquettes adaptées par l'éditeur (`.cap-anim .help`, `.voice-sec > .field`…) | environ 30 | Voir la question ci-dessous |

**Question à trancher.** Le garde compte `.cap-anim .help` comme « la feuille de capture définit `help` ». Or c'est
une adaptation locale d'une classe des maquettes, exactement ce que le plan permet pour les classes `fd-*`. Deux
choix :

1. **Garder la définition actuelle.** Ces 30 classes resteront dans la liste. Les faire sortir demanderait de
   réécrire les sélecteurs, donc de risquer un changement visuel.
2. **Admettre l'adaptation locale** d'une classe commune des maquettes, comme pour `fd-*`. La liste baisserait d'une
   trentaine de classes, et le garde resterait strict sur le vrai problème : une zone qui style la classe d'une autre
   zone.

Ma recommandation : le choix 2, décidé avec l'UX, parce que la règle D13 fait justement reprendre ces classes des
maquettes telles quelles.

## 7. Recommandation pour les zones suivantes

**Continuer, avec la même méthode, mais pas dans l'ordre du plan.**

1. **D'abord, mettre l'instantané en CI** sur les branches d'étape (6 minutes). Aujourd'hui la preuve dépend d'un
   lancement à la main. Il faut pour cela élargir le périmètre de `ci.yml`.
2. **Z3 (`maquette-ajouts.css`, 3 180 lignes) avant Z1.** C'est là que se trouve le plus gros reste : 52 des 80
   classes de l'éditeur encore en écart y sont, et ce fichier est importé de huit endroits. Importer les trois
   feuilles « maquette » une seule fois vient avec.
3. **Z1 (`inspector.css`)** : le fichier a déjà perdu un quart de ses lignes. Le reste se découpe par composant.
4. **Z4 (`app.css`), Z2 (`demos.css`), Z5** ensuite, un fichier par étape.
5. **Z6 (lecteur) et Z7 (`@layer`)** : à décider plus tard. `@layer` n'apporte rien tant que les écarts ne sont pas
   résorbés.

Trois leçons pour ces étapes :

- **Ne pas se fier à l'instantané seul.** Au lot 2, un déplacement naïf aurait inversé 25 paires de règles. La
  vérification de l'ordre l'a vu avant tout build. Il faut les deux preuves à chaque lot.
- **Regrouper puis découper est sûr ; déplacer d'un fichier à l'autre l'est moins.** Les feuilles ne sont pas
  chargées dans le même ordre sur tous les écrans. Toute règle qui change de fichier doit être vérifiée dans l'ordre
  réel des feuilles.
- **Une seule intégration à la fois, et attendre la CI.** Quatre CI ont été annulées par l'intégration suivante.
  Pour les prochaines zones : une étape, une CI verte, puis la suivante.

Les outils et les relectures sont rangés dans `docs/tech/chantier-css/`.
