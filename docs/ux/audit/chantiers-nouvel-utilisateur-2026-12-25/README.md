# Prochains chantiers d’interface — parcours d’un nouvel utilisateur (25/12/2026)

- **Demande du chef :** 3 à 5 chantiers, en commençant par ce qui touche un nouvel utilisateur (inscription, première démo, publication, partage).
- **Base vue :** `main` à `26cd3382`. Faux Supabase, compte neuf fictif (Acme). Largeurs 1440 et 390 px, clair et sombre.
- **Captures :**
  - `captures/arrivee-1440.png` : inscription, connexion, accueil d’un compte neuf, « Nouvelle démo » ;
  - `captures/publier-partager-1440.png` : éditeur, Publier, Partager ;
  - `captures/parcours-390.png` : le même parcours à 390 px.

Ce qui va bien et ne demande rien :
- l’inscription et la connexion (Google en tête, règles du mot de passe au focus) ;
- le choix du type de démo ;
- l’éditeur.

## 1. PB-01 — P2 — La fenêtre « Publier » est lourde pour une première publication

- **Ce qu’on voit :** avant le bouton, il y a 8 blocs à lire :
  - le titre « Publier en accès public ? » ;
  - « Première publication » ;
  - « À compléter » ;
  - un paragraphe de 3 lignes sur l’accès sans connexion ;
  - 3 lignes de bilan (zones floutées, détections, commentaires) ;
  - une phrase sur le mot de passe ;
  - **deux cases à cocher obligatoires**.
  - À 390 px, le bouton « Publier en public » est sous la ligne de flottaison. Un nouvel utilisateur ne sait pas ce qui compte.
- **Ce qui est attendu :**
  - **une seule décision visible :** à qui la démo sera ouverte, puis le bouton « Publier » ;
  - **le bilan replié** sur une ligne, « Vérifications : 1 zone floutée · aucune détection oubliée », avec « Voir le détail » ;
  - **ce qui demande une action** (« À compléter », pages en copie fixe) reste visible, en haut ;
  - **une seule confirmation** au lieu de deux : « J’ai relu la démo : elle ne montre aucune donnée personnelle réelle. »
- **Livrable UX :** maquette à produire, `docs/ux/propositions/publier-partager/` (planche 1440 et 390, clair et sombre). Je la fais maintenant.
- **À valider par le chef :** une seule case au lieu de deux. C’est une règle de conformité, donc je ne la change pas sans son accord.

## 2. SH-01 — P2 — « Partager » avant la première publication montre des réglages inutilisables

- **Ce qu’on voit :** le bandeau dit « Publiez la démo pour activer le lien », mais la fenêtre montre déjà le lien complet, ses boutons e-mail et QR, l’adresse personnalisée et les paramètres d’URL. Tout cela est inutilisable tant que la démo n’est pas publiée. Le lien affiché est l’adresse technique avec l’identifiant long.
- **Ce qui est attendu :**
  - **avant publication :** un seul état, « Votre démo n’est pas encore en ligne », la phrase « Publiez-la pour obtenir son lien de partage. » et le bouton « Publier » ;
  - les onglets Intégrer, Liens personnalisés et Page de la démo restent visibles, mais grisés, avec la même phrase en info-bulle ;
  - **après publication :** le lien en tête, avec « Copier le lien » en bouton principal, puis le reste comme aujourd’hui. Le message « Démo publiée ! Partagez le lien… » existe déjà et reste.
- **Livrable UX :** dans la même planche que PB-01.

## 3. ON-01 — P2 à 390 px, P3 à 1440 px — Première arrivée : « Prise en main » cache l’accueil

- **Ce qu’on voit :**
  - **à 390 px,** le panneau « Prise en main » s’ouvre seul en plein écran à la première arrivée. Le nouvel utilisateur ne voit pas l’accueil ;
  - **à 1440 px,** il y a trois boutons pour la même action : « Nouvelle démo » dans l’en-tête, dans l’état vide et dans « Créer une démo » du panneau.
- **Ce qui est attendu :**
  - **à 390 px,** le panneau ne s’ouvre pas seul. L’accueil vide garde son action principale, et la pastille « Prise en main 0/6 » de l’en-tête suffit pour l’ouvrir ;
  - **à 1440 px,** le panneau peut s’ouvrir seul la première fois. Sa carte « Prochaine étape » ne répète pas le bouton quand l’état vide de la page le montre déjà : elle dit seulement « Commencez par votre première démo, à gauche ». Les étapes suivantes gardent leurs liens.
- **Livrable UX :** spec courte, dans ce fichier. Pas de maquette : ce sont des règles d’ouverture et un texte.

## 4. SH-02 — P3 — Le lien de partage est illisible

- **Ce qu’on voit :** le lien montré est l’adresse longue avec l’identifiant (`…/#/d/0b5c1f0e-0000-4000-…`). L’adresse personnalisée se présente comme trois champs collés (adresse, nom, suffixe « -xxxxxx »), difficiles à comprendre.
- **Ce qui est attendu :**
  - le lien s’affiche raccourci au milieu, avec l’adresse complète en info-bulle et à la copie ;
  - l’adresse personnalisée devient un seul champ « Nom dans l’adresse », avec dessous l’aperçu complet en `text-muted` (« demos.exemple/acme/onboarding-crm-a1b2c3 ») et la phrase actuelle sur le suffixe.
- **Livrable UX :** dans la planche PB-01 et SH-01.

## Hors liste, en attente

- **r013, voie B :** décision du propriétaire.

## Ordre conseillé

1. PB-01 et SH-01, ensemble, sur la maquette à venir.
2. ON-01, tout de suite, car la spec ci-dessus suffit.
3. SH-02, avec la même maquette.

Le dev peut commencer ON-01 dès maintenant.
