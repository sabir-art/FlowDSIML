# Recette extension, lot 7 : repli des barres à la mesure (claude/dev-extension f4981e3b) · 19/12

Banc : build `WXT_E2E=1 WXT_DEBUGGER=1` et faux Supabase. J'ai lancé moi-même :
- `barre-etroite` : **278 ok**, avec chaque largeur en police normale puis en police 20 % plus large ;
- `a11y` : **56 ok**.

Aucun échec.

**Verdict : OK.**

1. **Nom accessible de la barre** (mon P3) : fait. Les noms sont « Capture d’écrans en cours », « Capture HTML en cours », « Sandbox en cours » et « Vidéo en cours ». Le nom du mode, quand il ne s'affiche plus, est masqué à l'œil seulement.
2. **Repli à la mesure plutôt qu'à des largeurs fixes : validé.** C'est mieux que les seuils validés plus tôt (ils n'existent plus). La barre reste complète tant qu'elle tient : par exemple, la Sandbox complète à 720 px et la phrase de pause entière à 640 px. Elle se replie dans l'ordre convenu : jamais de phrase coupée, d'abord une version courte, puis le texte masqué. « En pause » et le point restent toujours (`lot7-barres-repli-mesure.png`).

## Réponses aux 3 questions du dev (décisions UX, D24)

- **A. Vidéo en pause.** « L’enregistrement est en pause » répéterait « En pause », qui est déjà dans la barre. La phrase doit dire ce que la pause change, comme « Vos clics ne sont pas capturés » dans les autres modes :
  - version entière : « **L’écran et le son ne sont pas enregistrés** » ;
  - version courte : « **Rien n’est enregistré** » ;
  - les mêmes règles de repli s'appliquent.
- **B. « Avant votre première capture HTML ».** Une case à cocher ne doit pas lancer d'action. La case est remplacée par **un bouton principal « J’ai compris, démarrer la capture »**. Le rappel ne s'affiche qu'au premier usage, comme aujourd'hui. Il n'y a pas de case « Ne plus afficher » : le rappel ne revient pas de lui-même.
- **C. Bulles en apparence claire.** Elles suivent l'apparence, comme le dit L64 §4 (« le réglage Apparence s'applique… à la barre de capture »). En clair, la bulle « Prête » et les bulles d'information sont blanches, avec un contour de 1 px à 8 % et l'ombre de menu, comme la barre et la carte « Étape capturée ». En sombre : #16181d, comme aujourd'hui. Les icônes et les couleurs d'état (point orange, coche verte) gardent leur sens dans les deux apparences.

## Suite · lots 7 (complément) et 8 sur 32835180

J'ai lancé moi-même :
- `barre-etroite` : **272 ok**, en police normale puis 25 % plus large ;
- `clic-navigation` : **6 ok** ;
- `a11y` : **56 ok**.

Aucun échec.

