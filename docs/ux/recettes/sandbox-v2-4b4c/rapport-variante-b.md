# Recette réelle : Pages liées, variante B « le résumé d'abord », dd65b68

**Référence** : `docs/ux/propositions/sandbox-v2-pages-liees/spec.md` (variante B, 30/11). Les 16 points du plan, alignés ici sur la variante B ; le plan du 26/11 visait l'ancienne version.

**Banc** :
- `claude/dev-mvp` à dd65b68 (commits 9113b04 à dd65b68) ;
- extension construite avec `WXT_E2E=1`, faux Supabase, banc `/multi` (7 pages et pièges) et grand site (23 pages et une 404) ;
- app locale ; compte et données fictifs ;
- Chromium en clair et en sombre, à DSF 3 pour les captures.

**Tests** : e2e `autres-pages.cjs` **33/33**, plus ma sonde (géométrie, focus, contrastes, NUM-01, états Vide et réouverture, deux passes complètes, en clair et en sombre).

## Verdict : ROUGE, sur 4 corrections courtes

| # | Point (variante B) | Verdict | Mesure |
| --- | --- | --- | --- |
| 1 | Bouton « Autres pages » | **VERT** | Icône `files`, badge = pages cochées (3, puis 2 après un décochage, rien à 0), `aria-expanded` à jour. Le compteur de pages et le bouton sont alignés dans la barre. |
| 2 | Panneau | **VERT** | 400 px de large, 560 px de haut au plus, rayon 16, ombre de la barre ; titre en 15 px, 700. La croix et Échap le ferment et rendent le focus au bouton. |
| 3 | Résumé | **VERT** | « **3 nouvelles pages trouvées** : Produits, Tarifs et Aide. » « 1 page déjà dans votre démo », « 5 liens ignorés par sécurité (déconnexion, suppression de compte…) ». Les lignes se déplient. « et 21 autres » sur le grand site. |
| 4 | Liens ignorés | **VERT** | **0 visite** sur les pièges (déconnexion, suppression, PDF), en 4 passes. Le lien e-mail est listé sans son adresse : ni `mailto:` ni `@` dans le DOM de la barre. |
| 5 | Choisir les pages | **ROUGE** | Toutes cochées au départ, cases de 18 px, lignes de 40 px ; « Revenir au résumé » garde les choix. **Mais avec 0 page cochée, le bouton dit « Capturer 1 page »**, et il est en prune pâle (opacité 0,45) au lieu de gris. |
| 6 | Série | **VERT** | Barre : jauge de 96 px, « Page 1 sur 3 · Produits », Arrêter. Une annonce par page. Même site, un niveau, 20 pages au plus. Le panneau se ferme pendant la série ; on voit les pages défiler. |
| 7 | Arrêter | **VERT** (e2e) | « Arrêté : k pages ajoutées », « r restent à capturer » ; pages gardées, badge r. |
| 8 | Terminé | **VERT** | « 3 pages ajoutées à votre démo », « 4 pages en tout. Rien n'est encore envoyé. », « Vérifier et envoyer ». Pas de badge. |
| 9 | Limite de 20 et erreur | **VERT** | « Capturer 20 pages » et « 4 autres pages au prochain passage ». « 19 pages ajoutées. « Page absente » n'a pas pu être capturée : page introuvable. » « Réessayer » ne relance que la page en échec. |
| 10 | Vide | **VERT** | « Aucune autre page trouvée pour l'instant », l'aide, « 7 pages déjà dans votre démo » et pas de bouton ni de badge. Atteint après deux passes complètes sur `/multi`. |
| 11 | Vérifier avant l'envoi | **VERT**, 1 remarque | « dont 3 ajoutées depuis « Autres pages » ». Le groupe « Pages du site non ajoutées » montre l'aide et les raisons (« Décochée par vous », « page introuvable », liens ignorés). |
| 12 | Plan | **VERT** | « 5 pages sur 6 capturées », jauge, « Voir la page manquante ». La liste donne la raison et « Capturer cette page ». Les liens ignorés sont hors du total. À 100 % : « Toutes les pages du site sont capturées (5) ». |
| 13 | Nom du site | **ROUGE** | Sous le titre s'affiche « Bienvenue », le `<title>` de la page d'accueil. Le visiteur prend ce mot pour un nom de site (voir le point 5 du dev ci-dessous). |
| 14 | Clavier et focus | **ROUGE** | Ordre juste : croix, lignes repliables, Capturer, Choisir. **Mais le focus est un anneau extérieur bleu `#6cb8e6` de 3 px** (`linkedPanel.ts` ligne 46, et aussi `captureBar.ts` lignes 51 et 240), hors charte et contraire à FIELD-01. |
| 15 | Clair et sombre, contrastes | **ROUGE** (sombre) | Texte discret à 5,96:1 en clair et à 9,34:1 en sombre. **En sombre, les cases non cochées sont des carrés blancs pleins** : cases natives sans `color-scheme: dark`. On croit qu'elles sont cochées. |
| 16 | Sécurité et textes | **VERT** | 0 visite sur les pièges, aucune adresse e-mail, aucune donnée réelle. NUM-01 : aucune espace ordinaire avant « : » ni entre un nombre et son unité. axe : 0 violation en clair et en sombre (e2e). 390 px : point, Autres pages, Pause et Terminer, sans défilement (e2e). |

