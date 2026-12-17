# Recette du bandeau « Vos recadrages ne sont pas encore en ligne » (claude/dev-mvp 5e850457)

Référence : `specs/bandeau-republier-recadrage.md` (306a1acc). Faux Supabase, données fictives, en clair et en sombre, à 1440 et à 390 px. La CI tournait encore au moment de la recette.

- `bandeau-recadrage.e2e` : 14 ok en clair, 14 ok en sombre.
- Capture `bandeau-1440-390-clair-sombre.png` : à gauche à 1440 (clair en haut, sombre en bas), à droite à 390 (clair puis sombre).

## Verdict : OK, avec un P2 à 390 px

Les 6 cas de la spec passent :
1. Démo publiée avant le correctif, avec une étape recadrée : le titre et la phrase sont mot pour mot, en `role="status"`, sous l'en-tête, au-dessus de la barre « Étape n · … », sur la colonne du canevas, sans la recouvrir. Axe ne signale aucune violation. Fond d'avertissement et icône `triangle-alert`, lisibles en clair comme en sombre.
2. « Republier la démo » ouvre la fenêtre de publication. Après la republication, le bandeau disparaît, même à la réouverture.
3. « Plus tard » masque le bandeau, qui revient à la réouverture de l'éditeur.
4. Démo publiée sans étape recadrée, ou démo en brouillon : pas de bandeau. Le cas « publiée après le correctif » est couvert par la règle du dev : une version publiée après le correctif ne garde plus `options.crop`.
5. Lecteur : bandeau sans boutons, avec la phrase « demandez à une personne qui peut publier… ».
6. À 390 px, le texte est au-dessus des boutons, sans débordement.

## Décisions du dev

1. **À 390 px, « Publier » proposé tant que le bandeau est là : corrigée (P2).** On voit alors deux actions pour la même chose : « Republier la démo » dans le bandeau, et « Publier les modifications » sous la carte « L'éditeur s'utilise sur ordinateur ». Sur une démo à jour, ce second libellé est faux, puisqu'il n'y a aucune modification. Le dev l'a ajouté parce que le bouton du bandeau n'ouvrait rien sans lui. Correction : le bouton du bandeau ouvre la fenêtre de publication lui-même. « Publier les modifications » reste proposé à 390 px dans le seul cas d'avant : s'il y a des modifications non publiées.
2. **Bandeau visible pour tout membre, Lecteur compris, sans boutons : confirmée.** C'est ce que prévoit la spec (§3) : la personne sait que la version en ligne montre les parties coupées, et à qui s'adresser. La fonction `demos_crop_to_republish` ne rend que des démos que ce membre lit déjà, et les dossiers restreints sont respectés.

Hors interface, pour le chef : le dev indique avoir modifié la migration 20261217130000 avant son arrivée sur `main` (255a53ad, pas encore intégré).

---

## Re-recette 7658edc0 : P2 à 390 px levé

- `bandeau-recadrage.e2e` : 15 ok en clair, 15 ok en sombre. La CI tournait encore.
- Sur une démo à jour, à 390 px, « Republier la démo » est la seule action : « Publier les modifications » n'apparaît plus (`bandeau-390-7658edc0-clair.png`). Le bouton du bandeau ouvre lui-même la fenêtre de publication.
- Le texte reste au-dessus des boutons, sans débordement.

Plus aucun point ouvert sur le bandeau.