- **Lot 7, troisième cran de repli : validé.** En dernier recours (500 px avec une police très large), le compteur s'efface ; Pause et « Terminer » restent. On ne le voit jamais avec une police normale.
- **Lot 8, étape manquée signalée : OK**, avec 2 décisions et 1 ajout.
  - La carte s'affiche une seule fois sur la page suivante, avec `role="status"`. Titre : « La dernière étape n’a pas été capturée » ; ligne : « Refaites le clic. » (planche `lot8-etape-non-capturee.png`).
  - **Icône : `circle-alert`**, en `--fd-color-warning` (l'orange du point de pause), sur la tuile. C'est un raté, pas une simple information : l'icône de clic laisserait croire que tout va bien.
  - **Bouton : « Compris »**, gardé. C'est le même mot que l'avertissement HTML. « OK » n'apporte rien.
  - **Ajout, durée.** Un raté ne doit pas disparaître sans avoir été vu. La carte reste jusqu'à « Compris » ou jusqu'à la prochaine étape capturée, et non 8 s. Le message `role="status"` reste annoncé une fois.

## Lot 9 · réponses A, B, C (ba4a1cae, job vert)

J'ai lancé moi-même :
- `popup` : **157 ok** ;
- `html` : **53 ok** ;
- `barre-etroite` : **274 ok** ;
- `a11y` : **56 ok**.

Aucun échec. Planche : `lot9-reponses-ux.png`.

**Verdict : OK.**

- **A.** En vidéo en pause, la barre dit « L’écran et le son ne sont pas enregistrés », ou « Rien n’est enregistré » une fois repliée. Le repli est le même que dans les autres modes.
- **B.** Le bouton principal « J’ai compris, démarrer la capture » prend toute la largeur de l'encart, avec l'icône `play`. Il n'y a plus de case. **Validé, comme le propose le dev** : le bouton « Démarrer la capture » du pied est masqué tant que le rappel s'affiche. Il ne doit y avoir qu'un seul bouton principal à l'écran. ← et Échap ferment le rappel et rendent le pied.
- **C.** La bulle « Prête » et les bulles d'information suivent l'apparence : blanches en clair, #16181d en sombre.
  - **Décision sur les bulles d'erreur** (question du dev) : elles suivent l'apparence elles aussi, sans perdre leur sens.
  - En clair : fond blanc, contour de 1 px `--fd-color-danger`, icône `circle-alert` en danger et texte foncé.
  - En sombre : #7a1f12 avec un texte blanc, comme aujourd'hui.
  - Le sens ne repose jamais sur la couleur seule : l'icône est toujours là.

## Lot 10 · puce de la capture guidée (9a031db1)

J'ai lancé moi-même `guided` : **14 ok**, et `barre-etroite` : **274 ok**.

**Verdict : OK, avec 1 P3.** La puce « Étape à capturer » est de nouveau toujours visible. Quand la barre se replie, c'est Page, Élément et Zone qui passent en icônes. C'était un défaut du lot 7, que ni le dev ni moi ne pouvions voir avec `barre-etroite`. **La recette de chaque lot touchant la barre doit désormais lancer aussi `guided`.**

**P3 · ce que la puce coupe.** À 1280 px, il y a de la place, mais la puce affiche « Étape à capturer : Se connect… » : le compteur (1 / 2), qui est l'information la plus utile, a disparu (`lot10-puce-guidee.png`). Il faut :
- mettre le compteur **en premier** : « **1 / 2 · Se connecter** ». C'est alors le titre qui se coupe, jamais le compteur. « Étape à capturer : » passe dans le nom accessible et l'infobulle ;
- laisser la puce s'étendre jusqu'à 280 px quand la barre a de la place. 200 px reste le minimum avant le repli ;
- garder le titre complet dans `title` et dans le nom accessible.

## Questions D et E (décisions UX)

- **D. Après la dernière étape guidée.** Une carte, de la même famille que les cartes d'information, s'affiche une fois :
  - titre : « **Toutes les étapes sont capturées** » ;
  - ligne : « Les clics suivants ajouteront des étapes à la fin. » ;
  - boutons : « **Terminer** » (principal) et « Continuer » (secondaire, il ferme la carte).

  La barre continue de compter. Les captures en trop sont **ajoutées à la fin**, et c'est dit d'avance. Dans la vérification, elles portent la mention « Nouvelle étape », pour qu'on puisse les supprimer avant l'envoi.
- **E. « Ajouter à une démo » depuis le popup.** On reprend la même ligne que pour une capture lancée depuis l'éditeur :
  - « **Destination : ajout à « Prise en main du CRM », à la fin** », sous le titre ;
  - le bouton principal devient « **Flouter et ajouter n étapes** » (1 : « Flouter et ajouter 1 étape »). Le titre de l'écran ne change pas.

## Lot 11 (9a1b678c, contient le lot 10)

J'ai lancé moi-même :
- `clic-navigation` : **8 ok** ;
- `demarrage-sans-barre` : **8 ok** ;
- `guided` : **14 ok** ;
- `a11y` : **56 ok**.

Je n'ai pas lancé `micro-autorisation` : le dev annonce 36 ok.

**Verdict : OK.**

- **Lot 8 :** `circle-alert` couleur avertissement sur la tuile (#855104 en clair, #f8bb61 en sombre), « Compris » gardé, et la carte reste jusqu'à « Compris » ou la prochaine étape capturée. C'est conforme.
- **Lot 9, bulles d'erreur :** en clair, fond blanc, contour, icône et texte comme demandé ; en sombre, rien ne change. C'est conforme. Le dev n'a pas de capture de la bulle HTML, mais elle partage la règle de style de la bulle vidéo, qui est testée : c'est accepté.
- **Démarrage sans barre** (constat 9 du parcours, demande du chef) : le popup revient au choix du mode avec le bandeau `role="alert"`. Fini, la capture « en cours » qui ne capture rien (`lot11-carte-alerte-demarrage.png`).

**Décision sur la question du dev.** L'extension connaît l'adresse de l'onglet avant de démarrer. Donc :
- **adresse interdite connue d'avance** (`chrome://`, `edge://`, `about:`, `view-source:`, la boutique d'extensions, le lecteur PDF de Chrome) : on ne tente pas la capture. Le bandeau dit « **Cette page ne peut pas être capturée** · Ouvrez la page à capturer. », comme aujourd'hui pour ces erreurs ;
- **refus inattendu sur une page normale** : on garde errStart, « La capture n’a pas démarré. Rechargez la page à capturer, puis réessayez. ». Recharger règle la plupart des cas, et c'est le seul conseil utile qu'on puisse donner.

## Lot 12 (f832b442, contient le lot 11)

J'ai lancé moi-même :
- `guided` : **19 ok** ;
- `ajout-popup` : **3 ok** ;
- `clic-navigation` : **8 ok** ;
- `barre-etroite` : **274 ok** ;
- `a11y` : **56 ok**.

Aucun échec. Planche : `lot12-guidage-ajout.png`.

**Verdict : OK.**

- **P3 du lot 10 : levé.** La puce dit « 1 / 2 · Se connecter », compteur d'abord. Le nom accessible et l'infobulle disent « Étape à capturer : Se connecter (1 / 2) ». La puce va jusqu'à 280 px quand la place le permet.
- **D. Fin de la capture guidée : conforme.**
  - La carte « Toutes les étapes sont capturées » s'affiche, avec « Terminer » et « Continuer ». Elle reste jusqu'à un bouton ou la prochaine étape, et sa phrase n'est jamais coupée. Dans la vérification, la pastille « Nouvelle étape » marque les captures en trop.
  - **Décision sur l'icône : `circle-check` en `--fd-color-success`**, sur la tuile. C'est une réussite. L'icône de clic reste pour les cartes d'information neutres, et `circle-alert` pour les ratés.
- **E. « Ajouter à une démo » depuis le popup : conforme.** On voit « Destination : ajout à « Créer une facture », à la fin » et le bouton « Flouter et ajouter n étapes ».
- **Écran de vérification HTML** (signalé par le dev), décision :
  - démo HTML guidée visée : même ligne « **Destination : ajout à « … », à la fin** » et bouton « **Ajouter n étapes** » ;
  - Sandbox visé : « **Destination : pages ajoutées au Sandbox « … »** » et bouton « **Ajouter n pages** ».

  Le bouton ne dit plus « Envoyer » quand il s'agit d'un ajout.

## Lot 13 — démarrage : adresse interdite et barre sans réponse (1a4b5d93, contient le lot 12)

Verdict : **OK**, avec 1 P3 et une décision.

Tests rejoués sur 1a4b5d93 (build e2e, faux Supabase) :
- demarrage-sans-barre 21 ok ;
- popup 157 ok ;
- erreurs-francais 8 ok ;
- a11y 56 ok ;
- guided 19 ok ;
- ajout-popup 3 ok.

Ce qui est conforme à la décision du lot 11 :
- **Adresse interdite connue d'avance** (chrome://, edge://, about:, view-source:, autres adresses non web, boutique d'extensions, fichier .pdf) : la capture n'est pas tentée. Le bandeau dit « Cette page ne peut pas être capturée · Ouvrez la page à capturer. » avec « Réessayer », en `role="alert"`.
- **Popup ouvert sur un PDF :** les 4 modes sont grisés, jamais masqués (`aria-disabled`). La ligne « Dans Acme · Nouvelle démo » disparaît, c'est juste.
- **Refus inattendu sur une page ordinaire :** errStart inchangé.
- **Barre posée sans réponse en 5 s :** même phrase, la barre est retirée de la page.
- **Limite acceptée :** un PDF servi sans « .pdf » dans l'adresse tombe dans le cas du refus inattendu. Le message reste juste (« Rechargez la page… »), donc rien à faire.

