# Revue des parcours (janvier 2027)

Demande du propriétaire, transmise par le chef le 02/01 : « continuer à améliorer ». La revue écran par écran est finie (`../revue-interface-2026-12-31/`, `../revue-extension-2026-12-31/`). Ici, on suit ce que vit une vraie personne, du début à la fin.

## Méthode

- **Base :** `main` 42f45fd7d, faux Supabase, données fictives (Acme, `.example`).
- **Comment :** un script d'exploration enchaîne les parcours comme une personne, avec une capture et le texte visible à chaque étape. Le script reste hors du dépôt.
  - **Nouveau venu :** inscription, premiers pas, import de 3 images.
  - **Édition puis publication :** bulle, publication, partage.
  - **Visiteur :** lecture sur téléphone jusqu'à l'écran de fin, puis les écrans d'erreur relevés pendant la revue du 31/12.
  - **Suivi et administration :** Analytics, Apprenants, Centre, Équipe, Utilisation, sur l'espace neuf.
  - **Extension :** le parcours 2 repose sur les captures des bancs du dev extension.
- **Ce qui freine :**
  - une étape en trop ;
  - un « et maintenant ? » sans réponse ;
  - un état vide muet ;
  - une erreur qui n'aide pas ;
  - un mot qui change ;
  - un chemin trop long.
- **Gravité :** bloquant, visible ou détail.
- **Écartés après vérification**, pour ne pas corriger ce qui est voulu :
  - « Tutoriel terminé » et « tutoriel » côté visiteur : mot fixé par la conformité (PY-6) et la spec `lect-01`.
  - Titre vide dans « pour ouvrir « » » sur l'écran du mot de passe : seulement avec le faux serveur. La vraie fonction `demo_gate` renvoie le titre avec `password_required`.
  - Première publication réservée au domaine de l'adresse professionnelle : décision du 13/12 (`premiere_demo_domaine`). La confirmation le dit clairement (« Seules les adresses @… peuvent l’ouvrir »).
  - Étape sans bulle dans le lecteur : la flèche du bas permet d'avancer. La fenêtre Publier prévient déjà le créateur.
- **Ce qui marche bien et ne change pas :**
  - Sur le nouvel espace, les états vides disent tous quoi faire : Apprenants (« Créer une formation »), Centre (3 étapes numérotées, « À faire maintenant »), Équipe (« Invitez votre équipe »).
  - Le guide de l'éditeur avance : « Bulle de l’étape 1 prête. Il reste 2 étapes sans bulle », avec « Étape suivante sans bulle ».
  - Après la publication, Partager s'ouvre avec le lien et dit qui peut ouvrir la démo.
  - Les erreurs du visiteur (lien expiré, hors ligne) disent quoi faire.

## Lot PA : nouveau venu, éditer puis publier (dev principal)

### PA-01 · Visible · Éditeur guidé : « bulle » dans le guide, « hotspot » dans le panneau et dans Publier

![Étape 2 en mode guidé : panneau Hotspots](img/pa-01-etape-2-hotspots.png)
![Publier : « aucun hotspot »](img/pa-01-publier-aucun-hotspot.png)

**Parcours.** Après l'import, la personne pose sa première bulle. Le guide dit « Bulle de l’étape 1 prête… Étape suivante sans bulle ». Elle passe à l'étape 2.

**Constat.**
- À l'étape 2, le panneau de droite reste sur l'outil « Hotspots » : « Aucun hotspot… Ajouter un hotspot ». À l'étape 1, le panneau Étape disait « Cette étape n’a pas de bulle. Ajouter une bulle ». Pour le même geste, la personne voit donc deux mots et deux panneaux différents.
- Publier dit ensuite « Étape 2 : aucun hotspot. » Pour une personne qui débute, c'est un troisième mot sur le même sujet.

**Correction.**
1. Dans `pages/editor/EditorPage.tsx` (l. 606 à 611), en mode guidé (`guide && guided`), garder l'outil `hotspot` pour que le clic sur la capture pose la bulle. Mais le panneau de droite doit être celui de l'étape : `setPanelState('step')` et `setSelection({ kind: 'step' })` à chaque changement d'étape. Ce panneau affiche déjà « Cette étape n’a pas de bulle. Ajouter une bulle ».
2. Dans `locales/fr.json` l. 2579, `noBubble` = « aucune bulle » (la liste « À compléter » de Publier).

