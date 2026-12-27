# Extension 0.4.25 : le parcours d'un nouvel utilisateur — spec UX (27/12)

Source : le passage « nouvel utilisateur » fait par le dev extension sur la 0.4.24, demandé par le chef. Les identifiants P1-1, P2-1, etc. sont les siens.

Règles : textes en français, « e‑mail » avec le trait d'union insécable, icônes Lucide, en clair et en sombre, et au zoom de 125 % et 150 % (spec extension-popup-zoom).

## Dans la 0.4.25

### P1-1 — La première vidéo n'a pas de voix (décision du chef du 27/12 : micro ALLUMÉ par défaut)

**Constat.** La carte du mode dit « L’onglet filmé, avec votre voix », mais le micro était coupé par défaut.

**Décision.** Le micro est allumé par défaut. Un nouvel utilisateur attend sa voix, et une autorisation de Chrome est normale pour un outil d'enregistrement.

- **Carte « Vidéo » :** le sous-titre reste « L’onglet filmé, avec votre voix ».
- **Nom du réglage :** « Micro », avec son aide « Se coupe aussi dans la barre. ». Quand la personne coupe le micro elle-même, aucune ligne ne s'ajoute.
- **Choix mémorisé :** si la personne coupe « Enregistrer ma voix », le réglage reste coupé les fois suivantes, sur ce navigateur. S'il est rallumé, il reste allumé.
- **Avant la demande de Chrome**, tant que le micro est allumé et que Chrome n'a jamais donné sa réponse : une ligne au-dessus du bouton, en 12 px atténué, avec l'icône `mic`. « Au démarrage, Chrome va vous demander l’accès au micro. Acceptez pour enregistrer votre voix. »
- **Si Chrome refuse,** ou si le micro est bloqué :
  - l'enregistrement démarre quand même, sans voix ;
  - le popup, en capture, affiche une ligne d'information avec l'icône `mic-off` : « Chrome n’a pas donné l’accès au micro : la vidéo est enregistrée sans voix. » ;
  - au prochain affichage de la vue Vidéo, la ligne du bas devient « Chrome bloque le micro pour TutoClick : la vidéo sera sans voix. », suivie du bouton-lien « Autoriser le micro ». Ce lien ouvre les réglages du micro de Chrome pour TutoClick. Le réglage reste tel que la personne l'a choisi.
- **« Vérifier la vidéo »,** si la vidéo n'a pas de voix, quelle que soit la raison :
  - une pastille neutre « Sans voix », avec l'icône `mic-off`, à côté du titre ;
  - sous le titre : « Cette vidéo n’a pas de voix. Vous pourrez ajouter une voix off dans l’éditeur. » ;
  - rien ne bloque l'envoi.

### P2-1 et P3-6 — Les captures partent seules

**Constat.** Quand rien n'est repéré, l'envoi part tout seul, sans laisser le temps de retirer un clic raté. La vidéo et le HTML, eux, attendent « Envoyer ».

**Décision.** Rien ne part jamais sans un clic. Les trois modes se comportent de la même façon.

- **Captures sans donnée repérée :** la page « Vérifier les données avant l’envoi » s'affiche normalement, avec « Aucune donnée repérée. Vérifiez vos captures, puis envoyez-les. » et le bouton « Envoyer 4 captures ».
- **Légende des masques (P3-8) :** elle est masquée quand rien n'est détecté. Elle revient dès qu'une zone est ajoutée.

### P2-3 — Connexion

**Constat.** « Se connecter avec TutoClick » (bouton plein) et « Se connecter » (bouton en contour) se ressemblent trop. L'erreur « E-mail ? » est trop courte.

