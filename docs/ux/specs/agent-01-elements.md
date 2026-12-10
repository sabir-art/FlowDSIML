# AGENT-01 : poser une bulle sur n'importe quel élément visible d'une capture image (option b)

Complète `agent-01-outils-reportes.md` §1 (`add_hotspot`). Relevé technique validé : `docs/tech/agent-01-elements-capture.md` (44377a76). Données fictives uniquement (Acme, example.com).

**Ce qui change** :
- Sur une capture image, l'agent pouvait seulement viser l'élément cliqué. Il peut maintenant viser **tout élément interactif visible et nommé** relevé à la capture (`element_meta.targets` : jusqu'à 60 par étape, avec une boîte, un libellé d'au plus 80 caractères et un rôle).
- La carte d'action, les états, l'annulation et la règle « aucun surlignage sur le canevas » ne changent pas.

## 1. Présenter l'élément choisi, avant d'ajouter la bulle

Pas de confirmation en plus : `add_hotspot` reste une action de niveau M, appliquée depuis la carte comme aujourd'hui. **La carte est l'aperçu.**

- **Cible**, dans les détails : « Sur : {{rôle}} « {{libellé}} » », par exemple « Sur : bouton « Exporter » », « Sur : lien « Factures » », « Sur : onglet « Paramètres » ».
  - Le rôle est traduit, et il est omis pour `other` : « Sur : « Tableau de bord » ».
  - Pour l'élément cliqué, le libellé actuel est gardé : « Sur : l’élément cliqué à la capture ».
- **Vignette de l'étape** (240 px, rayon md), inchangée :
  - la bulle dessinée à sa place ;
  - l'élément entouré d'un trait de 2 px en couleur primaire, qui recouvre exactement sa boîte (±2 px) ;
  - le recadrage de l'étape appliqué.
  C'est ce que l'auteur regarde avant « Appliquer ».
- **Position en mots**, ajoutée sous la cible, en texte secondaire, pour qui ne voit pas la vignette : « En haut à droite de l'écran ». Elle est calculée depuis la boîte : haut, milieu ou bas, puis gauche, centre ou droite, en tiers de l'image. La vignette garde un `alt` : « Étape 3, bulle posée sur le bouton « Exporter », en haut à droite ».
- Après « Appliquer » : « Bulle ajoutée », comme aujourd'hui. La bulle est une bulle ordinaire, modifiable et déplaçable. Ctrl+Z et « Annuler » la retirent.

## 2. Plusieurs éléments possibles : l'agent demande, il ne devine pas

Si la demande correspond à **plusieurs** cibles (deux boutons « Modifier », par exemple), l'agent ne choisit pas.
- Il répond par une question, sans carte d'action : « Il y a 2 boutons « Modifier » sur cette capture. Lequel ? »
- Il propose ensuite **jusqu'à 3 choix rapides**, des boutons sous la réponse, avec la position en mots : « Modifier · en haut à droite », « Modifier · au milieu à gauche » (sans virgule, comme « en haut à droite »).
- Au-delà de 3 : « Précisez où il se trouve sur l'écran. »
- Le choix lance la carte habituelle, avec sa vignette.
- Au clavier, les choix rapides sont des boutons dans l'ordre de lecture, avec le focus sur le premier.

## 3. Aucun élément ne correspond

- **L'étape a des cibles, mais aucune ne correspond** : « Je ne trouve pas « {{demande}} » sur cette capture. Les éléments que je vois : {{liste}}. »
  - La liste reprend au plus 8 libellés, les plus proches de la demande, séparés par des virgules.
  - Pas de carte. L'auteur reformule, ou pose la bulle lui-même (les étapes en texte suivent, comme aujourd'hui).
- **L'élément est hors du cadrage** de l'étape : « Cet élément est en dehors du cadrage de l'étape 3. Modifiez le cadrage, ou choisissez un autre élément. »
- **L'élément est sous une zone floutée**, ou il a été retiré pour donnée personnelle :
  - il n'est **jamais nommé** ;
  - il n'est jamais proposé comme choix ;
  - il n'apparaît pas dans la liste des éléments vus.
  Si la demande le vise quand même, l'agent répond comme pour un élément introuvable. Ainsi, aucun texte ne révèle ce qui est flouté sur l'image.

