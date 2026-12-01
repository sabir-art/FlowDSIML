# Fenêtre de chat de l’assistant TutoClick — v6 (`orbe-v6.html`)

Les versions précédentes ne sont pas modifiées. Un seul fichier HTML, three.js `0.160.0` depuis jsdelivr pour seule requête externe. Toutes les données sont fictives, les réponses de l’assistant sont écrites à l’avance, aucun appel réseau n’est fait.

## Ce que montre la v6
- **La vraie structure du panneau** (`AssistantPanel.tsx`, lu sans le modifier) : panneau d’outil de 360 px à côté du rail, en-tête avec l’orbe de 28 px dès le premier message, ligne de contexte, mention « La conversation est effacée à la fermeture », état vide avec l’orbe de 96 px, journal `role="log"`, cartes avant / après avec Appliquer et Ignorer, toast avec Annuler, mention du modèle, message d’erreur, bandeau « indisponible », composeur collé en bas avec le bouton Arrêter.
- **Les réactions de la fenêtre, synchronisées avec l’orbe** (tableau ci-dessous).
- **Un composeur riche** : « + » (joindre, @ étape, commandes /, mode Plan), bouclier (autorisation), un seul menu Modèle + Effort.
- **Un assistant agent** qui agit dans les outils de l’éditeur (étapes, quiz, voix off, thème, chapitres, flou, zoom, bouton d’action, partage, publication), avec des cartes d’action.
- **Affichages de l’orbe** : sombre, B Médaillon, C Aura (défaut), D Cristal, E Trait. Givre est retiré.
- La page est une maquette jouable : on peut taper dans le panneau (essai libre) ou choisir une situation dans la barre du haut. La barre du haut, la loupe et le sous-titre sont des aides de lecture, hors produit.

## Réactions : déclencheur, durée, appel de l’orbe
Les durées d’attente (réflexion, lecture, flux) sont simulées ; dans le produit elles suivent le serveur. Les durées d’animation sont celles à reprendre.

| # | Réaction | Déclencheur | Ce que fait la fenêtre | Durée | Appel de l’orbe |
|---|---|---|---|---|---|
| 1 | Envoi | Entrée ou bouton Envoyer | Le message entre dans le journal, le champ se vide et garde le focus, l’indicateur « Message reçu… » apparaît, le bouton devient Arrêter, liseré dégradé sur le composeur | message 220 ms ; liseré : fondu 300 ms, balayage 2,6 s en boucle ; tout est posé dans le même geste (mesuré : 5 ms) | `setState('receiving')` |
| 2 | Premier message | Le journal passe de 0 à 1 message | L’orbe glisse de l’état vide (96 px) vers l’en-tête (28 px) | 420 ms | aucun |
| 3 | Réflexion | 400 ms après l’envoi | Indicateur « Réflexion… » avec barre de progression fine | jusqu’au premier morceau de réponse | `setState('thinking')` |
| 4 | Recherche | L’assistant lit la démo (événement de progression du serveur) | Indicateur « Lecture des étapes de la démo… n sur 5 » | une mise à jour par étape lue | `setState('searching')` |
| 5 | Réponse en flux | Premier morceau de texte | L’indicateur disparaît, le texte s’écrit avec un curseur, le journal suit si l’utilisateur est en bas | environ 60 caractères par seconde dans la maquette | `setState('speaking')` |
| 6 | Fin de réponse | Dernier morceau | Les cartes arrivent l’une après l’autre, puis la mention du modèle ; Arrêter redevient Envoyer ; le liseré s’éteint | 120 ms d’écart entre cartes, entrée 240 ms | `setState('stopped')` 600 ms après |
| 7 | Appliquer (texte) | Bouton Appliquer d’une carte | Carte verte « Texte appliqué · enregistrement… » puis « Texte appliqué · Enregistré », toast avec Annuler, focus rendu au champ ; rien n’est surligné dans l’éditeur | carte 300 ms ; toast 8 s | `setState('receiving')` + `burstMotion(1.2)`, puis `setState('stopped')` après 1,3 s |
| 8 | Annuler | Bouton Annuler du toast | Le texte d’origine revient, la carte redevient une proposition | immédiat | aucun |
| 9 | Ignorer | Bouton Ignorer | Carte en retrait, « Proposition ignorée. » | 300 ms | aucun |
| 10 | Arrêter | Bouton Arrêter pendant la génération | Le flux s’arrête, le texte reçu reste, note « Réponse interrompue. » | immédiat | `setState('stopped')` |
| 11 | Erreur réseau | Échec de la demande | Message `role="alert"` avec bouton Réessayer, liseré rouge fixe | immédiat | `setState('error')` |
| 12 | Reprise | Bouton Réessayer | L’erreur passe en retrait, la même demande repart (réaction 1) | immédiat | `setState('receiving')` |
| 13 | Indisponible | Service coupé | Bandeau `role="status"`, suggestions et champ désactivés | immédiat | `setState('paused')` ; au retour `setState('stopped')` |
| 14 | Nouveaux messages | L’utilisateur est à plus de 48 px du bas pendant un flux | Le journal ne bouge plus ; bouton « Nouveaux messages ↓ » au-dessus du composeur ; au clic, retour en bas et focus dans le champ | apparition 200 ms | aucun |
| 15 | Messages enchaînés | Entrée pendant une réponse | Rien ne part, le brouillon reste, rappel « Une réponse est en cours… » sous le champ | immédiat | aucun |
| 16 | Texte long | Collage | Le champ grandit jusqu’à 8 lignes puis défile ; compteur à partir de 1600 caractères ; limite à 2000 | immédiat | aucun |
| 17 | Fermer / rouvrir | Croix, Échap, bouton du rail | Le panneau glisse, la conversation est effacée ; à la réouverture : état vide, focus dans le champ | 220 ms | `setState('stopped')` |
| 18 | Plan (mode Plan) | Réponse à une demande d’action | Liste numérotée, boutons « Lancer le plan » et « Modifier la demande » ; rien n’est modifié | entrée 240 ms | aucun |
| 19 | Exécution d’actions | « Tout appliquer », « Appliquer » d’une ligne, ou mode « Appliquer et me laisser annuler » | Chaque ligne passe de « En attente » à « En cours » puis « Faite » ; barre de progression ; Arrêter disponible ; à la fin la carte affiche son état d’enregistrement (réaction 25) | une ligne à la fois | `burstMotion(1.2)` (Tout appliquer) + `setState('searching')` ; à la fin `setState('speaking')` 1 s puis `'stopped'` |
| 20 | Action échouée | Une action renvoie une erreur | La ligne passe à « Échouée » avec Réessayer ; les autres restent faites | immédiat | `setState('error')` 2,2 s puis `'stopped'` |
| 21 | Tout annuler | Bouton de la carte | Toutes les lignes faites passent à « Annulée », l’éditeur revient à son état précédent | immédiat | `setState('receiving')` 0,6 s puis `'stopped'` |
| 22 | Action sensible | Supprimer des étapes, publier | Avertissement et bouton rouge qui nomme l’action, plus Refuser ; jamais lancée seule, quel que soit le mode | immédiat | comme 19 après confirmation |
| 23 | Aide | Question « comment faire », ou demande que l’assistant ne peut pas exécuter | Réponse en étapes numérotées dans le chat, libellés à cliquer en gras, note « Je n’ai rien modifié ni ouvert ». Aucun bouton, aucun lien, aucun changement d’écran, aucun surlignage de cible | flux habituel | aucun en plus du flux (pas de Recherche) |
| 25 | Enregistrement | Fin d’une série d’actions, ou « Tout annuler » | Ligne d’état sur la carte : « Enregistrement… », puis « ✓ Enregistré » ; en cas d’échec « Non enregistré · nouvel essai automatique », jusqu’à « ✓ Enregistré » | selon le serveur ; annoncé seulement en cas d’échec puis de réussite | aucun |
| 24 | Écouter | Bouton « Écouter l’étape 1 » | Lecture de la voix off | durée de l’extrait | `setState('speaking')` puis `'stopped'` |