![Bandeau adresse interdite et refus inattendu](lot13-adresse-interdite-delai.png)
![Popup sur un PDF : modes grisés](pdf-modes-desactives.png)

### P3

- Sur un PDF sans titre, la ligne dit « Sur localhost:54400/guide.pdf · localhost:54400 » : le site est écrit deux fois. Quand la page n'a pas de titre, afficher le nom du fichier seul : « Sur guide.pdf · localhost:54400 ».

### Décision : attente pendant les 5 s

Un état d'attente est utile, car le popup peut rester ouvert (épinglé, ou ouvert au clavier).
- Il n'apparaît que si l'attente dépasse 0,5 s. Avant, rien ne clignote.
- La tuile choisie prend `aria-busy="true"`. Sa ligne du dessous devient « Démarrage… », avec l'icône `loader-circle` qui tourne (fixe si mouvement réduit).
- Les autres tuiles sont grisées pendant l'attente.
- C'est le même mot que dans l'encart d'autorisation.
- Si la personne rouvre le popup après la fermeture, elle voit directement le message final, sans l'état d'attente.

### Mot « Sandbox » (question du lot 12)

Déjà tranché le 19/12 :
- **Ajout à une démo HTML guidée :** le mot n'apparaît pas. Titre « Vérifier les étapes », bouton « Ajouter n étapes ».
- **Destination Sandbox :** « Vérifier les pages », « Ajouter n pages ».
- **Carte de fin :** icône `circle-check` en `--fd-color-success`.

