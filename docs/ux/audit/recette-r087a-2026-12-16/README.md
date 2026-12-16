# Recette r087 (a) : Flou d'une capture dans un panneau d'outil (claude/dev-mvp 0e292264)

Référence : la planche `propositions/editeur-retours-1612/` (`r087-flou-capture-{clair,sombre}.png`, README §r087). Faux Supabase, données fictives.

- `flou-panneau.e2e` : 14 ok en clair, 14 ok en sombre, axe du panneau sans violation, aucune erreur.
- Captures : `flou-panneau-clair.png`, `flou-panneau-sombre.png`.

## Verdict : OK, conforme à la planche, avec 4 P3

Conforme :
- La fenêtre plein écran a disparu. Le panneau « Flou ou masque » s'ouvre à droite, l'outil est actif au rail, et l'étape et la liste des étapes restent visibles.
- Le canevas passe en mode tracé, avec la pastille « Tracez un rectangle pour ajouter une zone · Échap pour terminer » sous la capture (inversée en sombre, lisible).
- Le panneau suit l'ordre de la planche :
  1. l'aide `square-dashed` ;
  2. « Zones de cette étape » et leur nombre ;
  3. une ligne par zone (icône de style, « Zone n · Style », corbeille), la zone choisie surlignée ;
  4. « Zone 1 » et ses réglages (Effet Flou / Pixels / Masque, Intensité) ;
  5. la note d'information ;
  6. le pied « Chaque zone est enregistrée tout de suite. Ctrl + Z annule. »
- Les boutons « Annuler » et « Appliquer le flou » ont disparu. Chaque zone est enregistrée tout de suite, et Ctrl + Z retire la dernière.
- Échap sort d'abord du tracé, puis ferme le panneau. B ouvre l'outil. Un clic sur une zone, hors de l'outil, ouvre le panneau sur elle.

P3, à faire dans un prochain passage :
1. **Retrait du contenu** : les sections du panneau sont décalées de 16 px de plus que le titre « Flou ou masque » (texte à x = 1105, titre à x = 1089) : la marge est en double. Elles doivent s'aligner sur le titre, comme dans les autres panneaux.
2. **Titres de section** : « Zones de cette étape » est en environ 17 px, alors que « Zone 1 » est en 13 px. Les deux doivent avoir le style des titres de section des panneaux (13 px, graisse 600), avec le nombre en atténué.
3. **Étiquette de la zone au canevas** : elle dit « Flou ». Elle doit dire « Zone 1 · Flou », comme la liste, pour qu'on relie la zone à sa ligne. La planche la met sous le coin droit de la zone ; au-dessus, elle cache le texte de la capture (ici « Tableau de bord »).
4. **« Appliquer à toutes les étapes »** reste un interrupteur caché dans le repli « Forme et position », dont le résumé ne le montre pas. Quand il est actif, le résumé doit le dire : « Rectangle · Aucune · Toutes les étapes ». Sur la planche, il était visible ; le garder dans le repli est accepté si le résumé l'annonce.

La partie HTML de r087 (Flou actif en mode éléments sur une étape HTML) n'est pas dans ce commit : je la recetterai quand elle arrivera.
