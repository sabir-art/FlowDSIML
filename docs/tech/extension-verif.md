# Extension : vérifications à la main avant la 0.4.37

Cette page est pour le propriétaire. Elle liste ce que les tests automatiques **ne peuvent pas** vérifier,
parce qu'ils tournent dans un navigateur sans écran : le vrai popup, les fenêtres de Chrome, la vraie
vidéo d'un onglet, un vrai micro. Tout le reste est déjà testé automatiquement à chaque modification.

Comptez 30 à 40 minutes. Cochez chaque ligne. Si une ligne ne donne pas le résultat attendu, notez son
numéro et ce que vous avez vu (une capture d'écran aide beaucoup) et envoyez-le au chef d'orchestre.

## Installer la version à vérifier

La version 0.4.37 n'est pas encore sur le Chrome Web Store. Elle remplace les paquets 0.4.0 à 0.4.2, 0.4.4 à 0.4.6 et
0.4.8 à 0.4.13 et 0.4.21 déjà transmis (les 0.4.14 à 0.4.20 n'ont pas été transmises) (les 0.4.3 et 0.4.7 n'ont pas été transmises) et contient tout ce qu'ils apportaient : vous l'installez à la main, à partir d'un fichier que
le chef d'orchestre vous transmet. Comptez cinq minutes.

1. Récupérez le fichier `flowdsimlextension-0.4.37-chrome.zip` transmis par le chef d'orchestre.
2. Décompressez-le : double-cliquez dessus (Mac), ou clic droit puis « Extraire tout » (Windows). Vous
   obtenez un dossier. Gardez-le à un endroit stable (Documents, par exemple) : Chrome en a besoin tant que
   vous utilisez cette version.
3. Dans Chrome, tapez `chrome://extensions` dans la barre d'adresse, puis Entrée.
4. Si TutoClick Capture y figure déjà (version du Chrome Web Store), **désactivez-la** avec son
   interrupteur, le temps des essais. Deux versions actives en même temps se gênent.
5. En haut à droite, activez « Mode développeur ».
6. Cliquez sur « Charger l'extension non empaquetée » et choisissez le dossier de l'étape 2.
7. Vérifiez que la carte « TutoClick Capture » affiche la version **0.4.37**.
8. Cliquez sur l'icône en forme de pièce de puzzle, à droite de la barre d'adresse, puis sur l'épingle à
   côté de « TutoClick Capture » : l'icône reste visible.

Après les essais : supprimez cette version depuis `chrome://extensions` et réactivez celle du Chrome Web
Store. Vous pouvez alors désactiver « Mode développeur ».

## Nouveau depuis la 0.4.31

- **Captures d'écran : mesure de l'image plus stricte.** Si la page change de taille pendant la capture, l'étape n'est pas
  gardée et la barre dit quoi faire : « Étape non capturée. La page a changé de taille. Remettez le zoom à 100 %, puis refaites
  ce clic. »

- **Page qui défile ou bouge pendant une capture : zones plus grandes.** Vous pouvez les réduire à la vérification.

Rien de nouveau à vérifier à la main.

## Nouveau depuis la 0.4.25

- **Le mode « HTML » s'appelle « Page interactive ».** Le popup, la barre de capture et la vérification utilisent ce
  nom. « Sandbox » garde le sien.
- **Chaque mode dit quand le choisir.** Exemple : « Captures d'écran — Une image à chaque clic. Le plus simple pour un
  tutoriel pas à pas. »
- **Vérification d'une page interactive plus simple.** Le résumé en trois chiffres, les pages copiées et les données
  personnelles restent visibles. Le reste (réponses du site, formulaires, contenus et liens d'autres sites) est
  derrière le bouton « Détails techniques ». Si des liens ou des contenus d'autres sites sont désactivés, une ligne
  le dit au-dessus du bouton : vous pouvez les garder dans les détails.
- **Type de la démo.** « Page interactive » ou « Sandbox », avec une ligne qui dit ce que voit le visiteur.

Rien de nouveau à vérifier à la main.

## Nouveau depuis la 0.4.24

Suite du parcours « nouvel utilisateur » (spec `docs/ux/specs/extension-0425-nouvel-utilisateur.md`).

- **Vidéo : votre voix est enregistrée sans réglage.** Le micro est allumé par défaut. Avant la première vidéo, le
  popup prévient que Chrome va demander l'accès au micro. Si Chrome refuse ou bloque le micro, la vidéo démarre quand
  même, sans voix : le popup le dit, et « Vérifier la vidéo » affiche « Sans voix ». Couper le micro reste possible :
  ce choix est gardé.
- **« Vérifier la vidéo » dit si la webcam a été enregistrée.**
- **Rien ne part sans un clic sur « Envoyer ».** Les captures d'écran sans donnée personnelle ne partent plus toutes
  seules : la page de vérification s'affiche et attend, comme pour la vidéo et le HTML.
- **Connexion.** « Se connecter avec TutoClick » est le seul bouton principal ; le formulaire est derrière « Utiliser
  une autre adresse e‑mail ». Les erreurs s'affichent sous le champ concerné.
- **Barre vidéo.** Le compteur de clics n'apparaît qu'au premier clic (« 3 clics »), et son infobulle dit à quoi ils
  servent.
- **Envoi d'une capture HTML.** Un seul texte, dans le bouton, jamais coupé : « Préparation… » puis « Envoi 1 sur 3… ».
- **Popup.** « Données vérifiées » devient « Vérification avant l'envoi ». Après un envoi, l'accueil propose
  « Démo envoyée : … · Ouvrir dans TutoClick ».
- **Après l'installation**, la page de TutoClick qui présente l'extension s'ouvre, une seule fois.

À vérifier à la main : les lignes 7.27 à 7.29.

## Nouveau depuis la 0.4.23

- **Le popup tient dans la fenêtre quand Chrome est zoomé.** Chrome limite la fenêtre du popup : à 125 % de zoom
  il reste 480 px de haut, à 150 % il en reste 400. Avant, tout le popup défilait : le titre sortait par le haut ou
  le bouton « Démarrer… » passait sous la fenêtre. Maintenant le haut (retour, titre) et le bas (bouton principal,
  destination) restent toujours visibles, et seul le milieu défile. Quand il reste du contenu caché en bas, le bas
  du milieu s'estompe.
- **Petits liens plus faciles à viser.** « Mot de passe oublié ? », « Créer un compte », « Changer », « Réessayer »
  et la ligne de l'espace font au moins 24 px de haut. Rien ne bouge à l'œil.
- **Vidéo sur un ordinateur très chargé.** Si l'ordinateur était saturé au moment où l'enregistrement changeait de
  qualité, la vidéo entière pouvait être perdue à l'arrêt. Elle est maintenant gardée.
- À 100 %, rien ne change, sauf l'estompage du bas quand un écran est plus long que la fenêtre (réglages, vue d'un
  mode).

À vérifier à la main : la ligne 7.26. Les tests ouvrent le popup dans une fenêtre de 600, 480 et 400 px de haut ; ils
ne peuvent pas ouvrir le vrai popup de Chrome à 150 %.

## Nouveau depuis la 0.4.22

- **Vidéo : une image complète toutes les 2 secondes.** L'enregistrement place une « image clé » (une image qui
  se lit seule) toutes les 2 secondes, au lieu d'une toutes les 3 à 10 secondes. L'app peut ainsi couper un
  passage à 2 secondes près sans refaire toute la vidéo. Rien ne change à l'écran. Le fichier est un peu plus
  lourd : environ 10 % de plus sur une vidéo très animée, et de l'ordre de 6 Mo pour 10 minutes sur une page
  presque fixe.

