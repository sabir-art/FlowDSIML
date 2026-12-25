# Recette ON-01 et PB-01, sur claude/dev-mvp 7975e6b18

Date : 2026-12-25.
- Banc : faux Supabase, compte neuf ; 1440 et 390 px, clair et sombre.
- Outils : `e2e/publier-fenetre.e2e.cjs`, avec captures (19 ok, en clair comme en sombre).
- CI de 7975e6b18 : en cours au moment de la recette. La validation finale l'attend.

## ON-01 (bdeade1b) : base conforme

- 390 px : le tiroir ne s'ouvre pas seul. L'accueil vide garde son action.
- 1440 px : la carte « Prochaine étape » ne répète plus le bouton (« Commencez par votre première démo, à gauche »).
- Aucun débordement.
- Encore à livrer, puisque demandé après ce commit :
  - **ON-02 (P2) :** à 390 px, le lien texte « Prise en main · 0/6 » sous les boutons de l'état vide. La pastille est rangée dans « ⋯ », donc le tiroir est introuvable sans ce lien.
  - **ON-03 (P3), point 5 de l'arbitrage :** tant que la liste est vide, le bouton de l'en-tête (« Nouvelle démo », ou « Nouvelle » à 390 px) passe en style secondaire. Aujourd'hui, il y a deux boutons pleins à chaque largeur.
  - **ON-04 (P3) :** « à gauche » passe seul à la ligne dans la carte. Mettre une espace insécable : « à gauche ».

## PB-01 (11208e31d) : conforme à la maquette

- Les cartes « Qui pourra voir la démo ? » et « Autres réglages d'accès » sont en place.
- Bilan replié avec « Voir le détail ». Il se déplie d'office s'il contient une détection non floutée, avec « Masquer le détail ».
- Une seule case, avec le texte du chef. « Publier » reste inactif tant qu'elle n'est pas cochée.
- Mot de passe : le champ s'ouvre dans la carte cochée, avec afficher, copier et l'aide « 8 caractères au moins ».
- 390 px : feuille du bas. « Publier » est visible sans défiler, en pleine largeur, au-dessus d'« Annuler ».
- Contrastes corrects en sombre, encart « À compléter » compris.
- **PB-02 (P3) :** la ligne « 1 détection non floutée (2) Revoir l'étape 2 » répète le numéro. Écrire « 1 détection non floutée · Revoir l'étape 2 ».
- **PB-03 (P2), à vérifier (D12) :** dans le banc, la carte cochée est « Toute personne avec le lien », car c'est l'accès actuel du jeu de test. Pour une démo neuve, la carte cochée doit être l'accès par défaut de l'espace.
  - Quand l'espace impose un accès restreint (domaine ou invitation), cette carte est cochée et « Toute personne avec le lien » est grisé, avec la raison.
  - Il faut un test pour ce cas.
  - Dans la planche, j'avais coché « Toute personne avec le lien » à titre d'exemple. Ce n'est pas une règle.
- **PB-04 (P3) :** le commentaire du code donne l'exemple « ml-exemple.fr et @ml-voisine.fr ». Le « @ » doit être là pour chaque domaine : « @ml-exemple.fr et @ml-voisine.fr ». À vérifier dans le texte affiché.

## Validation (CI de 7975e6b18 verte, 15 succès ; l'instantané des styles est sauté, comme d'habitude)

- **b1a9f6b5, focus et « Ctrl K » :** validé. Avec 7975e6b1, le test parcours-focus est stable : l'écoute du choix de fichiers est posée dès l'ouverture.
- **ON-01, base (bdeade1b) :** validé. ON-02, ON-03 et ON-04 arrivent dans la prochaine poussée.
- **PB-01 (11208e31) :** validé. PB-02, PB-03 et PB-04 restent ouverts. Les choix du dev sont acceptés :
  - l'encart des différences n'apparaît qu'à une nouvelle publication ;
  - le bilan s'ouvre d'office s'il reste une détection non floutée ou des images importées non analysées.

