# Recette réelle : P0 micro et webcam dans la capture vidéo (9777c0e, extension 0.3.5)

**Banc** :
- `claude/dev-mvp` à 9777c0e ;
- extension construite comme en CI (`WXT_E2E=1`), faux Supabase local, site d'essai du banc ;
- Chromium en contexte persistant avec l'extension chargée ;
- faux micro et fausse caméra de Chromium, autorisations de l'origine de l'extension posées par CDP ;
- 1280 × 800 et 390 px, en clair et en sombre.

Aucun vrai micro, aucune vraie caméra, aucune donnée réelle.

**Tests** :
- e2e du dev `banc/micro-autorisation.cjs` : **15/15** ;
- mon scénario `_ux-p0.cjs`, en clair et en sombre. Il couvre :
  - micro seul, caméra seule, et les deux ;
  - demande fermée, refus, accordé, « Continuer sans » ;
  - clavier, 390 px.
- une sonde sur les réglages de Chrome.

## Verdict : ROUGE (textes et état « bloqué »). Le fonctionnement est VERT.

| Point | Verdict |
| --- | --- |
| Pas encore donnée : rien n'est enregistré, la page s'ouvre, seul ce qui manque est demandé | **VERT** |
| Accordée : la capture repart d'elle-même avec le micro (et la webcam), et la page se ferme | **VERT** |
| Déjà accordée : capture directe, sans page | **VERT** |
| « Continuer sans » : la capture démarre sans le périphérique | **VERT** |
| Refusée : jamais d'enregistrement muet en silence, message dans la popup | **VERT** |
| Intro de la page selon ce qui est demandé | **ROUGE** : « votre voix et votre caméra » partout |
| Bouton « Continuer sans micro ni caméra » quand un seul est demandé | **ROUGE** |
| État « bloqué » de la page | **ROUGE** : titre « Autoriser le micro » au-dessus d'un « Micro bloqué », bouton « Autoriser » sans effet, chemin à recopier |
| Erreurs autres qu'un refus (aucun micro, micro occupé) | **ROUGE léger**, à la lecture du code : toutes affichées comme « bloqué » |
| Vocabulaire commun à la popup, la page et la barre | **ROUGE léger** : « caméra » sur la page, « webcam » dans la popup |
| Clavier, focus, lecteur d'écran | **VERT**, avec 2 remarques |
| Clair et sombre | **VERT** |
| 390 px | **ROUGE léger** : boutons de 32 px de haut, en vrac sur 2 lignes |

### Ce qui marche (mesuré)

- **Pas encore donnée** : `accessAsked`, aucun enregistrement. La page `/permissions.html?mic=1&camera=0` s'ouvre dans un onglet.
- **Accordée** : la capture démarre avec `micOn: true` et la page se ferme. Avec micro et webcam, l'enregistrement a bien les deux (`camDenied: false`).
- **Seul ce qui manque est demandé** : micro déjà accordé et webcam à demander donnent `mic=0&camera=1`.
- **Refusée** : pas d'enregistrement. La popup reçoit « Micro bloqué : autorisez-le pour TutoClick dans Chrome. », avec l'espace insécable avant les deux-points.
- **Continuer sans** : la capture démarre, sans micro.
- **Clavier** : l'ordre est Autoriser, Continuer sans…, Fermer. Le focus est visible (contour de 2 px). Les zones `role="status"` et `role="alert"` sont bien en place.
- **Clair et sombre** : la page suit l'apparence, et le logo change de version. Pas de défilement horizontal à 390 px.

Captures :
- `9777c0e-micro-bloque-clair.png` ;
- `9777c0e-micro-et-camera-bloques-sombre.png` ;
- `9777c0e-camera-bloquee-clair.png` ;
- `9777c0e-390-clair.png` et `9777c0e-390-sombre.png`.

### Ce qui ne va pas, pour un utilisateur non technique

