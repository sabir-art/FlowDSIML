# Extension : revue de sécurité (version 0.4.3)

Revue de toute l'extension après les lots du jour (connexion par l'app, envoi rejouable, capture
gardée, suivi en direct). Elle couvre quatre questions : ce que l'app peut demander à l'extension, ce
que l'extension garde et combien de temps, ce qui peut se retrouver dans un journal, et ce qui reste
après « Supprimer » et après la déconnexion.

Priorités : P1 = fuite ou perte de données possible sans effort ; P2 = possible dans un cas précis ;
P3 = durcissement, sans risque concret connu.

## 1. Constats

| N° | Constat | Risque | Priorité | Correctif |
| --- | --- | --- | --- | --- |
| S1 | Une capture gardée (pas encore envoyée) était proposée à **n'importe quel compte** qui se connectait ensuite sur le même navigateur : carte « Une capture n'a pas été envoyée », et images non floutées dans l'écran de vérification. | Sur un poste partagé, le compte B voit les écrans capturés par le compte A, et peut les envoyer dans son propre espace. | P1 | **Corrigé.** La capture porte l'identifiant du compte qui l'a démarrée (`fd.captureOwner`). Un autre compte ne voit ni la carte ni les images, et les trois écrans de vérification restent vides. La capture n'est pas effacée : son propriétaire la retrouve en se reconnectant. |
| S2 | Cinq messages internes réservés au popup (démarrer une capture, lire, reprendre ou supprimer la capture gardée) étaient acceptés de n'importe quel expéditeur interne, y compris un script de l'extension injecté dans une page. | Une page qui prendrait la main sur ce script (faille du navigateur) pourrait effacer la capture gardée ou démarrer une capture sans geste de la personne. | P2 | **Corrigé.** Ces messages ne sont acceptés que d'une page de l'extension elle-même (`lib/sender.ts`). Les messages de la barre de capture (pause, arrêt, clic) restent ouverts aux scripts de contenu, car c'est leur rôle. |
| S6 | Après « Se déconnecter », quatre repères liés au compte restaient en mémoire locale : démo visée par l'ajout d'étapes, Sandbox rattaché, série de pages liées, dernier espace choisi. | Le compte suivant hérite d'une destination ou d'un espace qui n'est pas le sien (l'envoi serait de toute façon refusé par le serveur). | P3 | **Corrigé.** Ces repères sont retirés à la déconnexion, ainsi que l'attente de connexion par l'app et l'état « envoi en cours ». |
| S7 | La session (jeton d'accès et jeton de renouvellement) est gardée dans `storage.local`, que les scripts de l'extension placés dans les pages pouvaient lire et écrire. | Même hypothèse que S2 : une page qui prendrait la main sur un de ces scripts lirait la session, ou modifierait une capture en attente. | P2 | **Corrigé (lot 22).** `storage.local` est fermé aux scripts placés dans les pages (`setAccessLevel('TRUSTED_CONTEXTS')`, aucune permission). La barre de capture demande ses six préférences au service, par message, dans une liste fermée où chaque valeur est remise en forme (`lib/pagePrefs.ts`) : cadre, type de capture HTML (lecture seule), apparence (lecture seule), barre réduite, bulle « Même écran », bulle webcam. |
| S3 | Une ligne de journal écrivait le message technique d'une erreur dans la console (`lib/errorText.ts`). | Faible : ces messages ne contiennent ni jeton ni contenu de page, mais ils peuvent nommer une adresse du serveur. | P3 | **Corrigé (lot 23).** Rien de technique n'est écrit dans la console d'une construction de la boutique ; la ligne ne reste que dans les constructions de test. Vérifié dans les fichiers construits (`e2e/banc/connexion-app-boutique.cjs`). |
| S4 | Pour deux familles de messages de l'app (ajout d'étapes, Sandbox), l'origine était lue dans `sender.origin`, avec un repli sur l'adresse de l'onglet. | Aucun connu : les deux valeurs sont fournies par Chrome. Mais l'adresse de l'onglet décrit le document, pas forcément le cadre qui parle. | P3 | **Corrigé (lot 23).** Le repli est retiré : seule l'origine donnée par Chrome compte, pour tous les messages (`lib/sender.ts`, `externalOrigin`). Sans origine, le message est refusé. |
| S8 | Le suivi en direct (`fd:live`) répondait à l'app sans vérifier que le compte ouvert dans l'app est celui de l'extension. | Faible : la réponse ne part que vers notre propre app, ne contient que des titres et des vignettes floutées, et rien n'est envoyé au serveur. | P3 | **Corrigé côté extension (lot 23).** Les trois messages acceptent le compte de l'app (`user`). S'il n'est pas celui de l'extension, la réponse est un code seul (`account`) : ni titre, ni vignette, ni image, et l'onglet de la capture n'est pas montré. **Reste à faire côté app** : envoyer ce champ ; tant qu'elle ne l'envoie pas, la comparaison n'a pas lieu (voir section 7). |

