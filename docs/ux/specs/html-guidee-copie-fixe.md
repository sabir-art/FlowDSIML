# Démo HTML guidée : le lecteur montre la copie fixe de chaque étape (L3, 20/12)

C'est l'avis UX sur la piste du chef. Elle se résume en deux lignes :
- une **démo HTML guidée** montre la **copie fixe** de chaque étape ;
- le **Sandbox** garde l'**enregistrement vivant**.

## Avis : oui, sans option

Dans une démo guidée, la personne suit un chemin : elle clique sur l'élément montré, puis passe à l'étape suivante. Ce qui compte, c'est que chaque étape montre **exactement** l'écran capturé : la tâche ajoutée, le panier rempli, le menu ouvert. Le vivant repart de zéro (L3), ce qui casse ce contrat. La copie fixe le tient (99,7 % sur TodoMVC).

Il n'y a **pas d'option pour l'auteur**, ni de règle « vivant si aucun état créé » :
- **Détection :** on ne sait pas détecter de façon sûre qu'une étape « a créé un état ». Une règle fausse donnerait des étapes tantôt justes, tantôt vides, sans que l'auteur comprenne pourquoi.
- **Simplicité :** deux types, deux promesses simples. Une démo guidée montre l'écran tel qu'il était ; un Sandbox fait explorer le site.
- **Exploration libre :** l'auteur qui la veut choisit le Sandbox. Les deux existent déjà.

## Ce que cela change pour la personne qui regarde

| Élément | Copie fixe (guidée) | Conséquence |
| --- | --- | --- |
| État de l'écran | Celui de la capture : tâche, panier, filtre, case cochée (D6) | Ce que l'auteur a montré est ce que l'on voit. C'est le but. |
| Menus et listes ouverts par script | Figés dans l'état capturé. Un menu ouvert à la capture reste ouvert, un menu fermé ne s'ouvre pas. | Une étape « ouvrez le menu » montre déjà le menu ouvert à l'étape suivante. Rien ne manque sur le chemin. |
| Survols en CSS (`:hover`) | Marchent toujours | Rien ne change. |
| Survols par script (infobulle, sous-menu) | Ne s'ouvrent pas | Hors du chemin, sans importance. Sur le chemin, l'état capturé les montre déjà. |
| Champs de saisie | Vides (le texte tapé n'est jamais copié). On peut taper dedans, sans validation. | Une étape de saisie montre le champ vide, avec la bulle de l'étape. Un clic ou Entrée passe à l'étape suivante, quel que soit le texte. C'est déjà la règle des démos guidées. |
| Onglets, accordéons, carrousels par script | Figés | Hors du chemin, sans effet. |
| Clic hors de l'élément montré | Ne fait rien. Les liens de la copie ne mènent nulle part. | La bulle de l'étape se rappelle par un léger rebond : translateY 4 px, 2 allers-retours en 300 ms environ, rien si le mouvement est réduit. Le message « Aucun lien à cet endroit » est retiré. **Le même rebond est ajouté aux démos par captures dans le même lot**, où un clic hors du point chaud ne fait rien aujourd'hui. |
| Animations, vidéos, canevas | Image figée (canevas copié en image) | Acceptable pour une étape. |
| Défilement dans la page | Marche | L'élément montré est amené à l'écran comme aujourd'hui. |

## Ce qui doit suivre

- **Éditeur :** l'aperçu d'une démo HTML guidée montre aussi la copie fixe, pour que l'auteur voie ce que verra la personne. Aucun interrupteur « vivant ».
- **Démos déjà publiées :** elles passent à la copie fixe à la lecture suivante. La copie fixe existe déjà pour chaque étape, donc aucune donnée n'est à reprendre.
- **Aide :** dans « Capturer en HTML », ajouter une phrase à la section « Ce qui devient une étape » :
  > « Une démo guidée montre chaque page telle qu’elle était à la capture. Pour laisser explorer le site librement, choisissez un Sandbox. »
- **Popup de l'extension :** la ligne d'aide des vues HTML et Sandbox ne change pas.
- **Recette :**
  - TodoMVC en démo guidée : la tâche ajoutée est visible à l'étape 2 et cochée à l'étape 3 ;
  - un menu ouvert à la capture est ouvert à la lecture ;
  - un clic hors de la cible fait rebondir la bulle ;
  - le même site en Sandbox reste vivant.
