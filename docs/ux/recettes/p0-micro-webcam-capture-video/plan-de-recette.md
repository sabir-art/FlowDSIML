# Plan de recette réelle : P0 micro et webcam dans la capture vidéo (page d'autorisation, refus)

Préparé le 29/11, avant la livraison, pour que la recette puisse se faire dès que le dev pousse.

## Le défaut

Aujourd'hui, `entrypoints/offscreen/main.ts` demande le micro et la webcam (`getUserMedia`) depuis le document offscreen, et Chrome ne peut pas y afficher sa demande d'autorisation. Le résultat :
- pour le micro, la vidéo part sans son, avec seulement « Le micro n'est pas autorisé : l'enregistrement continue sans son. » dans la barre ;
- pour la webcam, l'erreur n'est pas rattrapée.

Le correctif du dev ajoute une page d'autorisation, propre à l'extension, et un message clair en cas de refus.

## Banc

- `claude/dev-mvp` à la pointe livrée, avec la même extension construite qu'en CI (`WXT_E2E=1`), le faux Supabase local (`e2e/mock-supabase.cjs`) et le site d'essai du banc.
- Chromium en contexte persistant, avec l'extension chargée, comme `video.e2e.cjs`.
- Faux périphériques de Chromium (`--use-fake-device-for-media-stream`) : un faux micro (tonalité) et une fausse caméra (mire). **Aucun vrai micro, aucune vraie caméra, aucune donnée réelle.**
- L'autorisation de l'origine de l'extension (`chrome-extension://{id}`) est réglée par CDP (`Browser.setPermission`, `audioCapture` et `videoCapture`) : accordée, refusée ou à demander. Pour accepter la demande de Chrome : `--use-fake-ui-for-media-stream`.
- Fenêtre à 1440 × 900, puis à 390 px de large pour la page d'autorisation. En clair et en sombre (`colorScheme` et réglage d'apparence de l'extension).
- Preuve que la vidéo est bonne, sur le fichier enregistré :
  - le WebM a une piste audio, et elle n'est pas muette (RMS > 0 avec la tonalité du faux micro) ;
  - la mire de la webcam est dans le cercle en bas à droite (pixels mesurés).

## Textes de référence (proposés par l'UX, à comparer avec ce qui sera livré)

Ils suivent nos règles : phrases courtes, aucun nom de fournisseur, insécable avant « : » et entre un nombre et son unité, icônes Lucide.

| Où | FR | EN |
| --- | --- | --- |
| Titre de la page (micro et webcam) | Autoriser le micro et la webcam | Allow the microphone and webcam |
| Variantes du titre | Autoriser le micro · Autoriser la webcam | Allow the microphone · Allow the webcam |
| Texte | Chrome va vous demander l'accès. Il ne sert que pendant vos enregistrements vidéo : votre voix, et l'image de la webcam dans un coin. | Chrome will ask for access. It is only used while you record a video: your voice, and the webcam image in a corner. |
| Bouton principal | Autoriser | Allow |
| Bouton secondaire | Continuer sans le micro · sans la webcam · sans les deux | Continue without the microphone · webcam · both |
| Pendant la demande | Répondez à la fenêtre de Chrome, en haut à gauche. | Answer the Chrome prompt at the top left. |
| Accordé | C'est autorisé. Retour à votre onglet… | Allowed. Back to your tab… |
| Refusé, titre | Le micro est bloqué · La webcam est bloquée · Le micro et la webcam sont bloqués | The microphone is blocked · The webcam is blocked · The microphone and webcam are blocked |
| Refusé, comment faire | Cliquez sur l'icône à gauche de l'adresse de cette page, mettez Micro sur « Autoriser », puis revenez ici. | Click the icon left of this page's address, set Microphone to "Allow", then come back here. |
| Refusé, boutons | Réessayer · Continuer sans le micro | Try again · Continue without the microphone |
| Aucun périphérique | Aucun micro trouvé. Branchez-en un, ou continuez sans. | No microphone found. Plug one in, or continue without it. |
| Périphérique occupé | Le micro est utilisé par une autre application. Fermez-la, puis réessayez. | The microphone is used by another app. Close it, then try again. |
| Barre, si l'accès est perdu en cours de route | Le micro n'est pas autorisé : l'enregistrement continue sans son. + lien « Autoriser » | (existant) + "Allow" link |

## Points à vérifier (un VERT ou un ROUGE chacun)

