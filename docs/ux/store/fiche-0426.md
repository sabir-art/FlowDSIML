# Fiche Chrome Web Store : textes pour la version 0.4.26

27/12/2026 · UX · demandé par le chef. Le propriétaire reçoit directement la 0.4.26, qui contient la 0.4.25. Ces textes remplacent ceux du README §2 (21 novembre). Le chef les relit, puis les reporte dans la fiche.

Vérifiés sur l'extension `aa046948d` (branche `claude/dev-extension`), validée par l'UX.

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

## 4. Notes de version 0.4.26 (champ « Nouveautés », si la fiche l'affiche)

> - Le mode HTML s’appelle maintenant « Page interactive ». Chaque mode dit quand le choisir.
> - Rien ne part sans votre clic sur « Envoyer » : même sans donnée personnelle repérée, la vérification attend.
> - En vidéo, votre voix est enregistrée sans réglage. Si Chrome refuse le micro, TutoClick le dit.
> - La vérification d’une page interactive replie les détails techniques : l’essentiel reste visible.

## 5. Pratiques de confidentialité : ce qui change

- **Contenu des sites web :** « Captures d’écran, pages interactives et vidéo de l’onglet enregistré, envoyées seulement après un clic sur « Envoyer » ».
- **Voix :** la vidéo enregistre maintenant le micro par défaut. L'accès au micro passe par la demande de Chrome, sans nouvelle permission au manifeste. **À confirmer par le DPO :** faut-il déclarer l'enregistrement de la voix dans le formulaire, et dans quelle catégorie ?
- Les autres lignes (objectif unique, autorisations, cases à cocher, politique de confidentialité) ne changent pas.

## 6. Visuels à reprendre (pas encore faits)

Les captures du 21 novembre montrent l'ancien vocabulaire :
- **capture 1** (popup) : les anciens noms et sous-titres des modes ;
- **capture 5** (« les 3 types de contenu ») : il y a maintenant quatre modes.

Je les reprends avec `render.cjs` sur l'extension 0.4.26 et l'app avec le badge « Page interactive », dès que ce badge est en ligne. Données fictives seulement (Acme, ExampleCRM, adresses en example).