1. **La page dit deux choses opposées.** En refus, le titre reste « Autoriser le micro » et le bouton principal reste « Autoriser ». Or, une fois l'autorisation refusée, Chrome ne repose plus la question : un clic sur « Autoriser » ne fait rien de visible (mesuré : même message, rien d'autre). La personne clique, rien ne se passe, elle abandonne.
2. **Le chemin dans Chrome est à recopier** : 4 niveaux de menus, plus « (ou Caméra) » quand on n'a demandé que le micro. Chrome y affiche d'ailleurs l'extension sous le nom « TutoClick Capture », et non « TutoClick ». **Mieux : l'extension peut ouvrir directement sa propre page de réglages dans Chrome.** Vérifié sur le banc : `chrome.tabs.create({ url: 'chrome://settings/content/siteDetails?site=' + encodeURIComponent(origine) })` ouvre « TutoClick Capture », avec Micro et Caméra réglables en un clic (`chrome-reglages-de-l-extension.png`). C'est de la reconnaissance plutôt que du rappel : un bouton à la place d'un chemin.
3. **Une demande simplement fermée est traitée comme un refus.** Dans le vrai Chrome, si on ferme la demande sans répondre, l'état reste « à demander » : « Autoriser » la rouvrirait. La page affiche pourtant « bloqué » et envoie la personne dans les réglages. Sur le banc, je ne peux pas le montrer, car Chromium sans fenêtre refuse d'office. Mais le code ne distingue rien : tout échec de `getUserMedia` appelle `blocked()`. C'est le même problème pour « aucun micro » (`NotFoundError`) et « micro occupé » (`NotReadableError`).
4. **Les textes ne suivent pas ce qui est demandé** : l'intro et « Continuer sans micro ni caméra » sont les mêmes pour le micro seul, la caméra seule et les deux.
5. **Le vocabulaire change** : la popup dit « Webcam dans un coin » et « sans webcam », la page dit « caméra ». La personne a coché « webcam » : on garde « webcam ». « Caméra » ne sert que pour nommer le réglage de Chrome.
6. **« Autorisation accordée. La capture démarre dans l'onglet capturé. »** : « l'onglet capturé » est du jargon. Pendant ce temps, les boutons Autoriser et Continuer sans… restent affichés.
7. **390 px** : les 3 boutons font 32 px de haut et se répartissent sur 2 lignes sans ordre clair.
8. **Lecteur d'écran** : à l'ouverture, le focus va sur `<main>`, qui n'a pas de nom. Il vaut mieux le mettre sur le titre (`h1` avec `tabindex="-1"`).

## Corrections exactes

### Logique (3 changements)

- **A. Distinguer les échecs** dans `allow()`. Après l'échec de `getUserMedia`, relire `navigator.permissions.query` pour chaque périphérique :
  - `denied` : état « bloqué » (B) ;
  - toujours `prompt` (demande fermée) : rester sur l'état « à demander », avec en statut « La demande de Chrome a été fermée. Cliquez sur Autoriser pour la rouvrir. » ;
  - `NotFoundError` : « Aucun micro trouvé. Branchez-en un, ou continuez sans. » ;
  - `NotReadableError` : « Le micro est utilisé par une autre application. Fermez-la, puis réessayez. »
- **B. État « bloqué » propre** :
  - le titre devient « Le micro est bloqué » ;
  - boutons, dans cet ordre : **« Ouvrir les réglages de Chrome »** (principal, ouvre `chrome://settings/content/siteDetails?site=<origine>`), « Réessayer » (relance `allow()`), « Continuer sans le micro » ;
  - écouter `permissions.onchange` : dès que la personne autorise dans Chrome, la vidéo démarre seule, sans revenir cliquer.
- **C. Pendant « C'est autorisé »** : masquer les boutons. Au lieu de `<main>`, focus sur le `h1` à l'ouverture. **Sous 600 px** : boutons empilés, pleine largeur, 44 px de haut, le principal en premier.

### Textes FR (remplacent ceux de 9777c0e)

| Clé | Micro seul | Webcam seule | Les deux |
| --- | --- | --- | --- |
| `permTitle*` | Autoriser le micro | Autoriser la webcam | Autoriser le micro et la webcam |
| `permIntro*` (nouvelles clés par variante) | Chrome va vous demander si TutoClick peut utiliser votre micro. Il ne sert que pendant les vidéos que vous lancez. | Chrome va vous demander si TutoClick peut utiliser votre webcam. Elle ne sert que pendant les vidéos que vous lancez. | Chrome va vous demander si TutoClick peut utiliser votre micro et votre webcam. Ils ne servent que pendant les vidéos que vous lancez. |
| `permWithout*` | Continuer sans le micro | Continuer sans la webcam | Continuer sans micro ni webcam |
| Titre en refus (nouveau) | Le micro est bloqué | La webcam est bloquée | Le micro et la webcam sont bloqués |
| Intro en refus (nouveau) | Chrome empêche TutoClick d'utiliser votre micro. Sans lui, la vidéo sera muette. | Chrome empêche TutoClick d'utiliser votre webcam. La vidéo n'aura pas l'image de la webcam. | Chrome empêche TutoClick d'utiliser votre micro et votre webcam. La vidéo sera muette, sans l'image de la webcam. |
| `blockedHow` (par variante) | Pour le débloquer : ouvrez les réglages, mettez Micro sur « Autoriser », puis revenez ici. | … mettez Caméra sur « Autoriser »… | … mettez Micro et Caméra sur « Autoriser »… |
| Sous le comment faire (nouveau) | La vidéo démarre dès que le micro est autorisé. | … dès que la webcam est autorisée. | … dès que les deux sont autorisés. |