## Corrections attendues (4, toutes courtes)

1. **Pluriels `_one`** : c'est **mon erreur de spec**. J'avais écrit « 1 » en dur dans `linked.capture_one`, `found_one`, `already_one`, etc. Or le français range 0 dans `_one`. Il faut écrire `{{n}}` partout :
   - `capture_one` : « Capturer {{n}} page » ;
   - `found_one` : « **{{n}} nouvelle page trouvée** : {{titles}}. » ;
   - `already_one` : « {{n}} page déjà dans votre démo ».
   
   Avec 0 cochée, le bouton dira « Capturer 0 page ».
2. **Bouton désactivé en gris**, comme dans l'app : fond `--fdb-disabled-bg`, texte atténué, opacité 1, en clair comme en sombre. Pas de prune pâle.
3. **Focus FIELD-01** dans le panneau, la barre et la carte « Étape capturée » :
   - boutons : `outline: none; box-shadow: inset 0 0 0 2px var(--fdb-focus)` ;
   - cases : `outline: 2px solid var(--fdb-focus); outline-offset: 2px` ;
   - `--fdb-focus` vaut `#a3195b` en clair et `#cf86a9` en sombre.
   
   e2e : la couleur calculée au clavier n'est pas `#6cb8e6`.
4. **Sombre** : `color-scheme: dark` sur le panneau. Mieux : cases maison de 18 px (COMP-01), bord `--fdb-border-strong`, cochées en prune.

**Nom du site, nouvel ordre** (amendement de spec, à livrer avec ces corrections) :
1. `og:site_name` ;
2. `<meta name="application-name">` ;
3. le **segment commun** des titres des pages vues, coupés sur « | », « - », « – », « — », « · », s'il revient sur au moins 2 pages (« Produits – ExempleCRM » et « Tarifs – ExempleCRM » donnent « ExempleCRM ») ;
4. l'hôte sans `www.` ni port.

On n'utilise jamais le titre d'une seule page. Sur le banc, cela donnera « localhost », ce qui est attendu pour un banc.

## Les 5 points du dev, tranchés

1. **« et 1 autre »** au singulier avec `_one` : **accepté**. Même règle que la correction 1 : `{{k}}` et non « 1 » en dur.
2. **Compteurs par passe** (Terminé, Arrêté, Erreur) ; cumul seulement pour « dont k ajoutées » : **accepté**. Le panneau raconte ce qui vient de se passer, et « {t} pages en tout » donne le cumul.
3. **Fermé sur Terminé, il rouvre sur le résumé du niveau suivant** : **accepté**. Terminé est un moment, pas un état. Le résumé suivant garde l'information (« 4 pages déjà dans votre démo »), et « Terminer » reste dans la barre.
4. **Plan : « Capturer cette page »** : **accepté**. C'est le libellé existant du panneau de lien, et la cohérence l'emporte. Je corrige ma spec (§4).
5. **Nom du site « Bienvenue »** : **refusé**. Il faut le nouvel ordre ci-dessus. Le repli sur un titre de page donne « Bienvenue » ou « Accueil » chez la plupart des clients.