Conséquence de S1 : il n'y a qu'une place de capture par navigateur, donc une capture du compte B
remplacerait celle du compte A. Elle n'est jamais effacée en silence (décision du chef, 24 décembre) :
le popup dit à B « Une capture d'un autre compte attend sur ce navigateur », sans rien en montrer,
et ne propose que « Supprimer », avec confirmation. Tant que B n'a pas confirmé, aucune capture ne
démarre, ni depuis le popup ni depuis l'app.

## 2. Le canal entre l'app et l'extension

Seule l'origine exacte de l'app peut écrire à l'extension (`externally_connectable`, une seule
adresse, pas de joker). Chaque message est validé par un schéma avant tout traitement ; un message
inconnu ou mal formé reçoit une erreur courte, sans détail.

| Message | Ce qu'il fait | Ce que l'extension répond | Garde |
| --- | --- | --- | --- |
| `fd:connect-check` | Demande si une connexion est attendue. | Oui ou non, rien d'autre. | Origine donnée par Chrome. |
| `fd:connect` | Remet le code à usage unique. | Réussite ou code d'erreur. Jamais de jeton. | Nonce de 128 bits gardé en `storage.session`, 5 minutes, usage unique, clic « Autoriser » dans l'app. |
| `fd:live`, `fd:live-image`, `fd:live-focus` | Montre dans l'app les étapes de la capture en cours. | Titres, nombre d'étapes, vignettes **floutées**. | Lecture seule, rien n'est envoyé au serveur. |
| `fd:add-*` | Ajout d'étapes à la démo ouverte dans l'éditeur. | État de la capture, nombre d'étapes. | Connexion requise ; `fd:add-clear` efface la capture en attente : c'est l'action « Annuler » de l'éditeur, voulue. |
| `fd:sandbox-attach` | Ouvre un onglet et rattache la capture à un Sandbox. | Démarré ou non. | Connexion requise ; sans accès déjà accordé au site, rien ne démarre. |

Aucune réponse ne contient de jeton, d'adresse e-mail ou de contenu de page non flouté.

L'extension n'expose aucun fichier aux pages (`web_accessible_resources` vide) : un site ne peut ni
détecter l'extension par ce moyen ni charger ses pages dans un cadre.

## 3. Ce qui est gardé, et combien de temps

| Donnée | Où | Durée |
| --- | --- | --- |
| Session du compte | `storage.local`, fermé aux scripts placés dans les pages (S7) | Jusqu'à la déconnexion (qui ferme la session partout). |
| Captures d'écran, copies HTML, vidéo en attente | Base locale du navigateur (IndexedDB) | Jusqu'à l'envoi réussi, « Supprimer », ou le démarrage de la capture suivante. |
| Destination de la capture, brouillon, propriétaire | `storage.local` | Même durée que la capture. |
| Plans d'envoi (reprise après coupure) | `storage.local` | Effacés à l'envoi réussi, à la suppression et au démarrage d'une capture. Ils ne contiennent que des identifiants et des empreintes, aucun jeton, aucune image. |
| Nonce de connexion par l'app | `storage.session` | 5 minutes, usage unique, effacé à la fermeture du navigateur. |
| État de la capture en cours, état « envoi en cours » | `storage.session` | Jusqu'à la fermeture du navigateur. Inaccessible aux scripts de contenu. |
| Réglages (micro, webcam, cadre, apparence…) | `storage.local` | Gardés : ce sont des préférences du navigateur, sans donnée de compte. |

## 4. Après « Supprimer » et après la déconnexion

- **« Supprimer »** (carte de la capture non envoyée) : images, copies HTML, destination, brouillon,
  plans d'envoi et propriétaire sont effacés. Vérifié par test.
- **« Se déconnecter »** : la session est fermée partout, les repères du compte sont retirés (S6).
  Une capture gardée n'est **pas** effacée : elle reste pour son propriétaire et reste cachée aux
  autres comptes (S1). Pour ne rien laisser sur un poste partagé, il faut la supprimer avant de se
  déconnecter.