Textes communs :
- Bouton des réglages (nouveau) : « Ouvrir les réglages de Chrome ».
- `permAsking` : « Répondez à la demande de Chrome, en haut à gauche de la fenêtre. »
- Demande fermée (nouveau) : « La demande de Chrome a été fermée. Cliquez sur Autoriser pour la rouvrir. »
- `permStarting` : « C'est autorisé. La vidéo démarre dans votre onglet. »
- `permRelaunch` : « C'est autorisé. Rouvrez TutoClick et relancez la vidéo. »
- Popup, en refus :
  - `micBlocked` : « Micro bloqué par Chrome. » ;
  - `camBlocked` : « Webcam bloquée par Chrome. » ;
  - `bothBlocked` : « Micro et webcam bloqués par Chrome. » ;
  - chacun suivi d'un bouton « Débloquer », qui ouvre la page d'autorisation en état « bloqué ». Aujourd'hui, la popup ne propose aucune action : la personne doit retrouver seule le chemin.
- Barre :
  - `micDenied` : « Micro bloqué par Chrome : la vidéo continue sans son. » ;
  - `camDenied` : « Webcam bloquée par Chrome : la vidéo continue sans la webcam. »
- Toutes les espaces avant « : » restent insécables (` `).

### Textes EN

| Key | Microphone only | Webcam only | Both |
| --- | --- | --- | --- |
| `permTitle*` | Allow the microphone | Allow the webcam | Allow the microphone and webcam |
| `permIntro*` | Chrome will ask whether TutoClick can use your microphone. It is only used during the videos you start. | … your webcam. It is only used… | … your microphone and webcam. They are only used… |
| `permWithout*` | Continue without the microphone | Continue without the webcam | Continue without microphone or webcam |
| Blocked title | The microphone is blocked | The webcam is blocked | The microphone and webcam are blocked |
| Blocked intro | Chrome stops TutoClick from using your microphone. Without it, the video will be silent. | … your webcam. The video won't show the webcam image. | … your microphone and webcam. The video will be silent, without the webcam image. |
| `blockedHow` | To unblock it: open the settings, set Microphone to "Allow", then come back here. | … set Camera to "Allow"… | … set Microphone and Camera to "Allow"… |

Common texts:
- "Open Chrome settings"
- "Try again"
- "Answer Chrome's request at the top left of the window."
- "Chrome's request was closed. Click Allow to open it again."
- "Allowed. The video starts in your tab."
- "Microphone blocked by Chrome." + "Unblock"
- "Microphone blocked by Chrome: the video continues without sound."

Rendu proposé, sur la vraie page avec les textes injectés (aucun changement au code livré) :
- `propose-ask-1280-clair.png`, `propose-ask-1280-sombre.png` ;
- `propose-blocked-1280-clair.png`, `propose-blocked-1280-sombre.png` ;
- `propose-blocked-390-clair.png`, `propose-blocked-390-sombre.png` (boutons empilés, 44 px).

## À vérifier sur un vrai Chrome (liste du client)

- La demande fermée sans réponse : l'état reste « à demander », et « Autoriser » rouvre bien la demande.
- La position de la demande, « en haut à gauche ».
- Le bouton « Ouvrir les réglages de Chrome » sur la version stable : vérifié ici sur Chromium de test seulement.

Demandes concernées : P0 micro et webcam de la capture vidéo, 9777c0e (page d'autorisation, cas pas encore donnée, accordée, refusée et « Continuer sans », textes de la popup, de la page et de la barre, clair et sombre, 390 px, clavier et lecteur d'écran).

## Verdict selon les 14 points du plan de recette

