# Capture en direct (r013) — spec UX

Date : 24/12/2026.
- **Maquette :** `docs/ux/propositions/capture-en-direct/planche.html` et `.png`. Règle D13 : le dev copie la maquette.
- **Conception technique :** `docs/tech/capture-en-direct.md`, 55db3aa5.
- **Voie :** la spec est écrite pour la voie A (montrer sans envoyer). En voie B, seuls les textes marqués **[A]** changent. La voie est encore à choisir par le propriétaire.
- **Données :** fictives seulement (Acme, Démo CRM).

## 0. Repère commun : l’étape « Non envoyée »

- **Vignette :** contour en pointillé, 1,5 px, couleur `--primary`, à la place du contour plein.
- **Badge** sous le titre de l’étape : icône Lucide `cloud-off`, 12 px, puis « Non envoyée », en `--primary`, 11 px, graisse 600.
- **Titre de l’étape :** celui que renvoie l’extension, déjà masqué par la détection, sinon « Étape n ».
- **Rien d’autre :** pas de barre colorée à gauche, et pas d’opacité réduite, pour rester lisible.
- **Nom accessible de la ligne :** « Étape 3, Créer un contact, Non envoyée ». Le titre affiché doit y figurer (WCAG 2.5.3). Sans titre sûr : « Étape 3, Non envoyée ».
- **Bulle d’aide sur le badge :** « Gardée dans ce navigateur jusqu’à votre vérification. » **[A]**
- **Pendant l’envoi :** quand une étape est envoyée, son badge devient « ✓ Envoyée » (icône `check`, `--ok`) pendant le temps de l’envoi. Il disparaît quand le vrai éditeur s’ouvre.

- **Modes HTML et Sandbox (pas d’image avant l’envoi) :** on montre le nom de l’écran et l’icône Lucide `file-code`, centrée sur `--sunken`. Ce rendu vaut pour la liste, le canevas et la mosaïque de la carte. Le canevas ajoute : « Aperçu de la page après l’envoi. »

## 1. Mes démos : carte « Capture en cours »

- **Place :** première carte de la grille, avant les démos, dans l’affichage en cartes comme en liste. Elle n’apparaît que si la réponse `fd:live` porte l’espace ouvert.
- **Vignette :** mosaïque des 3 dernières étapes (une grande, deux petites). Contour de la carte en pointillé `--primary`.
- **Titre :** « Capture en cours ».
- **Pastille d’état :**
  - « En direct », avec un point, sur fond `--psoft` ;
  - « En pause », avec l’icône `pause`, en neutre ;
  - « Vérification », avec l’icône `shield-check`, en neutre ;
  - « Envoi… 4 sur 7 », en neutre.
- **Ligne de détail :** « 7 étapes · visible seulement dans ce navigateur ». C’est la phrase qui dit que la carte n’existe qu’ici. **[A]** En voie B : « 7 étapes · par Alice ».
- **Action :** bouton « Voir la capture », qui ouvre la vue du §3. Toute la carte est cliquable, comme les autres cartes.
  - Pas de menu ⋯ : il n’y a rien à renommer ni à déplacer avant l’envoi.
- **Pas de compteur :** la carte ne compte pas dans « Toutes · n » ni dans la bande des chiffres.
- **Capture annulée :** la carte disparaît au message suivant. Un message `role="status"` dit « Capture annulée. Aucune étape n’a été envoyée. »
- **Démo existante :** pour une capture lancée depuis une démo existante, la carte ne s’affiche pas. C’est la carte de cette démo qui porte la pastille « Capture en cours ».

## 2. Éditeur ouvert, ajout d’étapes

