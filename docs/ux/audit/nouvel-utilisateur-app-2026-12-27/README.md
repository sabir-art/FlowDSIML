# Passe « nouvel utilisateur » de l'app — 27/12

Demandée par le chef après SEL-M. C'est le parcours d'une personne qui découvre TutoClick : inscription, assistant de démarrage, première démo, publication, partage. Classement : P1 bloque ou met en risque, P2 gêne nettement, P3 est un confort.

## Méthode

- **Version :** `claude/dev-mvp` à `87e3b3914` (main avec AG3-6 et « Page interactive » en cours).
- **Environnement :** app et lecteur servis en local, avec le faux Supabase des e2e et un compte neuf (Camille Martin, `camille@acme.example`, aucun espace, aucune démo).
- **Captures :** trois écrans d'un faux logiciel « ExampleCRM ». Données fictives seulement.
- **Parcours :** je l'ai suivi comme une personne qui découvre, sans connaître les raccourcis.
- **Navigateur :** 1440 × 900, en clair.
- **Pas couvert :**
  - le côté visiteur (déjà recetté le 26/12 : accès par e‑mail, lecteur) ;
  - le thème sombre et le 390 px ;
  - la vraie confirmation par e‑mail et l'inscription avec Google ;
  - l'extension, qui n'est pas proposée ici (voir N-10).

## Ce qui marche bien

- **Inscription :**
  - les règles du mot de passe se cochent à la saisie, avec une jauge « Fort » ;
  - les erreurs s'affichent sous chaque champ ;
  - l'encart « Vérifiez votre boîte mail » donne l'adresse, le délai et « Modifier l’adresse · Renvoyer l’e‑mail ».
- **Assistant de démarrage :**
  - « Étape n sur 5 », « Retour » et « Passer » ;
  - le prénom est prérempli ;
  - avec « Passer », l'app crée quand même « Espace de Camille ».
- **Accueil vide :** « Créez votre première démo » avec « Nouvelle démo » et « Voir un exemple », et le panneau « Prise en main » ouvert sur la prochaine étape.
- **Nouvelle démo :**
  - les quatre types sont décrits ;
  - à l'import, le compteur « 3 images » apparaît avec la liste des fichiers ;
  - rien n'est créé avant « Créer la démo ».
- **Éditeur à l'ouverture :**
  - une consigne dit quoi faire (« Cliquez sur l’écran à l’endroit où l’apprenant doit cliquer… ») ;
  - l'avertissement « 3 images importées, sans détection automatique. Vérifiez chaque image. · Voir » s'affiche.
- **Publier :**
  - les points à compléter sont listés, dont « Le titre de la démo est par défaut… · Renommer » ;
  - l'accès « Par domaine e‑mail » est déjà choisi pour une adresse professionnelle (D20), avec une phrase claire.
- **Après la publication :** « Démo publiée ! Seules les adresses @acme.example peuvent l’ouvrir. », puis le lien et « Copier le lien ».

## Constats

### P1
Aucun.

### P2

**N-01. Après l'inscription, le titre dit encore « Créez votre compte ».**
- La page montre l'encart « Vérifiez votre boîte mail ». Le grand titre, lui, invite toujours à créer un compte, et le formulaire a disparu sans que le titre change.
- **Attendu :**
  - le titre devient « Vérifiez votre boîte mail », et l'encart devient le contenu principal ;
  - le focus va sur ce titre, pour le lecteur d'écran ;
  - « Modifier l’adresse » ramène au formulaire, avec le titre « Créez votre compte ».

**N-02. Publication en un clic alors que les images importées n'ont pas été vérifiées.**
- Avec l'accès « Par domaine e‑mail » (D20), la fenêtre Publier n'a pas la case « J’ai relu chaque étape… », et « Publier » est actif tout de suite.
- Or les 3 images importées n'ont pas de détection automatique, et la mienne montrait une adresse e‑mail. La ligne « 3 images importées non vérifiées · Voir » est là, mais elle ne retient pas.
- Le risque est limité, puisque seules les adresses du domaine ouvrent la démo. Il reste qu'une donnée personnelle part en ligne sans aucune relecture, ce qui va contre la promesse « vérifiez avant l’envoi ».
- **Proposition :** s'il y a des images importées non vérifiées, la case de relecture revient, même en accès par domaine. Texte : « J’ai vérifié les images importées : aucune donnée personnelle n’y reste visible. »
- **Décision du chef (27/12) :**
  - avec l'accès par domaine, la case revient **uniquement** quand la démo contient des images importées que l'auteur n'a jamais vérifiées ;
  - texte : « J’ai vérifié les images importées : aucune donnée personnelle n’y reste visible. » ;
  - « Publier » reste bloqué tant qu'elle n'est pas cochée ;
  - le choix est gardé pour la démo, jusqu'à l'import d'une nouvelle image.