- **Désinstaller l'extension** efface tout ce qu'elle garde.

## 5. Vérifié, sans défaut trouvé

- Aucun jeton dans une adresse, un journal ou le stockage d'une page (connexion par l'app).
- Les crochets de test (`WXT_E2E`) sont absents de la construction de la boutique.
- Les ressources d'une copie HTML ne sont téléchargées que pour l'onglet capturé, depuis son cadre
  principal, pendant une capture.
- Les permissions sont inchangées et figées par `e2e/manifeste.cjs` ; cette revue n'en ajoute aucune.

## 6. Tests

- `apps/extension/e2e/securite-capture-gardee.e2e.cjs` (14 contrôles) : S1, S2 et S6. Rouge sur
  l'ancien code pour S2 (capture effacée et capture démarrée depuis un script de contenu).
- `apps/extension/lib/sender.test.ts` : qui est une page de l'extension.
- `apps/extension/e2e/securite-stockage-ferme.e2e.cjs` (9 contrôles) : S7. Rouge sur l'ancien code (session lue et
  stockage écrit depuis une page).
- `apps/extension/lib/pagePrefs.test.ts` : la liste fermée et la forme de chaque préférence.
- Lot 23 : `lib/errorText.test.ts` (console), `lib/sender.test.ts` (origine), `lib/live.test.ts` et
  `e2e/capture-direct.e2e.cjs` (compte de l'app, 22 contrôles). Tous rouges avant.
- Déjà en place : `connexion-app` (nonce, origine, usage unique, expiration), `external` (schémas et
  origine des messages de l'app), `capture-direct` (vignettes floutées), `manifeste` et `permissions`.

## 7. Ce que la version 0.4.4 laisse ouvert

À lire par le propriétaire avant de publier. Rien ici n'est un défaut caché : ce sont des limites connues, des
choix assumés, ou des points qui dépendent d'une autre partie du produit.

**À corriger dans une prochaine version**

- **Suivi en direct et compte de l'app.** L'extension sait maintenant refuser de montrer une capture à un autre
  compte, mais seulement si l'app lui dit quel compte est ouvert. L'app ne l'envoie pas encore. D'ici là, sur un
  même navigateur, une personne connectée à l'app avec un compte et à l'extension avec un autre verrait, dans
  l'éditeur, les titres et les vignettes **floutées** de la capture en cours. Rien ne quitte le navigateur.
- **Le lot 23 n'est dans le paquet que s'il a été intégré avant sa construction.** Sinon, les trois points S3,
  S4 et S8 restent dans l'état « P3, sans risque concret connu » décrit plus haut.

**Choix assumés**

- **Une capture pas encore envoyée reste sur l'ordinateur après « Se déconnecter ».** Elle est cachée aux autres
  comptes, mais un autre compte peut la supprimer (après confirmation), puisqu'il n'y a qu'une place de capture
  par navigateur. Sur un poste partagé : envoyer ou supprimer sa capture avant de se déconnecter.
- **La session est gardée dans le stockage de l'extension, non chiffrée**, comme le font les extensions. Elle
  n'est plus lisible depuis les pages visitées, mais elle l'est par quiconque a accès au profil Chrome de
  l'ordinateur. Se déconnecter la retire.
- **« Se déconnecter » dans l'extension ferme la session partout**, y compris dans l'app et sur les autres
  appareils (décision du 24 décembre).
- **L'accès à tous les sites, s'il est accordé, reste accordé** jusqu'à ce que la personne le retire dans
  Chrome. Il sert à suivre une capture d'une page à l'autre ; l'extension n'agit que pendant une capture.
- **Le repérage des données personnelles est automatique, donc imparfait.** L'écran de vérification avant
  l'envoi reste l'étape où la personne contrôle. Les blocs de données d'une page (configuration d'une
  application) sont traités comme du texte : une donnée personnelle qui n'a la forme ni d'un e-mail, ni d'un
  téléphone, et qui n'apparaît pas à l'écran, peut y rester.
- **Une démo HTML ou un Sandbox rejoue les scripts de la page capturée** (décision D16). Ils tournent dans un
  cadre isolé, sans accès au compte ni à l'app.

**Dépend d'une autre partie du produit**

- **« Se connecter avec TutoClick »** repose sur la page de l'app et sur la fonction `extension-connect`. Les
  deux essais avec de vrais services (Google, lien par e-mail, point 7.11 de `extension-verif.md`) ne sont
  couverts par aucun test automatique : à faire à la main avant de publier.
- **Scripts chargés à la demande et cadres du même site** (L23, L20) : présents dans le code, **éteints** dans
  ce paquet. Rien de plus n'est envoyé tant qu'ils ne sont pas allumés.

**Conséquence pratique du lot 23**

- La console de l'extension ne dit plus rien de technique. Pour diagnostiquer un problème chez une personne, il
  faut une construction de test, ou le message affiché à l'écran.


## 8. Valeurs masquées et page vivante (0.4.6, décision du chef du 25 décembre)

Règle : ce que l'auteur masque dans la copie fixe ne doit pas être lisible dans la page vivante de la même démo.

- L'enregistrement vivant réécrit le document, les scripts écrits dans la page et les réponses. Il ne réécrit pas les
  fichiers de code du site (scripts externes, modules, scripts chargés à la demande).
- Avant l'envoi (`lib/liveMasked.ts`, appelé par l'écran de vérification), les valeurs masquées de **toute** la
  capture sont cherchées dans l'enregistrement de **chaque** page, cadres compris : le lecteur réunit les réponses
  et le code de toutes les pages d'une démo. Les valeurs que l'auteur garde (« Garder ») ne sont pas cherchées.