Rien de nouveau à vérifier à la main.

## Nouveau depuis la 0.4.21

- **Un seul mot : « masquer ».** La vérification des captures d'écran ne parle plus de « flouter » : « Masquer et
  envoyer 2 captures », « Sera masquée », « Détectée, non masquée », « 2 zones masquées », « Tout masquer sur
  cette capture ». Deux aides du popup suivent. Rien d'autre ne change : ce qui part est toujours un pavé gris.

À regarder à la main : faites deux captures d'écran d'une page qui montre un e-mail d'essai, terminez. L'écran de
vérification dit « Masquer et envoyer 2 captures », sur une seule ligne.

## Nouveau depuis la 0.4.20

- **Masques incrustés : toujours gris, pavés nets.** Sur une capture d'écran, la zone masquée reçoit le même
  voile gris que sur la vidéo : elle se voit masquée même sur une page blanche ou noire, et même en très grand
  texte. Sur la vidéo envoyée, les pavés ne sont plus adoucis : ils sont nets, comme sur les captures d'écran.

À regarder une fois à la main : faites une capture d'écran d'une page qui affiche un nom en très grand titre,
laissez-le masqué, envoyez. Dans l'éditeur, la zone est un bloc de pavés gris : ni blanche, ni noire.

## Nouveau depuis la 0.4.19

- **Vidéo abandonnée : plus de « capture non envoyée » fantôme.** Quand un enregistrement vidéo était abandonné
  (« Annuler », ou démarrage qui n'aboutit pas), le popup pouvait proposer ensuite « Une capture n'a pas été
  envoyée » pour cette vidéo, et cacher le choix du mode. L'abandon efface maintenant tout avant de rendre la
  main.

Rien de nouveau à vérifier à la main : le cas tenait à une fraction de seconde, il est couvert par un test
automatique (`e2e/video-abandon-sans-reste.e2e.cjs`).

## Nouveau depuis la 0.4.18

- **Pavés plus gros sur les masques incrustés.** Sur la vidéo envoyée comme sur les captures d'écran, un masque
  fait maintenant une rangée de pavés par ligne de texte (deux auparavant). Le test de lisibilité couvre aussi
  les captures d'écran.

Rien de nouveau à vérifier à la main : l'aspect est le même, avec des pavés deux fois plus gros.

## Nouveau depuis la 0.4.17

- **« Masquer en direct » : rectangle au gris des autres masques, et repère dans la barre.** Le rectangle a le
  même gris que les pavés de la vidéo envoyée, des coins droits, et dépasse l'élément de 2 px. La barre vidéo
  affiche « n masquées » dès qu'une donnée est masquée (rien n'est ajouté dans la page, puisqu'elle est filmée).
- **Textes.** Le réglage s'appelle « Masquer en direct » partout ; ses aides parlent d'un rectangle gris. À la
  vérification de la vidéo : « Les masques sont appliqués à l'envoi, en pavés gris : rien ne part sans eux. »

À regarder à la main, avec le point de la 0.4.16 ci-dessous : pendant un enregistrement avec « Masquer en
direct », la barre affiche « 1 masquée » (ou « n masquées »).

## Nouveau depuis la 0.4.16

- **Vidéo, « Masquer en direct » : un aplat gris à la place du flou.** Une donnée masquée pendant
  l'enregistrement devient un rectangle gris uni, quelle que soit la taille du texte. Ce masque tient aussi sur
  une page qui impose ses propres styles. Tests automatiques : `e2e/masque-lisibilite.e2e.cjs` et
  `e2e/video-masque-page-forte.e2e.cjs`.

À regarder une fois à la main : enregistrez une vidéo sur une page qui affiche un nom ou un e-mail en grand
titre, avec puis sans « Masquer en direct ». Avec : pendant l'enregistrement, la donnée est un rectangle gris
uni dans la page. Sans : dans la vidéo envoyée, le masque a l'aspect de grands pavés gris. Dans les deux
cas, le texte masqué ne se lit pas.

## Nouveau depuis la 0.4.15

- **Vidéo : masques adaptés à la taille du texte.** Un masque incrusté à l'envoi est fait de pavés proportionnels
  à sa zone, comme pour les captures d'écran. Un test
  automatique mesure la lisibilité du texte masqué, de 14 à 96 px (`e2e/masque-lisibilite.e2e.cjs`).

Le masquage en direct a encore changé en 0.4.17 (voir ci-dessus) : la vérification à la main est décrite là.

## Nouveau depuis la 0.4.14

- **Vidéo : repère d'envoi.** L'étape vidéo créée par l'extension note deux nombres : la version de l'extension
  et le nombre de masques incrustés dans le fichier. Rien d'autre : aucune position de masque, aucune valeur. Ce
  repère ne part pas dans la démo publiée et ne se voit nulle part dans l'extension.

Rien de nouveau à vérifier à la main.

## Nouveau depuis la 0.4.13

- **Vidéo : masques couvrants jusqu'au bord de l'image.** Un masque incrusté à l'envoi couvre sa zone en entier,
  y compris quand elle touche un bord de l'image. Un test automatique mesure la couverture, pour la vidéo et pour
  les captures d'écran (`e2e/masque-trace.e2e.cjs`).

Rien de nouveau à vérifier à la main.

## Nouveau depuis la 0.4.12

- **« Se déconnecter » ne dit plus à tort que la session a été fermée.** Si le popup refaisait son affichage au
  moment du clic sur « Se déconnecter », il pouvait afficher « Votre session TutoClick a été fermée.
  Reconnectez-vous pour continuer. », alors que la déconnexion était voulue. Il montre maintenant l'écran de
  connexion, sans message.

Rien de nouveau à vérifier à la main : le cas tient à une fraction de seconde, il est couvert par un test
automatique (`e2e/deconnexion-rendu-en-cours.e2e.cjs`).

## Nouveau depuis la 0.4.11

- **Copie HTML et Sandbox : les pages chargées à la demande sont embarquées.** Sur les sites récents (construits
  avec Vite), les pages de l'application sont des fichiers chargés au moment du clic, écrits d'une façon que
  l'extension ne reconnaissait pas. Ils sont maintenant gardés dans la capture : la démo rejouée peut réagir (menus,
  changement de page) au lieu de rester figée. Cette amélioration va avec celle du lecteur, livrée en même temps.
