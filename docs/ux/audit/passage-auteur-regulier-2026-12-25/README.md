# Passage d'un auteur régulier : l'éditeur (1er écran)

Date : 2026-12-25.
- Version : claude/dev-mvp a3f3bf13.
- Banc : faux Supabase, données fictives (Acme, ExampleCRM, alice@acme.example).
- Démo « Démo CRM », 3 étapes : 1440, 1280 et 1024 px, en clair et en sombre.
- Écrans vus : Édition (étape 1 avec bulle, étape 2 sans bulle), Commentaires ouverts, menu « ⋯ » de l'étape, Aperçu, Analytics de la démo.
- Aucun débordement horizontal, aucune erreur de page.

Classement : du plus gênant au moins gênant.

## ED-01 — P2 — Une donnée détectée et non floutée est invisible dans l'éditeur

- **Ce qu'on voit :** l'adresse « alice@acme.example » apparaît en clair en haut des captures 1 et 2, dans l'éditeur comme dans l'Aperçu. Seule la fenêtre Publier la signale (« 1 détection non floutée · Revoir l'étape 2 »). Sur le canevas et dans la liste des étapes, rien ne la montre.
- **Pourquoi c'est gênant :** l'auteur ne découvre le risque qu'au moment de publier, alors qu'il est sur l'étape depuis le début.
- **Attendu :**
  - sur le canevas, chaque détection non floutée est entourée d'un contour pointillé de la couleur d'avertissement, avec une petite étiquette « Adresse e‑mail · Flouter » ; un clic floute la zone ;
  - dans la liste des étapes, la vignette de l'étape porte un badge d'avertissement, avec le nom accessible « 1 donnée à flouter » ;
  - « Ignorer » reste possible, depuis l'étiquette, et le bilan de Publier en tient compte.
- **Livrable UX :** cette spec. Pas de maquette : le contour et l'étiquette reprennent le style de l'outil de flou existant.

## ED-02 — P2 — À 1024 px, le panneau de droite couvre le canevas

- **Ce qu'on voit :** à 1024 px, le panneau « Étape 1 » se pose sur le canevas. La bulle est coupée contre son bord, et le contrôle « Ajuster · 66 % » ainsi qu'une partie de « Valeurs de repli » sont cachés dessous.
- **Attendu :** de 1024 à 1279 px, le panneau pousse le canevas au lieu de le couvrir. Le canevas se réajuste à la place qui reste (zoom « Ajuster »), et tous ses contrôles restent visibles. Si la place ne suffit pas, la colonne des étapes se replie d'office à 48 px (le mode replié existe déjà).

## ED-03 — P2 — Une étape sans bulle n'offre pas d'en ajouter une

- **Ce qu'on voit :** l'étape 2 n'a pas de bulle, et Publier le signale (« Étape 2 : aucune bulle »). Mais le panneau commence directement par « Étape », sans section « Bulle » et sans action pour en ajouter une.
- **Attendu :** en tête du panneau, une section « Bulle » vide, avec le texte « Cette étape n'a pas de bulle. » et le bouton « Ajouter une bulle » (icône Lucide `message-square-plus`). Le bouton crée la bulle à l'endroit du clic capturé, s'il est connu, sinon au centre. Le lien « Voir » de Publier mène à ce bouton.

## ED-04 — P2 — L'Aperçu n'utilise pas les mêmes valeurs que l'éditeur

- **Ce qu'on voit :** dans l'éditeur, la bulle dit « Bienvenue chez Acme Formation » (« Aperçu avec : Exemples »). L'Aperçu dit « Bienvenue chez vous » (valeurs de repli), sans le dire et sans permettre de changer.
- **Attendu :** l'Aperçu reprend le choix fait dans l'éditeur. Il affiche le même sélecteur « Exemples / Valeurs de repli » dans son en-tête, à côté de « Ordinateur / Mobile ». Le bandeau précise : « Aperçu avec les valeurs d'exemple — les statistiques ne sont pas enregistrées ».

## ED-05 — P3 — Deux mots pour le même état

- **Ce qu'on voit :** l'en-tête de l'éditeur dit « Brouillon », celui de l'onglet Analytics dit « Non publiée ».
- **Attendu :** un seul mot. On garde « Brouillon », déjà employé dans la liste des démos, et on l'emploie aussi dans Analytics, Leads et Visiteurs.

## ED-06 — P3 — « Valeurs de repli » est du jargon

- **Attendu :** le sélecteur devient « Aperçu avec : Exemples · Valeurs par défaut ». L'aide de la variable dit déjà « valeur par défaut » ; on garde le même mot partout.

## Vu et conforme

- Le menu « ⋯ » de l'étape, avec ses raccourcis affichés et les actions impossibles expliquées (« Copiez d'abord une étape »).
- Commentaires : le panneau du bas pousse le canevas, avec l'état vide « Aucun commentaire sur cette étape » et un champ avec mentions.
- L'Aperçu avec « Ordinateur / Mobile » et le bandeau « les statistiques ne sont pas enregistrées ».
- Les infobulles des outils, avec leurs raccourcis (« Gras · Ctrl B »).

## Pas encore vu

- Leads et Visiteurs de la démo, versions, quiz, chapitres et embranchements : au prochain passage.
- Analytics de la démo : les chiffres du faux serveur sont fictifs, et la démo est un brouillon. L'état « brouillon avec visites » n'a donc pas été jugé.

## Ordre conseillé

ED-01, puis ED-03 (même zone du panneau), puis ED-02, ED-04, et enfin ED-05 et ED-06 en lot de textes.