## Remarques non bloquantes

- **Panneau « En cours »** : le panneau se ferme au départ de la série et le bouton est remplacé par la jauge. Le contenu « Capture en cours… » du panneau n'est donc jamais visible. C'est **mieux ainsi**, puisque l'auteur voit ses pages défiler. Je retire cet état de la spec ; le code mort peut partir.
- **Ouverture automatique en fin de série** : le focus va sur la croix, qui montre l'anneau même sans clavier. Il vaut mieux le poser sur le titre du panneau (`tabindex="-1"`), sans anneau.
- **Vérifier avant l'envoi** : le groupe « Pages du site non ajoutées » compte 6, soit 1 page et 5 liens ignorés, alors que le plan dit 1 page manquante. Mieux vaut compter les pages seulement (1), la ligne des liens ignorés gardant son propre nombre. Le compteur 6 est aussi aligné en haut, et non au centre comme celui de « Pages copiées ».

## Captures (`captures-b/`)

- `planche-recette-dd65b68.png` : focus, 0 cochée, Terminé, Vide, en clair et en sombre, à DSF 3.
- `dd65b68-{light,dark}-*.png` : résumé, focus, choisir, 0 cochée, barre en série, Terminé, niveau suivant, Vide.
- `dd65b68-verification.png`, `-plan-manque.png`, `-plan-complet.png`, `-dark-erreur-grand-site.png`, `-390.png`.

