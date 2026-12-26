# Extension : textes d'échec (passage « tout va mal », 0.4.8 → 0.4.9)

Date : 2026-12-25. Source : le passage du dev extension, demandé par le chef.

Règle : jamais de perte silencieuse. Chaque message dit ce qui s'est passé, ce qui est gardé, et ce qu'il faut faire. « Réessayez » n'est proposé que si réessayer peut marcher.

Les cas qui vont déjà bien ne changent pas : onglet fermé, veille de Chrome, réseau coupé pendant la capture ou pendant l'envoi.

## D1 — La capture s'arrête après une mise à jour de l'extension

La barre ne peut plus rien ouvrir. Une carte d'erreur prend sa place :
- **icône :** Lucide `circle-alert`, en couleur d'avertissement, seule (règle CB) ;
- **titre :** « La capture s'est arrêtée » ;
- **texte :** « TutoClick vient d'être mis à jour. Vos 4 étapes sont gardées : cliquez sur l'icône TutoClick, dans la barre d'outils du navigateur, pour les vérifier et les envoyer. » (« Votre étape est gardée » au singulier, et « Aucune étape n'a été prise. » s'il n'y en a pas) ;
- **bouton :** « Fermer ».

La carte n'est pas fermée automatiquement. Elle est annoncée avec role=alert.

### D1 en vidéo (0.4.11, demande du chef, choix UX du 26/12 : proposition A)

On reprend **la même carte** que D1 : même composant, même place, icône seule, role=alert, pas de fermeture automatique. La barre vidéo disparaît. On écarte la proposition B, le bandeau d'une ligne de la barre vidéo : les trois modes doivent montrer le même échec de la même façon.

- **Titre :** « L'enregistrement s'est arrêté ».
- **Texte, si quelque chose a été filmé :** « TutoClick vient d'être mis à jour. Ce qui a été filmé est gardé : pour le vérifier et l'envoyer, cliquez sur l'icône TutoClick dans la barre d'outils du navigateur. » L'action vient en dernier, comme on la lit.
- **Texte, si rien n'a été filmé** (mise à jour pendant le décompte) : « TutoClick vient d'être mis à jour. Rien n'a encore été filmé : relancez l'enregistrement depuis l'icône TutoClick. » Il donne la suite à faire.
- **Bouton :** « Fermer ».
- Le décompte « 3, 2, 1 » est retiré s'il est à l'écran. La bulle de la caméra est retirée aussi, si elle est là.
- On ne parle pas de la dernière seconde qui peut manquer. C'est trop fin pour cette carte, et la vérification montre la vidéo telle qu'elle est.
- À la réouverture du popup, la vidéo retrouvée s'ouvre normalement. Le bandeau « Un enregistrement vidéo a été interrompu et n'a pas pu être récupéré » ne s'affiche que si elle n'a pas pu être retrouvée.

Recette : banc echecs-captures, deux images en clair et deux en sombre (filmé, rien filmé), avec le même rendu que `*-d1-mise-a-jour`. Le test est écrit rouge d'abord.

**Recette 0.4.11 — 3d651d04 (26/12) : conforme.** Les 4 images du banc sont relues. La carte a la même place, le même composant et la même icône que D1. Les deux textes sont mot pour mot ceux de la spec, avec « Fermer ». Le décompte est retiré. Limite acceptée : la bulle de la caméra n'est pas visible au banc, faute de webcam. Elle est retirée par le même appel que « Terminer », déjà éprouvé.