- **Arrivée des étapes :** elles arrivent une à une à l’endroit choisi, avec le repère du §0. Les étapes suivantes sont renumérotées tout de suite : 3, 4 et 5 sont nouvelles, « Remplir la fiche » devient 6.
- **Ligne de repère :** « Les prochaines arriveront ici », sous la dernière étape reçue, en pointillé `--primary`. Le texte actuel `here*` est remplacé.
- **Sélection :** cliquer une étape provisoire l’affiche dans le canevas, flou déjà appliqué.
  - Le panneau de droite est remplacé par : « **Étape 5** · Non envoyée. Cette étape est encore dans votre navigateur. Elle sera modifiable après l’envoi. » **[A]**
  - Aucun outil, aucun glisser. Les touches de déplacement ou de suppression n’ont aucun effet.
- **Bandeau,** à la place de `arriveEnd` : « **Capture en cours · 3 étapes** » et « Elles s’ajoutent ici au fil de vos clics. Vous pourrez les modifier après l’envoi. »
  - Boutons : « Revenir à la capture » et « Annuler l’ajout », qui existent déjà.
- **Annonces :** une seule annonce `aria-live="polite"` par arrivée, regroupée toutes les 2 secondes : « 2 nouvelles étapes ». On n’annonce pas étape par étape.
- **Le reste de l’éditeur ne change pas :** les vraies étapes restent modifiables pendant la capture.

## 3. Nouvelle démo : vue de la capture

- **Route :** une vue à part, en lecture seule, de la même forme que l’éditeur : liste à gauche, canevas au centre, pas d’inspecteur.
- **Barre du haut :** « ‹ Capture en cours », la pastille d’état du §1, et le bouton « Revenir à la capture ».
- **Bandeau d’information :** « **Rien n’est encore envoyé** » et « Les étapes restent dans ce navigateur jusqu’à votre vérification. Vous les modifierez dans l’éditeur après l’envoi. » **[A]**
- **Suivi :** l’aperçu suit la dernière étape tant que la personne n’en choisit pas une autre. S’il en a choisi une, il reste dessus ; la ligne « Prochaine étape… » montre seulement qu’une étape est arrivée.
- **Après l’envoi :**
  - le véritable éditeur remplace la vue, sans rechargement ni saut, car les identifiants sont déjà définitifs ;
  - un toast dit « Démo envoyée. Vous pouvez la modifier. » ;
  - le focus va sur le titre de l’éditeur.
- **Sans capture :** si la vue est ouverte alors qu’il n’y a pas de capture (lien direct, capture finie ailleurs), on affiche l’état vide « Aucune capture en cours » avec « Retour à Mes démos ».

## 4. États, même bandeau dans l’éditeur et dans la vue

Le gabarit est celui du bandeau actuel : icône, titre en gras, une phrase, une action au plus. Le rouge est réservé à la limite atteinte.

| État | Ton | Titre | Phrase | Action |
| --- | --- | --- | --- | --- |
| Enregistrement | Primaire doux | Capture en cours · n étapes | Elles s’ajoutent ici au fil de vos clics. Vous pourrez les modifier après l’envoi. | Revenir à la capture · Annuler l’ajout |
| Pause | Neutre, `pause` | Capture en pause · n étapes | Reprenez-la depuis la barre de l’extension. | Revenir à la capture |
| Vérification | Neutre, `shield-check` | Vérification en cours · n étapes | Relisez les zones floutées dans l’onglet de vérification, puis envoyez. | Ouvrir la vérification (met l’onglet de vérification devant) |
| Envoi | Primaire doux, `upload` | Envoi… 4 sur 7 | Gardez ce navigateur ouvert jusqu’à la fin. | — ; barre `role="progressbar"` avec `aria-valuenow` et `aria-valuemax` |
| Envoi arrêté | Attention | L’envoi s’est arrêté à 4 sur 7 | Rien n’est perdu. Il reprendra là où il s’est arrêté, sans doublon. | Réessayer |
| Annulée | Information | Capture annulée | Aucune étape n’a été envoyée. | — ; les étapes provisoires disparaissent |
| Extension trop ancienne | Information | Capture en cours · n étapes | Elles arriveront à la fin de la capture. Mettez l’extension à jour pour les voir arriver une à une. | Revenir à la capture |
| Limite proche (3 étapes ou moins avant) | Attention | Encore 3 étapes possibles | Le plan Free permet 30 étapes par démo. Au-delà, elles ne pourront pas être envoyées. | Voir les plans (administrateur ; sinon « Demandez à un administrateur de l’espace. » et pas de bouton) |
| Limite atteinte | Erreur | Limite de 30 étapes atteinte | Les étapes suivantes ne seront pas envoyées. Terminez la capture ou passez au plan Pro. | Voir les plans (même règle) |