| # | Point | Verdict | Mesure |
| --- | --- | --- | --- |
| 1 | Quand la page s'ouvre | **VERT** | Elle s'ouvre seulement s'il manque une autorisation : jamais si tout est accordé, et seul ce qui manque est demandé. Le cas d'un 2e Démarrer avec la page déjà ouverte n'a pas été mesuré. |
| 2 | Page d'autorisation | **ROUGE léger** | Identité et carte correctes. Il n'y a pas d'icône par périphérique. À l'ouverture, le focus est sur `<main>` et non sur le titre. |
| 3 | Accordé | **VERT** | La capture repart sans 2e clic, et la page se ferme. Les pistes de la page sont arrêtées tout de suite (`getTracks().forEach(stop)`). |
| 4 | Vrai son et vraie webcam | **VERT** (état de l'enregistrement) | `micOn: true` et `camDenied: false`. La piste audio n'a pas été mesurée sur le fichier : à faire à la contre-recette. |
| 5 | Refusé | **ROUGE** | Titre et bouton « Autoriser » contradictoires ; chemin à recopier (voir plus haut). |
| 6 | Refus partiel | **VERT** | Micro accordé et caméra à demander : seule la caméra est demandée. |
| 7 | Aucun périphérique, périphérique occupé | **ROUGE léger** | À la lecture du code : tout échec est affiché « bloqué ». |
| 8 | Accès perdu pendant l'enregistrement | **Non mesuré** | Le texte de la barre existe (`micDenied`, `camDenied`) ; il n'y a pas de lien « Autoriser ». |
| 9 | Pas de nouvelle demande à chaque fois | **VERT** | Déjà accordé : capture directe, sans page. |
| 10 | 390 px | **ROUGE léger** | Pas de défilement horizontal, mais les boutons font 32 px et se répartissent sur 2 lignes sans ordre. |
| 11 | Clair et sombre | **VERT** | Le logo et les couleurs suivent le thème ; l'alerte est lisible. |
| 12 | Clavier et lecteur d'écran | **VERT** | Ordre logique, focus de 2 px, zones status et alert. Une remarque : le focus initial (point 2). |
| 13 | Textes | **ROUGE** | Corrections exactes en FR et EN ci-dessus. |
| 14 | Sécurité | **VERT** | La page n'appelle que l'extension (`runtime.sendMessage`). Le manifeste et les permissions sont inchangés. Données fictives. |

## Contre-recette sur cbb1ab7 → 466ad97 (29/11) : ROUGE, à cause de la webcam (la vidéo est vide)

**Banc** :
- `claude/dev-mvp` à 466ad97 (extension 0.3.5), construite comme en CI (`WXT_E2E=1`) ;
- faux Supabase local, site d'essai du banc, faux micro et fausse caméra de Chromium ;
- autorisations posées par CDP ;
- 1280 × 800 et 390 px, en clair et en sombre.

**Tests** :
- e2e du dev `banc/micro-autorisation.cjs` : **29/29** ;
- mon scénario `_ux-p0e.cjs` (tous les états, clavier, 390 px, barre), en clair et en sombre ;
- `_ux-p0f.cjs` : la page avec micro et webcam bloqués ; puis **4 enregistrements réels lus dans le fichier** : micro seul, webcam seule, micro + webcam, et un témoin sans les deux. Pour chacun, la vidéo est lue dans IndexedDB, la piste audio est décodée (`decodeAudioData`), et une image est lue à 2 s.

### Le défaut bloquant : avec la webcam, le fichier est vide

| Enregistrement | Fichier | Son (RMS, crête) | Image à 2 s |
| --- | --- | --- | --- |
| Témoin, sans micro ni webcam | 15 066 octets | aucune piste (normal) | onglet visible |
| Micro seul | 20 235 octets | **0,096, 1,04** : la tonalité du faux micro | onglet visible |
| Webcam seule | **0 octet** | — | noire |
| Micro + webcam | **0 octet** | — | noire |

- **Le micro est réparé.** La piste audio est bien dans le fichier et elle n'est pas muette.
- **La webcam ne l'est pas : toute vidéo avec la webcam est vide.** L'enregistrement semble avoir lieu (la barre tourne, `camDenied: false`), mais le fichier remis à la revue fait 0 octet.
- **Cause, dans le code** (`offscreen/main.ts`, l. 158-173) : avec la webcam, l'image de l'onglet et le rond de la webcam sont composés dans un canvas, redessiné par `requestAnimationFrame`. Or un document hors écran n'est jamais affiché, et `requestAnimationFrame` n'y tourne pas. Le canvas ne reçoit donc aucune image, `captureStream(15)` ne produit rien, et `MediaRecorder` n'écrit rien. Le faux flux d'onglet du banc, lui, est redessiné par `setInterval` et s'enregistre bien (témoin à 15 Ko). Ce n'est donc pas un effet du banc.
- **Correction attendue** :
  - redessiner avec un minuteur (`setInterval(draw, 1000 / 15)`) au lieu de `requestAnimationFrame`, et dessiner une première image avant `recorder.start()` ;
  - arrêter le minuteur à la fin de l'enregistrement ;
  - ajouter à l'e2e un enregistrement avec la webcam, dont le fichier fait plus de 5 000 octets et dont le rond en bas à droite n'est pas noir.
- Le défaut existait avant le P0. Mais le P0 du client dit justement « ni son **ni caméra** » : il n'est réglé qu'à moitié.

Captures : `466ad97-video-micro-seul-image-a-2s.png` (image lue dans le fichier) et `466ad97-video-micro-et-webcam-vide.png` (noire).

### Verdict selon les 14 points

| # | Point | Verdict | Mesure |
| --- | --- | --- | --- |
| 1 | Quand la page s'ouvre | **VERT** | Seulement s'il manque une autorisation, et une seule page : un 2e Démarrer ne rouvre rien (e2e). |
| 2 | Page d'autorisation | **VERT** | Une ligne par périphérique, avec icônes Lucide `mic` et `video`, et un état coché ou en alerte. Focus sur le titre à chaque état. |
| 3 | Accordé | **VERT** | Plus de boutons ; la capture repart sans 2e clic et la page se ferme. Les pistes de la page sont arrêtées aussitôt. |
| 4 | Vrai son et vraie webcam dans le fichier | **ROUGE** | Son : VERT (mesuré dans le fichier). Webcam : fichier de 0 octet (voir plus haut). |
| 5 | Refusé | **VERT** | Titre « Le micro est bloqué » (variantes webcam, et les deux), comment faire. Boutons : Ouvrir les réglages de Chrome, Réessayer, Continuer sans… Débloqué dans Chrome : la vidéo démarre seule et la page se ferme (mesuré). Le bouton des réglages ouvre bien la page de TutoClick (e2e). |
| 6 | Refus partiel | **VERT** | Seule la webcam est signalée ; « Continuer sans la webcam » garde le micro. |
| 7 | Aucun périphérique, périphérique occupé | **VERT** | Leurs propres messages, avec Réessayer et Continuer sans le micro ; plus jamais « bloqué » à tort. Demande fermée : « La demande de Chrome a été fermée. Cliquez sur Autoriser pour la rouvrir. », simulée comme dans l'e2e du dev. |
| 8 | Accès perdu pendant l'enregistrement | **VERT** | La barre dit « Micro bloqué par Chrome : la vidéo continue sans son. » avec « Débloquer ». L'enregistrement continue ; « Débloquer » ouvre la page (`later=1`). |
| 9 | Pas de nouvelle demande | **VERT** | Déjà accordé : capture directe, sans page. |
| 10 | 390 px | **VERT** | Pas de défilement ; boutons empilés en pleine largeur, 44 px, le principal en premier. Pareil à 600 px. |
| 11 | Clair et sombre | **VERT** | Page, alerte et barre lisibles dans les deux thèmes. |
| 12 | Clavier et lecteur d'écran | **VERT** | Ordre : Autoriser puis Continuer sans… Focus de 2 px. Le titre reçoit le focus à chaque changement d'état ; zones status et alert. |
| 13 | Textes | **VERT**, 2 remarques | FR et EN conformes au rapport. Remarques plus bas. |
| 14 | Sécurité | **VERT** | La page ne parle qu'à l'extension. Manifeste inchangé. Données fictives. |

Popup : je ne peux pas l'afficher sur mon banc (ouverte dans un onglet, elle se prend pour la page à capturer). L'e2e du dev vérifie « Micro bloqué par Chrome. » avec « Débloquer », qui ouvre la page en état bloqué.

### Remarques non bloquantes (textes)

1. `permGrantedLater` : « C'est autorisé. Il servira à votre prochaine vidéo. » « Il » ne va ni pour la webcam ni pour les deux. → « C'est autorisé. Ce sera pris en compte à votre prochaine vidéo. » (EN : « Allowed. It will apply to your next video. »)
2. **Aucun micro** ou **micro occupé** : le titre reste « Autoriser le micro », avec l'intro « Chrome va vous demander… », alors qu'aucune demande n'aura lieu. Proposition :
   - titres « Aucun micro trouvé » et « Le micro est déjà utilisé » (variantes webcam) ;
   - intro « Sans micro, la vidéo sera muette. » ;
   - les messages de l'alerte restent tels quels.

Captures :
- `466ad97-light-1-demande-fermee(-390).png`, `466ad97-dark-1-demande-fermee.png` ;
- `466ad97-light-2-aucun-micro.png`, `466ad97-dark-3-micro-occupe.png` ;
- `466ad97-light-4-micro-bloque(-390).png`, `466ad97-dark-4-micro-bloque-390.png` ;
- `466ad97-light-6-deux-bloques.png` ;
- `466ad97-light-7-barre-acces-perdu.png`, `466ad97-dark-7-barre-acces-perdu.png`.

Demandes concernées : P0 micro et webcam, contre-recette sur cbb1ab7 → 466ad97 (14 points, accès perdu, piste audio et webcam mesurées dans le fichier, textes FR et EN, clair, sombre et 390 px).

## Contre-recette du point 4 sur 99bc53c → 8752880 (29/11) : VERT

**Banc** : `claude/dev-mvp` à 8752880 (extension 0.3.5), construite comme en CI, faux micro et fausse caméra de Chromium, autorisations posées par CDP.

### Les 4 enregistrements, mesurés dans le fichier

| Enregistrement | Fichier | Son (RMS, crête) | Rond de la webcam à 2 s (RVB moyen) |
| --- | --- | --- | --- |
| Témoin, sans micro ni webcam | 15 065 octets | aucune piste (normal) | onglet (245, 243, 237) |
| Micro seul | 20 272 octets | **0,081, 1,03** | onglet (245, 243, 237) |
| Webcam seule | **25 094 octets** | aucune piste (normal) | **mire de la caméra (33, 188, 10)** |
| Micro + webcam | **26 387 octets** | **0,095, 1,04** | **mire de la caméra (34, 189, 11)** |

- **Son** : la piste audio est présente et non muette dès que le micro est coché.
- **Webcam** : la vidéo n'est plus vide. Le rond en bas à droite montre l'image de la caméra : vert, c'est la mire de la fausse caméra de Chromium. Le reste de l'image est l'onglet, identique au témoin.
- **Contrôle** : le témoin et le micro seul ont le même pixel que l'onglet à l'endroit du rond. La couleur verte vient donc bien de la webcam.

Images lues dans les fichiers : `8752880-video-micro-et-webcam-image-a-2s.png` et `8752880-video-webcam-seule-image-a-2s.png`.

### Pas de régression sur les autres points

- e2e du dev `banc/micro-autorisation.cjs` : tout vert (30 contrôles « ok », aucun « NOT OK »), avec désormais l'enregistrement webcam lu dans le fichier.
- Mon scénario `_ux-p0e.cjs`, rejoué en clair et en sombre, donne les mêmes résultats qu'avant :
  - demande fermée ;
  - bloqué, à 1280 et à 390 px (boutons de 44 px empilés) ;
  - déblocage dans Chrome : la vidéo démarre seule et la page se ferme ;
  - accès perdu en cours d'enregistrement : la barre affiche « Débloquer » ;
  - focus sur le titre.
- La page « micro et webcam bloqués » ne change pas.
- **Les 2 remarques de textes sont faites** :
  - « Aucun micro trouvé » et « Le micro est déjà utilisé » en titres, avec l'intro « Sans micro, la vidéo sera muette. » ;
  - « C'est autorisé. Ce sera pris en compte à votre prochaine vidéo. » (EN « Allowed. It will apply to your next video. »).

Captures : `8752880-light-aucun-micro.png`, `8752880-dark-micro-occupe.png`.

**Bilan du P0 : les 14 points sont VERT.**

Restent pour la liste de contrôle du client, sur un vrai Chrome avec du vrai matériel :
- la demande fermée sans réponse ;
- la position de la demande « en haut à gauche » ;
- le bouton « Ouvrir les réglages de Chrome » sur Chrome stable ;
- une vraie webcam et un vrai micro.

Demandes concernées : P0 micro et webcam, contre-recette du point 4 sur 99bc53c → 8752880 (4 enregistrements mesurés dans le fichier, non-régression des 13 autres points, 2 textes).