**Test.** Dans `onboarding-import.e2e.cjs` (ou `nouvel-utilisateur.e2e.cjs`), après l'import, une bulle posée à l'étape 1, puis « Étape suivante sans bulle » :
- le panneau de droite a le titre « Étape 2 » et le bouton « Ajouter une bulle » ;
- il n'y a pas de bouton « Ajouter un hotspot » ;
- dans Publier, la ligne dit « Étape 2 : aucune bulle. ».

### PA-02 · Visible · Démo créée par l'onboarding : le titre est demandé trop tard

![Onboarding, import des captures](img/pa-02-onboarding-import.png)
![Publier : « titre par défaut »](img/pa-02-publier-titre.png)

**Parcours.** À l'étape 4 de l'onboarding, la personne importe ses images. La démo est créée sous le nom « Nouvelle démo » et l'éditeur s'ouvre. Au moment de publier, la liste « À compléter » dit : « Le titre de la démo est celui par défaut : il sera le nom du module dans le centre de formation. Renommer ».

**Constat.** C'est une étape en trop, au pire moment : juste avant de publier. « Nouvelle démo » s'ouvre déjà avec un titre facultatif (CR-04), mais l'onboarding ne le propose pas.

**Correction.** Dans `pages/Onboarding.tsx`, étape « Importez vos captures » :
- au-dessus de la zone d'import, un champ `Titre de la démo (facultatif)`, avec l'exemple `Créer un contact` et l'aide « Le titre que verront vos visiteurs. Vous pourrez le changer. » ;
- ce sont les mêmes clés que la fenêtre « Nouvelle démo » (réutiliser les clés existantes, ne pas en créer) ;
- `importImages` (l. 223) passe ce titre, ou `t('demos.untitled')` s'il est vide.

**Test.** Dans `onboarding-import.e2e.cjs` : titre « Créer un contact » saisi, 2 images importées. L'éditeur s'ouvre avec le titre « Créer un contact », et Publier ne montre plus la ligne « titre par défaut ». Sans titre saisi, rien ne change.

### PA-03 · Détail · Éditeur guidé : deux consignes, et « apprenant » au lieu de « visiteur »

![Consigne du haut et consigne sous la capture](img/pa-03-consignes.png)

**Constat.**
- La même consigne est dite deux fois, avec des mots différents :
  - en haut : « Cliquez sur l’écran à l’endroit où l’apprenant doit cliquer, puis écrivez la consigne. » ;
  - sous la capture : « Cliquez sur l’image pour placer un hotspot. »
- Le glossaire de `microcopy.md` dit « visiteur » pour la personne qui suit une démo, pas « apprenant » (réservé au Centre de formation).

**Correction.**
- Dans `locales/fr.json` l. 2591, `place` = « Cliquez sur la capture, à l’endroit où le visiteur doit cliquer, puis écrivez la bulle. ».
- Même correction pour l. 2671 : « … Cliquez sur la capture, à l’endroit où le visiteur doit cliquer. ».
- L'aide sous la capture (`hint_hotspot`, l. 762) est masquée tant que le bandeau du guide est affiché.

**Test.** Dans `onboarding-import.e2e.cjs`, en mode guidé, une seule consigne est visible, sans le mot « apprenant ». Une fois le bandeau fermé, l'aide sous la capture revient.

### PA-04 · Détail · Quiz d'une démo : « module » hors du Centre

**Constat.** « Ajouter un quiz » ouvre « Quiz du module ». La page dit « Le quiz s’affichera après la dernière étape du module. », alors que la personne édite une démo, qui n'est dans aucune formation. « Module » est le mot du Centre de formation. Ici, il fait changer de vocabulaire en plein parcours.

**Correction.** Dans `locales/fr.json` :
- l. 1037 : `title` = « Quiz de la démo » ;
- l. 1065 : `position` = « Position : après la dernière étape de la démo. Dans une formation, les résultats alimentent le suivi des apprenants. » ;
- l. 1073 : `noQuestion` = « Aucune question pour l’instant. Le quiz s’affichera après la dernière étape de la démo. ».

« Validation du module » (l. 1054) reste, car c'est le réglage qui sert dans une formation. Le lecteur du Centre garde « module ».

**Test.** Dans `quiz-editor.e2e.cjs`, le titre de la page est « Quiz de la démo », et le mot « module » n'apparaît que dans « Validation du module ».

## Lot PX : créer avec l'extension (dev extension)

