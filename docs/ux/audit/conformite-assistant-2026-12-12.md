# Conformité du panneau Assistant : maquette de référence et app (D13), 12/12/2026

**Demande** : le propriétaire trouve que le panneau Assistant en ligne (éditeur › Assistant) ne ressemble pas à la maquette.

**Référence** : `docs/ux/specs/agent-01-planche-hd/agent-01-hd.html` (v6, orbe v4), état « accueil ».

**App** : `main` à e4c41b9d, servie en local avec le faux serveur. C'est le même code que la version en ligne. Le contenu correspond à la capture du propriétaire : en-tête, puce « Étape 1 », orbe, « Que voulez-vous améliorer dans cette démo ? », trois suggestions en boutons contour, champ, « Auto · Équilibré », pied.

**Conditions** : 1 440 px, en clair et en sombre.

À 390 px, **pas de comparaison possible** : l'éditeur, donc l'Assistant, affiche « L’éditeur s’utilise sur ordinateur » sous 1 024 px. C'est voulu. La référence montre le panneau en pleine largeur, mais ce cas n'existe pas dans l'app (`reference-390-clair.png`, `app-390-clair.png`).

Captures côte à côte, maquette à gauche, app à droite : `captures-conformite-assistant-2026-12-12/cote-a-cote-{clair,sombre}.png`.

**Verdict** : la structure est la bonne (orbe au centre, question, trois suggestions, champ, modèle, mention d'effacement), et le sombre suit le clair. Mais le panneau **ne ressemble pas à la maquette**, pour quatre raisons visibles, toutes dans le haut et le bas de l'état vide :
- la salutation manque ;
- les suggestions ont une autre forme ;
- le contexte n'est pas au bon endroit ;
- le composeur est appauvri.

## Écarts

Gravité : **P1**, ce qui fait dire « ce n'est pas la maquette » ; **P2**, écart visible ; **P3**, détail.

| # | Élément | Maquette | App | Gravité | Correctif |
|---|---|---|---|---|---|
| 1 | Salutation | « Bonjour Camille » sous l'orbe : 22 px, 700, dégradé cyan → violet → rose (`.ai-hello`), plus clair en sombre | Absente | **P1** | Ajouter la ligne avec le prénom du profil, et le style `.ai-hello` de la maquette, dégradé sombre compris. Sans prénom : pas de ligne. |
| 2 | Suggestions | Trois **lignes pleine largeur**, empilées juste au-dessus du champ : 13 px gras, alignées à gauche, rayon 10 px, bordure fine, 8 px d'écart | Trois **boutons contour** à la largeur de leur texte, plus grands, placés sous la question | **P1** | Reprendre le dessin de la maquette (`.ai-as-starters`), placé juste au-dessus du composeur. Clic et clavier inchangés. |
| 3 | Disposition verticale | Bloc vide (orbe, salutation, question) **centré** dans l'espace libre ; suggestions ancrées en bas, contre le champ | Bloc décalé vers le bas, suggestions collées à la question | **P1** | La zone libre centre le bloc vide. Les suggestions descendent contre le composeur (même conteneur que la maquette). |
| 4 | Question | « Que puis-je faire pour vous ? », sur une ligne | « Que voulez-vous améliorer dans cette démo ? », sur deux lignes | P2 | Revenir au texte de la maquette, qui tient sur une ligne et laisse la place à la salutation. |
| 5 | Contexte | Ligne de texte sous l'en-tête : « Démo : Boutique en ligne · Étape 3 » ; les puces de contexte vont **dans** le composeur (`#ai-chips`) | Puce « Étape 1 » seule en haut, hors du composeur | P2 | Mettre la puce « Étape n » dans le composeur, au-dessus du texte, comme la maquette. En haut, soit la ligne « Démo : … · Étape n », soit rien. |
| 6 | Composeur, gauche | Boutons « + » (contexte) et bouclier (mode d'autorisation) | Aucun bouton | P2 | Le « + » reste hors lot (décision du chef, §4.1). **Le bouclier doit revenir** : le mode d'autorisation se règle là. |
| 7 | Composeur, sélecteur de modèle | Pastille bordée « Auto · Équilibré » | Texte simple avec chevron | P3 | Pastille bordée de la maquette (`.tool-btn.sum`). |
| 8 | Composeur, envoyer | Bouton plein, couleur principale atténuée tant que le champ est vide | Carré contour gris | P3 | Style `.send` de la maquette, avec `aria-disabled` tant que le champ est vide (déjà le cas). |
| 9 | Mention d'effacement | Sous l'en-tête, en petit | En pied, avec une icône | — | **Garder l'app** : plus discret, et la règle est la même. |
| 10 | Texte d'aide du champ | « Posez une question sur cette démo… » | « Demandez une modification… » | — | **Garder l'app** : l'assistant est devenu un agent qui modifie la démo (AGENT-01). La maquette était antérieure. |
| 11 | En-tête | Titre et croix | Titre, agrandir, croix | — | Garder l'app : « agrandir » vient de la largeur du panneau (AGENT-01 §6). |
| 12 | Orbe | 96 px | Même taille visible | — | Conforme. |

## Vu en passant

- **Ligne « Assistance IA · Ouvrir le réglage »** : elle apparaît dans mon banc, au-dessus des suggestions, parce que l'Assistance IA de l'espace fictif est désactivée. La capture du propriétaire ne l'a pas, donc rien à corriger en ligne. Si on la garde dans ce cas, elle doit suivre le bandeau « indisponible » de la maquette.
- **Nom du fournisseur** : le texte d'information de l'Assistance IA (Paramètres) cite « Anthropic ». La règle est de n'afficher aucun nom de fournisseur, seulement le nom du modèle. P3, à retirer : « au fournisseur d’IA de TutoClick ».

## Ordre de correction conseillé

1. **Écarts 1, 2 et 3** : un seul petit lot. Ce sont eux qui donnent l'impression d'un autre écran.
2. **Écarts 4, 5 et 6.**
3. **Écarts 7 et 8**, plus le nom du fournisseur.

Une fois corrigé, je recetterai l'app côte à côte avec la maquette, en clair et en sombre.