**Décision.**
- **Si le bouton « Se connecter avec TutoClick » est disponible** (l'extension ne peut pas savoir si une session existe) : il est le seul bouton principal. Le formulaire est replié derrière un bouton-lien, « Utiliser une autre adresse e‑mail ».
- **Sinon :** le formulaire seul, avec un seul bouton principal, « Se connecter ».
- **Erreurs,** sous le champ, reliées par `aria-describedby`, le champ en `aria-invalid` :
  - champ vide : « Saisissez votre adresse e‑mail. » ;
  - adresse incomplète : « Cette adresse e‑mail est incomplète. » ;
  - mot de passe vide : « Saisissez votre mot de passe. ».

### P2-4 — retiré

C'était une erreur de mesure. La barre apparaît 101 à 125 ms après « Démarrer la capture », sur 9 essais. Il n'y a rien à corriger.

### P2-5 — « 0 clic repéré » en vidéo

**Décision.** Le compteur est masqué à 0. Ensuite, il affiche « 3 clics ». Son nom accessible et son infobulle disent : « 3 clics enregistrés : ils serviront de repères dans la vidéo ».

### P2-8 — Bouton coupé pendant l'envoi HTML

**Décision,** à la demande du dev : un seul texte, dans le bouton, et plus de texte à côté.

- **Pendant la préparation :** « Préparation… », sans chiffre. La préparation est une seule étape, avant le premier fichier (réponse au dev, 27/12).
- **Pendant l'envoi :** « Envoi 1 sur 3… », puis « Envoi 2 sur 3… ». Le compte commence à 1, jamais à 0.
- **Le bouton :**
  - désactivé, avec `aria-busy` ;
  - sa largeur minimale est celle du texte le plus long, pour qu'il ne change pas de taille et ne se coupe jamais.
- **Lecteurs d'écran :** une zone `aria-live="polite"` annonce seulement le changement d'étape (« Préparation des pages », « Envoi des pages », « Envoi terminé »), pas chaque chiffre.

### P3-1 — « Données vérifiées » en bas du popup

**Décision.** Le texte devient « Vérification avant l’envoi », avec l'icône `shield-check`. Son infobulle dit : « Avant chaque envoi, vous vérifiez les données repérées et vous pouvez les masquer. »

### P3-7 — Après l'envoi, plus de lien vers la démo

**Décision.** Au retour sur l'accueil du popup, un encart de succès s'affiche : « Démo envoyée : Nouvelle démo · Ouvrir dans TutoClick ». Il disparaît à la capture suivante, ou avec sa croix « Fermer ».

### P2-2 — Page ouverte à la première installation (codée par le dev, gardée par le chef dans la 0.4.25)

**Décision UX.** On garde la page Extension de l'app (`#/extension`), et non l'article d'aide. Elle a déjà un état « Extension installée » qui convient mieux :
- le titre « L’extension est prête » ;
- les trois étapes ;
- « Lancer une capture » ;
- le lien vers l'article.

Conditions :
- la page s'ouvre **seulement à la première installation**, pas à une mise à jour ;
- elle affiche l'état « Extension installée » dès l'ouverture, sans passer par « Installer l’extension » ;
- si la personne n'est pas connectée, elle passe par la connexion puis revient sur cette page ;
- dans la 0.4.26, la ligne « Page HTML : … » de cette page suivra le nouveau nom, « Page interactive ».

### P2-6 — La webcam dans « Vérifier la vidéo » (codée par le dev, gardée par le chef dans la 0.4.25)

- **Texte,** sous le titre, avec l'icône `webcam` : « Webcam enregistrée : elle s’affichera dans un coin de la vidéo. Vous pourrez la déplacer ou la masquer dans l’éditeur. »
- **Si la vidéo n'a pas de voix,** les deux lignes se suivent : d'abord la voix, puis la webcam.

## Plus tard, avec raison

- **P2-7 et P2-10, le vocabulaire « HTML » et « Sandbox » et la vérification technique :** c'est une décision de produit sur les noms des modes. Je proposerai une spec à part au chef.
- **P2-9, l'attente de la capture HTML :** c'est une question de performance, à mesurer d'abord. Le message d'attente reste juste.
- **P2-11, le refus de Chrome en vidéo :** à confirmer d'abord sur un vrai Chrome.
- **P3-2, P3-3, P3-4, P3-5 :** retouches mineures, à regrouper avec le lot HTML et Sandbox.

## Recette attendue

- Une vidéo avec le micro refusé par Chrome : la ligne d'avant la demande, celle du refus, puis « Sans voix » à la vérification. Avec le micro coupé par la personne : « Sans voix » à la vérification seulement.
- Des captures sans donnée repérée : rien ne part sans « Envoyer », et la légende est masquée.
- La connexion dans les deux cas (session TutoClick ou non), avec les trois erreurs.
- L'envoi HTML sur réseau ralenti : un compteur toujours visible, et un bouton jamais coupé.
- Tout en clair et en sombre, à 100 %, 125 % et 150 %.

## 0.4.26 — Noms et sous-titres des modes (P2-7 et P2-10), proposition

**Validé par le chef le 27/12.**
- Le mode « HTML » est renommé, parce que le mot est du jargon.
- « Sandbox » garde son nom, puisque c'est aussi une page de l'app. C'est son sous-titre qui explique quand le choisir.
- Chaque sous-titre dit **quand** choisir le mode, pas comment il marche.

| Mode | Nom | Sous-titre |
| --- | --- | --- |
| Captures d'écran | Captures d’écran | Une image à chaque clic. Le plus simple pour un tutoriel pas à pas. |
| HTML | Page interactive | La vraie page, nette et cliquable. Pour montrer un écran dans le détail. |
| Vidéo | Vidéo | L’onglet filmé, avec votre voix. Pour une démonstration commentée. |
| Sandbox | Sandbox | Des pages à explorer librement, sans parcours imposé. Pour faire essayer le logiciel. |

**Vérification d'une page interactive (P2-7).**
- **Le résumé en trois chiffres reste en tête.** Il est bien compris.
- **Les détails techniques sont repliés** derrière « Détails techniques », un bouton qui se déplie : scripts rejoués, réponses du site, liens vers d'autres sites. Ils restent consultables.
- **Le choix « Démo HTML / Sandbox » devient « Page interactive / Sandbox »,** avec une ligne d'aide sous chaque option :
  - « Page interactive : le visiteur suit vos étapes. » ;
  - « Sandbox : le visiteur explore librement les pages capturées. ».
- **Dans l'app,** le badge « HTML » des cartes de démo devient « Page interactive », pour garder le même mot partout. C'est au dev principal, avec le même lot.
- **Dans l'app, tout le vocabulaire suit** (accord du 27/12 avec le dev principal, même lot) :

| Endroit | Avant | Après |
| --- | --- | --- |
| Badge des cartes, filtre « Type » | HTML | Page interactive |
| Nom long (infobulle, listes, Nouvelle démo) | Démo HTML | Page interactive |
| Titre de la fenêtre | Nouvelle démo HTML | Nouvelle page interactive |
| Carte de « Nouvelle démo » | De vraies pages HTML : textes et données modifiables, nettes sur tous les écrans. | De vraies pages : textes et données modifiables, nettes sur tous les écrans. |
| Aide de la source | Capturez les pages en mode HTML : le type « Démo HTML » est prérempli à la vérification. | Capturez en mode « Page interactive » : ce type est prérempli à la vérification. |
| Même aide, Sandbox | Capturez les pages en mode HTML : le type « Sandbox »… | Capturez en mode « Sandbox » : ce type est prérempli à la vérification. |
| Modèles vides | Aucun modèle de démo HTML pour l'instant. | Aucun modèle de page interactive pour l'instant. |
| « Capturer de nouvelles étapes » | HTML ; « HTML indisponible : … » | Page interactive ; « Page interactive indisponible : … » |
| Article d'aide « Démo HTML et Sandbox » | Démo HTML, mode HTML | « Page interactive et Sandbox » |

- **Gardent « HTML »** : Intégrer et le journal des téléchargements (c'est le format du fichier). Le réglage « Captures HTML » de Paramètres › Sécurité garde aussi son nom, car il couvre les deux modes. Son aide le dit : « Concerne les modes Page interactive et Sandbox de l’extension. »

**Précisions pour le dev extension (27/12).**
- **Vérification, ce qui reste visible :** le résumé en trois chiffres (case « scripts rejoués » comprise), « Pages copiées » et « Données personnelles remplacées ».
- **Sous « Détails techniques » :** Réponses du site, Formulaires, Contenus d'autres sites, Liens vers d'autres sites (avec « Liens ignorés par sécurité »).
- **Quand un lien ou un contenu d'un autre site a été désactivé** (« Garder » possible), une ligne reste visible au-dessus du bouton : « 2 liens et 1 contenu d’autres sites sont désactivés. Vous pouvez les garder dans les détails techniques. » Sans cela, rien ne l'annonce.
- **Bouton « Détails techniques » :**
  - replié à chaque ouverture, sans compteur ;
  - icône `chevron-down`, avec `aria-expanded` ;
  - placé après les cartes visibles, avant « Le serveur applique les mêmes règles à l’envoi. ».
- **Choix du type :** une seule ligne d'aide sous le sélecteur, qui change avec l'option choisie. Elle est reliée au sélecteur par `aria-describedby`, sans annonce `aria-live`.
- **Le mot « HTML » ailleurs dans l'extension :**

| Endroit | Avant | Après |
| --- | --- | --- |
| Barre de capture | HTML | « Page interactive » ; si la place manque, l'icône `code` seule, avec « Page interactive » comme nom accessible et en infobulle. Jamais tronqué. |
| Encart du premier démarrage | Avant votre première capture HTML | Avant votre première page interactive |
| Bouton | Démarrer la capture HTML | Démarrer la capture (le titre de la vue dit déjà le mode) |
| État | Capture HTML en cours | Capture en cours · Page interactive |
| Titre de la vérification | Vérification de la capture HTML | Vérification de la page interactive |
| Réglages | Suivre les nouveaux onglets — Captures et HTML. | Suivre les nouveaux onglets — Captures d’écran et pages interactives. |
| Notes de version | — | « Le mode HTML s’appelle maintenant « Page interactive ». Chaque mode dit quand le choisir. » |
| Fiche du Chrome Web Store | HTML | Les quatre noms du tableau des modes ; le texte est soumis au chef avant publication. |
