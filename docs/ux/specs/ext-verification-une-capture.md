# Extension : écran de vérification avec une seule capture (P2)

Décision UX du 28/12, validée par le chef. Pour le dev extension. Ce lot se fait seulement une fois le lot en cours terminé.

## Constat

L'écran « Vérifier les données avant l’envoi » a trois colonnes : les miniatures (220 px), l'aperçu de la capture et la liste des détections. Quand il n'y a qu'une capture, la colonne des miniatures ne montre qu'une vignette illisible et son compteur. Elle n'aide à rien. L'aperçu, où l'on contrôle les masques, n'occupe alors qu'environ la moitié de l'écran à 1440 px.

## Attendu

- **Une seule capture :**
  - pas de colonne de miniatures ;
  - l'aperçu prend la place libérée, entre le bord gauche de la page et la liste des détections ;
  - au-dessus de l'aperçu, une ligne en 14 px 600 donne le nom de la capture et son compteur : « Page test · 8 détections ». Le compteur garde la pastille actuelle.
- **Deux captures ou plus :** rien ne change.
- Le bandeau, la liste des détections, la légende (« Sera masquée », « Détectée, non masquée », « Sélectionnée ») et « Glissez sur la capture pour ajouter une zone. » restent identiques.
- La capture garde ses proportions dans l'aperçu agrandi. Les cadres et les zones ajoutées à la main suivent la nouvelle taille.

## Recette

- À 1280 et 1440 px, en clair et en sombre, avec 1 capture puis avec 3 captures.
- Avec 1 capture :
  - aucune colonne de miniatures ;
  - l'aperçu est plus large qu'aujourd'hui ;
  - chaque cadre est posé sur sa donnée ;
  - une zone ajoutée en glissant reste à l'endroit tracé.
- Avec 3 captures : même écran qu'aujourd'hui.
- Clavier : l'ordre de tabulation va du bandeau à l'aperçu, puis à la liste, puis à « Masquer et envoyer ». Aucun arrêt sur une colonne absente.
- Aucune nouvelle permission. Aucun texte nouveau, en dehors de la ligne de titre de l'aperçu.

## Ajout du 28/12 : rappel de relire l'image

Décision UX demandée par le chef, pour le même lot.

- **Constat :** le compteur « 4 détections · 4 seront masquées » parle de la liste. Il ne dit rien de l'image. Un auteur peut croire que tout est couvert sans regarder la capture.
- **Attendu :** dans le bandeau, la phrase après le compteur devient :
  « Regardez aussi l’image : chaque cadre doit couvrir sa donnée. Glissez sur la capture pour masquer ce qui reste visible. »
- La consigne actuelle sur le décochage (« Décochez une détection seulement si ce n’est pas une donnée réelle… ») passe sous la liste des détections, à côté de « Tout masquer sur cette capture ».
- Le compteur ne change pas. Le bouton d'envoi ne change pas, et aucune case à cocher n'est ajoutée : la relecture est déjà demandée à la publication.
- **Recette :** le bandeau tient sur deux lignes au plus à 1280 px, en clair et en sombre. La phrase est lue une fois par le lecteur d'écran, avec le compteur.
