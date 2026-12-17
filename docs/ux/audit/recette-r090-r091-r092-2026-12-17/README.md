# Recette r090, r091 (re-recette) et r092 (claude/dev-mvp 49987715, CI verte)

Référence : planches `propositions/editeur-retours-1612/` (`planche-r090-bulle.png`, `planche-r092-voix.png`). Faux Supabase, données fictives, en clair et en sombre.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `bulle-apercu.e2e` (r090) | 21 ok | 21 ok |
| `voix-transcription-variables.e2e` (r091) | 5 ok | 5 ok |
| `voix-off.e2e` (r092) | 63 ok | 63 ok |

`planche-vs-app.png`, dans l'ordre : planche Bulle, app en clair, app en sombre, planche Voix, app en clair, app en sombre.

## r090 panneau Bulle (51927bd3, 5940ef9d, 49987715) : OK

- L'aperçu est en lecture seule, sous « Aperçu · valeurs d'exemple », avec 8 px dessous (arbitrage du 17/12). Il montre les valeurs d'exemple surlignées (« Bonjour Camille », « Acme Formation »). Le titre passe à la ligne et n'est plus coupé.
- Dessous viennent les champs « Titre » et « Texte », cadrés, au rayon du jeton de famille, avec les variables en puces. Le champ « Texte » garde sa barre Gras / Italique / Lien / + Variable.
- « Modifier dans l'aperçu » a disparu. Aucun `{{first_name}}` n'est visible.
- Le rendu est identique à la planche, en clair comme en sombre.

## r091 champ Transcription (70be4398) : OK, le P1 est levé

- Le libellé « Transcription » est au-dessus du champ, qui fait toute la largeur : 287 px dans un panneau de 320 px, au lieu des 24 px d'avant. La puce « Prénom du visiteur » s'affiche à sa place, sans `{{first_name}}`.
- **P3** : le compteur « 57 car. · ≈ 4 s » est aligné à gauche, sous le champ ; il doit être à droite, comme avant.

## r092 Voix off (888268b2) : OK

- La carte « Voix en place » prend toute la largeur du panneau (319 px, de bord à bord).
- « Télécharger la voix » (`download`) et « Retirer la voix » (`trash-2`, en danger) sont dans l'en-tête de la carte, à la place du menu ⋯.
- Le pied ne garde que « Étape suivante » : le bouton « Retirer la voix » en bas a disparu.
- La zone d'import est séparée de « Transcription ».

## Verdict

Les trois sont OK. Rien ne bloque l'intégration de claude/dev-mvp jusqu'à 49987715 sur main. Le P3 du compteur peut suivre dans un prochain passage.