Le mouvement de l’orbe reste automatique (`setMotion('auto')`) : il bouge en Réflexion et en Recherche, il est posé en Parole, immobile en Erreur et en Pause. La fenêtre n’appelle que `setState` et `burstMotion`.

## Règle générale
Chaque effet doit aider sans surprendre ni casser le contexte. **L’agent ne navigue jamais à la place de la personne** : il ne change pas d’écran, n’ouvre aucun réglage, ne pointe aucune cible. Quand il ne peut pas faire, ou quand la personne doit le faire elle-même, il l’explique en étapes dans le chat (exemples : publier avec un mot de passe, exporter les analytics). Rien n’est surligné ni défilé dans l’éditeur : c’est la carte qui dit ce qui a été fait et si c’est enregistré (« Enregistré », ou « Non enregistré · nouvel essai automatique »).

## Composeur
- **« + » Ajouter du contexte** : joindre une image ou un fichier, mentionner une étape (aussi en tapant `@`, liste des étapes avec vignette), commandes (aussi en tapant `/` : `/quiz`, `/voix-off`, `/traduire`, `/chapitres`, `/verifier`), mode Plan. Ce qui est joint apparaît en pastilles au-dessus du champ.
- **Bouclier, trois modes** : « Me demander avant chaque modification » (défaut), « Appliquer et me laisser annuler », « Lecture seule ». Aucun mode sans restriction. Les actions sensibles demandent toujours une confirmation.
- **Modèle + Effort, un seul menu** : Auto puis les modèles ; Effort Rapide, Équilibré, Approfondi. Le bouton résume le choix (« Auto · Équilibré »).
- Menus : `role="menu"`, flèches, Début, Fin, Échap rend le focus au bouton.

