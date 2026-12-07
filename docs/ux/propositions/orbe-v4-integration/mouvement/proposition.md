# Orbe v4 : à quoi brancher l'état « Mouvement » (proposition au client)

Image : `orbe-mouvement-etats.png`, en haute définition (×3), en clair. Elle contient :
- les déclencheurs possibles par surface ;
- le tableau des 10 états, avec Mouvement mis en avant ;
- la suite d'images de Mouvement (`images/`), rendue avec l'orbe v4 réelle : Parole → Mouvement à 0,3, 0,7, 1,2 et 1,8 s → Parole.

**Le sens de l'état** : Mouvement, c'est l'orbe qui se déplace et s'incline. Il doit donc dire « quelque chose bouge dans le produit ». Il ne se confond ni avec Parole (on entend ou on lit une réponse), ni avec Recherche (l'assistant lit sans rien changer). Aucun état ne s'allume sans un vrai événement.

| Surface | Recommandé | Possible | Écarté |
| --- | --- | --- | --- |
| Lecteur | **Changement d'écran** : étape suivante ou précédente, ou page du Sandbox, pendant la transition. L'événement est fréquent et réel, et la voix est coupée à ce moment-là. | Le visiteur glisse l'orbe, ou l'orbe s'écarte d'une zone cliquable (gardé en plus) | Arrivée sur un nouveau chapitre : rare, et c'est déjà un changement d'écran |
| Assistant | **Il applique ses changements à la démo** (après « Appliquer » : il réécrit, renomme ou réordonne), jusqu'à l'enregistrement. C'est le seul moment où l'assistant agit. | Il emmène l'éditeur vers l'étape dont il parle | Il parcourt les étapes une à une : c'est de la lecture, donc déjà Recherche |
| Voix off | **« Générer toute la démo », au passage d'une étape à la suivante**. Réflexion pendant qu'une voix se génère, Mouvement entre deux voix. | Une voix est déplacée ou copiée vers une autre étape | L'auteur change d'étape, panneau ouvert : c'est son propre clic, et l'orbe bougerait sans arrêt |

**Règles communes** :
- Mouvement dure le temps de l'événement : 0,6 s au moins, 4 s au plus.
- **La Parole passe avant** (décision du 07/12, 605b2908) : Mouvement ne s'affiche qu'après 150 ms sans voix. Si la voix de l'étape démarre avant, l'orbe passe directement en Parole, sans Mouvement : jamais de Mouvement de quelques millisecondes. Une fois affiché, Mouvement garde ses 0,6 s au moins, sauf si la voix démarre : il cède alors aussitôt à la Parole. Le seuil de 150 ms ne vaut qu'au changement d'écran : le glisser et l'écart d'une zone cliquable restent immédiats (réponse directe à un geste). Même seuil en mouvement réduit (Mouvement avant 250 ms).
- **Pastille d'icône** : `arrow-right-left` pendant un changement d'écran, `move` seulement pendant un glissement.
- Ensuite, l'orbe reprend l'état d'avant, ou l'état suivant de l'événement.
- En mouvement réduit, l'orbe ne se déplace pas : seul l'éclairage change, et le texte existant dit ce qui se passe.

Si le client valide, ces déclencheurs remplacent la ligne « Mouvement » du §4 de `../spec.md`.
