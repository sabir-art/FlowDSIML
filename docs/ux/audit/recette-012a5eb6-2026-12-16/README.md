# Recette claude/dev-mvp 012a5eb6 : r083 « Encadré », r091, r085, r086

Éditeur réel, faux Supabase, données fictives, en clair et en sombre. CI de 012a5eb6 : les étapes lint, tests, build, publication, migrations et secrets sont vertes ; les e2e de l'app et de l'extension tournaient encore au moment de la recette.

## r083 pastille « Encadré » (6d7243fc) : OK

`html-verification.e2e` : 63 ok. La pastille dit « Encadré » et tient dans sa largeur, à 1440 (`r083-encadre-1440.png`) comme à 390 (`r083-encadre-390.png`). Le P2 est levé.

## r085 Assistant, points 1 à 3 (82c277f5) : OK

- La mention « La conversation est effacée à la fermeture. », avec son point final, est en haut, juste sous « Démo : … · Étape 1 » (y = 138, contexte à y = 120). Elle n'a plus d'icône et suit le même style que le contexte.
- Le champ garde `aria-describedby="ai-as-cleared"`.
- L'invite dit « Posez une question sur cette démo… ».
- Le bouton « + » (point 4) n'est pas encore là : c'est attendu, il fait partie du lot (a) du menu « + ».

## r086 fond sombre de l'Assistant (012a5eb6) : OK

- Le jeton `--fd-color-assistant-bg` vaut `#090a0f` en sombre et `#ffffff` en clair. Le panneau est en rgb(9, 10, 15), le champ en rgb(9, 10, 15), et le reste de l'éditeur ne change pas. L'orbe ressort comme sur la maquette (`assistant-voix-clair-sombre.png`, colonnes 1 et 2).

## r091 transcription de la voix avec la puce (953cd4f7) : KO, P1

- Le fond est juste : plus aucun `{{first_name}}`, et la puce « Prénom du visiteur » s'affiche.
- **Mais le champ de transcription est écrasé** dans une colonne d'environ 24 px : le texte et la puce s'affichent une lettre par ligne, et le libellé « Transcription » est repoussé en bas du panneau (`assistant-voix-clair-sombre.png`, colonnes 3 et 4). C'est illisible et inutilisable.
- **Cause mesurée** : le nouvel éditeur riche est rendu dans un `div.field.var-field`, lui-même placé dans le `div.field` de la transcription. Ce `.field` est une grille à 2 colonnes (`92px 187px`), et le `.var-field` intérieur tombe dans la colonne de 92 px du libellé, avec une grille `92px 0px`. Le champ reçoit 0 px.
- **Correction** : ne pas imbriquer deux `.field`. Le champ riche se place sous le libellé « Transcription », sur toute la largeur du panneau, comme le champ texte d'avant : libellé au-dessus, champ dessous, compteur « 57 car. · ≈ 4 s » à droite sous le champ. Un e2e doit vérifier que la largeur du champ égale celle du panneau, moins ses marges.
