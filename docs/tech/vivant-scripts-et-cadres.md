# Enregistrement vivant : scripts à la demande (L23) et cadres du même site (L20)

Conception du 24/12/2026, acceptée le même jour. Lots A à D codés côté
lecteur et réception ; restent les relevés de l'extension (scripts à la demande, cadres).
Constats de départ : `extension-vrais-sites.md` (sections 18 à 20). Règle à tenir : D16 (page rejouée dans une iframe
à origine opaque, `sandbox="allow-scripts"` seul, écritures neutralisées).

## 1. En bref

- **L23** : l'extension garde aussi les scripts chargés à la demande. À la lecture, quand la page ajoute un script,
  le lecteur lui donne le code gardé au lieu de l'adresse du site.
- **L20** : le document d'un cadre du même site est gardé avec la page. Le lecteur le rejoue dans un cadre enfant,
  avec la même couche de compatibilité et la même isolation que la page.
- L'isolation ne perd rien : le `sandbox` ne change pas et aucune origine n'est partagée. Elle gagne une coque (§4).

## 2. Ce que le prototype a montré

Prototype jetable, hors dépôt, sur Chromium, avec un serveur témoin qui note chaque requête reçue.
Données fictives. **Firefox et Safari n'ont pas été essayés**, ni un vrai EspoCRM.

| Essai | Résultat |
|---|---|
| RequireJS, 1 200 modules en chaîne, `urlArgs` ajouté à l'adresse | Tous servis de la capture en 2 s environ, 0 requête vers le site |
| Trois scripts avec `async = false`, `integrity`, `onload`, `document.currentScript` | Ordre gardé, `load` reçu, `currentScript.src` rend l'adresse d'origine |
| Cadre capturé, rejoué avec ses scripts | Le bouton répond, la lecture enregistrée est rejouée, l'écriture reçoit un faux succès, 0 requête vers le site |
| Même cadre, la page demande `allow-same-origin` pour lui | Sans effet : l'origine reste opaque, le cadre ne lit ni `parent` ni `top` |
| TinyMCE, scripts servis de la capture | La barre d'outils s'affiche, mais l'éditeur **ne démarre pas** : il écrit dans son cadre, ce que l'origine opaque interdit |

Le dernier essai corrige la section 20 d'`extension-vrais-sites.md` : un cadre créé vide puis rempli par un script ne
revient **pas** tout seul en vivant.

## 3. Mécanisme

### 3.1 Scripts à la demande (L23)

**Enregistrement** : une liste `chunks: [{ url, code }]`, à côté de `modules`, sans fiche par script.

**Lecture** (`packages/player-core`) :

1. La couche redéfinit `src`, `setAttribute('src')` et `getAttribute('src')` sur les éléments `script`.
2. L'adresse est cherchée dans `chunks` : exacte d'abord, puis sans ses paramètres si un seul script a ce chemin
   (paramètre anti-cache qui change à chaque visite).
3. Trouvée : le script reçoit une adresse `blob:` qui porte le code gardé, mis dans la même portée que les autres scripts
   (`window` et `location` virtuels). L'attribut `integrity` est retiré, car le code est enveloppé. Le `blob:` n'est
   créé qu'au moment de la demande. Le navigateur gère lui-même l'ordre et les évènements.
4. Non trouvée : `error`. Depuis le 25/12, le script n'est plus demandé au vrai site.
5. `document.write('<script src=…>')` : l'adresse est remplacée dans le texte écrit.
6. Chargeur qui lit le code par `fetch` ou XHR puis l'évalue : `chunks` répond aussi à ces lectures.
7. Les scripts à la demande des autres pages de la démo servent aussi : un clic peut charger un morceau que seule la
   page suivante a relevé (même règle que les réponses).

**Extension** : la liste vient de `performance` (type `script`) et des `script[src]` encore présents. Le navigateur
n'y garde que 250 entrées par défaut : l'enregistreur doit appeler `performance.setResourceTimingBufferSize` au début
du chargement, sinon EspoCRM reste incomplet.

### 3.1 bis Blocs de données

Un `<script>` de type `application/json` ou `application/ld+json` ne s'exécute pas ; un chargeur y lit souvent sa
configuration (EspoCRM). Il reste dans `html`, à sa place, si son type est exactement l'un des deux, sans `src`, et si son
contenu se lit en JSON. Même règle à la réception et à la lecture (`dataBlock`). L'extension y remplace les données
personnelles valeur par valeur, comme le texte du document, **sans regarder le nom des clés** : une clé
`intl-tel-input` n'est pas un numéro de téléphone.

