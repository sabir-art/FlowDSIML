# Deux décisions pour le propriétaire (09/12/2026)

Deux planches, avec 3 options chacune, en thème clair et sombre. Données fictives (Acme, example.com).

## 1. Popup de l'extension : où mettre la version et les Réglages ?

Planche : `popup-version-reglages-options.png`

- **A, recommandée** : un engrenage « Réglages » en haut, à côté de l'Aide et du menu, et « Version 0.3.5 » en bas à gauche. Pour l'utilisateur : les Réglages en un clic, la version toujours lisible pour le support.
- **B** : tout est rangé dans le menu « ⋯ ». Pour l'utilisateur : l'écran le plus épuré, mais 2 clics pour trouver les Réglages ou la version.
- **C** : comme aujourd'hui (« Réglages » en bas à gauche), avec la version ajoutée en bas à droite. Pour l'utilisateur : rien ne bouge, mais le bas de la fenêtre est plus chargé.

Aucune nouvelle permission pour l'extension, quelle que soit l'option. Le détail technique de l'option A est dans `../popup-version-reglages/spec.md`.

## 2. L'orbe : quand doit-elle « bouger » ?

Planche : `orbe-mouvement-options.png`

- **A, recommandée** : l'orbe glisse à trois moments, quand le visiteur change d'écran, quand l'assistant modifie la démo, et entre deux voix générées à la suite. Pour l'utilisateur : la démo semble plus vivante, et on voit quand l'outil travaille.
- **B** : seulement dans le lecteur, au changement d'écran. Pour l'utilisateur : même effet pour le visiteur, plus rapide à livrer, et extensible plus tard.
- **C** : pas d'état « Mouvement ». Pour l'utilisateur : l'orbe la plus calme, mais le changement d'écran peut ressembler à une pause.

Le détail de l'option A (durées, priorité à la voix, mouvement réduit) est dans `../orbe-v4-integration/mouvement/proposition.md`.

## Préparé à l'avance : livraison des options recommandées (brouillon)

**En attente de décision du propriétaire, rien ne part au dev avant.**

- Popup A : `spec-popup-a.md` et `livraison-popup-a.png`. Option déjà codée depuis le 30/11, il reste un seul écart : le focus de l'engrenage quand il est enfoncé. Le §6 dit ce que changerait l'option B.
- Orbe A : `spec-orbe-a.md` et `livraison-orbe-a.png`. Le lecteur est déjà codé, ce qui correspond à l'option B. A ajoute l'assistant et la voix off. Le §6 dit ce que changerait l'option B.
- Textes FR et EN : `../../microcopy.md` §6. Aucun nouveau texte.

`source/` contient les scripts qui produisent les planches.