Comportement des bandeaux :
- `role="status"` pour tous. Le changement d’état est annoncé une fois, sans voler le focus.
- Compte différent dans l’app et dans l’extension : aucun bandeau, aucune étape (conception §4.3).
- Pour une démo existante, la limite compte les étapes déjà présentes plus les étapes provisoires.

## 5. Popup de l’extension : capture non envoyée retrouvée

Ce panneau s’affiche à l’ouverture du popup, à la place de « Démarrer », tant que la personne n’a pas choisi.

- **Capture finie mais pas envoyée :**
  - titre : « Une capture n’a pas été envoyée » ;
  - encadré : « 7 étapes · Démo CRM » et « Commencée le 24/12 à 10:42 · espace Acme ». Pour une nouvelle démo, « Nouvelle démo » remplace le nom ;
  - phrase : « Elle est toujours dans ce navigateur. Choisissez avant d’en commencer une autre. » **[A]** ;
  - boutons : « **Vérifier et envoyer** » (primaire), qui ouvre la page de vérification, et « Supprimer » (secondaire, en rouge).
  - Je retiens « Vérifier et envoyer » plutôt que « Reprendre » : on sait ce qui va se passer.
- **Envoi coupé :**
  - titre : « L’envoi s’est arrêté à 4 sur 7 » ;
  - encadré : « Démo CRM · espace Acme » et « Les 4 premières étapes sont déjà dans la démo. » ;
  - boutons : « **Reprendre l’envoi** » (primaire) et « Supprimer ».
- **Confirmation de « Supprimer »,** dans le popup, sans fenêtre de plus :
  - titre : « Supprimer cette capture ? » ;
  - phrase : « Les 7 étapes n’ont pas été envoyées : elles seront perdues. » Si l’envoi était coupé : « Les 3 étapes non envoyées seront perdues. Les 4 déjà dans la démo restent. » ;
  - boutons : « Supprimer les 7 étapes » (danger plein) et « Annuler ». Le focus va sur « Annuler ».
- **Focus à l’ouverture :** sur le bouton primaire. Le titre est lu grâce à `aria-labelledby` sur le panneau.
- **Présentation (décision du 24/12, après le retour du dev extension) :**
  - carte d’information sur `--surface-sunken` avec un filet `--border`, en tête de l’accueil, `role="status"` ;
  - icône Lucide `cloud-off` dans une pastille `--psoft`, la même que le badge « Non envoyée » de l’app. Pas d’ambre : rien n’est en erreur, et rien n’est perdu tant que la personne ne supprime pas.
- **Les modes sont masqués, pas grisés,** tant que la carte est là. Des modes grisés inviteraient à cliquer sans effet ; la phrase « Choisissez avant d’en commencer une autre. » dit pourquoi ils manquent.
- **Variantes de l’encadré :**
  - « 1 étape · Catalogue » au singulier ;
  - « Vidéo · Catalogue » pour une vidéo ;
  - « 3 étapes · Nouvelle démo » quand la capture vise une nouvelle démo.
- **Les deux boutons primaires sont distincts :**
  - « Vérifier et envoyer » quand la capture est finie mais que l’envoi n’a pas commencé. Il rouvre la vérification.
  - « Reprendre l’envoi » seulement quand l’envoi a été coupé en cours.
  - Si l’extension ne sait pas distinguer les deux cas, on affiche « Vérifier et envoyer ».