Sources : les 17 captures du banc du dev extension (claude/dev-extension 9afcd72eb, `docs/ux/audit/parcours-2027-01/extension/`), version 0.4.35.

Le chemin est court et bien guidé :
- popup, choix du mode ;
- barre avec une carte par étape ;
- vérification qui dit ce qui part ;
- envoi ;
- arrivée dans l'éditeur, qui annonce « Démo prête : n étapes capturées » et marque chaque étape « Nouvelle » (`Arrival.ts`).

Deux freins seulement.

### PX-01 · Visible · Envoi des captures : le bouton pâlit et ne dit rien au début

![Bouton pendant l’envoi : captures (en haut), page interactive (en bas)](img/px-01-envoi.png)

**Parcours.** La personne clique sur « Masquer et envoyer 3 captures ».

**Constat.**
- Le bouton passe en `disabled`, donc pâle, comme s'il était inactif. Il garde « Masquer et envoyer 3 captures » jusqu'à ce que la première capture soit partie, ce qui prend plusieurs secondes sur un réseau lent. La personne ne sait pas si son clic a été pris en compte.
- L'écran d'une page interactive fait mieux : le bouton garde sa couleur, montre une roue et dit « Envoi 1 sur 2… » tout de suite.

**Correction.** Dans `entrypoints/review/main.ts`, au clic sur `#send` (l. 870 environ), faire comme `html-review/main.ts` (l. 1642 à 1663) :
- pas de `send.disabled = true` : à la place, `aria-busy="true"` et un clic ignoré tant qu'il est occupé ;
- texte immédiat `tr('sending', { done: 0, total })`, qui donne « Envoi 0 sur 3… », et mieux encore « Préparation de l’envoi… » tant que `done` vaut 0 (nouvelle clé `preparing`) ;
- l'icône `LoaderCircle` qui tourne (classe `send-spin`, arrêtée en mouvement réduit), et la couleur principale gardée.

**Test.** Dans `capture.e2e.cjs` (ou `envoi-reprise.e2e.cjs`), dans les 300 ms qui suivent le clic :
- `#send` a `aria-busy="true"` et n'est pas `disabled` ;
- son texte est « Préparation de l’envoi… » ou « Envoi … sur 3… » ;
- sa couleur de fond est la couleur principale.

### PX-02 · Détail · Premier popup : rien pour qui n'a pas encore de compte

![Premier popup, non connecté](img/px-02-popup-non-connecte.png)

**Parcours.** Une personne installe l'extension depuis la boutique avant d'avoir un compte, puis ouvre le popup.

**Constat.** Le popup ne propose que « Se connecter avec TutoClick » et « Utiliser une autre adresse e‑mail ». Le lien « Pas de compte ? Créer un compte » n'apparaît qu'une fois le formulaire déplié. Le premier écran ne dit donc pas quoi faire quand on n'a pas de compte.

**Correction.** Dans `entrypoints/popup/index.html`, sous « Utiliser une autre adresse e‑mail » (l. 82 environ), reprendre la ligne existante `noAccount` + `signUp` (« Pas de compte ? Créer un compte », qui ouvre `${app}/#/signup`). Elle reste aussi dans le formulaire déplié. Aucune nouvelle clé ni nouvelle permission.

**Test.** Dans `popup.e2e.cjs`, sur le popup non connecté et non déplié, un lien « Créer un compte » est visible, et son `href` finit par `/#/signup`.

## Synthèse

| Lot | Pour | Points | Visibles | Détails |
|---|---|---|---|---|
| PA : nouveau venu, éditer et publier | dev principal | 4 | 2 | 2 |
| PX : créer avec l'extension | dev extension | 2 | 1 | 1 |
| **Total** | | **6** | **3** | **3** |

- **Bloquant :** aucun. Sur les six parcours, une personne va jusqu'au bout sans aide.
- **Peu de points, et c'est voulu.** Les revues du 31/12 ont déjà corrigé l'essentiel. Les parcours 4 (visiteur), 5 (suivi) et 6 (administration) ne donnent aucun point nouveau qui tienne après vérification (voir « Écartés » en tête).
- **Ce qui n'a pas pu être jugé :** Analytics d'une démo toute neuve. Le faux serveur renvoie des chiffres (120 vues) dès la publication, donc l'état « pas encore de visite » n'est pas visible ici.
- **Aucun changement** de base de données, de texte légal ni de permission.
