# Recette r094 et r097 (claude/dev-mvp d244bca4) · 19/12

J'ai lancé en local, en clair et en sombre :
- `notifications-empilement` : 13 ok ;
- `voix-onde` : 13 ok en clair, 11 en sombre, 0 échec ;
- `orbe-assistant-voix` : 13 ok ;
- `voix-off` : 63 ok.

La CI du dev tournait encore pendant la recette.

## r094 · Notifications au-dessus des cartes : OK

Le panneau ouvert passe au-dessus de la grille. Aucun « ⋯ » ni aucun badge de carte n'apparaît à travers, ni sur la ligne « Notifications des 30 derniers jours », ni sur « Préférences ». C'est vrai à 1440 et à 390 px, en clair et en sombre (`r094-notifications-cartes(-sombre).png`, `r094-notifications-390(-sombre).png`).

## r097 · Onde de la voix off : OK

Les trois états suivent la spec (`r097-ensemble.png`, clair en haut, sombre en bas) :
- **pendant le calcul** : des barres de hauteurs variées, atténuées ;
- **onde réelle** : la partie déjà lue en `primary` ;
- **échec** : des barres basses et égales, avec la durée, et la lecture reste possible.

On ne voit **jamais** une barre grise pleine.

L'e2e fabrique un vrai fichier WAV ; le dev n'a pas reproduit la barre grise du propriétaire. À revoir sur une vraie synthèse, une fois en ligne : si la barre grise revient, il faut l'adresse et l'heure pour la reproduire.

Ces captures montrent aussi des points qui viendront avec leurs lots : le titre « Synthèse » collé au bord (r098), et le choix « Langue » (à cacher, r105).