**N-03. Partager, juste après la première publication : l'adresse personnalisée passe avant l'essentiel.**
- Sous le lien, le champ « Nom dans l’adresse » et un bouton grisé « Enregistrer l’adresse » prennent le centre de la fenêtre. Pour une première démo, c'est un réglage avancé qui retarde la seule action utile : copier le lien.
- **Attendu :** ce champ est replié derrière un lien « Personnaliser l’adresse ». On garde visibles le lien, « Copier le lien », les envois (e‑mail, message, QR) et l'accès.

### P3

**N-04. Inscription envoyée vide : cinq règles rouges d'un coup.**
- Le champ mot de passe vide affiche les 5 règles en échec, en rouge.
- **Attendu :** « Saisissez un mot de passe. » sous le champ. Les règles restent en gris, et ne passent au vert ou au rouge qu'à la saisie.

**N-05. Dernière étape de l'assistant sans action principale.**
- « Créez votre première démo » propose deux lignes, « démo vide » et « modèle », mais pas de bouton principal. La sortie, « Ouvrir mon espace », est un simple lien. L'accueil répète ensuite « Créez votre première démo ».
- **Attendu :**
  - « Ouvrir mon espace » devient un bouton secondaire, à droite de « Retour » ;
  - ou bien l'étape 5 est retirée quand l'étape 4 a déjà importé des images.

**N-06. Nom de l'espace vide à l'étape 2.**
- Le champ est vide, alors que l'adresse (`@acme.example`) suggère « Acme ». « Passer » donne « Espace de Camille ».
- **Attendu :** préremplir avec le nom de domaine, avec une majuscule (« Acme »). Pas pour les messageries grand public (la liste de D20 existe déjà).

**N-07. Titre de la démo laissé vide.**
- Le champ « Titre de la démo (facultatif) » de « Nouvelle démo » donne « Nouvelle démo ». Publier le rattrape avec « Renommer ».
- **Attendu :** un texte d'aide sous le champ, « Le titre que verront vos visiteurs. Vous pourrez le changer. », et un exemple fictif en placeholder (« Créer un contact »).

**N-08. Barre latérale chargée pour un espace neuf.**
- Démos, Sandbox, Médiathèque, Analytics, Centre de formation et Apprenants s'affichent dès le premier jour, presque tous vides.
- C'est une question de produit, pas un défaut. Je la note pour une passe à part sur la navigation, sans proposition ici.

**N-10. À vérifier sur la vraie configuration : l'étape 4 annonce l'extension indisponible.**
- Ici, l'étape 4 dit « L’extension TutoClick n’est pas encore disponible pour votre espace. En attendant, importez vos captures d’écran. ». C'est dû à l'environnement local, sans lien vers la boutique.
- Il faut vérifier sur la configuration de production, une fois la 0.4.27 en ligne, que l'étape propose bien d'installer l'extension. Je le ferai.

## Suite décidée par le chef (27/12)

- **Lot « Nouvel utilisateur » pour le dev principal, après SEL-M :** N-02, N-01, N-03, N-04, N-05, N-07, et N-06 si c'est simple.
- **N-08 :** passe « navigation » à part, plus tard (UX).
- **N-10 :** ajouté aux vérifications du propriétaire en production.

## Précisions convenues avec le dev (27/12)

- **N-02 :** cocher la case puis publier marque les images importées comme vérifiées (« Vérifiée par … le … »), comme dans l'éditeur. Une image changée ou importée ensuite efface la marque, et la case revient. Cocher puis fermer sans publier ne marque rien. Les étapes masquées ne comptent pas.
- **N-03 :** « Personnaliser l’adresse » est replié dans tous les cas, même si l'adresse est déjà personnalisée.
- **N-05 :** « Ouvrir mon espace » devient un bouton secondaire, à droite de « Retour ». L'étape 5 reste.
- **N-06 :** le nom est tiré du domaine de l'adresse.
  - Les tirets deviennent des espaces, avec une majuscule par mot : « acme-formation.example » donne « Acme Formation ».
  - Le sous-domaine est ignoré : « crm.acme.example » donne « Acme ».
  - Un suffixe en deux parties (« .co.uk ») est ignoré aussi.
  - Le champ reste vide si le nom fait moins de 2 lettres, ou si l'adresse vient d'une messagerie grand public (liste D20).
  - Le nom proposé reste modifiable.

## Validation (27/12)

Le lot « Nouvel utilisateur » (N-01 à N-07) est validé par l'UX sur `caf9b0c51` (claude/dev-mvp), avec une CI verte (20 réussis, 1 ignoré). L'e2e `nouvel-utilisateur` donne 28 ok en clair et en sombre.

Deux P3 sont faits et partiront avec « Bulle à placer » :
- l'élision « Espace d’Alice » ;
- des adresses de test manifestement fictives.