- **Capture demandée par un autre chemin** (depuis l’éditeur) : « Une capture n’a pas été envoyée. Ouvrez l’extension pour la vérifier et l’envoyer, ou la supprimer. »
- **Capture d’un autre compte sur ce navigateur** (décision du 24/12) :
  - même carte, sans encadré de détails et sans bouton principal ; on ne montre rien de la capture ;
  - titre : « Une capture d’un autre compte attend sur ce navigateur » ;
  - aide : « Elle n’appartient pas au compte connecté. Supprimez-la pour démarrer une nouvelle capture. » L’ancienne phrase (« En démarrer une nouvelle la supprimera. Supprimez-la d’abord… ») se contredisait, car le démarrage est bloqué ;
  - seul bouton : « Supprimer ». Confirmation : « Supprimer cette capture ? », « Elle n’a pas été envoyée : elle sera perdue pour l’autre compte. », « Supprimer la capture » et « Annuler » (focus) ;
  - depuis l’app : « Une capture d’un autre compte attend sur ce navigateur. Ouvrez l’extension pour la supprimer avant d’en démarrer une. »
- **Démo disparue avant l’envoi** (écrans de vérification) : « Cette démo n’existe plus, ou vous ne pouvez plus la modifier. Rien n’a été envoyé : vos captures restent dans ce navigateur. »
- **Apostrophe typographique ’** dans tous ces textes.
- **Précisions du 24/12, sur les choix du dev extension (53d8bce5) :**
  - **Nouvelle démo :** on affiche le titre donné par la personne, et « Nouvelle démo » seulement s’il n’y en a pas.
  - **Singuliers validés :** « La première étape est déjà dans la démo. » ; « L’étape n’a pas été envoyée : elle sera perdue. » avec le bouton « Supprimer l’étape » ; « L’étape non envoyée sera perdue. Celle déjà dans la démo reste. »
  - **Vidéo :** « Vidéo · Catalogue » sans date ; « La vidéo n’a pas été envoyée : elle sera perdue. » avec le bouton « Supprimer la vidéo ».
  - **Envoi coupé :** la phrase devient « Le reste est toujours dans ce navigateur. Choisissez avant d’en commencer une autre. », car une partie est déjà dans la démo.

## 6. Téléphone et fenêtres étroites

- **Sur téléphone, les écrans 1 à 4 ne s’affichent jamais.** En voie A, il n’y a ni extension ni capture sur ce navigateur, donc rien n’est montré. Aucun texte n’est à prévoir.
- **En voie B,** le téléphone montrerait les états 1 à 4 d’une capture faite ailleurs. La maquette 390 sert alors telle quelle, avec « par Alice ».
- **Fenêtre étroite d’ordinateur (390 px, cas réel) :** il faut la maquette 390, et le dev la copie.
  - La carte est pleine largeur.
  - Dans l’éditeur, les boutons du bandeau passent sous le texte. La liste des étapes est celle de la vue mobile actuelle.
  - Dans la vue de capture, le canevas est masqué ; seule la liste reste, avec la barre d’envoi.

## 7. Critères de recette

- Toutes les combinaisons, 1440 et 390 px, clair et sombre : aucun débordement, et contraste ≥ 4,5:1 pour le badge, la pastille et la ligne de repère.
- Une étape provisoire ne peut être ni modifiée, ni déplacée, ni supprimée, au clic comme au clavier.
- Chaque étape provisoire porte le nom accessible « Étape n, titre, Non envoyée ». Les arrivées sont annoncées au plus une fois toutes les 2 secondes.
- Le passage de la vue de capture à l’éditeur se fait sans doublon ni saut. Le focus va sur le titre.
- En voie A, aucune requête vers Supabase pendant la capture : le test vient de la conception, je le recette aussi.

- **Mise à jour du 25/12 (arbitrage C1 à C3, lot 0.4.6) :**
  - le bouton de confirmation dit toujours « Supprimer la capture », et le nombre d’étapes reste dans la phrase ;
  - carte d’un autre compte : titre « Capture d’un autre compte », aide « Elle n’appartient pas à ce compte. Supprimez-la pour en démarrer une nouvelle. » ;
  - cette carte gagne une issue neutre, « Changer de compte » (secondaire), avant « Supprimer ».