**Limite assumée** (décision du chef d'orchestre, 24/12) : rien des cookies ni du stockage n'est capturé, car on ne sait pas
trier sûrement un jeton d'une préférence. Une application qui y lit sa session, comme EspoCRM, garde sa copie fixe, avec le
message « Cette page demande une connexion » dans l'éditeur.

### 3.2 Cadres du même site (L20)

**Enregistrement** : une liste `frames: [{ id, url?, el?, live?, fixed? }]`.

- `id` : `f1`, `f2`… Un cadre écrit dans la page est marqué `<iframe data-fd-frame="f1">` dans `html`.
- `url` : adresse du document, sur la même origine que la page.
- `el` : attribut `id` de l'élément, pour un cadre sans adresse, rempli par un script.
- `live` : `{ html, scripts, modules, chunks, responses }`, comme la page, sans cadre à l'intérieur. Demande `url`.
- `fixed` : copie sans script (celle du lot 17), seule ou en repli de `live`. Il faut au moins l'un des deux.

| Cas | Lecture |
|---|---|
| Cadre écrit dans la page | Retrouvé par sa marque. |
| Cadre créé par un script avec une adresse (ECharts) | Retrouvé par son adresse : exacte, sinon sans ses paramètres si un seul cadre a ce chemin. |
| Cadre créé vide et rempli par un script (TinyMCE) | Impossible en vivant sans partager l'origine, donc **refusé**. Retrouvé par `el`, il montre sa copie fixe. |

- Le document du cadre est construit par `buildLiveSrcdoc`, comme la page : ses lectures, écritures, stockage et
  adresse passent par la couche. Il n'envoie rien au lecteur.
- Un cadre qui porte `live` et `fixed` montre sa copie fixe s'il est encore vide après 2,5 s.
- Les cadres à adresse relevés sur une autre page de la démo servent aussi.
- **Limites** : la page et son cadre ne peuvent plus se lire directement (`parent.maFonction()`) ; seul `postMessage`
  marche, avec l'origine `null`. Essayé avec un vrai TinyMCE 7 : le texte capturé se voit, mais la barre d'outils de
  l'éditeur n'apparaît pas, car il ne finit pas son démarrage.

## 4. Isolation

| Règle D16 | Ce qui la garde |
|---|---|
| `sandbox="allow-scripts"` seul | Inchangé. Un cadre enfant hérite des interdictions et ne peut pas les lever (essayé). |
| Origine opaque | Chaque cadre a la sienne. Rien n'est lisible entre lecteur, page et cadre. |
| Écritures neutralisées | Chaque document rejoué porte la couche réseau, cadres enfants compris. |
| Aucun script bloqué | Inchangé. |
| Aucun appel de données vers l'extérieur (25/12) | Une lecture non enregistrée reçoit un 404 vide (couche) ; `connect-src blob: data:` dans la coque. |
| Ressources de la capture seulement (25/12) | `default-src 'unsafe-inline' blob: data:` dans la coque : styles, images, polices, médias. Scripts : ceux de la capture, tous (D16) ; geste qui en attend un autre : copie fixe (`liveStuck.ts`). |

**Ajout proposé : une coque.** La page vivante est placée dans un document intermédiaire qui porte deux règles :
`frame-src`, limitée aux cartes déjà admises par `packages/core` (les vidéos : §8), et `object-src 'none'`. Un document du site qui n'est pas dans
la capture ne peut alors plus s'ouvrir dans la démo. Un `srcdoc` posé par la page reçoit la couche en tête.
Ces règles portent sur les documents imbriqués, pas sur les scripts. La coque relaie les messages entre la page et le lecteur.

## 5. Contrôles à la réception (`html-ingest/live.ts`)

- `chunks` : adresse http(s), 3 Mo par script, **2 000 au plus** (au lieu de 200 pour l'ensemble). Le total de 15 Mo de
  scripts et celui de 30 Mo par enregistrement ne bougent pas : c'est le poids qui compte pour le visiteur.
- `frames` : 10 au plus, un seul niveau, mêmes contrôles que la page, comptés dans les mêmes totaux.
- Tout `<iframe>` sans marque déclarée est retiré, sauf une vidéo ou une carte admise (§8). Un cadre marqué ne garde que `id`, `name`, `title`, `class`,
  `style`, `width` et `height` ; jamais `src`, `srcdoc`, `sandbox` ni `allow`.
- Safe Browsing vérifie le dossier des `chunks` (un par dossier : 2 000 adresses dépasseraient son délai de 5 s) et les
  adresses des `frames`. Un dossier signalé retire tous ses scripts.
- Données personnelles : même remplacement dans les cadres. Une réponse JSONP est un script qui porte des données :
  l'extension ne la met pas dans `chunks` (adresse avec un paramètre `callback`, `jsonp` ou `jsoncallback`).
- Aucune migration : la publication copie l'enregistrement tel quel. Une ancienne capture se lit comme avant.

## 6. Découpage

| Lot | Contenu | Qui | Preuve |
|---|---|---|---|
| A | Coque et couche dans tout cadre enfant | dev | e2e avec serveur témoin : aucune écriture reçue |
| B | `chunks` : lecteur, réception | dev | e2e RequireJS, 1 200 modules, 0 requête vers le site |
| B' | Relevé des scripts à la demande | dev extension | EspoCRM : un menu répond en vivant |
| C | `frames` avec adresse, `live` et `fixed` | dev, puis dev extension | e2e cadre écrit et cadre créé par script |
| D | Cadre rempli par un script : copie fixe | dev, puis dev extension | e2e TinyMCE |

Le lecteur et la réception passent en ligne avant l'extension : une extension plus récente que le serveur ne casse rien,
les champs inconnus sont ignorés. A passe en premier, les autres s'appuient dessus. C et D partagent le même mécanisme et
sont livrés ensemble. La mesure sur EspoCRM attend le relevé de l'extension.

## 7. Décisions prises (chef d'orchestre, 24/12)

1. **Coque `frame-src`** : acceptée. Contrepartie : un cadre d'un autre site créé par un script, hors vidéos et cartes
   admises, sera vide au lieu de charger le vrai site.
2. **Cadres rejoués avec leurs scripts** (`live`), copie fixe en repli : accepté, l'isolation est la même que pour
   la page.
3. **2 000 scripts à la demande, total de 15 Mo inchangé** : accepté, à revoir après la mesure d'EspoCRM.

Hors sujet ici : la position de défilement en vivant (L21) et les données tirées au hasard (L24).

## 8. Vidéos et cartes : essais avec les vrais services (24/12, Chromium)

Un service n'est affiché dans la page que si l'essai réel, avec `allow-scripts` seul, est bon. Sinon, il prend un encart.

| Service | Dans la page isolée | Ce que montre la démo |
|---|---|---|
| OpenStreetMap | s'affiche | la carte |
| Google Maps, ancienne forme `maps?…&output=embed` comprise | s'affiche | la carte |
| YouTube | reste noir | encart « Lire la vidéo », puis lecture par-dessus la page |
| Vimeo | image floue, sans lecteur | encart « Vidéo non disponible dans la démo » |
| Loom | reste blanc | encart « Vidéo non disponible dans la démo » |

**Quels cadres sont gardés** : une seule liste et une seule règle, `packages/core/src/embedFrame.ts`, pour l'extension, la
réception (copie comparée mot à mot par `check-parite-regles`) et le lecteur. `https` seulement, hôte exact, sans port ni
identifiants. L'adresse est réécrite sous sa forme canonique : l'identifiant pour une vidéo, `bbox`, `layer`, `marker` ou
`pb` pour une carte (`q`, `ll`, `z`, `t` pour l'ancienne forme de Google Maps). La balise ne garde que `src`, `id`, `title`, `class`, `style`, `width` et `height`.

**Couche de lecture** (spec `docs/ux/specs/vivant-video.md`, code `liveVideo.ts` et `VideoLayer.tsx`) :

- De la page au lecteur ne passe qu'un identifiant de 11 signes. Le lecteur écrit lui-même l'adresse, toujours
  `https://www.youtube-nocookie.com/embed/<identifiant>?autoplay=1`.
- Le message n'est accepté que de la fenêtre de la page vivante, et seulement pendant un geste du visiteur
  (`navigator.userActivation`). Un clic ailleurs dans la page compte aussi pour un geste : la page pourrait alors ouvrir
  la couche, mais jamais autre chose qu'une vidéo YouTube.
- Seul ce cadre a `allow-scripts allow-same-origin`, et `referrerpolicy="strict-origin"`. Rien d'autre n'a été nécessaire.
- Essai réel : deux vidéos lues plus de 10 s dans la couche. Depuis un serveur, YouTube répond parfois « Vidéo non
  disponible », avec ou sans isolation : refaire l'essai depuis un poste ordinaire.

**Limites connues :**

- L'extension retire encore les cadres écrits dans le HTML de la page : en attendant sa prochaine version, seuls les cadres
  créés par un script montrent la carte ou l'encart. Les captures déjà faites sont à refaire.
- Échap n'est pas reçu quand le clavier est dans le lecteur YouTube (autre site) : Tab ramène à « Fermer ».
- Un refus immédiat du réseau (service bloqué par une entreprise) affiche la page d'erreur du navigateur, pas notre
  message : le navigateur annonce ce cadre comme chargé. Notre message couvre l'absence de réponse en 10 s.
- La copie fixe d'une page n'affiche ni vidéo ni carte. Une vidéo y laisse l'encart « Vidéo non disponible dans la démo », pour les captures
  faites avec la prochaine extension.
