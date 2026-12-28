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

## Ajout du 28/12 (soir) : zones agrandies, pour la 0.4.33

Réponse UX aux propositions du dev extension.

1. **Zones qui se touchent ou se chevauchent, même type de donnée :** elles sont réunies en une seule zone, qui couvre tout l'ensemble et n'est jamais plus petite. Une seule ligne dans la liste. Deux types différents (par exemple un e-mail et un nom) restent deux zones et deux lignes, même s'ils se touchent.
2. **Zone agrandie :** sous la ligne de la détection, en 12 px `text-muted`, avec l'icône `Move` de 14 px :
   « Zone agrandie : la page bougeait pendant la capture. »
   Si la zone couvre aussi l'élément cliqué de l'étape, une deuxième phrase s'ajoute sur la même ligne :
   « Elle couvre l’élément cliqué : réduisez-la si besoin. »
3. **Réduire une zone agrandie :**
   - **À la souris :** une fois la zone sélectionnée, des poignées aux quatre coins permettent de la redimensionner, comme pour une zone tracée à la main.
   - **Au clavier :** zone sélectionnée, Maj + flèches réduit ou agrandit le bord de 4 px, et Maj + Alt + flèches de 16 px. Ces gestes sont annoncés dans l'aide de l'aperçu.
   - **Pas de bouton « Réduire à la donnée » :** il devinerait la place de la donnée, alors que la page bougeait. C'est justement le cas où la deviner fait courir un risque. La réduction reste un geste de l'auteur, qui regarde l'image.
   - **Bouton « Rétablir la zone agrandie »** (bouton discret de 32 px, icône `RotateCcw`, dans la ligne de la détection) : il n'apparaît qu'une fois la zone réduite à la main. Il remet la zone à sa taille d'origine.
   - Une zone réduite garde la mention « Zone agrandie… ». Le texte devient : « Zone réduite à la main : vérifiez que la donnée reste couverte. »
- **Recette :**
  - deux zones du même type qui se chevauchent donnent une seule zone et une seule ligne ;
  - chaque mention s'affiche dans son cas ;
  - les poignées et Maj + flèches réduisent la zone, et « Rétablir la zone agrandie » la remet à sa taille d'origine ;
  - l'image envoyée suit la zone réduite ;
  - lecteur d'écran : la mention est lue avec la ligne de la détection.

**Décision du chef (28/12, 17 h 37) : pas de réduction dans la 0.4.33.**
- Ni bouton, ni poignées, ni raccourci : la zone agrandie reste telle quelle. La réduction à la main décrite au point 3 est repoussée à une version suivante.
- Seule la mention « Zone agrandie : la page bougeait pendant la capture. » est affichée.
- La phrase « Elle couvre l’élément cliqué : réduisez-la si besoin. » n'est pas affichée dans la 0.4.33, puisqu'aucune réduction n'est possible. Elle reviendra avec la réduction à la main.
- L'auteur garde le décochage de la détection et le tracé d'une zone, comme aujourd'hui.
