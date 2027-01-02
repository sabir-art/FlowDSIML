# Fiche Chrome Web Store : textes pour la version 0.4.36

27/12/2026, mis à jour le 28/12 pour la 0.4.34, puis le 31/12 pour la 0.4.35 et le 02/01/2027 pour la 0.4.36 · UX · demandé par le chef. Le propriétaire reçoit directement la 0.4.36, qui reprend toute la 0.4.31, rend le masquage plus sûr (0.4.32), simplifie l'écran de vérification (0.4.33), accélère la copie des pages lourdes (0.4.34) applique la revue d'interface du 31/12 (0.4.35) et la revue des parcours du 02/01 (0.4.36). Les versions 0.4.27 à 0.4.30 ne sont pas transmises. Elle contient la 0.4.25, la 0.4.26, le retrait de l'ancien envoi automatique, le correctif du bouton d'envoi, une copie plus rapide des pages interactives, des textes justes sur ce que la page rejouée pourra faire, « Bulle à placer » et la raison d’une page non rejouée. Ces textes remplacent ceux du README §2 (21 novembre). Le chef les relit, puis les reporte dans la fiche.

Vérifiés sur l'extension 0.4.31, `415a7f6e9` (branche `claude/dev-extension`), validée par l'UX. Elle est sur main en `7940f81a7`, et la partie app de « Bulle à placer » est en ligne en `7f36b7c00`. La 0.4.32 (`a00daaecd`, validée par l'UX le 28/12, sur main en `36884e099`) ne change ni les textes de la fiche, ni les visuels, ni les permissions. La 0.4.33 (`c829d3887`, validée par l'UX le 28/12) ne change ni les permissions ni les textes de la fiche ; seule la capture 3 est refaite (§7). La 0.4.34 (`9383808f8`, validée par l'UX le 28/12) ne change ni les permissions, ni les textes de la fiche, ni les visuels. La 0.4.35 (`3c982abd7`, revue d'interface du 31/12, lots X1 à X3, validée par l'UX le 31/12) ne change ni les permissions ni les textes de la fiche ; les captures 1 et 3 sont refaites (§7).

## 1. Ce qui change par rapport à la fiche actuelle

- **Quatre modes, avec leur nouveau nom :** « page HTML » devient « Page interactive », et Sandbox apparaît. Chaque mode dit quand le choisir (spec `specs/extension-0425-nouvel-utilisateur.md`, section 0.4.26).
- **« floutées » devient « masquées » :** les données repérées peuvent être floutées, pixelisées ou cachées par un aplat (`microcopy.md`).
- **« rien n'est envoyé avant votre validation » devient « rien ne part sans un clic sur « Envoyer » » :** c'est le nom du bouton, et l'envoi automatique a été retiré en 0.4.25.
- **Le micro :** la vidéo enregistre la voix par défaut, et Chrome demande l'accès au micro la première fois.

## 2. Champs courts (inchangés)

| Champ | Texte | Limite |
| --- | --- | --- |
| Nom | TutoClick Capture | 45 caractères |
| Résumé | Créez une démo interactive en parcourant votre logiciel : chaque clic devient une étape, avec sa bulle d’explication. | 117 sur 132 |
| Catégorie | Productivité, puis Outils | |
| Langue | Français | |
| Visibilité | Non répertoriée | |

## 3. Description détaillée (nouvelle)

> TutoClick Capture enregistre votre parcours dans un logiciel web et en fait une démo interactive, prête à partager.
>
> Quatre façons de capturer
> - Captures d’écran : une image à chaque clic. Le plus simple pour un tutoriel pas à pas.
> - Page interactive : la vraie page, nette et cliquable. Pour montrer un écran dans le détail.
> - Vidéo : l’onglet filmé, avec votre voix. Pour une démonstration commentée.
> - Sandbox : des pages à explorer librement, sans parcours imposé. Pour faire essayer le logiciel.
>
> Comment ça marche
> 1. Ouvrez votre logiciel, cliquez sur l’icône TutoClick et choisissez un mode.
> 2. Faites votre parcours. Chaque clic devient une étape.
> 3. Vérifiez la capture : les données personnelles repérées sont masquées. La détection se fait dans votre navigateur, et rien ne part sans un clic sur « Envoyer ».
> 4. Retouchez la démo dans TutoClick, puis partagez-la par lien, dans votre intranet ou en paquet SCORM.
>
> Limites connues de cette version
> - Le format mobile (téléphone ou tablette) et la capture de la page entière à chaque clic arriveront dans une prochaine version.
> - La taille de l’onglet s’obtient en redimensionnant la fenêtre : elle peut différer de quelques pixels.
>
> L’extension a besoin d’un compte TutoClick. Elle ne capture que pendant l’enregistrement, sur l’onglet choisi et, si vous l’activez, sur les onglets ouverts depuis lui. En vidéo, Chrome vous demande l’accès au micro la première fois.

Contrôles :
- les quatre noms et sous-titres sont ceux du popup ;
- pas de superlatif, pas d'emoji, pas de nom de structure réelle ;
- « Bientôt » est toujours affiché dans le popup pour Mobile et Page entière : les limites restent justes.

## 4. Notes de version 0.4.36 (champ « Nouveautés », si la fiche l'affiche)

> - Le mode HTML s’appelle maintenant « Page interactive ». Chaque mode dit quand le choisir.
> - Rien ne part sans votre clic sur « Envoyer » : même sans donnée personnelle repérée, la vérification attend.
> - En vidéo, votre voix est enregistrée sans réglage. Si Chrome refuse le micro, TutoClick le dit.
> - La vérification d’une page interactive replie les détails techniques : l’essentiel reste visible.
> - Le bouton d’envoi affiche toujours son texte, même quand le réseau est lent.
> - La copie d’une page interactive est plus rapide.
> - La vérification dit honnêtement si la page interactive pourra être rejouée.
> - Pendant la copie d’une page, la barre affiche le temps écoulé et permet d’annuler.
> - Une étape dont la cible était cachée est marquée « Bulle à placer » : vous placez la bulle dans l’éditeur.
> - La vérification dit pourquoi une page ne sera pas rejouée.
> - Masquage plus sûr : les zones suivent la page jusqu’à la prise de l’image, quel que soit le zoom ou l’écran.
> - Avec une seule capture, la vérification montre l’image en grand.
> - Les zones masquées qui se touchent sont réunies en une seule.
> - Si la page bougeait pendant la capture, la zone masquée est agrandie et vous pouvez la réduire à la main.
> - Les pages lourdes se copient plus vite ; une image trop lente apparaît comme une zone grise.
> - Dans le popup, la destination de la capture s’affiche avant le choix du mode.
> - La connexion du popup reprend celle de l’application.
> - Les écrans de vérification portent le même titre, avec des textes plus nets.
> - Quand un envoi est refusé, le message dit quoi faire.
> - L’envoi des captures montre tout de suite qu’il a commencé.
> - Le premier écran propose de créer un compte.
> - Les dates s’écrivent comme dans l’application : l’heure en « 14:32 », l’année seulement si ce n’est pas l’année en cours.
> - Le popup n’affiche plus de message inutile après une déconnexion.

## 5. Pratiques de confidentialité : ce qui change

- **Contenu des sites web :** « Captures d’écran, pages interactives et vidéo de l’onglet enregistré, envoyées seulement après un clic sur « Envoyer » ».
- **Voix et webcam :** la vidéo enregistre maintenant le micro par défaut. L'accès au micro passe par la demande de Chrome, sans nouvelle permission au manifeste. La déclaration et la politique de confidentialité sont à mettre à jour : voir §6, à valider par le propriétaire.
- Les autres lignes (objectif unique, autorisations, cases à cocher, politique de confidentialité) ne changent pas.

## 6. À valider par le propriétaire avant publication

Ce sont des textes légaux : le propriétaire décide. **La publication de la 0.4.36 sur le Chrome Web Store attend sa validation** (décision du chef, 27/12, reconduite pour la 0.4.34, la 0.4.35 et la 0.4.36).

### a) Politique de confidentialité de l'extension

Fichier : `apps/web/public/extension/confidentialite.html`, tableau des données envoyées.

| Ligne | Texte actuel | Texte proposé |
| --- | --- | --- |
| Voix et webcam (colonne « Données ») | Voix et webcam, si vous les activez pour une vidéo | Voix (micro activé par défaut, désactivable avant chaque vidéo) et webcam (si vous l’activez) |
| Voix et webcam (« Pourquoi », « Quand ») | Ajouter votre commentaire à la vidéo · Avec la vidéo, après votre vérification | inchangés |
| Contenus capturés (colonne « Données ») | Captures d’écran, pages HTML ou vidéo de l’onglet enregistré | Captures d’écran, pages interactives ou vidéo de l’onglet enregistré |

La deuxième ligne suit seulement le nouveau nom du mode. Elle n'ajoute ni ne retire aucune donnée.

### b) Déclaration du Chrome Web Store

Fichier : `docs/extension/store/fiche.md`, « Données à déclarer ».

| Catégorie du formulaire | Oui / Non | Détail proposé |
| --- | --- | --- |
| Informations permettant d’identifier personnellement l’utilisateur | Oui | Adresse e‑mail du compte TutoClick (connexion). Voix (micro activé par défaut, désactivable) et image de la webcam (si activée), enregistrées avec une vidéo et envoyées seulement après la vérification, au clic sur « Envoyer ». |
| Contenu des sites web | Oui | Captures d’écran, pages interactives et vidéo de l’onglet enregistré, envoyées seulement après la vérification, au clic sur « Envoyer ». |

Les autres lignes ne changent pas.

## 7. Visuels (refaits le 27/12)

Ils sont refaits avec `render.cjs`, sur des données fictives seulement : page « ExampleCRM » servie en local sous `app.example.com`, espace Acme.
- **Capture 1** (`capture-1-1280x800.png`) : le popup avec les quatre modes et leurs sous-titres, à côté de la page ExampleCRM. Le titre ne change pas. **Image refaite le 02/01/2027** sur la 0.4.36 (`cb5998dfe`) : seul le pied change, il affiche « Version 0.4.36 ». La ligne « Dans Acme · Nouvelle démo » reste au-dessus des modes (depuis la 0.4.35).
- **Capture 5** (`capture-5-1280x800.png`) : la fenêtre « Nouvelle démo » de l'app (main `7940f81a7`), avec les quatre types. Nouveau titre : « Quatre façons de capturer ». Phrase : « Captures d’écran, page interactive, Sandbox ou vidéo : choisissez selon ce que vous voulez montrer. »
- **Capture 3 :** son titre suit le nouveau vocabulaire, « Données personnelles masquées avant l’envoi », avec « rien ne part sans votre clic sur « Envoyer » ». **Image refaite le 28/12** sur l'écran de vérification de la 0.4.33 (`c829d3887`) : une seule capture en grand, le bandeau « Regardez aussi l’image… », la page de test fictive, et des cadres qui couvrent bien les données floutées. **Image refaite le 31/12** sur la 0.4.35 (`b796555f1`) : titre « Vérifier avant l’envoi », bouton « Supprimer la capture ».