## Recette de la poussée 7975e6b1..551442b4 (SH-01, SH-02, ON-02 à ON-04, PB-02 à PB-04)

- **Banc :** partager-publier (40 ok), adresse-demo (14 ok) et publier-fenetre (27 ok), en clair et en sombre, avec captures ; Démos neuf à 1440 et 390 px. Aucun échec, aucun débordement.
- **SH-01 :** conforme à la maquette 243090b0b.
  - « Partager » s'ouvre sur « Accès » et les autres onglets sont grisés (aria-disabled).
  - Puis viennent l'encart « pas encore en ligne », les cartes (domaine coché, avec ses domaines), le lien des réglages avancés et « Publier » collé en bas. À 390 px, même ordre et bouton en pleine largeur.
  - Choix du dev acceptés : « Publier » attend, avec sa raison, tant que l'accès n'est pas enregistré ; publier à 390 px ouvre Partager ; « Ouvrir » et « Envoyer » restent en icônes.
- **Après publication :** « Copier le lien » est en tête, le lien est raccourci, la carte d'accès est en place, et le toast du mot de passe s'affiche.
- **SH-02 :** il y a un seul champ, « Nom dans l'adresse », avec l'aperçu sous le champ.
  - **SH-03 (P2) :** le champ « Lien de la démo » affiche `…/l/accueil-rh-nJ4zie`, alors que l'aperçu dessous affiche `…/#/l/accueil-rh-nJ4zie`. La même adresse apparaît donc sous deux formes. Règle : l'adresse affichée doit fonctionner si on la recopie à la main. Le champ montre la même forme que l'aperçu, et la copie aussi, sauf si les deux formes ouvrent bien la démo (à vérifier dans le lecteur).
- **ON-02 à ON-04 :** conformes.
  - 390 px : le lien « Prise en main · 0/6 » est sous les boutons, et « Nouvelle » de l'en-tête passe dans « ⋯ ». J'accepte, puisque c'est la règle du 24/12.
  - 1440 px : le bouton de l'en-tête est en secondaire, et « à gauche » ne se coupe plus.
- **PB-02 à PB-04 :** conformes. PB-03 suit D12 et D20. PB-04 était déjà juste à l'affichage, et un test est ajouté.
- **Validation :** OK, sauf SH-03, quand la CI de 551442b4 sera verte.

## Recette de 551442b4..16da62ec (ON-02 corrigé, SH-03, lot A points 13 et 14)

- **Banc :** etats-vides (5), partager-publier (40), adresse-demo (14) et onboarding-import (60) passent, en clair et en sombre. Captures relues.
- **ON-02 :** le lien est visible sous 1 024 px et absent au-dessus. Le test sépare le lien des boutons. OK.
- **SH-03 :** une seule forme, « …/#/d/0b5c1f…0001 » et « …/#/l/accueil-rh-… », la même dans le champ, l'aperçu et la copie. Le lien tient en entier à 390 px. Clos.
- **Point 13 :** « e‑mail » ne se coupe plus, et le dessin du trait d'union est correct dans la police (vu dans « Par domaine e‑mail »). J'accepte que les e-mails envoyés, les en-têtes CSV et les textes du formulaire publié gardent le trait d'union ordinaire. Reste à faire plus tard : le lecteur public, l'extension, les pages légales et l'aide (P3).
- **Point 14 :** l'avis d'import est au-dessus des étapes, avec une croix, et ne couvre plus rien. OK.
  - **A-01 (P3) :** dans la colonne de 250 px, l'avis prend 6 lignes. Texte plus court : « 2 images importées, sans détection automatique. Vérifiez-les et floutez si besoin. »
- **Validation :** OK quand la CI de 16da62ec sera verte. Elle couvre aussi SH-01, SH-02, ON-02 à 04 et PB-02 à 04 de la poussée précédente.
- **Validé sur 16da62ec :** CI verte (15 succès). Sont clos : SH-01, SH-02, SH-03, ON-02 à 04, PB-02 à 04 et le lot A (points 13 et 14). Reste ouvert : A-01 (P3, texte de l'avis d'import).