#### Correction de la décision d'attente (19/12, après réponse du dev extension)

Depuis la version 0.3.3, un clic sur une tuile ouvre la vue du mode. C'est le bouton « Démarrer » de cette vue qui lance la capture. Il n'y a donc pas de tuiles à griser pendant l'attente. La décision s'applique à la vue du mode :
- **Avant 0,5 s :** rien ne change.
- **Après 0,5 s :** le bouton « Démarrer » devient le bouton occupé « Démarrage… » de l'encart d'autorisation (`loader-circle`, `aria-busy="true"`, fixe si mouvement réduit). La vue porte `aria-busy="true"`.
- **Réglages de la vue et flèche « Retour » :** ils sont visiblement désactivés (style désactivé existant et `aria-disabled="true"`), pas seulement muets. Un contrôle qui a l'air actif mais ne répond pas fait croire à une panne.
- **À la fin :** le message final s'affiche et la vue redevient utilisable.

## Suite du lot 13 — f6c8aace et 239d6da1 (20/12)

Verdict : **OK**, avec 1 reprise et 2 P3.

Tests rejoués :
- demarrage-sans-barre 25 ok ;
- guided 19 ok ;
- ajout-popup 4 ok ;
- popup 157 ok ;
- a11y 56 ok.

Ce qui est conforme :
- **Carte de fin de guidage :** `circle-check` vert.
- **Vérification d'un ajout à une démo HTML guidée :** « Vérifier les étapes », « Destination : ajout à « … », à la fin », « Ajouter 1 étape ». Le mot « Sandbox » n'apparaît nulle part.
- **Ajout à un Sandbox :** « Vérifier les pages », « Ajouter n pages ». J'ai lu le test external.e2e, je ne l'ai pas rejoué : il demande un build sans débogage.
- **Attente :** rien avant 0,5 s, puis le bouton occupé « Démarrage… », et à la fin le message, avec la vue de nouveau utilisable.
- **PDF sans titre :** « Sur guide.pdf · localhost:54400 ».

![Attente du démarrage](lot13b-attente-demarrage.png)
![Vérification d'un ajout à une démo HTML guidée](lot13b-verification-ajout-html.png)

### Reprise — les réglages ne sont pas visiblement grisés pendant l'attente

Ils ne répondent plus, mais ils ont l'air actifs : « Changer », les interrupteurs, la taille de l'onglet, le cadre et la flèche « Retour ». Il faut appliquer la demande du 19/12 : style désactivé existant (opacité des contrôles désactivés) et `aria-disabled="true"` sur chacun, pendant l'attente seulement.

### P3

- **Libellé « Type » :** sur l'écran de vérification d'un ajout, il surmonte la ligne « Destination : … ». Il ne correspond plus au contenu. Pour un ajout, retirer « Type » et garder la ligne seule.
- **Icône de la ligne de destination :** c'est `box` (l'icône du Sandbox), y compris pour une démo HTML guidée. Prendre l'icône du type de la démo d'arrivée : `code` pour une démo HTML guidée, `box` pour un Sandbox.