## 4. Anciennes captures et étapes sans liste d'éléments

Ce sont les étapes sans `targets` : captures faites avant la nouvelle extension, images importées, vidéos, étapes vides.
- L'élément cliqué reste proposé comme aujourd'hui.
- Si la demande vise **un autre** élément, l'agent refuse avec `decline` :
  « Cette capture a été faite avant que TutoClick relève les éléments de la page : je ne peux viser que l'élément cliqué. Recapturez l'étape pour viser un autre élément, ou placez la bulle vous-même : **Bulle** › **Ajouter une bulle**, puis glissez-la sur l'élément. »
- Pour une **image importée** ou une **vidéo**, sans élément cliqué : « Cette étape n'a pas d'éléments relevés (image importée). Placez la bulle vous-même : **Bulle** › **Ajouter une bulle**. »
- Aucun lien de recapture n'est ajouté dans la réponse : l'auteur garde la main, et la recapture passe par l'extension (« Capturer de nouvelles étapes »).
- Pages HTML : rien ne change (`html_meta.links`).

## 5. Textes

| Clé (proposée) | FR | EN |
|---|---|---|
| `agent.target.on` | Sur : {{role}} « {{label}} » | On: {{role}} “{{label}}” |
| `agent.target.onBare` | Sur : « {{label}} » | On: “{{label}}” |
| `agent.target.where` | {{v}} {{h}} de l’écran | {{v}} {{h}} of the screen |
| `agent.target.v.top` / `.middle` / `.bottom` | En haut / Au milieu / En bas | At the top / In the middle / At the bottom |
| `agent.target.h.left` / `.center` / `.right` | à gauche / au centre / à droite | left / centre / right |
| `agent.target.role.button` | bouton | button |
| `agent.target.role.link` | lien | link |
| `agent.target.role.textbox` | champ | field |
| `agent.target.role.checkbox` | case | checkbox |
| `agent.target.role.combobox` | liste | drop-down |
| `agent.target.role.tab` | onglet | tab |
| `agent.target.role.menuitem` | élément de menu | menu item |
| `agent.target.ambiguous.<rôle>_one/_other` | Il y a {{count}} boutons « {{label}} » sur cette capture. Lequel ? (une clé par rôle pour l’accord : cases… Laquelle ?, rôles mêlés : éléments… Lequel ?) | There are {{count}} “{{label}}” buttons on this capture. Which one? (label before the noun, as in `the.*`) |
| `agent.target.tooMany` | Précisez où il se trouve sur l’écran. | Say where it is on the screen. |
| `agent.target.notFound` | Je ne trouve pas « {{query}} » sur cette capture. Les éléments que je vois : {{list}}. | I can’t find “{{query}}” on this capture. The elements I can see: {{list}}. |
| `agent.target.outOfCrop` | Cet élément est en dehors du cadrage de l’étape {{n}}. Modifiez le cadrage, ou choisissez un autre élément. | This element is outside step {{n}}’s crop. Change the crop, or choose another element. |
| `agent.target.oldCapture` | Cette capture a été faite avant que TutoClick relève les éléments de la page : je ne peux viser que l’élément cliqué. Recapturez l’étape pour viser un autre élément, ou placez la bulle vous-même. | This capture was taken before TutoClick recorded page elements, so I can only target the clicked element. Recapture the step to target another element, or place the bubble yourself. |
| `agent.target.noElements` | Cette étape n’a pas d’éléments relevés. Placez la bulle vous-même. | This step has no recorded elements. Place the bubble yourself. |

Cas particulier : milieu + centre donne « Au centre de l’écran » / “In the centre of the screen” (clé `agent.target.whereCenter`).

**Alt de la vignette** (ajout du 10/12, à la demande du dev) : la cible entière est une seule clé par rôle, pour ne jamais coller un article et un libellé à la main.