## Situations montrées (vidéos dans `videos-v6/`, MP4, 60 images/s, temps simulé)
1. `01-question-simple-sombre` · 2. `02-modifications-appliquer-annuler-ignorer-aura` (plusieurs étapes puis une seule) · 3. `03-reponse-longue-defilement-cristal` · 4. `04-arreter-erreur-reprise-sombre` · 5. `05-precision-refus-aucune-modification-trait` · 6. `06-texte-long-messages-enchaines-fermeture-aura` · 7. `07-assistant-indisponible-sombre` · 8. `08-mobile-390-aura` · 9. `09-composeur-riche-sombre` (menus, puis lecture seule) · 10. `10-agent-quiz-plan-appliquer-annuler-aura` · 11. `11-agent-voix-off-progression-sombre` (avec un échec et Réessayer) · 12. `12-aide-mot-de-passe-cristal` (aide en étapes, puis « Exporte les analytics » refusé avec la marche à suivre ; aucune navigation) · 13. `13-agent-cinq-outils-actions-sensibles-aura` · 14. `14-mobile-390-agent-sombre` · 15. `15-mouvement-reduit-agent-quiz-aura`.

Planches : `planche-fenetre-v6-dark.png` et `planche-fenetre-v6-C.png`, un panneau par état de la fenêtre (captures 2x dans `captures-v6/`).

## Contraintes tenues
- **Doherty** : à l’envoi, message, indicateur, bouton Arrêter et orbe changent dans le même geste (5 ms mesurés, bien sous 400 ms).
- **Jakob** : Entrée envoie, Maj+Entrée va à la ligne, Échap ferme, messages de l’utilisateur à droite, `@` et `/` comme dans les messageries.
- **Hick** : trois suggestions, deux réponses rapides au plus, trois efforts, trois autorisations, quatre entrées dans « + ».
- **Mouvement réduit** : aucune animation CSS (mesuré : 0), liseré fixe, orbe sans déplacement (mesuré : 0), changements d’état instantanés.
- **WCAG 2.2 AA** : contrastes de texte au minimum 6,9:1 en clair et 8,4:1 en sombre ; focus visible (contour 2 px) ; annonces limitées au début et à la fin d’une réponse ou d’une série d’actions, le flux n’est jamais lu morceau par morceau ; cibles de 26 px au moins.
- **La saisie n’est jamais bloquée** pendant une animation ou une réponse ; le champ n’est désactivé que si l’assistant est indisponible.

## Vérifié (Chromium headless, rendu logiciel)
Résultats bruts dans `verification/resultats-v6/`.
- 0 erreur console sur les 12 situations en sombre et en Aura, et sur deux situations témoins en Médaillon, Cristal et Trait ; une seule requête externe (three.js) ; aucun débordement horizontal, y compris à 390 px.
- Agent : en lecture seule, aucune modification ; en mode « Appliquer », 5 outils modifiés puis tous rétablis par « Tout annuler » ; les actions sensibles ne partent pas sans confirmation ; voix off : 4 faites et 1 échouée, puis 5 après Réessayer ; mode Plan : aucune carte avant « Lancer le plan » ; aide et refus : 0 bouton, 0 lien, 0 surlignage, libellés en gras, partage inchangé ; enregistrement : « Non enregistré · nouvel essai automatique » puis « ✓ Enregistré », 0 surlignage dans l’éditeur.
- Fenêtre sans three.js : le chat fonctionne, l’orbe est remplacée par le repli CSS.
- Orbe : 0 flash au sens WCAG 2.3.1 sur 9 états × 5 affichages (`flicker-v6.js`). Dans le panneau (96 px), une image de l’orbe coûte 6,6 ms en moyenne contre 14,7 ms pour l’orbe de 456 px de la v5 (`perf-sync-v6.js`).
- J’ai regardé des images extraites des vidéos et les deux planches.

## Écarts avec le produit actuel, à décider avec le dev
- **Réponse en flux et phase Recherche** : le panneau actuel reçoit la réponse d’un bloc. Le flux, la progression « n sur 5 » et les actions d’agent demandent des événements du serveur.
- **aria-live** : le journal actuel est en `aria-live="polite"`. Avec un flux, il faut le passer à `off` et annoncer dans une région séparée (début, fin), comme dans la maquette.
- **Nouveautés d’interface** : Réessayer sur l’erreur, Annuler qui remet la carte en proposition, « Nouveaux messages », rappel des messages enchaînés, compteur, texte gardé après Arrêter, salutation, composeur riche, cartes d’action, modes d’autorisation.
- **Orbe en petit** : pour rester lisible à 96 et 28 px, le moteur rend sur au moins 168 px réels et épaissit un peu les traits et les points.

## Limites
- Maquette : l’assistant ne comprend rien, il reconnaît quelques mots-clés ; « Joindre » ajoute une pastille fictive sans ouvrir de fichier ; les outils de l’éditeur sont représentés par des marques et une colonne « Propriétés ».
- Le prénom de la salutation (« Camille ») est fictif.
- Les étapes d’aide reprennent le tutoiement du texte fourni par le client (« Clique sur… ») alors que le reste de l’interface vouvoie : à harmoniser.
- L’orbe de 28 px est petite : la loupe en bas à droite l’agrandit pour les vidéos, elle n’existe pas dans le produit.
- Vidéos en temps simulé : cadence exacte, animations CSS positionnées image par image, mais rien n’a été vu par un humain ni testé sur GPU, Firefox, Safari, vrai mobile ou lecteur d’écran réel.
- Les limites de la v5 restent vraies pour l’orbe.