**Validé sur 3d651d04 :** CI verte (15 réussis, 1 ignoré ; un job de contraste instable de l'éditeur est passé à la relance, sans changement). Vérifié par l'UX le 26/12 à 4 h 21 UTC. Feu vert final donné.

## D2 — Session expirée à l'envoi

Le même texte sur les deux écrans (captures d'écran et copie HTML) :
- **texte :** « Votre session a expiré. Vos captures restent dans ce navigateur : reconnectez-vous, puis reprenez l'envoi. » ;
- **bouton principal du bandeau :** « Se reconnecter ». Oui, on le veut : il ouvre la connexion de l'extension dans un onglet ;
- **au retour sur l'écran, une fois connecté :** le bandeau devient « Vous êtes reconnecté. » et le bouton d'envoi dit « Reprendre l'envoi ».

## D3 — Espace supprimé ou droits retirés pendant la capture

- **Texte :** « Vous ne pouvez plus créer de démo dans l'espace « Acme ». Rien n'a été envoyé : vos captures restent dans ce navigateur. »
- **Pour l'ajout à une démo existante :** « Vous ne pouvez plus modifier la démo « Démo CRM ». Rien n'a été envoyé… », avec la même suite.
- **Changer d'espace (accord du chef du 25/12, si le chiffrage reste sous une demi-journée) :**
  - un bouton principal « Choisir un autre espace » dans le bandeau ouvre la liste des espaces où l'auteur peut créer une démo, avec la même liste et le même rendu que le menu du popup. Les espaces sans droit n'apparaissent pas ;
  - une fois l'espace choisi, le bandeau dit « La démo sera créée dans « Formation interne ». Ses règles de partage s'appliqueront. », et le bouton d'envoi dit « Envoyer dans « Formation interne » » ;
  - les règles de partage et de capture de l'espace choisi s'appliquent. Si elles interdisent une partie de la capture (copie HTML refusée, par exemple), l'écran le dit avant l'envoi, avec la règle existante ;
  - si aucun autre espace ne convient, le bouton n'apparaît pas, et le texte ajoute : « Demandez l'accès à un administrateur de l'espace, puis renvoyez. ».
- **Bouton d'envoi :** inactif tant qu'aucun espace valable n'est choisi, avec la raison en aria-describedby.

## D4 — Limite d'étapes de l'offre (décision du chef, 25/12)

- **Décision :** on ne coupe pas une capture en deux démos. Ce serait contourner la limite de l'offre, et c'est une décision commerciale du propriétaire, en attente. La capture est gardée, et l'auteur retire des étapes à l'écran de vérification.
- **Contrôle avant l'envoi,** si la limite est connue (cas attendu) :
  - le bandeau dit : « Votre offre permet 40 étapes par démo, cette capture en a 52. Retirez 12 étapes, puis envoyez. Rien n'est perdu : la capture reste dans ce navigateur. » ;
  - « Envoyer » est inactif, avec aria-describedby sur ce texte, jusqu'à ce que le compte soit bon ;
  - le compteur se met à jour à chaque retrait : « Encore 3 étapes à retirer ».
- **Refus par le serveur en cours d'envoi** (limite inconnue avant) :
  - rien ne doit rester à moitié envoyé sans que l'auteur le sache ;
  - si une démo partielle existe, le bandeau dit : « Limite d'étapes par démo atteinte : 40 étapes sur 52 sont dans la démo. Les 12 autres restent dans ce navigateur. », avec « Ouvrir la démo » ;
  - ce cas reste possible, mais rare : des étapes ajoutées depuis l'app entre le contrôle et l'envoi, ou une offre qui change. Pas de bouton « Supprimer les étapes restantes » : l'auteur a déjà « Retirer » sur chaque capture et « Annuler la capture ».

## D5 — Envoi trop lourd

- **Texte :** « L'étape 3 est trop lourde pour être envoyée (12 Mo, 10 Mo au plus). Supprimez-la, puis renvoyez : les autres étapes restent dans ce navigateur. » Si la taille n'est pas connue, on n'affiche pas la parenthèse.
- **Lien :** « Aller à l'étape 3 », qui fait défiler jusqu'à l'étape et y met le focus.
- **Condition :** il faut qu'une étape puisse être retirée dans les deux modes. Si ce n'est pas le cas dans l'un d'eux, le dev le dit à l'UX avant de coder.

## D6 — Serveur en panne

- **Texte :** « L'envoi a échoué. Vos captures restent dans ce navigateur : réessayez dans un instant. »
- **Bouton :** « Réessayer ».

## Recette

- Une image par cas, en clair et en sombre, dans un banc.
- Aucun message ne dit « Réessayez » quand réessayer ne peut pas marcher.

## Retirer une capture (écran de vérification, captures d'écran) — fonction nécessaire à D4 et D5

- **Où :** dans chaque ligne de la liste « Captures · n », à droite, comme « Retirer cette page » en copie HTML. Ce n'est pas sur la vignette du rail.
- **Bouton :** secondaire, libellé « Retirer » (sans icône, comme en copie HTML). Nom accessible : « Retirer la capture 3 ».
- **Pas de confirmation :**
  - la capture part tout de suite, et un toast « Capture 3 retirée · Annuler » reste 6 s, comme dans l'éditeur ;
  - les captures suivantes sont renumérotées ;
  - le focus passe au bouton « Retirer » de la capture suivante, ou de la précédente s'il n'y en a plus.
- **Dernière capture :** « Retirer » est inactif, avec la raison « Une démo garde au moins une étape. Pour tout effacer, utilisez « Annuler la capture ». ».
- **Lien avec D4 et D5 :**
  - à chaque retrait, le compteur de D4 se met à jour ;
  - pour D5, le bandeau disparaît quand l'étape trop lourde est retirée.

## Recette des lots (a) et (b) — f76ed65d8, banc echecs-captures (40 images)

- **D1 :** carte conforme : icône seule, texte avec le nombre d'étapes, « Fermer ».
- **D2 :** bandeau et « Se reconnecter » conformes.
  - **EC-01 (P3) :** tant que la session n'est pas rétablie, « Envoyer » reste actif, alors qu'il échouera à coup sûr. Il doit être inactif, avec la raison du bandeau en aria-describedby, jusqu'au retour de la connexion. Il devient alors « Reprendre l'envoi ».
- **D3 :** conforme en trois temps : le refus, la liste (rendu du menu du popup), puis l'espace choisi. Pendant l'attente, l'envoi est inactif.
- **D6 :** conforme.
- **Choix du dev acceptés :**
  1. sur une démo existante, les textes déjà validés restent, car la base ne distingue pas suppression et droits retirés ;
  2. « Choisir un autre espace » n'est proposé que pour une démo pas encore créée ;
  3. les deux textes sur les captures HTML refusées par l'espace choisi sont validés. « Choisissez un autre espace. » n'apparaît que s'il en existe un autre ; sinon, le texte finit par « Demandez l'accès à un administrateur de l'espace. ».
- **Validation :** quand la CI de f76ed65d8 sera verte. D4 et D5 suivront avec le lot (c).

## Recette UX de la 0.4.9 jusqu'à d057f555 (26/12, priorité du chef)

- **D1, D2, D3 (avec « Choisir un autre espace ») et D6 : validés côté UX.**
  - EC-01 est corrigé : « Envoyer » reste inactif tant que la session n'est pas rétablie, puis devient « Reprendre l'envoi ». Vu en clair, à l'écran de vérification HTML.
  - La fin du texte « captures HTML refusées » dépend bien des autres espaces disponibles.
- **D4 et D5 :** textes provisoires, en attente du lot (c). Ils ne bloquent pas la 0.4.9 : un message existe et rien n'est perdu.
- **Vidéo interrompue :**
  - la carte « Une capture n'a pas été envoyée · Vidéo » est conforme ;
  - le texte du bandeau est validé tel quel : « Un enregistrement vidéo a été interrompu et n'a pas pu être récupéré. Relancez l'enregistrement. » (ambre, role=status, affiché une fois) ;
  - aucun banc ne montre encore ce bandeau en image. Une image est demandée, mais ce n'est pas bloquant.
- **Capture guidée :** pas de bouton « Retirer », car les étapes suivantes seraient décalées. Accepté.
  - Pour D5 en capture guidée, le texte devient : « L'étape 3 est trop lourde pour être envoyée (12 Mo, 10 Mo au plus). Refaites sa capture : les autres étapes restent dans ce navigateur. », avec « Refaire la capture de l'étape 3 » si c'est possible. Sinon, le dev le dit.
- **Validation finale :** quand la CI de d057f555 sera verte.

## Recette du lot (c) — 2625c7ae / 596cf401 (26/12, priorité du chef)

- **Banc :** verif-retirer (12) et envoi-limite-etapes (12) passent. J'ai relu le banc echecs-captures (D4 avant l'envoi, D4 en cours d'envoi, D5, « Retirer »), en clair et en sombre.
- **« Retirer » : conforme.**
  - Le bouton est dans la liste, le toast dit « Capture 2 retirée · Annuler », et les captures sont renumérotées.
  - Le bouton est inactif sur la dernière capture.
- **D4 : conforme.**
  - Avant l'envoi : « Votre offre permet 1 étape par démo, cette capture en a 2. Retirez 1 étape, puis envoyez… » ;
  - « Encore 1 étape à retirer » s'affiche à côté des boutons, et l'envoi reste inactif.
- **D5 : conforme**, avec le lien « Aller à l'étape 1 ». La taille n'est pas affichée quand elle n'est pas connue, comme prévu.
- **Ne bloquent pas la 0.4.9, à faire dans le lot suivant (P3) :**
  - **EC-02 :** D5 dit « Supprimez-la », mais le bouton s'appelle « Retirer ». Le texte devient « Retirez-la, puis renvoyez : les autres étapes restent dans ce navigateur. ».
  - **EC-03 :** avec une étape trop lourde, « Flouter et envoyer » reste actif, alors que l'envoi échouera de nouveau. Il doit être inactif, avec la raison en aria-describedby, jusqu'à ce que l'étape soit retirée, si la taille est connue côté extension.
- **Choix du dev sur le lot (c), validés le 26/12 :**
  1. D5 donne seulement le poids de l'étape, à partir de 1 Mo, car la limite du serveur n'est pas connue de l'extension. EC-03 tombe donc : l'envoi ne peut pas être bloqué d'avance.
  2. D5 en copie HTML : la page trop lourde est déjà écartée avant l'envoi par l'écran existant.
  3. « Retirer » est inactif sur une étape déjà arrivée dans la démo (« Cette étape est déjà dans la démo. ») et pendant l'envoi (« L'envoi est en cours. »).
  4. Un envoi automatique ne part pas si la limite est dépassée : l'écran de vérification s'affiche avec D4.
- **Capture guidée :**
  - D5 : « Refaites sa capture », sans bouton. Refaire une seule étape depuis cet écran n'existe pas ; ce n'est pas à chiffrer maintenant ;
  - D4 : « Retirer » est offert seulement sur les captures en plus, après la dernière étape « À capturer ». Accepté.
- EC-02 reste à faire : « Retirez-la » à la place de « Supprimez-la ».

## Recette de la 0.4.10 — 759e4eb1 (26/12)

Vérifié sur le banc echecs-captures (46 images), le banc popup-captures (116 images), le code et les tests e2e.

- **EC-02, conforme.** D5 dit « Retirez-la, puis renvoyez : les autres étapes restent dans ce navigateur. ». La clé est `sendTooBigStep`, et le test d'unité est à jour.
- **EC-03, réduit au cas où l'étape est connue (demande du chef), conforme.**
  - Après le refus, « Flouter et envoyer » est inactif, avec la raison en aria-describedby (`error-text`).
  - Quand l'étape est retirée, le bandeau part et le bouton redevient actif. Le test envoi-refus le vérifie.
  - Le rendu réapplique ensuite la limite d'étapes (`syncLimit`) : si l'espace est aussi au-delà de sa limite, le bouton reste inactif pour cette raison-là.
  - Rien n'est bloqué avant l'envoi.
  - Dans la démo HTML, où l'étape n'est pas connue, le bouton Envoyer reste actif, comme convenu au lot (c).
- **Capture guidée, conforme.**
  - Pas de « Retirer » sur les captures qui remplissent une étape de la démo. « Retirer » apparaît sur les captures en plus. Le test guided le vérifie (« Retirer la capture 3 » seulement).
  - D5 guidée dit « … Refaites sa capture : les autres étapes restent dans ce navigateur. », sans bouton.
- **Banc du popup, conforme.** Il y a un nouvel état « accueil-video-perdue » en clair et en sombre, avec le texte validé le 26/12.
  - P3, sans bloquer : sur un écran de 640 px de haut, le bandeau repousse la ligne « Dans Acme · Nouvelle démo » sous le pied du popup, et il faut défiler pour la voir. On garde ainsi, parce que le bandeau est rare. À revoir seulement si un autre bandeau vient s'y ajouter.

Verdict UX : 0.4.10 conforme.

**Validé sur 759e4eb1 :** CI verte (15 réussis, 1 ignoré ; le job webkit est passé à la relance après un incident d’installation). Vérifié par l’UX le 26/12 à 2 h 47 UTC. Feu vert final donné.

## Recette de la 0.4.16 — 258c67e1 et a1d37842 (26/12)

Tests video-revue (40 vérifications en clair et 40 en sombre) et masque-lisibilite (48) : tout passe. Captures de la revue vidéo relues, en clair et en sombre.

- **Revue vidéo, conforme.**
  - L'aperçu montre les masques comme des pavés gris, comme dans la vidéo envoyée.
  - Le vocabulaire est cohérent : « Zones masquées », « Masqué » ou « Non masqué », « Démasquer », « Pourquoi masqué ? ».
  - En mode direct : « En direct », et « ces masques sont définitifs ».
- **Fiche de vérification à la main** (`docs/tech/extension-verif.md`) : conforme. Elle décrit le nouveau rendu (« grands pavés gris adoucis ») et dit quoi regarder.
- **P3, texte.** L'introduction de la revue gagnerait à nommer le rendu. On remplace « Les masques sont appliqués à l'envoi, rien ne part sans eux. » par « Les masques sont appliqués à l'envoi, en pavés gris : rien ne part sans eux. » (`lib/videoReviewStrings.ts`, au singulier comme au pluriel).
- **P3, ménage.** Dans `lib/frStrings.ts`, les clés `vrBlurred`, `vrBlurredNone`, `vrZones` et `vrZone` ne sont plus utilisées, et parlent encore de zones « floutées ». On les retire.

Pas de validation à part : les 0.4.16 et 0.4.17 ne seront pas livrées (décision du chef). Le propriétaire recevra la 0.4.18, qui reprend ces deux P3. La recette finale se fera sur la tête 0.4.18.

## Recette de la 0.4.18 — c03d2577a (26/12)

Test video-masque-page-forte rejoué en local, avec en plus une capture de la page filmée et une capture de la barre en fenêtre étroite. Tout passe.

- **Rectangle « Masquer en direct », conforme.**
  - Le gris est #8f8f8f : 143 mesuré dans l'image de l'onglet, sans écart entre les pixels.
  - Les coins sont droits, et le rectangle déborde de 2 px du même gris.
  - Ça tient sur les cinq pages de test : règle forte de la page, style écrit sur l'élément, couche CSS, champ rempli, très grand texte.
  - À la fin de l'enregistrement, la page retrouve ses styles.
- **Pastille de la barre vidéo, conforme.**
  - Elle se place après « n clics repérés » et affiche « 5 masquées ». Le texte est atténué, comme le compte de clics, sans icône.
  - L'infobulle et le nom accessible disent « 5 données masquées sur la page ». Au singulier : « 1 donnée masquée sur la page ».
  - Il n'y a ni aria-live ni rôle d'annonce.
  - Rien n'est ajouté dans la page filmée.
  - En fenêtre étroite (520 px), la pastille s'efface au premier cran de repli. « 0 clic repéré » reste affiché.
- **Textes, conformes.**
  - Le réglage s'appelle « Masquer en direct ».
  - Les aides `liveMaskHelp`, `blurHelp` et `blurHelpMode` parlent d'un rectangle gris.
  - L'intro de la revue dit « en pavés gris ».
  - Les clés `vrBlurred`, `vrBlurredNone`, `vrZones` et `vrZone` sont retirées.
- **Fiche de vérification à la main, conforme.** La section « Nouveau depuis la 0.4.17 » décrit le rectangle et la pastille, et dit quoi regarder.
- **P3, sans bloquer, pour une prochaine version.** Deux lignes du tableau de la fiche gardent l'ancien mot :
  - 6.6 dit « floutés dans la vidéo » : il faut écrire « couverts d'un pavé gris dans la vidéo » ;
  - 7.19 dit « les données à flouter » : il faut écrire « « Zones masquées » ».
  - Les textes des captures d'images (« floutées ») restent justes : les images sont toujours floutées.

Verdict UX : 0.4.18 conforme.

La CI de c03d2577a n'était pas verte : la 0.4.18 n'est pas livrée. Elle est remplacée par la 0.4.21, recettée ci-dessous. La recette de la 0.4.18 reste valable pour le rectangle du direct, la pastille et les textes.

## Recette des 0.4.19 à 0.4.21 — 795ec0b94 (26/12)

- **Masques incrustés (vidéo et captures d'écran), conformes.**
  - Les pavés font la hauteur d'une ligne de texte, et ils sont nets, plus adoucis.
  - Chaque pavé prend la moyenne de sa part d'image, sous un voile gris.
  - La vidéo et les captures donnent le même rendu.
  - La zone se voit masquée, en gris, sur une page blanche comme sur une page foncée.
- **Planche témoin de l'UX.**
  - Texte court en police normale, de 14 à 96 px, noir sur blanc et blanc sur fond foncé, passé par le vrai code de la vidéo et des captures.
  - Le témoin sans masque se lit partout ; sous les masques, rien ne se lit, à aucune taille.
  - Le test masque-trace vérifie aussi que la zone n'est ni blanche ni noire.
- **Fiche de vérification à la main, conforme.** Elle dit « pavés gris », et les deux P3 de la 0.4.18 (lignes 6.6 et 7.19) sont faits.
- **0.4.20.** Correction d'une carte « capture non envoyée » qui restait affichée à tort après une vidéo abandonnée. Rien ne change dans les écrans recettés.
- **Gardé tel quel.** Les textes des captures d'images disent « floutées ». Ce mot revient dans toute la vérification des captures et dans l'éditeur de l'app. Le choix entre « masquer » et « flouter » se fera plus tard, pour l'app et l'extension ensemble.

Verdict UX : 0.4.21 conforme.

**Validé sur 795ec0b94 :** CI verte (19 réussis, 1 ignoré ; le job « Migrations SQL + pgTAP » est passé à la relance, après une panne d'installation sans lien avec l'extension). Vérifié par l’UX le 26/12 à 19 h 01 UTC. Feu vert final donné.

## Vocabulaire « masquer » dans l'extension — spec de la 0.4.22 (26/12)

**Décision UX.** L'extension dit « masquer » partout, comme la vidéo et le masquage en direct. Ce qui part sur les captures est un pavé gris, pas un flou : « flouter » ne décrit plus le rendu. L'éditeur de l'app garde « Flou » comme **nom d'un effet** (Flou, Pixels, Masque), car c'est vraiment un flou. Le geste général reste « masquer ». Ce point de l'app est à voir avec le chef et le dev principal.

| Réf. | Avant | Après |
| --- | --- | --- |
| A. Popup, aide du mode Captures d'écran | … vous vérifiez alors les données personnelles détectées, floutées dans l'image avant l'envoi. | … vous vérifiez alors les données personnelles détectées, masquées dans l'image avant l'envoi. |
| B. Copie HTML, ligne « Pages protégées » | … remplacées par « Xxxxxx » et floutées. Rien n'est envoyé avant « Envoyer ». | … remplacées par « Xxxxxx » et masquées. Rien n'est envoyé avant « Envoyer ». |
| C1. Bouton d'envoi | Flouter et envoyer 1 capture / 2 captures | Masquer et envoyer 1 capture / 2 captures |
| C1. Bouton d'ajout | Flouter et ajouter 1 étape / 2 étapes | Masquer et ajouter 1 étape / 2 étapes |
| C1. Sans rien à masquer | Envoyer 2 captures | inchangé |
| C2. Résumé par capture | 1 sera floutée · 2 seront floutées · aucune ne sera floutée | 1 sera masquée · 2 seront masquées · aucune ne sera masquée |
| C3. Pastille | 1 zone floutée · 2 zones floutées | 1 zone masquée · 2 zones masquées |
| C4. Case par détection | Flouter : e-mail | Masquer : e-mail |
| C4. Case globale | Tout flouter sur cette capture | Tout masquer sur cette capture |
| C5. Légende | Sera floutée · Détectée, non floutée | Sera masquée · Détectée, non masquée |
| C6. Nom accessible d'une zone | e-mail, floutée · e-mail, non floutée | e-mail, masquée · e-mail, non masquée |
| C7. Avertissement (1) | Cette détection ne sera pas floutée : e-mail. Vérifiez qu'il s'agit bien d'une donnée fictive. | Cette détection ne sera pas masquée : e-mail. Vérifiez qu'il s'agit bien d'une donnée fictive. |
| C7. Avertissement (plusieurs) | (pluriel actuel) | Ces détections ne seront pas masquées : e-mail, téléphone. Vérifiez qu'il s'agit bien de données fictives. |

Ailleurs, on ne touche pas aux autres mots : « Démasquer », « Zones masquées », « pavés gris » existent déjà. Les commentaires et les noms de clés peuvent garder « blur » : seul le texte affiché change.

**Recette attendue :**
- aucun « flou » ni « flout » dans les textes affichés de l'extension (recherche dans `lib/*Strings.ts`, `lib/frStrings.ts` et l'interface) ;
- tests mis à jour ;
- captures de la vérification des captures relues en clair et en sombre, et à la largeur la plus étroite du popup : le bouton « Masquer et envoyer 2 captures » ne doit pas passer sur deux lignes.

### Recette de la 0.4.22 — d91f68d65 (26/12)

Test cadre.e2e : 48 vérifications passent. Écran de vérification des captures relu en 1440 px et en 390 px.

- **Textes, conformes à la spec.** Écran : « 32 seront masquées », « Zone masquée », « Sera masquée », « Détectée, non masquée », « Tout masquer sur cette capture » et « Masquer et envoyer 4 captures ».
- **Bouton d'envoi.** Il tient sur une ligne en 1440 px et en 390 px.
- **Recherche.** « flou » et « flout » ne restent que dans des commentaires du code, aucun dans les textes affichés.
- **Fiche de vérification à la main.** Mise à jour par le dev.

Verdict UX : 0.4.22 conforme.

**Validé sur d91f68d65 :** CI verte (19 réussis, 1 ignoré). Vérifié par l’UX le 26/12 à 21 h 06 UTC. Feu vert donné.
