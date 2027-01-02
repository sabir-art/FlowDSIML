# Lot E : extension, retours du propriétaire sur la 0.4.36 (02/01/2027)

Demandé par le chef le 02/01/2027. Spec et maquettes UX. Le dev extension copie la maquette (D13).

**Fil rouge du propriétaire.** L'interface guide par la structure et le parcours, pas par des pavés de texte.
On applique les lois de similarité (ce qui se ressemble fait la même chose) et de proximité (ce qui va ensemble est
proche, le reste est éloigné).

**Livraison en deux temps**, pour ne pas bloquer le dev :

| Phase | Points | État |
| --- | --- | --- |
| 1 (petits, tout de suite) | E8, E9, E13, E14 | **ce document, §1 à §4** |
| 2 | E1 à E7, E10, E11 | à venir, dans ce même dossier |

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
| Texte | 13 px, `--fd-color-text`, 2 lignes au plus, largeur 440 px au plus, aligné à gauche |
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

## 5. Recette

Elle se fait sur le paquet de l'extension, à la CI verte, avant intégration. Sont vérifiés :

- la barre aux 7 largeurs ;
- la page de vérification de la Sandbox (squelette, puis contenu) ;
- un échec immédiat et une réussite avec le faux Supabase ;
- les thèmes clair et sombre.
