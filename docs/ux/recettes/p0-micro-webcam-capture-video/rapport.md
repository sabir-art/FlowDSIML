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
