# Lot E : extension, retours du propriétaire sur la 0.4.36 (02/01/2027)

Demandé par le chef le 02/01/2027. Spec et maquettes UX. Le dev extension copie la maquette (D13).

**Fil rouge du propriétaire.** L'interface guide par la structure et le parcours, pas par des pavés de texte.
On applique les lois de similarité (ce qui se ressemble fait la même chose) et de proximité (ce qui va ensemble est
proche, le reste est éloigné).

**Livraison en deux temps**, pour ne pas bloquer le dev :

| Phase | Points | État |
| --- | --- | --- |
| 1 (petits, tout de suite) | E8, E9, E13, E14 | **ce document, §1 à §4** |
| 2 | E1 à E7, E10, E11 | **§5 à §12**, maquette [`maquette-phase2.html`](maquette-phase2.html) |

E12 (l'échec d'envoi lui-même) part au dev extension pour diagnostic. Il n'est pas dans ce lot UX.

**Maquette de la phase 1 :** [`maquette-phase1.html`](maquette-phase1.html). Elle s'ouvre dans un navigateur, et ses
couleurs viennent des jetons réels (`packages/ui/src/tokens.css`). Rendu en images : [`img/`](img/).

Données fictives seulement (ExampleCRM, example.com). Aucune capture du site du propriétaire.

---

## 1. E8 : barre de capture, le séparateur touche ses voisins

**Constat.** Dans la barre (Captures, Page interactive, Sandbox, Vidéo), un trait vertical de 1 px (`.sep`) sépare
la partie « état » (point, nom, compteur, « Ajouter cette page »…) des actions (Pause, Terminer, Réduire). Il n'a
que 8 px d'air de chaque côté. Avec une police plus large ou un zoom, « Ajouter cette page » passe sous le trait, et
le bouton Pause paraît collé. Le test `barre-etroite` ne le voit pas : il ne compare que les contrôles, et le trait
est `aria-hidden`.

**Décision : on retire le trait et on sépare par l'espace (loi de proximité).** Un trait de 1 px entre deux boutons
arrondis n'apporte rien que l'espace ne fasse mieux. Surtout, il ne peut plus rien couper.

Règles, pour toutes les barres (fichier `lib/captureBar.ts`, `barMarkup` et `BAR_CSS`) :

1. **Le `<span class="sep">` disparaît** du balisage, avec sa règle CSS.
2. **Groupe des actions :** Pause (ou « Reprendre » en pause), Terminer et Réduire forment un groupe. Un espace de
   **16 px** le sépare de ce qui précède (`margin-left: 8px` sur `.pause`, qui s'ajoute au `gap` de 8 px). À
   l'intérieur du groupe, l'espace reste de 8 px.
3. **Rien ne rétrécit sous son texte :** dans `.mid`, tous les enfants sauf la puce (`.chip`) sont en `flex: none`.
   C'est le cas en particulier de « Ajouter cette page » et de « Autres pages ». La barre se replie (`fitBar`, fit-1
   à fit-3) **avant** que deux éléments se touchent. Elle ne doit jamais compter sur un chevauchement.
4. **En mode vidéo** (micro, minuteur), c'est la même règle : le groupe des actions est à 16 px.

**Test à étendre (`e2e/barre-etroite.e2e.cjs`).** Il garde ses 7 largeurs, ses 2 polices, et les états repos et
pause. Il ajoute ceci :

- aucun élément `.sep` dans la barre ;
- entre deux éléments **visibles et voisins** de la barre (textes, puces, boutons), l'écart est d'au moins **8 px** ;
- entre le dernier élément de l'état et le bouton Pause, l'écart est d'au moins **16 px** ;
- les mêmes vérifications en Sandbox avec « Autres pages » et son badge (cas du propriétaire).

Maquette : cadre « E8 ». Elle montre la barre avant et après, à 1 280 et 640 px, au repos et en pause.

---

