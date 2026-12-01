# Sandbox v2, 4b/4c : « Capturer d'autres pages de ce site », variante B « le résumé d'abord » (extension)

**Décision du client du 30/11** : la variante B est retenue. Cette spec remplace la version du 26/11, qui reste lisible dans l'historique git.

Planches :
- `refonte-2911/planche-autres-pages.png` ;
- en haute définition : `refonte-2911/client-hd/variante-B.png`, `variante-B-choisir.png` et `plan-apres-capture.png` ;
- les états, un par fichier : `refonte-2911/etats/o-B-*.png`.

**Ce qui ne change pas** : la barre de capture, le popup et la structure du plan. Le panneau s'ouvre au-dessus de la barre, au même endroit et dans le même style que la carte « Étape capturée » (`--fdb-*`, rayon 16, ombre de la barre).

## 1. Bouton de la barre

- **« Autres pages »**, avec l'icône Lucide `files`. Il prend la place de la phrase « Chaque page visitée est ajoutée ».
- **Badge de marque** : le nombre de pages **cochées et pas encore capturées**. Pas de badge à 0.
- `aria-expanded` suit l'état du panneau.
- **Pendant une capture en série**, il est remplacé par :
  - une jauge de 96 px ;
  - « Page {i} sur {n} · {titre} » ;
  - « Arrêter » (icône `square`).
- **Sous 600 px**, la barre ne garde que :
  - le point rouge, sans « Sandbox » ni le compteur de pages ;
  - « Autres pages » et son badge ;
  - Pause ;
  - « Terminer ».

## 2. Panneau

- **Taille** : 400 px de large (moins 32 px sous 432 px), 560 px de haut au plus ; le contenu défile.
- **Fermeture** : par la croix ou Échap ; le focus revient sur le bouton.
- **En-tête** :
  - titre « Capturer d'autres pages de ce site » (15 px, 700) ;
  - dessous, le **nom du site** (amendé le 30/11) : `og:site_name`, puis `<meta name="application-name">`, puis le segment commun des titres des pages vues (coupés sur « | », « - », « – », « — », « · ») s'il revient sur au moins 2 pages, puis l'hôte sans `www.` ni port ; jamais le titre d'une seule page ;
  - jamais une adresse technique.

### 2.1 Résumé (vue par défaut)

- **Phrase** : « **{n} nouvelles pages trouvées** : {titre 1}, {titre 2} et {titre 3}. »
  - Au-delà de 3 titres : « {t1}, {t2}, {t3} et {k} autres. »
  - Pour une seule page : « **1 nouvelle page trouvée** : {titre}. »
- **Deux lignes discrètes** (12,5 px, couleur atténuée), chacune avec son icône :
  - `circle-check` : « {k} pages déjà dans votre démo » ;
  - `shield` : « {r} liens ignorés par sécurité ({raisons}) ».
  - Les raisons, dans cet ordre, deux au plus, puis « … » : déconnexion, suppression de compte, désabonnement, e-mail, fichier. Un lien vers **un autre site** n'est pas une page de ce site : il n'est compté nulle part ici et reste dans « Liens externes » (décision du 30/11).
  - Chaque ligne s'ouvre au clic et liste ses pages ; elle n'a pas d'autre action.
- **Pied** :
  - bouton principal « **Capturer {n} pages** » (icône `files`) ;
  - en dessous, le lien « **Choisir les pages** » ;
  - puis l'aide : « Les pages s'ouvrent une à une dans cet onglet. Rien n'est envoyé avant votre vérification. »

### 2.2 « Choisir les pages » (liste dépliée)

