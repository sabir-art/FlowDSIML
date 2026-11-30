# Plan de recette réelle : déclencheurs de l'état Mouvement de l'orbe v4

Préparé le 30/11, avant la livraison. Le client jugera en ligne ; cette recette vérifie avant lui que chaque déclencheur s'allume sur un vrai événement, et seulement sur celui-là.

**Référence** : `docs/ux/propositions/orbe-v4-integration/mouvement/proposition.md`. Ce sont les déclencheurs recommandés :
- **lecteur** : le changement d'écran (étape suivante ou précédente, page du Sandbox) ;
- **assistant** : le moment où il applique ses changements à la démo ;
- ~~**voix off** : « Générer toute la démo »~~ : retiré le 30/11. Ce bouton n'existe pas dans le produit (génération étape par étape) ; ce sera une future fonction, avec sa spec.

## Banc

- `claude/dev-mvp` à la pointe livrée ; app et lecteur lancés comme en CI ; faux backend, données fictives.
- Chromium à 1280 × 800 et à 390 px, en clair et en sombre, puis en mouvement réduit.
- **Mesure de l'état** :
  - un `MutationObserver` sur l'attribut `data-state` de l'orbe note chaque changement d'état avec son instant (`performance.now()`) ;
  - j'en tire la suite des états et la durée de chacun ;
  - la sonde du moteur (`probe()`) donne le déplacement et l'inclinaison.
- **Pour le client** : une courte vidéo réelle de chaque déclencheur (enregistrement Playwright, 1280 × 800, en clair), avec l'état écrit en sous-titre.

## Points à vérifier (un VERT ou un ROUGE chacun)

| # | Point | Comment je mesure | VERT si |
| --- | --- | --- | --- |
| 1 | **Lecteur : étape suivante** | Voix lancée à l'étape 1, puis « Suivant » (clic, flèche du clavier et touche) | Parole, puis Mouvement pendant la transition, puis l'état de l'étape 2 : Parole si la voix démarre seule, Arrêt sinon. Mouvement dure **de 0,6 à 4 s**. La voix de l'étape 1 est coupée quand Mouvement commence. |
| 2 | **Lecteur : étape précédente** | « Précédent », depuis l'étape 2 | Même suite qu'au point 1. |
| 3 | **Lecteur : page du Sandbox** | Clic sur un lien relié à une autre page, dans une démo Sandbox | Mouvement pendant le changement de page, puis retour à l'état suivant. Rien pour un lien sans page, qui garde le message « Page non disponible ». |
| 4 | **Lecteur : pas de Mouvement sans changement d'écran** | Pause, reprise, sous-titres (C), plein écran, langue, survol de l'orbe | Aucun Mouvement. |
| 5 | **Lecteur : glissement et écart automatique** | Glisser l'orbe ; zone cliquable passant sous l'orbe | Toujours Mouvement, comme au lot 1 (non-régression). |
| 6 | **Assistant : application des changements** | Proposition de l'assistant, puis « Appliquer » | Mouvement du clic jusqu'à l'enregistrement (de 0,6 à 4 s), puis Arrêt. « Ignorer » ne déclenche rien. |
| 7 | **Assistant : pas de confusion** | Envoi d'un message, réponse, lecture des étapes | Réception, puis Réflexion, puis Recherche (si l'API la signale), puis Parole. **Jamais Mouvement** sans « Appliquer ». |
| ~~8~~ | ~~**Voix off : « Générer toute la démo »** | Lancer la génération sur une démo de 3 étapes | Pour chaque étape, Réflexion pendant la génération, puis Mouvement au passage à l'étape suivante. Arrêt à la fin. Dans la suite d'états : 2 Mouvements pour 3 étapes. |
| ~~9~~ | ~~**Voix off : pas de Mouvement pour un clic de l'auteur** | Changer d'étape à la main, panneau Voix off ouvert | Aucun Mouvement. |
| 10 | **Durée** | Tous les Mouvements mesurés | Entre 0,6 et 4 s ; jamais coupé net (la transition de la v4 a lieu, avec l'écrasement de 5 %). |
| 11 | **Retour à l'état suivant** | Suite d'états après chaque Mouvement | Ce n'est jamais Mouvement deux fois de suite sans événement. L'orbe revient à l'état d'avant, ou à l'état suivant de l'événement. |
| 12 | **Mouvement réduit** | `prefers-reduced-motion`, points 1, 6 et 8 | L'état passe bien à Mouvement (`data-state`), mais le déplacement et l'écrasement sont nuls (sonde) ; seul l'éclairage change. |
| 13 | **Sans WebGL** | three.js bloqué | Globe CSS fixe, pas d'erreur. Les déclencheurs ne cassent rien. |
| 14 | **Performance** | Changements d'étape rapides (5 en 2 s) | Pas d'empilement : un seul Mouvement à la fois, pas de saut de position. Un seul canvas. |
| 15 | **Accessibilité** | Lecteur d'écran, clavier | Mouvement n'est pas annoncé (orbe décoratif dans l'éditeur ; dans le lecteur, le nom du bouton ne change pas pendant Mouvement). Le focus n'est pas volé. |
| 16 | **Non-régression** | e2e `orbe-lecteur`, `orbe-assistant-voix`, `voix-off`, `assistant`, `player-ux` | Tous verts, en clair et en sombre. |

## Livrables de la recette

- Rapport avec un verdict VERT ou ROUGE par point, et les suites d'états mesurées, par exemple « speaking 2,1 s → moving 0,9 s → stopped ».
- 3 vidéos courtes (lecteur, assistant, voix off), en clair, pour le client.
- Captures en clair et en sombre de chaque Mouvement, à son milieu.

## Ce que je ne pourrai pas juger sur le banc

- Le ressenti du client : est-ce que le mouvement est compris ? C'est l'objet de son essai en ligne.
- « Générer toute la démo » avec la vraie génération de voix : sur le banc, elle est simulée ; seule la suite d'états est vérifiée.