- D'abord, chaque enregistrement est réécrit avec les valeurs masquées de toute la capture, et plus seulement celles
  de sa page : une application d'une seule page porte souvent les mêmes données sur tous ses écrans. La recherche
  vient ensuite, sur le résultat : il ne reste à trouver que ce qui n'a pas pu être réécrit.
- **Assouplissement (décision du chef, même jour)** : une valeur lisible en clair dans la copie fixe d'une page de la
  capture est déjà montrée au visiteur ; elle ne coupe plus la page vivante des autres pages, et n'y est plus
  réécrite. « En clair » se juge sur les copies fixes telles qu'elles seront envoyées, tous les masquages appliqués.
  La page où la valeur est masquée reste vérifiée avec ses propres valeurs, même lisibles ailleurs (y compris
  ailleurs sur cette même page) : si son enregistrement les contient, elle reste en copie fixe. La règle est écrite
  une seule fois, dans `packages/core` (`stillHidden`, `liveHolds`), commune à la publication ; l'extension l'appelle.
  Les images floutées ne sont pas concernées : elles gardent le contrôle ci-dessous.
- Formes cherchées : texte brut, échappements JavaScript et JSON (`\u00e9`, `\u{e9}`, `\xe9`, `\'`, `\/`), entités
  HTML (`&eacute;`, `&#233;`, `&#xe9;`).
- Valeurs de 3 caractères au moins (comme le remplacement dans le texte), en mot entier : un prénom court n'est pas
  « trouvé » au milieu d'un autre mot.
- Une image floutée dans la copie fixe (ou un élément flouté qui contient une image) vaut la même chose : la page
  vivante la rechargerait nette.
- Si une valeur est trouvée, ou une image floutée : l'enregistrement vivant de cette page **n'est pas envoyé**.
  L'étape porte `html_meta.liveSkip: 'masked'`, `html_live_path` reste vide, le lecteur montre la copie fixe.
- Rien d'autre ne sort du navigateur : ni la valeur, ni le fichier où elle est, ni son adresse, ni dans les journaux.
- Dans le doute, la copie fixe : une valeur courante peut se trouver par hasard dans du code, la page perd alors sa
  version vivante, jamais l'inverse.

Tests : `lib/liveMasked.test.ts` (11 cas) et `e2e/html-vivant-masque.e2e.cjs` (13 contrôles, dont « masqué ici, lisible en clair ailleurs » ; : valeur dans un fichier
de code, valeur d'une autre page sous forme échappée, page sans rien, valeur gardée par l'auteur). `e2e/html-spa.e2e.cjs`
couvre la réécriture commune : une valeur masquée sur un écran, écrite dans la page de tous les autres, et les
quatre pages gardent leur enregistrement vivant.

Ordre de mise en ligne : la base d'abord (la contrainte des étapes HTML doit accepter `liveSkip`), le paquet de
l'extension ensuite. Par prudence, si la base refuse l'étape à cause de cette marque, l'extension la renvoie sans la
marque : la page part en copie fixe, la capture n'est pas perdue (`markRefused`, dernier contrôle du test e2e).

Limite connue : l'écran de vérification annonce encore « scripts gardés et rejoués » pour toute la capture, même
quand une page part sans enregistrement vivant. Texte à revoir avec la lead UX.