Demandes concernées : Sandbox v2, Pages liées variante B (bouton « Autres pages » et badge, panneau Résumé, Choisir, Terminé, Arrêté, Erreur et Vide, série de 20 pages au plus, Vérifier avant l'envoi, couverture dans le plan, liens ignorés) ; les 5 points du dev.

## Contre-recette sur 9ddcc3c (commits 2491158 et 9ddcc3c) : VERT

**Tests** : e2e `autres-pages` **40/40**, plus ma sonde au zoom ×3 (DSF 3), en clair et en sombre, avec deux passes complètes sur `/multi`.

| Correction | Verdict | Mesure |
| --- | --- | --- |
| 1. Pluriels avec `{{n}}` | **VERT** | Avec 0 page cochée : « Capturer 0 page ». Les autres textes sont inchangés et justes. |
| 2. Bouton désactivé gris | **VERT** | Clair : fond `rgb(226, 232, 239)`, texte `rgb(135, 147, 163)`, opacité 1. Sombre : fond `rgb(39, 46, 55)`. Il n'y a plus de prune pâle. |
| 3. Focus FIELD-01 | **VERT** | Croix, lignes repliables, Capturer et Choisir : `inset 0 0 0 2px`, `rgb(163, 25, 91)` en clair et `rgb(207, 134, 169)` en sombre. Plus aucun `#6cb8e6` ni `#2563eb` dans l'extension, grâce au module partagé `@flowdsiml/ui/shadow`, conforme au §20. |
| 4. Cases en sombre | **VERT** | Cases maison de 18 px : bord gris non cochées, prune avec une coche cochées, lisibles en sombre. |
| Nom du site | **VERT** | « localhost » sur le banc, comme prévu par la règle. |
| Fin de série | **VERT** | Le focus va sur le titre, sans anneau. Le panneau « En cours » est retiré. |
| Vérifier avant l'envoi | **VERT** (e2e) | Le compteur ne compte que les pages. |
| Non-régression | **VERT** | Les 12 points VERT de la recette sont inchangés : 0 visite sur les pièges, aucune adresse e-mail, NUM-01, géométrie, Terminé, réouverture, Vide. |

**`#2897d5` dans `review/style.css`** (sélection d'une zone de flou) : **accepté sur le fond**. Un bleu distingue bien la sélection du bord prune des zones floutées. Mais il doit passer **par un jeton** : c'est déjà `--fd-bleu-500` de la charte.
- Ajouter un jeton sémantique `--fd-color-selection` : `var(--fd-bleu-500)` en clair et `var(--fd-bleu-400)` en sombre (`--fdb-selection` dans l'extension).
- L'utiliser aux lignes 410, 423, 450 et 451.
- Ajouter ce motif au §20.2 (sélection d'un objet sur un canevas).

Ce n'est pas bloquant pour la 0.3.5.

Planche : `captures-b/planche-contre-recette-9ddcc3c.png` (focus, 0 cochée, cases, Terminé, en clair et en sombre).

**Bilan : Pages liées B est VERT.**

Demandes concernées : Pages liées B, contre-recette des 4 corrections (pluriels, bouton désactivé, focus FIELD-01, cases en sombre), nom du site, fin de série, compteur de Vérifier ; jeton de la sélection de zone de flou.

## Correctif ac0bf9e (CI de main) : « Vérifier avant l'envoi » sans doublon des liens externes. Contre-recette : VERT

**Décisions** (la spec est amendée en conséquence) :
1. **« Autre site » est exclu partout** des « liens ignorés par sécurité », dans le panneau comme dans Vérifier. Un lien vers un autre site n'est pas une page de ce site et n'est pas ignoré « par sécurité » : il a sa place dans « Liens externes ». Sur `/multi`, le panneau dit donc « 4 liens ignorés », comme le groupe de Vérifier ; les deux comptes concordent.
2. **Jamais de compteur « 0 »**. S'il n'y a ni page décochée ni page en échec, mais des liens ignorés (déconnexion, suppression, fichier, e-mail), le groupe s'intitule « **Liens ignorés par sécurité** », avec le nombre de liens et la même aide. « Pages du site non ajoutées » n'apparaît qu'avec au moins une page.

**Contre-recette** :
- e2e : `autres-pages` **42/42** sur deux passages ; un premier passage, à froid, avait expiré une fois sur un clic (non reproduit). `etat-html` **7/7**, `verification-vivant` **27/27**.

| Cas | Verdict | Mesure |
| --- | --- | --- |
| Capture HTML avec seulement des liens vers d'autres sites (banc `tiers`), en clair et en sombre | **VERT** | Plus de groupe « Pages du site non ajoutées », ni de doublon avec « Liens externes ». Les compteurs restent dans la même colonne que ceux des autres groupes. |
| Sandbox avec pages liées (`/multi`) | **VERT** | « dont 4 ajoutées depuis « Autres pages » ». Le groupe compte **1** (« Questions fréquentes, Décochée par vous »), puis « 4 liens ignorés par sécurité (déconnexion, suppression de compte…) » ; « Liens externes 1 » reste à part. Les compteurs sont dans la même colonne (x 790). |
| Sandbox sans pages liées (banc `spa`) | **VERT** | Pas de groupe « non ajoutées ». |
| Compteur « 0 » | à faire | Le cas ne se produit pas sur le banc. À traiter selon la décision 2, avec un e2e : une déconnexion seule donne « Liens ignorés par sécurité (1) ». |

Captures : `captures-b/ac0bf9e-verification-{multi,tiers,tiers-sombre,spa}.png`.

Demandes concernées : Pages liées B, correctif ac0bf9e (Vérifier avant l'envoi, liens externes, compteur) ; décisions « autre site » et compteur « 0 ».

## Décision e8661ea implémentée (90d1c51, sur main en ca36efd) : contre-recette VERT

- e2e `autres-pages` **44/44**, lancé une fois à DSF 1, puis une fois à DSF 3 pour les captures au zoom.

| Cas | Verdict | Mesure |
| --- | --- | --- |
| `/seule` : Sandbox sans pages liées, une déconnexion seule | **VERT** | Le groupe s'intitule « **Liens ignorés par sécurité** », avec le compteur **1** (jamais 0) et l'aide « Le visiteur verra « Page non disponible » s'il clique dessus. ». « Pages du site non ajoutées » n'apparaît pas. |
| `/multi` | **VERT** | « Pages du site non ajoutées », compteur **1** (Questions fréquentes, décochée), puis « 4 liens ignorés par sécurité (déconnexion, suppression de compte…) ». « Autre site » n'y est plus : il reste dans « Liens externes ». |
| Alignement | **VERT** | Les compteurs de « Pages copiées » et du groupe sont dans la même colonne. Les espaces insécables des guillemets sont présents. |

**Remarques non bloquantes**, pour un prochain lot :
- Dans le groupe « Liens ignorés par sécurité », la sous-ligne « 1 lien ignoré par sécurité (déconnexion) » répète le titre. Il suffit de lister les liens (« Se déconnecter · déconnexion »).
- Icône : `shield` plutôt que `file-x` pour ce groupe, comme dans le panneau et le plan.

Planche : `captures-b/planche-ca36efd-verifier.png` (DSF 3).

**Pour l'extension 0.3.6** : VERT de mon côté. Popup r058, Pages liées B, champ de mot de passe commun et ce correctif ont tous passé leur recette.

Demandes concernées : Pages liées B, décision e8661ea implémentée (« autre site » exclu, « Liens ignorés par sécurité (n) », jamais 0) ; feu vert UX pour l'extension 0.3.6.

## Remarques faites en ad6622e (prochaine version de l'extension, après la 0.3.6) : VERT

- e2e `autres-pages` **44/44**, lancé à DSF 3.
- `/seule` : icône **shield**. La sous-ligne qui répétait le titre a disparu ; le lien est listé avec sa raison (« Se déconnecter », puis « déconnexion »). Compteur 1.
- `/multi` : inchangé. « Pages du site non ajoutées », icône `file-x` (elle contient des pages), compteur 1, puis les 4 liens ignorés.

Captures : `captures-b/ad6622e-seule.png` et `ad6622e-multi.png`.

Demandes concernées : Pages liées B, remarques non bloquantes de Vérifier avant l'envoi (sous-ligne répétée, icône shield).

## d03b846 (plan web) et 4f96b6a (pluriels de la série) : VERT

**Tests** : e2e `autres-pages` **44/44** (le faux backend avait été relancé) ; tests unitaires de l'extension **108/108**.

| Commit | Verdict | Mesure |
| --- | --- | --- |
| d03b846, plan du Sandbox | **VERT** | « Voir la page manquante » sur `/multi` : « Questions fréquentes, Décochée lors de la capture », avec « Capturer cette page », puis « **4 liens ignorés par sécurité** (déconnexion, suppression de compte…) ». « Notre partenaire » n'y est plus et reste dans « Liens externes ». Couverture : « 4 pages sur 5 capturées » ; à 100 % : « Toutes les pages du site sont capturées (4) ». |
| 4f96b6a, pluriels | **VERT** | « Arrêté : 0 page ajoutée » mesuré sur le banc `/__lent`, avec 3 pages à capturer. `lkStopped`, `lkStoppedHelp`, `lkErrorAdded`, `lkDoneHelp` et `lkNext` sont en `_one` / `_other` avec `{{n}}`, en FR et en EN ; espaces insécables en FR (NUM-01). |

**Remarques non bloquantes** :
- EN, `lkNext_one` : « Capture the next 1 page » se lit mal. Mieux : « Capture the next page ».
- Plan : la liste « Liens sans page (6) » du panneau de droite sert à relier ou laisser chaque lien. Il faut vérifier qu'un lien vers un autre site n'y figure pas en double avec « Liens externes ». C'est hors de la règle des liens ignorés ; à regarder dans un prochain lot.

Capture : `captures-b/d03b846-plan-manque.png`.

Demandes concernées : plan du Sandbox (« autre site » exclu des liens ignorés) ; pluriels de la série (« Arrêté : 0 page ajoutée »).
