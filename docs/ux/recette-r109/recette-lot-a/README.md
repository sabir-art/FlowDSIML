# Recette du lot A d'améliorations r109 (24/12)

Commits de `claude/dev-mvp` :
- dfa1a4a6, A1 ;
- fb2de31e, A3 ;
- 87378d74, A4 ;
- 54394a75, A6 ;
- edfdf737, A5.

A2 n'est pas livré : il attendait la décision sur la place de la bande, rendue le 24/12 (edf196ca).

**Verdict : OK** pour A1, A3, A4, A5 et A6.

Tests rejoués, en clair et en sombre :

| Test | Résultat |
| --- | --- |
| etat-vide-actions | 8 ok (voir la réserve ci-dessous) |
| etats-vides | 5 ok |
| onglets-fondu | 7 ok |
| retours-visuels | 9 ok |
| nouvelle-demo-rapide | 9 ok |
| player-ux | 16 ok |
| vignette-choisie | 29 ok |

Le parcours de 11 écrans × 4 affichages ne relève aucun débordement ni erreur JS.

| Amélioration | Constat |
| --- | --- |
| A1 · États vides | Une seule forme sur Mes démos, Sandbox, Apprenants, Clés d'accès, Téléchargements et Étiquettes. L'illustration n'a aucun texte. Les titres, phrases et actions sont ceux du tableau, et l'action ouvre la fenêtre de l'en-tête. La Médiathèque n'a plus que la carte d'import, avec la phrase. Les fausses données sont retirées partout : c'est plus que demandé, et c'est bien. |
| A3 · Anneau | Le libellé « + Nouvelle opportunité » se lit à travers l'anneau. Même rendu dans l'éditeur et le lecteur. |
| A4 · Fondu | Le fondu est visible au bord droit (Analytics « Lea… », Apprenants « Pilotage par stru… ») en clair et en sombre, et l'onglet actif est ramené dans la vue. |
| A5 · Retours visuels | Général et Profil : boutons inactifs sans changement, puis « Enregistrement… » et le toast. Une seule confirmation de copie. |
| A6 · Un clic de moins | Double clic et Entrée mènent à l'étape 2. Le dernier type est présélectionné. |

**Choix du dev validé :** le dernier type de démo est gardé dans le profil de la personne, pas dans le navigateur. Il la suit d'un appareil à l'autre, ce qui est mieux que ma spec.

![États vides, 1440](etats-vides-1440.png)
![Écrans à 390 px](ecrans-390.png)
![Fondu des onglets et anneau de la cible](fondu-et-anneau.png)

## Réserve, P3

Le test `etat-vide-actions` est instable en sombre : 1 échec sur 3 passages. Sur `/center`, le focus n'arrive pas toujours dans le champ « Nom de la nouvelle formation » en moins de 30 s. Pour une personne au clavier, le focus doit arriver **à chaque fois** dans le champ. Il faut poser le focus après l'ouverture de la fenêtre (attendre la fin de l'animation, ou `requestAnimationFrame`), et non pendant.

## Reste à faire

- **A2 :** recette à la livraison, avec la bande au-dessus des cartes et la première carte avant 360 px.
- **Lot B :** il démarre après A2.