- Rien ne change pour un site dont le code contient ses propres données d'exemple (noms, adresses) : tant qu'elles
  sont remplacées, ses pages restent affichées telles qu'à la capture (limite connue, section 9).

Rien de nouveau à vérifier à la main : c'est mesuré sur de vrais sites (`docs/tech/extension-vrais-sites.md`).

## Nouveau depuis la 0.4.10

- **Vidéo : extension mise à jour pendant un enregistrement.** Comme dans les deux autres modes, la barre ne reste
  plus affichée sans répondre : une carte dit « L'enregistrement s'est arrêté », que ce qui a été filmé est gardé,
  et où le retrouver (l'icône TutoClick). Pendant le décompte, elle dit que rien n'a encore été filmé.

Ce cas ne se provoque pas à la main (c'est Chrome qui met l'extension à jour) : il est couvert par les tests
automatiques. Le point 7.20 vérifie la vidéo retrouvée.

## Nouveau depuis la 0.4.9

Trois retouches de l'écran de vérification des captures d'écran :

- **Capture guidée.** Les captures qui remplissent une étape « À capturer » de la démo n'ont pas de bouton
  « Retirer » (leur rang compte). Celles prises en plus, après la dernière étape à remplir, en ont un.
- **Étape trop lourde.** Le message dit « Retirez-la » (le bouton s'appelle « Retirer »), et « Envoyer » attend
  qu'elle soit retirée ; en capture guidée, il dit de refaire sa capture.
- Rien d'autre ne change : tout ce qu'apportait la 0.4.9 est rappelé ci-dessous.

À vérifier à la main : le point 7.25.

## Nouveau depuis la 0.4.8

La 0.4.9 vient d'un passage « tout va mal » : ce que vous voyez quand quelque chose casse pendant une capture ou
un envoi. La règle : rien ne se perd en silence, un message dit ce qui s'est passé, et vous reprenez sans tout
refaire. Ce qui s'ajoute :

- **Vidéo : une donnée déjà à l'écran au début est bien proposée au flou.** Une adresse e-mail ou un nom visible
  avant le début de l'enregistrement, sur une page qui ne bougeait pas, pouvait ne pas apparaître à la vérification.
  Elle y figure maintenant, comme une donnée apparue pendant une pause.
- **Vidéo interrompue retrouvée.** Si Chrome se ferme ou si l'extension se met à jour pendant un enregistrement, ce
  qui a été filmé est gardé dans le navigateur. À la réouverture, le popup le propose (« Une capture n'a pas été
  envoyée · Vidéo »). La dernière seconde peut manquer.
- **Extension mise à jour pendant une capture.** La barre ne reste plus affichée sans répondre : une carte dit « La
  capture s'est arrêtée », que vos étapes sont gardées, et où les retrouver.
- **Envoi refusé : la cause est dite.** Session expirée (bouton « Se reconnecter », puis « Reprendre l'envoi »),
  droits retirés sur l'espace (« Choisir un autre espace » si vous en avez un autre), limite d'étapes de votre offre
  (dite avant l'envoi, avec le nombre d'étapes à retirer), étape trop lourde (elle est nommée), panne du serveur
  (« Réessayer »). Dans tous les cas, vos captures restent dans le navigateur.
- **« Retirer » une capture à l'écran de vérification.** En captures d'écran, chaque ligne de « Captures · n » a un
  bouton « Retirer » ; « Annuler » reste proposé 6 secondes.
- **Détection des noms améliorée** (changement fait dans l'application, repris par l'extension) : les noms avec
  accent ou apostrophe sont mieux reconnus, et des mots techniques ne sont plus pris pour des noms.

À vérifier à la main : les points 7.19 à 7.24.

## Nouveau depuis la 0.4.6

La 0.4.8 remplace la 0.4.6, dernière version transmise, et contient tout ce qu'elle apportait (rappelé plus
bas). La 0.4.7 n'a pas été transmise : un essai sur de vrais sites y a montré un défaut, corrigé ici (un clic
sur un lien de menu, sur une page longue, ne donnait pas d'étape). Ce qui s'ajoute :

- **Une étape garde toujours l'image de la bonne page.** En captures d'écran, après un clic rapide sur un lien,
  une étape pouvait garder l'image de la page suivante. Ce n'est plus possible : si la page a changé avant
  l'image, l'étape n'est pas gardée et la barre le dit (« La page a changé avant l'image. Revenez à la page
  précédente et refaites le clic. », avec l'adresse de la page).
- **Clics rapprochés mieux pris.** Deux clics à moins d'une seconde d'écart sont capturés tout de suite. Chrome
  limite toujours à deux images par seconde : un troisième clic très rapide peut attendre.
- **Popup avec plusieurs espaces.** L'accueil montre l'espace actif (« Espace : Acme ») ; un clic dessus ouvre
  le choix de l'espace. Avec beaucoup d'espaces, la liste défile dans le menu et « Se déconnecter » reste
  accessible. Un nom long tient sur une ligne.
- **Envoi automatique plus clair.** Quand aucune donnée n'est repérée, l'envoi part seul : l'écran de
  vérification le dit (« l'envoi a commencé »), ses outils sont inactifs, et « Arrêter l'envoi » l'arrête après
  l'image en cours. « Reprendre l'envoi » repart d'où il s'était arrêté.
- **Vérification HTML : une ligne par colonne de tableau.** À partir de 21 données repérées dans une même
  colonne, une seule ligne les présente (« 503 valeurs de la colonne « Name » »), avec « Tout garder » (après
  confirmation), « Tout retirer » et « Voir les 503 valeurs ». Par défaut tout reste remplacé.

À vérifier à la main : les points 7.15 à 7.18.

## Pour mémoire : ajouté par la 0.4.6

La 0.4.6 avait remplacé la 0.4.5 (vidéos et cartes intégrées gardées, encart « Lire la vidéo », fond uni pour les
vidéos de décor : point 5.6) et ajouté :

- **Des copies HTML complètes sur les applications lentes.** La barre attend que la page ait fini de charger
  ses données avant de la copier. Pendant ce temps elle affiche qu'elle copie : attendez la fin avant de
  cliquer.
- **Page non copiée, dite tout de suite.** Si vous cliquez avant la fin de la copie, la page quittée n'est pas
  dans la démo. Une carte « La page précédente n'a pas été copiée » le dit sur la page suivante, et l'écran de
  vérification le rappelle (« Une page manque juste avant »).
- **Une donnée masquée ne revient pas par la version rejouée.** En HTML et en Sandbox, si une donnée
  personnelle remplacée reste lisible dans le code de la page, cette page s'affiche telle qu'à la capture
  (copie fixe), sans ses scripts. Le bilan le dit : « gardés pour 3 pages sur 4 : les autres s'afficheront
  telles qu'à la capture ».
- **Capture d'un autre compte : plus clair.** La carte s'appelle « Capture d'un autre compte », propose
  « Changer de compte » et « Supprimer », et disparaît dès que vous vous déconnectez.
- **Lecteurs d'écran.** Les annonces de la barre (nouvel onglet, étape capturée) ne se perdent plus quand
  deux arrivent à la suite.

- **Cartes de la barre plus nettes.** Une carte sans image montre son icône seule, sans bloc gris vide. Une
  seule carte ou bulle s'affiche à la fois au-dessus de la barre. En barre réduite, le bouton d'une carte passe
  sous son texte quand la place manque. Dans la carte « Toutes les étapes sont capturées », le seul bouton plein
  reste le « Terminer » de la barre.

- **Envoi plus lisible (0.4.37).** Un Sandbox dont certaines pages du site n'ont pas été ajoutées s'envoie de
  nouveau (il échouait à chaque essai). Pendant l'envoi, une fine jauge avance en haut de la barre du bas. Si
  l'envoi échoue, le message s'affiche à côté du bouton, qui devient « Réessayer ». « Vérifier avant l'envoi »
  montre tout de suite la forme de la page, puis son contenu, sans saut. Dans la barre de capture, le trait
  vertical a disparu : un espace sépare l'état des boutons Pause et Terminer.

Points à vérifier à la main pour ces ajouts : 5.7, 5.8, 5.9, 7.7, 7.12 et 7.13.

## Notes de version (pour la fiche du Chrome Web Store)

Texte en français simple, à coller tel quel dans « Nouveautés » :

> **Version 0.4.37**
>
> Rien ne se perd en silence :
>
> - Si Chrome se ferme pendant un enregistrement vidéo, ce qui a été filmé est gardé et proposé à la
>   réouverture.
> - Quand un envoi est refusé, TutoClick dit pourquoi (session expirée, droits, limite d'étapes, étape trop
>   lourde) et vos captures restent dans le navigateur.
> - À l'écran de vérification, vous pouvez retirer une capture.
> - En vidéo, les données personnelles visibles dès le début sont bien proposées au flou.
>
> Plus fiable sur les vrais sites :
>
> - La barre de capture revient tout de suite quand vous changez de page, même sur un site lent. Vos
>   clics ne se perdent plus pendant le chargement.
> - Si une étape n'a pas pu être capturée, TutoClick vous le dit aussitôt. Rien ne se perd en silence.
> - En captures d'écran et en vidéo, les clics faits dans un cadre du même site sont pris en compte. Pour
>   un cadre d'un autre site, la barre vous prévient.
> - Les copies HTML et les Sandbox sont plus fidèles : menus, boutons et réglages des sites modernes y
>   apparaissent comme sur le site, cases cochées et listes comprises.
> - Les cartes (plans à tuiles) sont copiées comme sur le site.
> - Une vidéo (YouTube, Vimeo, Loom) ou une carte (Google Maps, OpenStreetMap) intégrée à la page reste à sa
>   place dans la copie HTML. La vidéo se lance d'un clic sur « Lire la vidéo ».
> - Ce qu'un site affiche dans un cadre de son propre site (éditeur de texte, graphique, formulaire) est
>   maintenant dans la copie HTML.
> - La copie HTML ne masque plus l'en-tête, les menus ou les boutons d'un site qui a une feuille de style
>   pour l'impression, et elle est beaucoup plus rapide sur les sites riches en icônes.
> - Si la connexion coupe pendant un envoi, « Envoyer » reprend là où il s'était arrêté : plus de démo en
>   double.
> - Si vous fermez le navigateur avant d'avoir envoyé, TutoClick vous propose au retour de reprendre
>   l'envoi ou de supprimer la capture. Rien n'est effacé sans vous le demander.
> - Si la démo où vous ajoutez des étapes a été supprimée entre-temps, TutoClick vous le dit avant d'envoyer
>   quoi que ce soit. Vos captures restent dans le navigateur.
> - Une capture d'écran garde toujours l'image de la page où vous avez cliqué. Si la page a changé trop vite,
>   TutoClick vous le dit et vous indique où revenir.
> - Deux clics rapprochés sont capturés sans attendre.
> - Sur une application lente, la copie HTML attend que la page ait fini de charger ses données. Si vous
>   cliquez trop tôt, TutoClick vous dit quelle page n'a pas été copiée.
> - La copie HTML d'une page avec un très grand tableau ne reste plus bloquée de longues secondes.
> - Dans une copie HTML, un agenda ou un tableau s'ouvre là où vous l'aviez fait défiler, et non plus
>   tout en haut.
> - Les étapes portent de meilleurs noms dans les logiciels métier : un menu réduit à ses icônes donne
>   le nom du menu, et une flèche ou un code technique ne sert plus de nom d'étape.
>
> Plus clair :
>
> - Sur l'écran de connexion : « Mot de passe oublié ? », et la marche à suivre si vous vous êtes inscrit
>   avec Google.
> - Si votre adresse n'est pas encore confirmée, vous pouvez renvoyer l'e-mail de confirmation.
> - Quand un envoi échoue faute de connexion, TutoClick vous dit que vos captures sont gardées.
> - Les messages d'erreur sont en français et disent quoi faire.
> - Avec plusieurs espaces, le popup montre l'espace actif, et le menu reste utilisable avec une longue liste
>   d'espaces.
> - Le mode HTML s'appelle maintenant « Page interactive ». Chaque mode dit quand le choisir.
> - Rien ne part sans votre clic sur « Envoyer » : même sans donnée personnelle repérée, la vérification attend.
> - En vidéo, votre voix est enregistrée sans réglage. Si Chrome refuse le micro, TutoClick le dit.
> - À l'écran de vérification d'une copie HTML, les données d'une même colonne de tableau tiennent en une
>   ligne : « Tout garder » ou « Tout retirer » d'un clic.
> - Juste après la connexion, le menu affiche le bon nombre de membres de chaque espace.
> - La barre s'adapte aux fenêtres étroites sans rien couper.
> - L'écran de vérification distingue ce qui est visible dans vos pages de ce qui est remplacé par
>   précaution dans les données chargées par le site.
> - Avant une copie HTML, TutoClick rappelle d'accepter les cookies et de fermer les fenêtres ouvertes.
> - La barre de capture se réduit en une petite pastille, d'un clic, quand elle gêne en bas de la page.
>   La capture continue.
> - En copie HTML, la barre explique qu'une étape est un nouvel écran, et vous prévient quand un clic
>   n'a rien ajouté.
> - Les étapes et les repères vidéo ont toujours un nom lisible (« Sign in », « Cliquez sur ce bouton »,
>   « Clic 3 »).
> - Le bouton d'envoi dit « Envoyer » quand rien n'est à masquer, « Masquer et envoyer » sinon.
>
> Vos données restent protégées : les données personnelles repérées sont remplacées ou masquées avant
> tout envoi, et le texte tapé dans un champ n'est jamais copié. Un mot de passe ou une adresse e-mail
> qu'un site écrit dans l'adresse de la page n'est plus enregistré avec l'étape.
>
> Sécurité renforcée dans cette version :
>
> - Une donnée personnelle remplacée dans une page ne peut plus réapparaître dans sa version rejouée : si
>   elle reste dans le code de la page, la page s'affiche telle qu'à la capture.
> - Sur un ordinateur partagé, une capture pas encore envoyée n'est visible que par le compte qui l'a faite.
>   Un autre compte est seulement prévenu qu'elle existe, et doit confirmer avant de la supprimer.
> - Votre session n'est plus accessible depuis les pages que vous visitez.
> - Après « Se déconnecter », l'extension ne garde plus aucun repère de votre compte.
>
> Cette version ne demande aucune autorisation de plus.

Pour mémoire aussi, la 0.4.5 avait ajouté les vidéos et les cartes intégrées gardées dans les copies HTML. La 0.4.4 avait ajouté à la version de travail 0.4.3 : l'ajout à une démo supprimée, le nombre de membres
juste après la connexion, et les trois points de sécurité (revue du 24 décembre,
`docs/tech/extension-securite.md`). Deux nouveautés sont dans le code mais **éteintes** dans ce paquet, parce
qu'elles attendent leur partie du lecteur : les scripts chargés à la demande et les cadres du même site dans les
démos rejouées (`docs/tech/extension-vrais-sites.md`, L23 et L20).

## Avant de commencer

- Un ordinateur avec Google Chrome, un micro et, si possible, une webcam.
- L'extension TutoClick en version 0.4.37, installée et épinglée comme expliqué ci-dessus.
- Votre compte TutoClick, dans un espace réservé aux essais (créez un espace « Essais » si besoin).
  N'utilisez pas de données réelles de clients pendant ces essais.
- Trois sites ouverts dans des onglets : une page de Wikipédia, un site d'actualité (avec publicités et
  bandeau de cookies), et une application où l'on se connecte (par exemple votre propre outil de test).

- Un réglage à contrôler une fois, pour « Se connecter avec TutoClick » : dans Supabase > Authentication >
  e-mails, la durée des liens doit être de **3600 s**. Si la valeur est différente, prévenez l'équipe (on
  règle alors `AUTH_LINK_TTL_SECONDS` sur la fonction `extension-connect`).

## 1. Ouvrir le popup et se connecter

| N°  | À faire                                                  | Résultat attendu                                                                                              |
| --- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1.1 | Sur la page de Wikipédia, cliquez sur l'icône TutoClick. | Le popup s'ouvre. Il affiche la connexion, ou directement les 4 modes si vous êtes déjà connecté.             |
| 1.2 | Connectez-vous.                                          | Les 4 modes s'affichent : Captures d'écran, HTML, Sandbox, Vidéo. Une ligne dit « Sur … · fr.wikipedia.org ». |
| 1.3 | Ouvrez un nouvel onglet vide de Chrome, puis le popup.   | Un bandeau dit « Cette page ne peut pas être capturée ». Les 4 modes sont grisés.                             |
| 1.4 | Ouvrez un fichier PDF dans Chrome, puis le popup.        | Même bandeau, modes grisés. La ligne du haut donne le nom du fichier, pas l'adresse entière.                  |

## 2. L'autorisation de Chrome (premier démarrage sur un site)

| N°  | À faire                                                                                                      | Résultat attendu                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 | Sur Wikipédia, choisissez « Captures d'écran », puis « Démarrer la capture ».                                | Un encart « La capture n'a pas encore démarré » explique pourquoi Chrome demande une autorisation.                                  |
| 2.2 | Cliquez sur « Continuer », puis sur « Autoriser » dans la fenêtre de Chrome.                                 | La capture démarre **toute seule**, sans recliquer sur « Démarrer ». La barre TutoClick apparaît en bas de la page.                 |
| 2.3 | Terminez, puis recommencez sur un **autre** site et choisissez cette fois « Capturer seulement cette page ». | La capture démarre sur cette page. Si vous cliquez sur un lien vers une autre page, la capture ne suit pas, et le popup l'explique. |
| 2.4 | Recommencez sur un troisième site et **refusez** dans la fenêtre de Chrome.                                  | Un message « Chrome n'a pas donné l'autorisation » propose « Démarrer sur cette page ». Rien ne reste bloqué.                       |

Le point 2.3 est le plus important : aucun test automatique ne peut le prouver.

## 3. Captures d'écran

| N°  | À faire                                                                                                                           | Résultat attendu                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1 | Sur Wikipédia, démarrez. Cliquez sur un titre, un paragraphe, puis un lien vers un autre article.                                 | À chaque clic, une petite carte « Étape n capturée » apparaît au-dessus de la barre. Sur la nouvelle page, la barre revient en moins de deux secondes.                                          |
| 3.2 | Cliquez sur « Pause », cliquez dans la page, puis reprenez.                                                                       | En pause, le compteur d'étapes ne bouge pas. Après la reprise, il avance de nouveau.                                                                                                            |
| 3.3 | Dans la barre, choisissez « Élément », cliquez sur un bouton. Puis « Zone », tracez une zone, validez, cliquez dedans.            | Aucune erreur. À la vérification, la vignette montre le cadre autour de l'élément, puis la zone tracée.                                                                                         |
| 3.4 | Cliquez sur « Terminer ».                                                                                                         | Si des données personnelles sont repérées, l'écran « Vérifier les données avant l'envoi » s'ouvre. Sinon, la barre affiche « Envoi des étapes… » et la démo s'ouvre dans TutoClick.             |
| 3.5 | Regardez chaque image dans l'éditeur.                                                                                             | Chaque image montre la page **au moment du clic**, nette, sans la barre TutoClick ni la carte.                                                                                                  |
| 3.6 | Sur le site d'actualité, démarrez et cliquez sur « Accepter » du bandeau de cookies. Terminez et regardez l'image de cette étape. | L'image devrait montrer la page **avec** le bandeau. Si elle montre la page sans le bandeau, notez-le : c'est le seul défaut connu non confirmé (il n'apparaît que sur des pages très lourdes). |
| 3.7 | Sur le site d'actualité, cliquez sur un article, puis tout de suite sur son titre pendant que la page finit de charger.           | Le clic est capturé. Si une étape est manquée, une carte orange le dit : « La dernière étape n'a pas été capturée ». Jamais de silence.                                                         |

## 4. Ajouter à une démo et capture guidée

| N°  | À faire                                                                                                                       | Résultat attendu                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1 | Dans le popup, cliquez sur « Changer », choisissez « Ajouter à une démo » et une démo existante. Faites 2 captures, terminez. | La vérification dit « Destination : ajout à « … », à la fin » et le bouton « Masquer et ajouter 2 étapes ». Dans l'éditeur, les 2 étapes sont à la fin de la démo choisie. |
| 4.2 | Choisissez une démo qui a des étapes « À capturer ». Démarrez.                                                                | La barre affiche « 1 / n · titre de l'étape ». Après la dernière, une carte verte dit « Toutes les étapes sont capturées ».                                                |

## 5. HTML et Sandbox

| N°  | À faire                                                                                                                                       | Résultat attendu                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 | Ouvrez la vue « HTML » ou « Sandbox » du popup.                                                                                               | Une ligne d'aide dit d'accepter les cookies et de fermer les fenêtres avant de démarrer.                                                                                                    |
| 5.2 | Sur le site d'actualité, acceptez d'abord les cookies, puis démarrez en « Sandbox ». Cliquez sur un article. Terminez.                        | L'écran « Vérifier avant l'envoi » annonce 2 pages. Le nombre de « données personnelles » reste raisonnable ; les valeurs des données chargées par la page sont dites sur une ligne à part. |
| 5.3 | Envoyez, puis ouvrez la démo dans l'éditeur et dans l'aperçu.                                                                                 | Les pages ressemblent au site : mise en page, images, menus. Rien ne se charge depuis Internet (coupez le réseau pour le vérifier si vous voulez).                                          |
| 5.4 | Sur une page qui a des cases cochées ou une liste déroulante, faites une copie HTML.                                                          | Dans la copie, les cases et la liste sont dans le même état que sur le site. Aucun texte que vous avez tapé dans un champ n'y figure.                                                       |
| 5.5 | Dans votre application de test, connectez-vous **pendant** une capture HTML, avec un identifiant d'essai, jamais le mot de passe d'un client. | Le mot de passe n'apparaît nulle part : ni dans l'écran de vérification, ni dans la démo.                                                                                                   |
| 5.6 | Sur une page qui contient une vidéo YouTube et une carte Google Maps intégrées (une page « Contact » ou une page d'aide, par exemple), faites une copie HTML. Envoyez, puis ouvrez la démo dans l'aperçu. | La vidéo est à sa place, sous la forme d'un encart gris « Vidéo YouTube · Lire la vidéo » ; un clic l'ouvre par-dessus la page et elle se lit. La carte s'affiche à sa place. Une publicité ou un autre cadre d'un autre site reste absent. |
| 5.7 | Dans une application qui met une à deux secondes à afficher ses données (un tableau de bord, une liste), démarrez en « HTML ». Cliquez sur un menu, **attendez que la barre ait fini de copier**, puis cliquez sur un autre. Terminez et envoyez. | Chaque page de la démo montre ses données (tableau rempli, graphiques), pas une page vide ni des cadres gris de chargement. |
| 5.8 | Même application, en « HTML ». Cliquez sur un menu puis, **tout de suite, sans attendre**, sur un autre. | Sur la page d'arrivée, une carte dit « La page précédente n'a pas été copiée », avec l'adresse de la page et « Compris ». À l'écran de vérification, le bilan dit « 1 page n'a pas été copiée » et la page suivante porte « Une page manque juste avant » ; « Pourquoi ? » l'explique. |
| 5.9 | En « Sandbox », sur une page qui affiche un nom ou une adresse e-mail d'essai dans un tableau, terminez sans rien « Garder » à l'écran de vérification. Lisez la case des scripts du bilan, envoyez, ouvrez l'aperçu. | Si la donnée reste dans le code de la page, la case dit « gardés pour … pages sur … : les autres s'afficheront telles qu'à la capture » (ou « les pages s'afficheront telles qu'à la capture »). Dans l'aperçu, la donnée d'origine n'apparaît nulle part ; la page concernée est fixe (ses menus ne réagissent pas). |

## 6. Vidéo

| N°  | À faire                                                                                                              | Résultat attendu                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1 | Choisissez « Vidéo », activez « Micro », démarrez.                                                                   | Chrome demande le micro la première fois. Après « Autoriser », un compte à rebours de 3 secondes, puis l'enregistrement commence.              |
| 6.2 | Parlez, cliquez sur 3 éléments, mettez en pause 5 secondes, reprenez, terminez.                                      | La barre affiche le chronomètre et « 3 clics ». En pause, elle dit que rien n'est enregistré.                                          |
| 6.3 | Sur l'écran « Vérifier la vidéo », lisez la vidéo.                                                                   | L'image est **celle de l'onglet** (pas un écran noir), à la bonne taille, sans la barre TutoClick. On entend votre voix. La pause n'y est pas. |
| 6.4 | Recommencez avec la webcam et « Son de l'onglet » sur une page qui joue du son.                                      | La pastille de la webcam est dans la vidéo ; le son de la page s'entend avec votre voix.                                                       |
| 6.5 | Refusez le micro dans la fenêtre de Chrome.                                                                          | Un message clair propose de continuer sans micro ou de l'autoriser. Rien ne reste bloqué.                                                      |
| 6.6 | Ouvrez une page qui affiche un nom et une adresse fictifs (par exemple jean.dupont@exemple.example), puis filmez-la. | Le nom et l'adresse sont listés dans « Zones masquées » et couverts d'un pavé gris dans la vidéo.                                                              |

Le point 6.3 est important : les tests automatiques utilisent une fausse image, jamais la vraie vidéo
d'un onglet.

## 7. Cas particuliers

| N°  | À faire                                                                                                            | Résultat attendu                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7.1 | Pendant une capture d'écran, cliquez dans une vidéo ou une carte intégrée d'un autre site (YouTube, Google Maps).  | Une carte dit « Les clics dans ce cadre ne sont pas capturés », puis « Cliquez à côté du cadre pour garder l'écran. ». Elle n'apparaît qu'une fois par cadre.                                                 |
| 7.2 | Activez « Suivre les nouveaux onglets », démarrez, cliquez sur un lien qui ouvre un nouvel onglet, cliquez dedans. | La barre apparaît dans le nouvel onglet avec « Onglet 2 », et le clic y est capturé.                                                                                                                          |
| 7.3 | Réduisez la fenêtre de Chrome à environ un tiers de l'écran pendant une capture.                                   | La barre reste entière et lisible ; les libellés se raccourcissent, rien n'est coupé.                                                                                                                         |
| 7.4 | Passez Chrome en thème sombre, ouvrez le popup et démarrez une capture.                                            | Popup, barre et cartes sont lisibles en sombre.                                                                                                                                                               |
| 7.5 | Pendant une capture, fermez l'onglet capturé.                                                                      | La capture s'arrête proprement, sans message d'erreur technique. Si des étapes ont été prises, l'écran de vérification s'ouvre pour les envoyer.                                                              |
| 7.6 | Coupez le réseau juste avant « Envoyer ».                                                                          | Un message en français dit que l'envoi a échoué (jamais un texte technique en anglais). Vos captures ne sont pas perdues : l'écran de vérification reste ouvert et l'envoi repart quand le réseau est revenu. |

| 7.7 | Pendant une capture, cliquez sur le chevron à droite de « Terminer » (« Réduire la barre »). Cliquez dans la page, changez de page, puis cliquez sur la pastille. | La barre devient une pastille ronde en bas à droite, avec un point rouge et le nombre d'étapes. Le nombre monte à chaque clic. Elle reste réduite sur la page suivante. En barre réduite, la carte « Étape capturée » s'affiche au-dessus de la pastille, entière et lisible, son bouton à côté ou sous le texte. Un clic sur la pastille rouvre la barre entière. |
| 7.8 | En copie HTML, sur une page de documentation à onglets, cliquez sur deux onglets. | Au premier clic, une bulle dit « Même écran : rien de nouveau à copier. » et propose « Ajouter cette page ». Elle ne revient pas au second clic. |
| 7.9 | Dans votre application de test, envoyez un formulaire de recherche (l'adresse finit par `?q=…`), en capture d'écran. Dans l'éditeur, regardez l'adresse de l'étape. | L'adresse est celle de la page. Si elle contenait un mot de passe, un jeton ou une adresse e-mail, cette valeur est remplacée par `***`. |

| 7.10 | Faites une copie HTML d'une page de votre application qui contient une carte (plan) ou un éditeur de texte riche. Ouvrez la démo dans l'éditeur. | La carte est complète (pas d'images « accès bloqué »). Le texte de l'éditeur est là, avec sa mise en forme. |

| 7.12 | Faites une capture d'écran, fermez l'écran de vérification **sans envoyer**. Dans le popup, menu ⋯, « Se déconnecter ». Connectez-vous avec un **autre** compte d'essai. | Dès la déconnexion, la carte de la capture disparaît de l'écran de connexion. Avec le second compte, le popup affiche « Capture d'un autre compte », sans en montrer le titre ni le nombre d'étapes, et propose « Changer de compte » et « Supprimer ». Ne supprimez pas : cliquez sur « Changer de compte » et reconnectez-vous avec le premier compte. Il retrouve sa capture, avec « Vérifier et envoyer ». |
| 7.13 | Avec le second compte, sur la carte du point 7.12, cliquez sur « Supprimer ». | Une confirmation demande « Supprimer cette capture ? » et prévient qu'elle sera perdue pour l'autre compte. Après « Supprimer la capture », les 4 modes reviennent. |
| 7.14 | Choisissez « Ajouter à une démo » et une démo d'essai. Faites une capture, et laissez l'écran de vérification ouvert. Dans TutoClick, supprimez cette démo. Revenez à l'écran de vérification et envoyez. | Un message dit « Cette démo n'existe plus, ou vous ne pouvez plus la modifier. Rien n'a été envoyé : vos captures restent dans ce navigateur. ». Rien n'est ajouté nulle part. |
| 7.15 | En captures d'écran, dans une application à menu latéral dont la page est plus haute que la fenêtre (un tableau de bord, une liste longue) : cliquez sur trois entrées du menu, l'une après l'autre, en laissant chaque écran s'afficher. Puis, sur un site à plusieurs pages, cliquez sur un bouton et, aussitôt, sur un lien. Terminez et regardez chaque étape à l'écran de vérification. | Chaque clic du menu a donné une étape, et chaque étape montre l'écran où le clic a eu lieu, jamais le suivant. Si une étape manque après un clic très rapide, la barre l'a dit à l'arrivée : « La dernière étape n'a pas été capturée », « La page a changé avant l'image. Revenez à la page précédente et refaites le clic. », avec l'adresse de la page. Aucun clic ne disparaît sans que la barre le dise. |
| 7.16 | Avec un compte membre de plusieurs espaces, ouvrez le popup. Cliquez sur la ligne « Espace : … », choisissez un autre espace. | L'accueil montre « Espace : » suivi du nom de l'espace actif, avec un chevron. Le clic ouvre le menu sur l'espace actif. Après le choix, la ligne et la destination (« Dans … ») portent le nouvel espace. Avec plus de quatre espaces, la liste défile et « Se déconnecter » reste visible. |
| 7.17 | En captures d'écran, sur une page sans nom ni adresse e-mail, faites cinq ou six clics, puis « Terminer ». | L'onglet « Vérifier les données avant l'envoi » s'ouvre au premier plan et dit « Aucune donnée repérée. Vérifiez vos captures, puis envoyez-les. ». Rien ne part tant que vous n'avez pas cliqué sur « Envoyer ». Après le clic, le bouton compte les images envoyées, puis l'éditeur s'ouvre avec toutes les étapes. |
| 7.18 | En « HTML », sur une page avec un tableau d'au moins 21 lignes qui a une colonne de noms ou d'adresses e-mail d'essai. À l'écran de vérification, ouvrez « Données personnelles remplacées ». Cliquez sur « Voir les … valeurs », puis sur « Tout garder ». | Une seule ligne pour la colonne (« 25 valeurs de la colonne « Nom » »), « Remplacées ». « Voir les 25 valeurs » les montre une à une. « Tout garder » demande une confirmation, puis la ligne dit « Gardées ». Après l'envoi, la démo montre ces valeurs ; sans « Tout garder », elles restent remplacées. |
| 7.19 | En « Vidéo », sur une page fixe qui montre une adresse e-mail d'essai : démarrez, attendez la fin du décompte, ne touchez à rien pendant 5 secondes, puis « Terminer ». | À la vérification, l'adresse a sa ligne dans « Zones masquées », dès le début de la vidéo. |
| 7.20 | En « Vidéo », enregistrez 10 secondes, puis quittez Chrome sans « Terminer » (menu de Chrome, « Quitter »). Rouvrez Chrome et le popup. | Le popup propose « Une capture n'a pas été envoyée · Vidéo ». « Vérifier et envoyer » ouvre la vidéo, qui se lit. |
| 7.21 | En captures d'écran, faites trois clics, « Terminer ». À la vérification, dans « Captures · 3 », cliquez sur « Retirer » de la deuxième, puis sur « Annuler » dans le message. Retirez-la de nouveau et envoyez. | La capture part tout de suite, les suivantes sont renumérotées ; « Annuler » la remet à sa place ; la démo créée a deux étapes. |
| 7.22 | Faites une capture, laissez l'écran de vérification ouvert. Dans TutoClick (l'application), déconnectez-vous. Revenez à l'écran de vérification et envoyez. | Le bandeau dit « Votre session a expiré… » avec « Se reconnecter ». Après la connexion, il dit « Vous êtes reconnecté. » et le bouton « Reprendre l'envoi » envoie tout. |
| 7.23 | Avec un compte d'essai membre de deux espaces : démarrez une capture dans le premier. Avec un autre compte administrateur, retirez ce compte du premier espace. Terminez et envoyez. | Le bandeau dit que vous ne pouvez plus créer de démo dans cet espace et propose « Choisir un autre espace ». L'espace choisi, le bouton dit « Envoyer dans « … » » et la démo y est créée. |
| 7.24 | En « HTML », sur une page d'essai qui affiche « Élodie LEFÈVRE » (nom fictif). | À la vérification, ce nom figure dans « Données personnelles remplacées ». |
| 7.25 | Lancez une capture guidée sur une démo qui a deux étapes « À capturer ». Faites trois clics, puis « Terminer ». | À la vérification, seule la troisième capture (« Nouvelle étape ») a un bouton « Retirer ». |
| 7.26 | Dans Chrome, ouvrez `chrome://settings/appearance` et mettez « Zoom des pages » à 150 %. Ouvrez le popup, passez par l'accueil, « Captures d'écran », les réglages (roue dentée) et, déconnecté, la connexion. Remettez 100 % ensuite. | Le logo et les trois boutons du haut restent visibles, le bouton du bas (« Démarrer la capture », « Se connecter ») aussi. Seul le milieu défile, avec la molette ou les flèches. Le bas du milieu s'estompe tant qu'il reste du contenu. Aucune barre de défilement horizontale. |
| 7.27 | Sur un profil Chrome neuf (ou après avoir supprimé puis réinstallé l'extension) : installez l'extension. | Un onglet s'ouvre sur la page de TutoClick qui présente l'extension. Il ne se rouvre pas au redémarrage de Chrome. |
| 7.28 | Toujours sur ce profil neuf : « Vidéo », sans toucher aux réglages, « Démarrer l'enregistrement ». Acceptez le micro quand Chrome le demande. Parlez quelques secondes, terminez. | « Micro » était déjà activé. La vidéo démarre seule après l'accord. À la lecture dans « Vérifier la vidéo », on entend votre voix, et la page ne dit pas « Sans voix ». |
| 7.29 | Dans Chrome, bloquez le micro pour l'extension (icône à gauche de l'adresse d'une page de l'extension, ou `chrome://settings/content/microphone`). Ouvrez le popup, « Vidéo ». | Au-dessus du bouton : « Chrome bloque le micro pour TutoClick : la vidéo sera sans voix. » et « Autoriser le micro », qui ouvre les réglages de Chrome. La vidéo démarre quand même ; « Vérifier la vidéo » affiche « Sans voix ». |

### 7.11 « Se connecter avec TutoClick » avec Google, puis avec un lien reçu par e-mail

À faire quand le bouton « Se connecter avec TutoClick » est en ligne. Ces deux cas passent par de vrais
services (Google, e-mail) : les tests automatiques ne les couvrent pas.

1. Déconnecté de TutoClick, cliquez sur « Se connecter avec TutoClick » dans l'extension, puis
   connectez-vous avec Google. Vous devez revenir seul sur la question « Autoriser l'extension… », et
   l'extension doit être connectée après « Autoriser ».
2. Recommencez avec un lien de connexion reçu par e-mail, ouvert dans le même navigateur, en moins de
   5 minutes.

## 8. Ce qu'il est inutile de revérifier à la main

Ces points sont couverts par les tests automatiques, rejoués à chaque modification : la forme de la barre
à toutes les largeurs, les textes d'erreur en français, l'accessibilité (contrastes, lecteurs d'écran), les
permissions du manifeste, le floutage des données personnelles, l'envoi des étapes au bon endroit, et les
défauts corrigés aux lots 14 à 17 (`docs/tech/extension-vrais-sites.md`).

## 9. Limites connues, à ne pas signaler comme des défauts

- Dans une démo HTML ou un Sandbox, un changement **dans** la page (fenêtre fermée, glisser-déposer) ne
  crée pas de nouvelle page. Utilisez « Ajouter cette page » dans la barre pour garder un état précis.
- Sur une application d'une seule page, la démo rejouée montre le site, pas ce que vous y avez créé
  pendant la capture (par exemple une tâche ajoutée). Un correctif est prévu côté lecteur.
- En HTML et en Sandbox, sur un site dont les données d'exemple sont écrites dans son propre code, les pages
  s'affichent telles qu'à la capture (sans menus qui réagissent) tant que ces données sont remplacées. C'est
  voulu : « Garder » ces données à l'écran de vérification rend les pages de nouveau vivantes.
- Un clic dans un cadre d'un autre site n'est pas capturé (la barre le dit, point 7.1).
- Dans une copie HTML, le contenu d'un cadre (une page dans la page) venant d'un **autre** site n'est pas
  copié : sa place reste vide. Exceptions : les vidéos YouTube, Vimeo et Loom et les cartes Google Maps et
  OpenStreetMap, qui sont gardées (point 5.6). Les captures d'écran et la vidéo montrent tous les cadres. Un
  cadre du même site, lui, est copié.
- Une carte ou une vidéo gardée se charge depuis son site quand on ouvre la démo : sans Internet, sa place
  reste vide.
