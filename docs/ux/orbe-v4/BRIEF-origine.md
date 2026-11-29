# Brief de reprise — Orbe audio FlowDSIML

## Objectif
Reprendre cette maquette et en faire une version nettement plus aboutie, claire et mémorable. Le fichier HTML fourni est une base interactive, pas une version finale à reproduire à l’identique.

## Direction validée
- Orbe strictement rond, en verre transparent et brillant.
- Nuage de points cyan, violet et rose visible à l’intérieur.
- Une ligne fluide qui traverse le globe, très colorée et lumineuse, avec un cœur net et un halo néon doux : cyan → violet → rose → ambre.
- Les reflets et la coque de verre tournent avec l’orbe; l’effet se renforce en mode Parole.
- Une zone de fond noire, ronde et fondue derrière le globe pour le faire ressortir sur l’interface claire. L’interface elle-même garde ses thèmes clair et sombre.
- Style propre, premium et précis : contraste franc, peu d’éléments, pas d’effet brouillé ni de grille filaire.

## À conserver
- La forme sphérique et le nuage de points.
- La coque de verre et ses reflets.
- La ligne néon animée.
- L’adaptation au thème clair et au thème sombre.
- La pile Three.js + GLSL.

## À éviter
- Réintroduire un treillis/maillage filaire ou une sphère intérieure qui tourne indépendamment.
- Rendre le globe pâle ou la ligne grisâtre; sur fond blanc, le globe doit rester lisible.
- Ajouter des effets décoratifs qui encombrent le visuel.

## États à présenter
Prévoir une animation et un libellé distincts pour chaque état :
1. Arrêt — micro inactif, présence calme.
2. Connexion — points qui se rassemblent et pulsation de connexion.
3. Écoute — respiration attentive, réaction douce.
4. Mouvement — dérive et rotation globale.
5. Réception — impulsion après la fin de la voix utilisateur.
6. Réflexion — mouvement organisé des points.
7. Recherche — balayage/orbite plus rapide.
8. Parole — ligne néon et reflets plus actifs, synchronisés avec la rotation.
9. Pause — animation fortement ralentie.
10. Erreur — signal visuel rouge distinct.

Les modes du HTML sont des simulations visuelles : il n’y a pas encore de connexion réelle au micro, au son ou à un moteur de recherche.

## Références incluses
- `references/reflet-verre-cyan-et-points.png` : coque cyan brillante et points lumineux.
- `references/globe-verre-iridescent.png` : globe sombre avec reflets cyan, bleu et rose.

## Livrable attendu
Améliorer la maquette fournie, conserver une version facilement prévisualisable dans un navigateur, et expliquer brièvement les changements. Garder tous les fichiers de travail dans ce dossier.