| Clé | FR | EN |
|---|---|---|
| `agent.spot.altOn` | Étape {{n}}, bulle posée sur {{target}}, {{where}} | Step {{n}}, bubble placed on {{target}}, {{where}} |
| `agent.target.the.button` | le bouton « {{label}} » | the “{{label}}” button |
| `agent.target.the.link` | le lien « {{label}} » | the “{{label}}” link |
| `agent.target.the.textbox` | le champ « {{label}} » | the “{{label}}” field |
| `agent.target.the.checkbox` | la case « {{label}} » | the “{{label}}” checkbox |
| `agent.target.the.combobox` | la liste « {{label}} » | the “{{label}}” drop-down |
| `agent.target.the.tab` | l’onglet « {{label}} » | the “{{label}}” tab |
| `agent.target.the.menuitem` | l’élément de menu « {{label}} » | the “{{label}}” menu item |
| `agent.target.the.other` | « {{label}} » | “{{label}}” |

`{{where}}` reprend `agent.target.where` (ou `whereCenter`), première lettre en minuscule : « en haut à droite de l’écran », “at the top right of the screen”.

Les pluriels passent par `_one` et `_other` (i18next). « {{role}}s » ci-dessus n'est qu'une notation : la clé réelle porte la forme plurielle complète (« 2 boutons », « 2 links »).

## 6. Check-list de recette

Faux Supabase, page de test fictive (Acme CRM). L'étape est capturée avec la nouvelle extension, sauf mention contraire. Vérifier à 1 440 px, en clair et en sombre, en français et en anglais.

- [ ] « Ajoute une bulle sur Exporter », alors que l'élément cliqué est un autre bouton : la carte indique « Sur : bouton « Exporter » » et « En haut à droite de l'écran ». La vignette entoure le bon bouton (±2 px) et la bulle est dessinée.
- [ ] « Appliquer » : la bulle est posée sur l'élément, au même endroit que dans la vignette. Ctrl+Z la retire.
- [ ] Rien n'est surligné sur le canevas, avant comme après l'application.
- [ ] Deux boutons « Modifier » : question « Il y a 2 boutons « Modifier »… Lequel ? », avec 2 choix rapides et leur position. Le choix ouvre la bonne carte. Les choix sont accessibles au clavier, avec le focus sur le premier.
- [ ] 4 éléments homonymes : « Précisez où il se trouve sur l'écran. », sans choix rapides.
- [ ] Élément introuvable : la réponse liste au plus 8 éléments vus, sans carte.
- [ ] Élément hors du cadrage : le message du cadrage s'affiche, sans carte.
- [ ] Élément sous une zone floutée, ou avec un e-mail dans son libellé : jamais nommé, jamais proposé, absent de la liste des éléments vus. La réponse est celle d'un élément introuvable.
- [ ] Flou ajouté ensuite dans l'éditeur sur un élément : il n'est plus proposé.
- [ ] Ancienne capture (étape sans `targets`) : l'élément cliqué fonctionne comme avant. Tout autre élément reçoit la réponse `oldCapture`, sans erreur.
- [ ] Image importée et vidéo : réponse `noElements`.
- [ ] Après « Remplacer la capture » : les cibles proposées sont celles de la nouvelle image.
- [ ] Lecteur d'écran : la vignette a un `alt` qui nomme l'étape, l'élément et sa position. La position en mots est lue avec la cible.
- [ ] Anglais : « On: button “Export” », « At the top right of the screen ».
- [ ] Rien ne change dans le lecteur publié (la bulle est ordinaire) ni dans le manifeste.

## 7. Décisions de recette (10/12, cc2b9347..da517615)

- Une clé par rôle pour l’accord de la question (« Laquelle ? » pour case et liste). Si les rôles sont mêlés : « éléments ».
- Choix rapide : « {{label}} · {{place}} », sans virgule.
- Pas de choix « Autre… » sous les choix rapides : la personne écrit dans le champ.
- EN : le libellé se place avant le nom, comme dans `the.*` (“There are 2 “Edit” buttons…”).
- EN : `agent.spot.alt` dit « bubble », pas « hotspot ».