## 2. E9 : « Vérifier avant l'envoi » s'affiche par morceaux

**Constat.** Après un clic sur Terminer, la page s'ouvre avec son seul titre. Le reste (titre de la démo, type,
bilan, groupes, barre du bas) arrive un instant plus tard et pousse le contenu. La personne croit que la page est
vide ou cassée.

**Décision : un squelette dans le HTML de la page, à la place exacte du contenu.** Il est affiché dès le premier
rendu, sans attendre le script. Quand le contenu est prêt, il prend sa place **sans que rien ne bouge**. On réutilise
le squelette qui existe déjà dans cette page (`.xs-skel`, pulsation 1,2 s,
arrêtée si `prefers-reduced-motion`). Il devient une classe générique `.skel`, avec la couleur du squelette de l’app (L32, `apps/web/src/components/skeleton.css` : `--fd-color-border-strong` à 30 % dans la surface), plus visible que `--fd-color-surface-sunken` sur fond blanc.

Pages concernées : `html-review` (Page interactive, Sandbox). Même règle pour `review` (captures d'écran) et
`video-review`, si leur premier affichage complet prend plus de 200 ms sur le banc.

**Contenu du squelette** (dans `index.html`, à l'intérieur de `#main`, marqué `data-skel`) :

| Zone réelle | Squelette (mêmes dimensions) |
| --- | --- |
| `h1` et `#intro` | **le vrai texte**, écrit dans le HTML : « Vérifier avant l’envoi » et sa phrase. Rien à charger. |
| Titre de la démo (`#name-field`) | étiquette de 12 px × 110 px, puis champ de 40 px de haut, bordé comme un champ |
| Type (`#kind`) | étiquette de 12 px × 40 px, puis un bloc arrondi de 40 × 224 px |
| Bilan (`#sumbar`) | la carte du bilan avec ses 3 cases, chacune avec 2 barres (chiffre, puis ligne) |
| Groupes (`#groups`) | 2 cartes de 76 px : un carré de 36 px, 2 lignes (45 % et 70 %), un bouton fantôme de 32 × 96 px |
| Barre du bas | la vraie barre : « Supprimer la capture » et « Envoyer », **inactifs** |

Règles :

1. **Accessibilité :** pendant le chargement, `#main` a `aria-busy="true"`. La zone `#progress` dit une fois
   « Chargement de la capture ». Les blocs du squelette sont `aria-hidden="true"`.
2. **Remplacement :** quand `renderAll()` a fini, on enlève `[data-skel]` et on retire `aria-busy`. Pas de fondu
   obligatoire. S'il y en a un, il dure 150 ms au plus et ne s'applique pas avec `prefers-reduced-motion`.
3. **Pas de saut :** la hauteur du squelette est celle du contenu réel pour une capture de 2 groupes. Test : la
   position du haut de la barre du bas et du haut du bilan ne bouge pas de plus de 4 px entre le squelette et le
   contenu.
4. **Cas vide ou autre compte** (`s.nothing`) : le squelette disparaît aussi, et le message habituel s'affiche.

Maquette : cadre « E9 ».

---

## 3. E13 : le message d'échec s'affiche loin du bouton

**Constat.** Quand l'envoi échoue, le message part dans le bandeau `#alert`, en haut de la page. La personne a cliqué
sur « Envoyer », en bas : elle ne le voit pas.

**Décision : le message d'échec s'affiche dans la barre du bas, juste à gauche du bouton** (loi de proximité : la
cause près du geste). Le bandeau du haut garde les messages qui ne viennent pas d'un envoi (rien à envoyer, limite
connue avant l'envoi, D4).

Nouvel élément dans `.bar > div`, entre l'espace flexible `.sp` et le bouton : `<p id="send-err" class="send-err"
role="alert" hidden>`.

| Élément | Règle |
| --- | --- |
| Icône | `CircleAlert` (Lucide), 16 px, `--fd-color-danger` |
| Texte | 13 px, `--fd-color-text`, largeur 440 px au plus, aligné à gauche. **Jamais coupé**, même sur 3 lignes : il dit quoi faire (recette du 02/01) |
| Action (s'il y en a une) | bouton `.bt` de 32 px **à droite du texte**, par exemple « Se reconnecter » ou « Ouvrir la démo » |
| Bouton d'envoi | `aria-describedby="send-err"` tant que le message est là |
| Focus | il **reste sur le bouton** : on ne le déplace pas, le message est annoncé par `role="alert"` |
| Disparition | au clic suivant sur « Réessayer », le message part en même temps que l'état d'envoi commence |

**Fenêtre étroite (moins de 768 px).** La barre passe déjà sur plusieurs lignes. Le message prend **toute la
largeur, au-dessus des deux boutons**, dans la barre. Il ne va jamais en haut de la page.

**Textes.** On garde les textes actuels (`sendFailure`, `refusalText`, `limitReached`), qui disent déjà la cause et
quoi faire. Deux cas gardent un contenu en haut, parce qu'ils contiennent un choix :

- **Autre espace (D3, `pickSpace`)** : le choix reste en haut. La barre dit « Choisissez un autre espace pour cette
  démo. » avec le bouton « Voir », qui fait défiler jusqu'au choix et met le focus sur son premier bouton radio.
- **Limite atteinte en cours d'envoi (D4)** : le texte `limitReached` va dans la barre, avec « Ouvrir la démo ».

Pages concernées : `html-review`, `review` (où `#error` est aussi en haut) et `video-review`.

**Ajouts de la recette du 02/01 :**

- **Page des captures d'écran (`review`)** : son pied de page contient la phrase de confidentialité,
  « Supprimer la capture », le message et le bouton. Il suit trois règles :
  - les boutons ont `white-space: nowrap` ;
  - tant que `#send-err` est visible, **la phrase de confidentialité est masquée**, car le message dit déjà que
    les captures sont gardées. Elle revient au clic sur « Réessayer » ;
  - **sous 1 024 px**, `#send-err` passe au-dessus des boutons, sur toute la largeur du pied.
- **Vidéo (`video-review`)** : elle garde sa propre barre « Envoi… 40 % », sans seconde jauge. Après un échec, le
  bouton dit **« Réessayer »** avec `RotateCcw`, comme sur les deux autres pages. « Envoyé » est facultatif sur
  cette page.
- Les **informations** (« Vous êtes reconnecté. », « La démo sera créée dans… ») restent dans le bandeau du haut :
  ce ne sont pas des échecs.

Maquette : cadres « E13 / E14 · échec », à 1 280 et 560 px.

---

## 4. E14 : « Envoyer » devient « Réessayer » sans transition

**Constat.** Quand l'envoi échoue tôt (dès la préparation), « Préparation… » ne reste à l'écran qu'un instant. Le
bouton passe à « Réessayer » sans rien montrer entre les deux. On croit que le clic n'a rien fait.

**Décision : un état d'envoi visible, avec une durée minimale, puis une transition douce vers le résultat.**

### 4.1 Pendant l'envoi

- **Bouton** (déjà en place depuis r082 et PX-01) : roue, puis « Préparation… », puis « Envoi 3 sur 20… ». Il garde
  sa couleur et sa largeur. Sa largeur mesurée inclut aussi « Réessayer » et « Envoyé » : **le bouton ne change
  jamais de taille**.
- **Nouvelle jauge d'envoi :** une barre de 3 px sur **le bord haut de la barre du bas**, sur toute sa largeur
  (`.send-gauge`, `role="progressbar"`, `aria-label="Envoi de la démo"`, `aria-valuemin="0"` et
  `aria-valuemax="100"`). Attention : dans `vignette.css`, la règle `.bar > div` (largeur maximale de 792 px) ne doit
  pas s'appliquer à la jauge. Écrire `.bar > div:not(.send-gauge)`, ou faire de la jauge un `<span>`.
  - Pendant la préparation, elle est **indéterminée** : un segment de 30 % glisse en 1,2 s, couleur
    `--fd-color-primary`.
  - Pendant l'envoi des pages, elle est **déterminée** : largeur = pages arrivées ÷ total, avec une transition de
    300 ms. `aria-valuenow` est mis à jour.
  - Avec `prefers-reduced-motion`, la jauge indéterminée est un trait fixe à 30 %, et les largeurs changent sans
    animation.
- **Durée minimale de l'état d'envoi : 800 ms.** Si la réponse (réussite ou échec) arrive plus tôt, on attend la fin
  des 800 ms avant de l'afficher. C'est ce qui rend le clic visible.

### 4.2 Échec

Dans l'ordre, sans à-coup :

1. La jauge s'arrête où elle était et passe en `--fd-color-danger` (200 ms). Elle reste visible **2 s**, puis
   s'efface en 300 ms.
2. Le bouton passe à **« Réessayer »**, avec l'icône `RotateCcw` à la place de la roue. Le texte change en fondu
   enchaîné de 150 ms, à largeur fixe.
3. Le message E13 apparaît à gauche du bouton, en fondu et avec un glissement de 4 px vers le haut (200 ms). Avec
   `prefers-reduced-motion`, il apparaît en fondu seul.
4. Si des pages sont déjà arrivées (reprise d'envoi, D4), le message le dit : « 8 pages sur 20 sont déjà dans la
   démo. » (texte actuel `limitReached` ou reprise).

### 4.3 Réussite

1. La jauge va à 100 %.
2. Le bouton affiche l'icône `Check` et **« Envoyé »** pendant 400 ms. La zone lue annonce « Envoi terminé »
   (`liveSent`, déjà là).
3. Puis la démo s'ouvre, comme aujourd'hui.

### 4.4 Textes nouveaux (`lib/verifyStrings.ts`, et équivalents des deux autres pages)

| Clé | Texte |
| --- | --- |
| `sent` | Envoyé |
| `gaugeLabel` | Envoi de la démo |
| `loading` | Chargement de la capture |
| `pickSpaceBar` | Choisissez un autre espace pour cette démo. |
| `pickSpaceSee` | Voir |

### 4.5 Tests

Par exemple, dans `envoi-refus.e2e.cjs`, `envoi-html-reprise.e2e.cjs` et `capture.e2e.cjs` :

- **Échec immédiat** (le faux serveur refuse tout de suite) : l'état occupé dure au moins 800 ms, puis
  « Réessayer ». `#send-err` est visible et reste à moins de 24 px du bouton. `#alert`, en haut, reste caché.
- **Jauge** : indéterminée pendant la préparation (pas d'`aria-valuenow`), puis `aria-valuenow` monte pendant
  l'envoi, et elle est rouge après l'échec.
- **Largeur du bouton** : identique, à 1 px près, dans les états Envoyer, Préparation, Envoi n sur N, Réessayer et
  Envoyé.
- **Réussite** : « Envoyé » est visible avant l'ouverture de la démo.
- **Fenêtre de 560 px** : `#send-err` est au-dessus des boutons, dans la barre, sur toute sa largeur.

Maquette : cadres « E14 · envoi » (préparation, envoi 7 sur 20, envoyé) et « E13 / E14 · échec ».

---

## 5. E1 : Destination, « Ajouter à une démo »

**Constat.** La liste des démos est faite de lignes de texte sans état sélectionné net. Un paragraphe explique que les
étapes s'ajoutent à la fin. On ne comprend pas ce qui va se passer.

**Décision : des cartes sélectionnables et un résumé visuel en pied.** Le paragraphe disparaît. Ordre de l'écran, du
haut vers le bas (du contexte vers le choix, puis vers la conséquence) :

1. **En-tête** : « ← Destination », comme aujourd'hui.
2. **Espace**, en tête et non plus en bas : une ligne sur fond `--fd-color-surface-sunken`, avec l'avatar de 28 px,
   « Espace », le nom et le lien « Changer ». C'est le cadre de tout ce qui suit.
3. **Sélecteur** « Nouvelle démo | Ajouter à une démo », sans changement.
4. **Recherche** « Rechercher une démo » (le champ actuel, avec l'icône `Search`).
5. **Cartes** (`role="radiogroup"`, chaque carte `role="radio"`) :
   - contenu : titre (600), puis « Dossier · N étapes » (12,5 px, discret) ;
   - au repos : bordure de 1 px `--fd-color-border`, rayon de 12 px, et à droite un rond vide de 20 px ;
   - sélectionnée : bordure de 2 px `--fd-color-primary`, fond primaire à 5 %, rond plein primaire avec une coche
     blanche. Ce sont **trois signaux en même temps** (bordure, fond, coche), jamais la couleur seule ;
   - clavier : flèches haut et bas dans le groupe, comme un groupe radio.
   La liste défile dans le corps. Le pied reste visible.
6. **Pied fixe**, avec le résumé et le bouton :
   - **mini-frise** (`aria-hidden`) : « ··· », les deux dernières étapes de la démo (« 6 », puis « 7 » un peu plus
     foncée), puis un bloc en pointillés primaires « Nouvelles étapes » (icône `Layers`) ;
   - **phrase** : « Les nouvelles étapes iront **après l'étape 7** de **« Prise en main d'un logiciel »**. » Pour une
     démo vide : « Les nouvelles étapes seront les premières de « … ». » ;
   - **bouton principal** « Valider la destination ». Il revient à l'écran du mode avec la destination choisie. La
     flèche de retour annule le choix.

Le conseil « pour insérer ailleurs, partez de l'éditeur » n'est plus affiché ici. Il reste dans l'aide de l'éditeur.

Textes : `destAfter` « Les nouvelles étapes iront après l'étape {{n}} de « {{title}} ». », `destFirst` « Les
nouvelles étapes seront les premières de « {{title}} ». », `destNew` « Nouvelles étapes », `destOk` « Valider la
destination », `destSearch` « Rechercher une démo ».

## 6. E2 : Destination, « Nouvelle démo »

**Décision : la même structure que E1.** On retrouve l'espace en tête, le sélecteur, le choix au centre et la
conséquence en pied.

- **Titre de section** « Dossier de la nouvelle démo » (12 px, 700, discret). Il remplace « Dossier ».
- **Arbre des dossiers** en lignes radio de 38 px. La ligne choisie a les mêmes trois signaux que les cartes : bordure
  de 2 px, fond à 5 % et rond coché. Le compteur de démos reste à droite des lignes non choisies.
- **Pied** :
  - **chemin** : les dossiers en pastilles (« Ventes › Nouveaux clients »), puis une pastille en pointillés
    primaires « Nouvelle démo ». L'espace n'est pas répété, il est en tête ;
  - **ligne discrète** : « Ce dossier est gardé pour vos prochaines captures. » C'est l'ancienne phrase
    « mémorisé », mais elle est maintenant **attachée au résumé** du choix, et non plus perdue au milieu de la liste ;
  - **bouton** « Valider la destination ».

Texte : `destFolderTitle` « Dossier de la nouvelle démo », `destKept` « Ce dossier est gardé pour vos prochaines
captures. ».

## 7. E3 : écran d'un mode, la description et la consigne se confondent

**Décision : deux traitements différents, à deux endroits différents** (loi de similarité : ce qui a une autre
fonction a une autre forme).

- **Description du mode, dans l'en-tête.** Sous « ← Modes », on trouve une tuile de 40 px avec l'icône du mode, le
  **nom du mode** (17 px, 700), puis **une phrase** de description, discrète. Un filet sépare l'en-tête du reste.
  C'est une présentation : pas de cadre, pas d'appel à agir.
- **Consigne, dans un encart d'action placé juste au-dessus de « Démarrer la capture »** (proximité avec le geste).
  C'est `role="note"`, sur fond d'avertissement à 8 % avec une bordure d'avertissement à 45 %, et un rayon de
  12 px :
  - titre : « Avant de démarrer, sur la page » (13 px, 700) ;
  - une ligne par geste, chacune avec son icône : `Cookie` « Acceptez ou refusez les cookies », et
    `SquareX` « Fermez les fenêtres qui la cachent ».
- La ligne de destination et les réglages (taille de l'onglet, suivi des onglets) restent entre les deux.
- **Par mode** : Sandbox et Page interactive affichent l'encart. Captures d'écran et Vidéo ne l'ont que si elles ont
  déjà une consigne aujourd'hui. On reprend leur texte en lignes, un geste par ligne.

## 8. E4 : panneau « Autres pages », rien n'indique la copie en cours

**Décision : une ligne d'état en tête du corps du panneau**, pendant chaque copie d'une page faite à la main
(changement de page ou « Ajouter cette page ») :

- pendant la copie : la **roue** `LoaderCircle` primaire, celle de la barre et des boutons, qui tourne en 1 s, puis
  « Copie de la page en cours · **{{title}}** » ;
- après la copie : l'icône `CircleCheck` verte et « **{{title}}** ajoutée à votre démo », pendant 3 s. Ensuite la ligne
  disparaît, et les compteurs du panneau sont déjà à jour ;
- en cas d'échec : l'icône `CircleAlert` rouge, « **{{title}}** n'a pas été copiée », et le bouton « Recapturer cette
  page » (E11) ;
- la ligne a `role="status"` : elle est annoncée une fois au début et une fois à la fin, jamais en boucle ;
- fond `rgba(16,24,40,.04)` en clair (`--fdb-ctl` en sombre), rayon de 10 px, 13 px.

Textes : `lkCopying` « Copie de la page en cours · {{title}} », `lkCopied` « {{title}} ajoutée à votre démo »,
`lkCopyFailed` « {{title}} n'a pas été copiée ».

## 9. E5 et E6 : choisir, puis lancer, avec la limite visible et les lots enchaînés

**Constat.** « Capturer 20 pages » et « 51 nouvelles pages » s'affichent côte à côte. On ne sait pas si l'on choisit
avant de lancer, ni pourquoi 20.

**Décision.**

1. **Un parcours en deux étapes, toujours le même**, avec un indicateur d'étapes sous le titre du panneau :
   « ① Choisir — ② Capturer ». L'étape en cours est en primaire, et une étape faite porte une coche verte.
   - **Étape 1, Choisir** : le panneau **s'ouvre directement sur la liste**. L'ancien « Résumé » est fondu dedans.
     On y trouve :
     - en tête, « **48 pages cochées** sur 51 » et « Tout décocher » ;
     - la liste à cocher (titre, et chemin discret à droite) ;
     - sous la liste, les lignes repliables « 2 pages déjà dans votre démo » et « 4 liens ignorés par sécurité » ;
     - le bouton principal « **Continuer avec 48 pages** », inactif avec « Cochez au moins une page » s'il n'y en a
       aucune.
   - **Étape 2, Capturer** : le récapitulatif, avec :
     - « **48** pages à capturer » en grand ;
     - une **frise des lots** (20 + 20 + 8, avec leurs légendes) : c'est la limite rendue visible ;
     - trois lignes avec icône : « Par lots de 20 pages au plus, **enchaînés sans rien vous redemander**. », « Les
       pages s'ouvrent une à une dans cet onglet. » et « « Arrêter » garde les pages déjà ajoutées. » ;
     - le bouton principal « **Lancer la capture** » (icône `Play`).
2. **E5 : une flèche de retour en haut**, à gauche du titre, dans l'en-tête (bouton de 32 px, `ArrowLeft`,
   `aria-label="Revenir au choix des pages"`). C'est la même place que la flèche du popup (« ← Destination »), pour
   qu'elle se retrouve au même endroit partout. Le X reste à droite. La flèche n'existe qu'à l'étape 2 : l'étape 1
   est le début. Le lien du bas « Revenir au résumé » disparaît, puisque la flèche le remplace.
3. **Lots enchaînés.** À la fin d'un lot, le suivant démarre **tout seul** (`nextPass` appelé sans attendre de
   clic). Le lot de 20 reste une limite technique : une pause pour enregistrer, puis le lot suivant repart. Mais on ne
   redemande rien. La jauge et « Page i sur n » comptent sur **le total choisi** (« Page 23 sur 48 »), pas sur le lot.
   « Arrêter » arrête tout. « Reprendre » reprend au lot en cours et continue les suivants.
4. **Si le chargement d'un lot échoue**, l'enchaînement s'arrête et l'état Erreur (E11) s'affiche avec les pages en
   échec.
5. **Moins de 21 pages** : c'est la même structure, avec un seul lot. La frise fait un bloc, et la ligne « Par lots »
   devient « En un seul lot ».

Textes : `lkStep1` « Choisir », `lkStep2` « Capturer », `lkChecked` « {{k}} pages cochées sur {{n}} »,
`lkContinue_one` / `_other` « Continuer avec {{k}} page(s) », `lkToCapture` « pages à capturer », `lkLot` « Lot
{{i}} · {{k}} », `lkLots` « Par lots de 20 pages au plus, enchaînés sans rien vous redemander. », `lkOneLot` « En
un seul lot. », `lkOpenOne` « Les pages s'ouvrent une à une dans cet onglet. », `lkStopKeeps` « « Arrêter » garde
les pages déjà ajoutées. », `lkLaunch` « Lancer la capture », `lkBackToChoice` « Revenir au choix des pages ».
`lkLimit` et `lkNext_*` disparaissent.

## 10. E7 : barre pendant la copie automatique, la fin n'est pas dite

**Décision : un état « en cours » et un état « fini » nets dans la zone de série de la barre (`.lk-run`).**

- **En cours** : la roue primaire, la jauge de 96 px, « Page 23 sur 48 · Factures » et le bouton « Arrêter ».
  Pendant la copie de la **dernière** page, la barre dit toujours « Page 48 sur 48 » **avec la roue** : ce n'est pas
  fini.
- **Fini** : la roue devient `CircleCheck` verte (`--fdb-ok`), la jauge se remplit en vert, et le texte dit en gras
  « **48 pages ajoutées** » (`role="status"`). **« Arrêter » disparaît à ce moment-là.** L'état reste 4 s, puis la
  zone revient au bouton « Autres pages ».
- **Terminer** reste visible tout le temps. C'est l'action de fin de la capture entière, toujours à la même place.
  Pendant la série, il arrête la série et ouvre la vérification, comme aujourd'hui.
- **Arrêté** : le texte dit « Arrêté : 20 pages ajoutées », et la zone revient au bouton « Autres pages » avec son
  badge (les pages restantes).

Texte : `lkBarDone_one` / `_other` « {{k}} page(s) ajoutée(s) ».

## 11. E10 : le type reste modifiable après une capture en Sandbox

**Question du propriétaire :** pourquoi peut-on changer de type dans « Vérifier avant l'envoi », après une capture
faite en Sandbox ?

**Décision : on garde le choix, et sa structure dit que c'est la même capture montrée de deux façons.**

Pourquoi ne pas le figer ? Une Sandbox et une Page interactive sont **les mêmes pages copiées**. Seul change ce que
fait le visiteur : il explore librement, ou il suit les étapes. L'éditeur ne permet pas de changer de type après
l'envoi. Figer le choix ici obligerait à refaire toute la capture pour changer d'avis. On garde donc la liberté, mais
on rend la chose lisible :

- l'étiquette « Type » devient « **Montrer ces pages comme** » ;
- le sélecteur segmenté devient **deux cartes radio** : une icône (`Box` pour Sandbox, `Route` pour Page
  interactive), le nom, puis une ligne, « Le visiteur explore librement » ou « Le visiteur suit vos étapes ». La carte
  choisie a les mêmes trois signaux qu'en E1 ;
- en dessous, une seule ligne discrète avec l'icône `Files` : « **Même capture dans les deux cas : vous pouvez
  changer.** » Elle remplace la ligne d'aide qui changeait avec le type ;
- **ordre des cartes** : celui du popup, Page interactive puis Sandbox (décision du 02/01 ; la maquette montrait
  l'inverse) ;
- **chaque carte a le rond de E1 à droite** : vide au repos, plein primaire avec une coche blanche quand elle est
  choisie. Ce sont les trois mêmes signaux qu'en E1 (bordure, fond, coche) ;
- le mode choisi dans le popup reste **présélectionné** ;
- un **ajout à une démo existante** ne change pas : le type est celui de la démo, affiché en lecture seule (une
  carte sans rond, avec « Type de la démo »).

Textes : `showAs` « Montrer ces pages comme », `showSandbox` « Le visiteur explore librement », `showGuided` « Le
visiteur suit vos étapes », `showSame` « Même capture dans les deux cas : vous pouvez changer. », `showFixed` « Type
de la démo ».

## 12. E11 : « Recapturer cette page »

**Décision : chaque page en échec a son bouton « Recapturer cette page »**, là où l'échec est dit :

- **Dans le panneau** (état Erreur, et ligne d'état E4 en échec) : une ligne par page en échec, avec son titre, sa
  raison discrète (« Page introuvable », « Délai dépassé ») et, à droite, le bouton de 30 px « Recapturer cette
  page » (icône `RotateCcw`). Le bouton ouvre la page dans l'onglet de capture et relance sa seule copie. Pendant ce
  temps, sa ligne montre la roue, puis la coche. Le message du haut devient « **46 pages ajoutées.** 2 pages n'ont
  pas été copiées. ». Le bouton « Réessayer » global disparaît : chaque ligne a le sien. Le bouton principal reste
  « Vérifier et envoyer ».
- **Dans « Vérifier avant l'envoi »**, groupe « Pages du site non ajoutées » : même ligne, avec un bouton `.bt`.
  - Une page en échec a « **Recapturer cette page** ».
  - Une page décochée a « **Capturer cette page** », le libellé existant du plan : ce n'est pas une reprise.
  - Le clic ouvre la page dans un nouvel onglet, capture cette page seule avec le même mode, puis revient à la
    vérification avec la page ajoutée. « Pages copiées » gagne 1, et la ligne quitte le groupe.
  - **Si la capture n'est plus active** (onglet fermé, extension rechargée), le bouton reste, mais il relance une
    capture courte limitée à cette page. Le dev me dit si ce n'est pas faisable, et on tranche ensemble.
- Un **lien ignoré par sécurité** n'a jamais ce bouton (règle inchangée).

Textes : `lkRecapture` « Recapturer cette page », `lkErrorSome_one` / `_other` « {{e}} page(s) n'a/n'ont pas été
copiée(s). ».

---

## 13. Recette

Elle se fait sur le paquet de l'extension, à la CI verte, avant intégration. Sont vérifiés :

- la barre aux 7 largeurs ;
- la page de vérification de la Sandbox (squelette, puis contenu) ;
- un échec immédiat et une réussite avec le faux Supabase ;
- les thèmes clair et sombre.

Pour la phase 2, sont vérifiés en plus :
- le popup à 360 × 608 (destination, mode), au clavier ;
- le panneau sur le banc « autres-pages » avec plus de 20 pages (lots enchaînés, fin de série) ;
- « Recapturer cette page » sur une page 404 du banc.
