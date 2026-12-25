# Passage sur les fenêtres et les créations — 25/12/2026

- **Base testée :** `main` à `29a2489c`. Faux Supabase, données fictives (Acme).
- **Écrans :** Nouvelle démo, Inviter des membres, Formations et structures, Publier en accès public, Quiz (ajout d’une question), Créer une clé, Nouvelle étiquette, Nouvelle variable.
- **Largeurs :** 1440 et 390 px, en clair et en sombre.
- **Mesures :** 32 captures, 0 débordement, 0 erreur JS.
- **Capture d’ensemble :** `captures/fenetres-390.png`.

## Liste, du plus visible au moins visible

### QZ-01 — P2 — Quiz à 390 px : le champ d’une réponse fait environ 60 px

- **Ce qu’on voit :** dans « Réponses », la poignée, le champ, « Bonne réponse » et la corbeille tiennent sur une seule ligne. Le champ est écrasé : on lit « Répor ». Le texte d’une réponse ne se lit pas pendant la saisie.
- **Ce qui est attendu (même règle que Z4-01) :** sous 480 px, le champ passe sur toute la largeur de la ligne. « Bonne réponse » et la corbeille vont dessous, à droite, sur une seconde ligne. La poignée reste à gauche du champ.
- **Critère :** à 390 px, le champ fait au moins 240 px. Les cibles font 44 px.
- **Capture :** `captures/quiz-et-formations-390.png` (à gauche).

### QZ-02 — P3 — Quiz : les erreurs s’affichent dès l’ajout d’une question

- **Ce qu’on voit :** juste après « Ajouter une question », « La question est vide. » et « Une réponse est vide. » s’affichent en rouge, avec les champs en erreur, avant toute saisie.
- **Ce qui est attendu :** une erreur ne s’affiche qu’après la sortie du champ (s’il est resté vide) ou à la tentative d’enregistrer ou de publier. À l’ajout, les champs sont neutres.

### FO-01 — P3 — Formations et structures : « à gauche » faux à 390 px

- **Ce qu’on voit :** « Créez une première formation à gauche. » À 390 px, le champ est au-dessus, pas à gauche. À 1440 px, le champ est bien à gauche du message ; c’est le passage à 390 px qui rend la phrase fausse.
- **Ce qui est attendu :** un texte sans direction : « Aucune formation pour l’instant. Donnez-lui un nom, puis appuyez sur + . » Même règle pour l’onglet Structures.
- **Capture :** `captures/quiz-et-formations-390.png` (à droite).

## Rien d’autre

Les autres fenêtres sont conformes, à 1440 et 390 px, en clair et en sombre. Aucun point n’attend de maquette.

## Recette — tête 90109316 (QZ-01, QZ-02) et fcb3f061 (FO-01)

- **Tests :** `quiz-editor` donne 21 ok en clair et 21 ok en sombre ; `learners-manage` donne 28 ok en clair et en sombre.
  - Le quiz a besoin du lecteur pour son aperçu : sur le banc, il faut le servir sur le port 5174.
- **QZ-01, OK :** à 390 px, le champ de réponse prend toute la largeur. « Bonne réponse » et la corbeille sont dessous, à droite, en clair et en sombre.
- **QZ-02, OK :** à l’ajout d’une question, les champs sont neutres. Le contour visible est celui du focus, sans message d’erreur.
- **Choix validés :**
  1. une question déjà enregistrée incomplète montre son erreur dès l’ouverture, car c’est là qu’on arrive quand la publication est bloquée ;
  2. la pastille « Question incomplète » de la liste reste visible : elle dit un état, pas une erreur de saisie.
- **FO-01, OK, avec une retouche de texte de ma part :** la phrase que j’avais donnée se termine par « appuyez sur + . ». Cela se lit mal, et le bouton n’a pas ce nom pour les lecteurs d’écran.
  - Formations : « Aucune formation pour l’instant. Donnez-lui un nom, puis ajoutez-la. »
  - Structures : le texte du dev est validé (« …puis appuyez sur « Ajouter ». »), car son bouton porte ce libellé.
  - Sombre vu à 390 px, clair vu à 1440 px.
- **Capture :** `captures/apres-90109316.png`.
- **Verdict :** OK, à valider définitivement avec la CI verte et la retouche du texte de Formations.
