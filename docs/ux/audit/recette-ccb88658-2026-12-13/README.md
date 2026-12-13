# Recette du 13/12 : claude/dev-mvp ccb88658

- Testé dans l'app locale, faux backend, données fictives.
- Paramètres : `VITE_EXTENSION_ID` fictif, et `VITE_EXTENSION_URL` renseignée avec une adresse fictive.
- e2e carte-extension : 18/18 en clair, 18/18 en sombre.
- Ma propre sonde : axe vert sur la barre, à 900 et 800 px de haut, en clair et en sombre.

**Verdict : OK sur tous les points.**

| Point | Résultat |
|---|---|
| Carte compacte (81dd170e, 0e9e5629) | Une ligne « Installer l’extension » à la place de l’entrée Extension. La barre ne défile pas. Marge mesurée : 152 px à 1440 × 900, 52 px à 1440 × 800 (`compacte-*`). Rail et tiroir à 390 px conformes (`carte-extension-*`). |
| Bouton « Installer l’extension » de l’en-tête de Démos | Masqué tant que la ligne s’affiche (0 bouton trouvé, adresse du Store renseignée). |
| Nom de la carte du compte | « Menu du compte : Alice , Propriétaire ». La virgule est lue. L’espace avant la virgule ne s’entend pas. |
| Anneau de l’interrupteur « Thème sombre » | Anneau extérieur de 2 px, décalé de 2 px, sans trait intérieur (`bas-focus-*`). |
| Filet du bouton thème de l’éditeur | 8 px de chaque côté du filet (1085 → 1093 et 1094 → 1102 px) (`editeur-*`). |