| # | Point | Comment je mesure | VERT si |
| --- | --- | --- | --- |
| 1 | **Quand la page s'ouvre** | Démarrer avec Micro ou Webcam cochés, autorisation « à demander », puis « accordée », puis les deux cases décochées | La page s'ouvre seulement s'il manque une autorisation. Jamais quand tout est déjà accordé, ni sans micro ni webcam. Une seule page à la fois : un 2e Démarrer la ramène au premier plan. |
| 2 | **Page d'autorisation** | Capture à 1440, en clair et en sombre | Même identité que les autres pages de l'extension (logo, `--fdb-*`, carte centrée de 480 px au plus). Titre selon ce qui est demandé (micro, webcam ou les deux). Une icône Lucide par périphérique (`mic`, `video`). Un seul bouton principal. Le focus est sur « Autoriser » à l'ouverture. |
| 3 | **Accordé** | Faux périphériques acceptés | « C'est autorisé » s'affiche, puis la page se ferme seule (1 s au plus) et le focus revient sur l'onglet à capturer. L'enregistrement démarre sans un 2e clic, avec le compte à rebours habituel. Les pistes ouvertes par la page sont arrêtées tout de suite : aucun flux ne reste actif sur la page. |
| 4 | **La vidéo a vraiment le son et la webcam** | Enregistrement de 5 s, puis lecture du fichier | Piste audio présente et non muette. Mire de la webcam dans le cercle en bas à droite. Plus aucun message « Le micro n'est pas autorisé » dans la barre. |
| 5 | **Refusé** | Autorisation refusée par CDP, ou demande refusée | Le titre dit ce qui est bloqué. Le texte « comment faire » est exact pour Chrome, sans jargon. « Réessayer » relit l'état ; si l'autorisation est revenue, la page passe en « Accordé » sans recharger (`permissions.onchange`, ou relecture au retour sur la page). « Continuer sans… » lance l'enregistrement sans ce périphérique, et le résumé du popup le dit (« sans voix », « sans webcam »). |
| 6 | **Refus partiel** | Micro accordé, webcam refusée (et l'inverse) | Seul le périphérique refusé est signalé. L'autre fonctionne dans la vidéo. |
| 7 | **Aucun périphérique, périphérique occupé** | Pas de faux micro (`NotFoundError`), ou occupation simulée (`NotReadableError`) | Le message qui correspond, avec « Réessayer » et « Continuer sans… ». Jamais de message de refus à tort. |
| 8 | **Accès perdu pendant l'enregistrement** | Autorisation retirée par CDP en cours de route | La barre garde son message (« Le micro n'est pas autorisé : l'enregistrement continue sans son. ») avec un lien « Autoriser » qui ouvre la page. L'enregistrement ne s'arrête pas. |
| 9 | **Pas de nouvelle demande à chaque fois** | 3 enregistrements de suite, autorisation accordée | La page ne se rouvre pas, et aucune demande de Chrome ne revient. |
| 10 | **390 px** | Page d'autorisation dans une fenêtre de 390 px | Pas de défilement horizontal. Les boutons passent l'un sous l'autre, en pleine largeur, le principal en premier. Les textes ne sont pas coupés. Cibles de 44 px au moins. |
| 11 | **Clair et sombre** | Toutes les captures en double | Contrastes ≥ 4,5:1 pour le texte et ≥ 3:1 pour les contours et les icônes. Le message de refus est lisible sans compter sur la couleur (icône et titre). |
| 12 | **Clavier et lecteur d'écran** | Tab, Entrée, Échap | Ordre : Autoriser, puis Continuer sans…, puis Réessayer (en refus). Focus visible (FIELD-01). Les changements d'état (en attente, accordé, refusé) sont annoncés dans une région `role="status"`, et le refus en `role="alert"`, une seule fois. |
| 13 | **Textes** | Lecture caractère par caractère, en FR et en EN | Conformes au tableau ci-dessus, ou à une meilleure version validée par le chef. Insécable avant « : », NUM-01 respecté, aucun nom de fournisseur, pas de « Erreur » sec ni de code technique affiché. |
| 14 | **Sécurité et vie privée** | DOM, réseau et stockage | La page ne fait aucune requête réseau. Rien n'est enregistré ni envoyé avant Démarrer. L'autorisation ne vaut que pour l'origine de l'extension, et le manifeste ne gagne aucune permission inutile. Aucune donnée réelle dans les captures. |

## Captures prévues

- Page d'autorisation, micro et webcam : en clair, en sombre, à 1440 et à 390 px.
- Variantes « micro seul » et « webcam seule ».
- « Pendant la demande » et « Accordé ».
- « Refusé » (les deux, puis partiel), « Aucun micro », « Micro occupé », en clair et en sombre, avec le 390 px pour « Refusé ».
- Barre de capture avec l'accès perdu et le lien « Autoriser ».
- Une image de la vidéo enregistrée, avec la mire de la webcam dans le coin et l'onde de la piste audio.

## Ce que je ne pourrai pas juger sur le banc

- **La vraie fenêtre de Chrome** : en mode sans tête, elle ne s'affiche pas. Je règle l'autorisation par CDP ou je l'accepte d'office, donc la position de la flèche « en haut à gauche » se vérifie sur un vrai Chrome, sur la liste de contrôle du client.
- **« Fermé sans répondre »** : quand on ignore 3 fois la demande, Chrome finit par bloquer. Ce cas n'est pas simulable de façon fiable : il passe sur la liste du client.
- **Les vrais périphériques** (casque Bluetooth, webcam USB débranchée en cours de route) : liste du client.