- Une seule liste : « Choisir les pages », avec « Tout décocher » ou « Tout cocher » dans son en-tête.
- **Une ligne par page** :
  - case à cocher à gauche (18 px), **toutes cochées** au départ, puis le titre de la page ;
  - pas de chemin ni d'adresse ;
  - lignes de 40 px de haut, alignées sans colonne vide (CHOIX-01 vise le choix unique ; ici, c'est un choix multiple).
- Décocher une page la retire du bouton et du badge. Recocher l'y remet. Il n'y a ni « Laisser » ni « Reprendre ».
- **Pied** :
  - « Capturer {n} pages » ;
  - puis « Revenir au résumé » (icône `chevron-up`), qui garde les choix.
- Avec 0 page cochée, le bouton est désactivé et le texte « Cochez au moins une page » apparaît dessous.

### 2.3 États

| État | Contenu du panneau | Barre |
| --- | --- | --- |
| **Vide** (aucune nouvelle page) | « Aucune autre page trouvée pour l'instant » (gras), puis « Ouvrez d'autres pages du site : leurs liens apparaîtront ici. ». Ligne « {k} page(s) déjà dans votre démo » si k > 0. Pas de bouton. | Pas de badge |
| **Résumé** | §2.1 | Badge {n} |
| **Choisir** | §2.2 | Badge {n cochées} |
| **En cours** | « Capture en cours : **page {i} sur {n}**, {titre} », une jauge pleine largeur, puis « « Arrêter », dans la barre, garde les pages déjà ajoutées. ». Annoncé en `role="status"` poli, à chaque page (pas à chaque mouvement de la jauge). | Jauge 96 px, « Page {i} sur {n} · {titre} », Arrêter |
| **Terminé** | Icône `circle-check` verte, « **{k} pages ajoutées à votre démo** », puis « {t} pages en tout. Rien n'est encore envoyé. ». Bouton principal « Vérifier et envoyer » (icône `send`, même action que « Terminer »). | Compteur de pages mis à jour, pas de badge |
| **Arrêté** | « **Arrêté : {k} pages ajoutées** », puis « {r} restent à capturer. Vos pages sont gardées. ». Boutons « Reprendre » et « Vérifier et envoyer ». | Badge {r} |
| **Erreur** (au moins une page en échec) | Icône `circle-alert` rouge, « **{k} pages ajoutées.** « {titre} » n'a pas pu être capturée : {raison}. ». Raisons : page introuvable, délai dépassé. Avec plusieurs échecs : « {e} pages n'ont pas pu être capturées. » et « Choisir les pages » pour les voir. Boutons « Réessayer » (secondaire, relance seulement les pages en échec) et « Vérifier et envoyer » (principal). | Badge {e} |

- **Limite de 20 pages par passe** :
  - le bouton dit « Capturer 20 pages » au plus ;
  - au-delà, une ligne apparaît sous le bouton : « {r} autres pages au prochain passage » ;
  - en fin de passe, le panneau propose « Capturer les {r} pages suivantes ».
- **Règles de capture**, inchangées :
  - même site, un niveau ;
  - les pages s'ouvrent une à une dans l'onglet ;
  - un lien ignoré par sécurité n'est **jamais** ouvert, même en série, et ne compte jamais dans le badge.

## 3. « Vérifier avant l'envoi »

- **« Pages copiées »** : « Prêtes à l'envoi · dont {k} ajoutées depuis « Autres pages » ».
- **Groupe « Pages du site non ajoutées » ({n})**, juste après. Il n'apparaît que s'il y a au moins une page décochée ou en échec. S'il n'y a que des liens ignorés (déconnexion, suppression, fichier, e-mail), le groupe s'intitule « **Liens ignorés par sécurité** » et son compteur donne le nombre de liens : jamais « 0 ». Les liens vers d'autres sites restent dans « Liens externes » (décision du 30/11) :
  - aide : « Le visiteur verra « Page non disponible » s'il clique dessus. » ;
  - une ligne par raison, en clair :
    - « N'a pas pu être capturée : page introuvable » (ou « délai dépassé ») ;
    - « Décochée par vous » ;
    - « {r} liens ignorés par sécurité », avec les raisons dessous ;
  - pas d'action : on reprend une page depuis l'extension, ou plus tard depuis le plan (« Capturer »).

## 4. Plan du Sandbox (4a)

- **Sous le titre**, à la place du sous-titre :
  - « **{c} pages sur {t} capturées** », puis une jauge de 120 px ;
  - puis le lien « **Voir la page manquante** » (« Voir les {m} pages manquantes » s'il y en a plusieurs).
- **Calcul** :
  - t = capturées + décochées + en erreur ;
  - les liens ignorés par sécurité ne comptent **jamais** dans le total.
- **À 100 %** : « Toutes les pages du site sont capturées ({c}) » ; la jauge est pleine et le lien disparaît.
- **Liste des pages manquantes** (titre « Pages du site pas encore dans la démo ») :
  - une ligne par page, avec sa raison : « Décochée lors de la capture » ou « N'a pas pu être capturée : page introuvable », et l'action « Capturer cette page » (libellé existant, décision du 30/11) ;
  - en dernière ligne, avec l'icône `shield` : « {r} liens ignorés par sécurité ({raisons}). Les visiteurs y verront « Page non disponible ». » ;
  - un lien ignoré garde « Relier à une étape » et « Laisser le message » dans son panneau de lien ; il n'a jamais « Capturer cette page ».

## 5. Textes

| Clé | FR | EN |
| --- | --- | --- |
| `linked.button` | Autres pages | Other pages |
| `linked.title` | Capturer d'autres pages de ce site | Capture other pages of this site |
| `linked.found_one` | **{{n}} nouvelle page trouvée** : {{titles}}. | **{{n}} new page found**: {{titles}}. |
| `linked.found_other` | **{{n}} nouvelles pages trouvées** : {{titles}}. | **{{n}} new pages found**: {{titles}}. |
| `linked.andMore` | {{list}} et {{k}} autres | {{list}} and {{k}} more |
| `linked.already_one` / `_other` | {{n}} page déjà dans votre démo / {{n}} pages déjà dans votre démo | 1 page already in your demo / {{n}} pages already in your demo |
| `linked.ignored` | {{n}} liens ignorés par sécurité ({{reasons}}) | {{n}} links skipped for safety ({{reasons}}) |
| `linked.reason.*` | déconnexion · suppression de compte · désabonnement · e-mail · fichier | sign-out · account deletion · unsubscribe · email · file |
| `linked.capture_other` | Capturer {{n}} pages | Capture {{n}} pages |
| `linked.capture_one` | Capturer {{n}} page | Capture {{n}} page |
| `linked.choose` | Choisir les pages | Choose pages |
| `linked.back` | Revenir au résumé | Back to summary |
| `linked.uncheckAll` / `checkAll` | Tout décocher / Tout cocher | Uncheck all / Check all |
| `linked.needOne` | Cochez au moins une page | Check at least one page |
| `linked.help` | Les pages s'ouvrent une à une dans cet onglet. Rien n'est envoyé avant votre vérification. | Pages open one by one in this tab. Nothing is sent before you review. |
| `linked.empty` | Aucune autre page trouvée pour l'instant | No other pages found yet |
| `linked.emptyHelp` | Ouvrez d'autres pages du site : leurs liens apparaîtront ici. | Open other pages of the site: their links will show up here. |
| `linked.running` | Capture en cours : **page {{i}} sur {{n}}**, {{title}} | Capturing: **page {{i}} of {{n}}**, {{title}} |
| `linked.bar` | Page {{i}} sur {{n}} · {{title}} | Page {{i}} of {{n}} · {{title}} |
| `linked.stopHint` | « Arrêter », dans la barre, garde les pages déjà ajoutées. | “Stop”, in the bar, keeps the pages already added. |
| `linked.done` | {{k}} pages ajoutées à votre démo | {{k}} pages added to your demo |
| `linked.doneHelp` | {{t}} pages en tout. Rien n'est encore envoyé. | {{t}} pages in total. Nothing has been sent yet. |
| `linked.stopped` | Arrêté : {{k}} pages ajoutées | Stopped: {{k}} pages added |
| `linked.stoppedHelp` | {{r}} restent à capturer. Vos pages sont gardées. | {{r}} left to capture. Your pages are kept. |
| `linked.error_one` | {{k}} pages ajoutées. « {{title}} » n'a pas pu être capturée : {{reason}}. | {{k}} pages added. “{{title}}” couldn't be captured: {{reason}}. |
| `linked.error_other` | {{k}} pages ajoutées. {{e}} pages n'ont pas pu être capturées. | {{k}} pages added. {{e}} pages couldn't be captured. |
| `linked.reason404` / `timeout` | page introuvable / délai dépassé | page not found / timed out |
| `linked.retry` / `resume` / `review` | Réessayer / Reprendre / Vérifier et envoyer | Try again / Resume / Review and send |
| `linked.limit` | {{r}} autres pages au prochain passage | {{r}} more pages in the next pass |
| `linked.next` | Capturer les {{r}} pages suivantes | Capture the next {{r}} pages |
| `review.copiedFrom` | dont {{k}} ajoutées depuis « Autres pages » | including {{k}} added from “Other pages” |
| `review.notAdded` | Pages du site non ajoutées | Site pages not added |
| `review.notAddedHelp` | Le visiteur verra « Page non disponible » s'il clique dessus. | Visitors will see “Page not available” if they click them. |
| `review.unchecked` | Décochée par vous | Unchecked by you |
| `plan.coverage` | {{c}} pages sur {{t}} capturées | {{c}} of {{t}} pages captured |
| `plan.missing_one` / `_other` | Voir la page manquante / Voir les {{m}} pages manquantes | See the missing page / See the {{m}} missing pages |
| `plan.complete` | Toutes les pages du site sont capturées ({{c}}) | All site pages are captured ({{c}}) |
| `plan.missingTitle` | Pages du site pas encore dans la démo | Site pages not in the demo yet |
| `plan.unchecked` | Décochée lors de la capture | Unchecked during capture |

**Règles d'écriture** :
- en français, 0 relève de `_one` : les clés `_one` portent `{{n}}`, jamais « 1 » en dur ;
- espace insécable avant « : », et entre un nombre et son unité (NUM-01) ;
- pluriels par `_one` / `_other` ;
- guillemets « » avec espaces insécables.

## 6. Accessibilité

- Ordre au clavier : la croix, puis la phrase, puis les lignes repliables, puis « Capturer {n} pages », puis « Choisir les pages ».
- Dans la liste, Espace coche ou décoche.
- Focus visible (FIELD-01).
- Les lignes repliables sont des `button` avec `aria-expanded`.
- La progression passe par `role="status"`, une annonce par page.
- Contrastes : texte ≥ 4,5:1, contours ≥ 3:1. La couleur n'est jamais seule : il y a toujours une icône et un texte.

## 7. e2e attendus

1. Le badge « Autres pages » vaut le nombre de pages cochées. Échap ferme le panneau et rend le focus au bouton.
2. Le résumé nomme les 3 premières pages, puis « et {k} autres ». Les lignes « déjà dans votre démo » et « ignorés par sécurité » ont les bons nombres.
3. « Choisir les pages » : toutes cochées. Décocher en retire une du bouton et du badge. 0 cochée : le bouton est désactivé, avec « Cochez au moins une page ». « Revenir au résumé » garde les choix.
4. Liens ignorés (déconnexion, suppression, autre site, e-mail, PDF) : **jamais ouverts** pendant la série (0 visite au compteur du banc), jamais dans le badge.
5. Série : même site, un niveau, 20 pages au plus. « Page {i} sur {n} » est annoncé une fois par page. « Arrêter » garde les pages ajoutées.
6. Fin de passe : « {k} pages ajoutées à votre démo ». Au-delà de 20 : « {r} autres pages au prochain passage ».
7. Erreur (404 du banc) : message avec le titre et la raison. « Réessayer » ne relance que les pages en échec.
8. Vérifier avant l'envoi : le groupe « Pages du site non ajoutées » apparaît, avec la raison de chaque page.
9. Plan :
   - « {c} pages sur {t} capturées », sans les liens ignorés dans t ;
   - « Voir la page manquante » ouvre la liste avec ses raisons ;
   - à 100 %, la phrase de fin s'affiche et le lien disparaît.
10. À 390 px : pas de défilement horizontal ; la barre ne garde que le point, « Autres pages », Pause et « Terminer ».
11. Axe à 0, en clair et en sombre.

Le plan de recette `docs/ux/recettes/sandbox-v2-4b4c/plan-de-recette.md` sera aligné sur cette spec à la livraison.
