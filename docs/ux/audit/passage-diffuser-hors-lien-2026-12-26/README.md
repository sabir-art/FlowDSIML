# Passage « Diffuser une démo hors du lien » — 26 décembre 2026

Demande du chef : tous les exports et intégrations, et la Médiathèque, en 1440 et 390 px, en clair et en sombre. Il faut aussi vérifier que ce que reçoit la personne finale, fichier ou page, est lisible et respecte les masques.

## Méthode

- **Version testée.** `claude/dev-mvp` à b32b8284, avec le faux Supabase et des données fictives (Mission Locale Exemple, `*.acme.example`).
- **Tests repris, avec captures, en clair et en sombre :**

  | Test | Vérifications |
  | --- | --- |
  | exports (PDF, GIF) | 43 |
  | hors-ligne | 23 |
  | distribute (SCORM, Intranet, e-mail, « Où elle est diffusée », faux LMS) | 109, 1 en échec local, voir plus bas |
  | export-mp4 | 37 |
  | media-page | 27, et 13 à 390 px |
  | partager | 110 |
  | page-personnalisee | 37 |

- **Masques.** J'ai lu dans le code d'où partent les exports (`exportData.ts`, et le serveur pour SCORM et hors ligne).
- **Planches.**
  - `planche-diffuser.png` : SCORM, paquet prêt, Intranet (cadre et pop-up), SCO lu dans le faux LMS, hors ligne (avant, prête, archive ouverte sans réseau), MP4 (options et vidéo prête), Médiathèque.
  - `planche-partager-page.png` : Intégrer, Exporter, Page de la démo (clair et sombre), page publique personnalisée, Intranet en sombre.
  - `planche-mediatheque-390.png`.

## Ce que reçoit la personne finale

- **Masques respectés.** Tous les exports partent de la **version publiée** et de ses images du bucket `published`, où le flou et le recadrage sont incrustés depuis le 16/12. Cela vaut pour le PDF, le GIF, le MP4, SCORM, le hors ligne, l'intégration et la page publique. Une démo non publiée ne s'exporte pas : la fenêtre le dit. Aucun export ne repart des captures d'origine.
- **Lisible.**
  - Le SCO s'ouvre dans le faux LMS avec le lecteur complet.
  - L'archive hors ligne se lit sans réseau. Un lien externe y affiche « Disponible en ligne seulement » au lieu de s'ouvrir.
  - Le MP4 est livré avec son fichier de sous-titres `.vtt`.
  - La page publique personnalisée (« Votre démo, Globex ») est lisible en sombre, avec le bouton d'action et le pied de page légal.
- **Prévenir.**
  - L'export dit « Le fichier n'est pas protégé par l'accès. ».
  - Le hors ligne dit « Toute personne qui a le fichier voit la démo, sans mot de passe. », puis précise : pas de suivi ni de formulaire de lead, et pas de mise à jour après une republication.
  - L'Intranet signale un site non autorisé (« … n'est pas dans les sites autorisés »), avec « L'ajouter ».

## Ce qui est conforme côté auteur

- **Diffuser.**
  - Les onglets Formation, SCORM, Intranet, Hors ligne, E-mail et « Où elle est diffusée », avec leur nombre.
  - SCORM : la version, le critère de réussite, « Ce que reçoit le LMS » et l'option des statistiques.
  - Intranet : les plateformes, le format, l'aperçu et le code à copier.
  - Hors ligne : la taille estimée et la limite.
- **Partager.** Les rubriques Intégrer (trois formats, taille) et Exporter (PDF, GIF, MP4), ainsi que Page de la démo (titre, description, bouton, style, réglages).
- **Médiathèque.** Import avec catégorie déduite et « Changer », filtres avec compteurs, menu d'une carte (Renommer, Catégorie, Télécharger, Voir les démos qui l'utilisent, Supprimer). En 390 px, les filtres deviennent une liste et les cartes restent lisibles.
- **Thème sombre.** Tout est conforme.

## Liste priorisée pour le dev principal

Pas de P1.

### P2

**DX-01 — Fichiers déjà diffusés avant le 16/12 : rien ne dit qu'ils montrent encore les parties recadrées.**

- **Le problème.** Le bandeau « Démos à republier » couvre la démo en ligne. Mais un paquet SCORM déposé dans un LMS, une archive hors ligne ou un PDF, un GIF ou un MP4 téléchargés avant le 16/12 viennent d'une version où l'image recadrée était entière. Ces fichiers restent tels quels chez la personne qui les a reçus.
- **À faire, sur une démo concernée par le bandeau** (version publiée avant le correctif, avec une étape recadrée) :
  - **« Où elle est diffusée ».** Chaque diffusion faite depuis cette version porte la pastille d'avertissement « Contient des parties recadrées ». Sa ligne dit : « Republiez la démo, puis régénérez ce fichier et remplacez-le là où il est déposé. »
  - **Fenêtre « Démos à republier ».** Elle ajoute, sous la démo : « et 2 fichiers diffusés à régénérer », avec un lien vers « Où elle est diffusée ».
  - **Après la republication**, la pastille devient « Version ancienne · à régénérer », comme pour les autres diffusions anciennes. Elle disparaît quand le fichier est régénéré.
- **Recette.** Une démo publiée avant le correctif, avec une étape recadrée et une diffusion SCORM : la pastille et la phrase s'affichent, la fenêtre de la liste compte le fichier, et la pastille disparaît après la régénération.

**DX-02 — Aucun test ne vérifie les masques dans les fichiers exportés.**

- **Le problème.** Le code part bien des images publiées, mais aucun test de bout en bout ne le prouve. Un changement futur, par exemple exporter le brouillon, passerait sans alerte.
- **À ajouter.** Une démo publiée dont l'étape 1 a une zone de flou sur une adresse fictive. Pour chaque format, on vérifie que la zone est floutée dans ce que reçoit la personne finale :
  - PDF : image de la page 1 ;
  - GIF et MP4 : première image ;
  - SCORM et hors ligne : image de l'étape 1 dans l'archive.

  La vérification se fait par écart de pixels avec l'image publiée, ou par une absence de netteté dans la zone. On contrôle aussi le recadrage : la partie coupée est absente.

### P3

**DX-03 — Test distribute : un libellé périmé, et l'adresse du lecteur en local.**

- Le libellé « Lecteur : couverture « Launch the demo » puis démarrage » ne correspond plus au bouton cliqué, « Lancer la démo ». Il faut le corriger pour la règle D23.
- En local, « popup.js : lecteur avec réglages » échoue parce que l'adresse du lecteur public (`PUBLIC_PLAYER`) diffère de celle de la CI. Le test est vert en CI. Le mieux est de lire l'adresse dans la même variable que l'app, pour que le test passe partout.

## Non couvert

- Diffuser en 390 px : l'éditeur ne s'utilise que sur ordinateur. Partager, lui, a été vu en 390 px dans les passages précédents.
- Ouverture des fichiers PDF et GIF eux-mêmes : les tests vérifient leur génération et leur aperçu, pas leur rendu page par page.

## Recette de DX-01 à DX-03 — ae17c6e78 (26/12)

Tests lancés en local : fichiers-a-regenerer (10 vérifications en clair, 10 en sombre), exports-masques (27) et distribute (77). Captures relues.

- **DX-01, conforme.**
  - Dans « Où elle est diffusée », chaque paquet SCORM fait depuis une version à republier porte une pastille, « Contient des parties recadrées » ou « À régénérer » selon la raison. Sa ligne dit : « Republiez la démo, puis régénérez ce fichier et remplacez-le là où il est déposé. »
  - La fenêtre « Démos à republier » ajoute « et 2 fichiers diffusés à régénérer », avec un lien vers « Où elle est diffusée ». En lecture seule, le nombre s'affiche sans lien.
  - Après la republication : « Version ancienne », avec « Générer la version N ». La pastille disparaît quand le fichier est régénéré.
  - **Choix du dev validés :**
    - pas de « Générer la version N » tant que la démo est à republier ;
    - plus de pastille sur les anciens paquets d'un format déjà refait, puisque la note « Un paquet SCORM est une copie… » rappelle de remplacer chaque dépôt.
- **DX-02, conforme.** Le test exports-masques vérifie le PDF, le GIF, le MP4 et le SCORM : chacun part de l'image publiée, la partie coupée est absente et la zone masquée est illisible.
- **DX-03, conforme.** Le libellé dit « Lancer la démo », et le test distribute passe aussi en local.

**Validé sur ae17c6e78 :** CI verte (19 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 20 h 37 UTC. DX-01 à DX-03 sont clos.
