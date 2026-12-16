# Recette L27 (c) : journal des téléchargements (16/12) — OK, avec 1 P2

Commit 8b495d66 sur claude/dev-mvp. Spec `docs/ux/specs/l27-journal-telechargements.md`. Faux Supabase, données fictives.

## Résultats

- e2e journal-telechargements : 19 ok en clair et 19 ok en sombre.
- Points vérifiés :
  - droits : un éditeur est renvoyé vers Paramètres et ne voit pas l'entrée ;
  - premier usage sans bouton, avec « Exporter en CSV » en aria-disabled ;
  - lignes Téléchargé, Refusé (HTTP 403, raison de la règle) et Échec ;
  - démo supprimée, clé d'accès avec la taille du fichier, ancien membre ;
  - infobulle de la date, avec le fuseau et l'origine ;
  - filtres et période gardés dans l'URL ;
  - aucun résultat (EMPTY-01) ;
  - export CSV qui laisse sa propre ligne au journal ;
  - 390 px sans débordement ;
  - axe sans violation à 1440 et à 390 px ;
  - lien depuis Sécurité.
- Captures : `plein-{clair,sombre}-1440.png`, `vide-clair-1440.png`, `plein-{clair,sombre}-390.png`.

## Écarts annoncés par le dev

1. **Format « Hors ligne »** (EN « Offline ») dans le filtre, après GIF, et en pastille : **gardé**. Ajouté à la spec.
2. **Heure sur deux chiffres** (« 05 h 14 ») : **gardée**. C'est la forme de l'Historique (« 00 h 09 »), et elle aligne la colonne. Spec précisée.
3. **« Version n » ou « Brouillon » sous la démo** : **gardé**, comme le veut la spec. Le passage sur deux lignes est traité par le P2 ci-dessous.
4. **Typographie** (« Clé d’accès « {{name}} » », « {{shown}} sur {{total}} », espace insécable dans « MP4 s’affichera ») : **OK**.
5. **Textes ajoutés** : why.rate, why.unknown et why.noFile reprennent la spec. csvError « L’export CSV n’a pas pu être préparé. Réessayez dans un instant. », memberSearch « Rechercher un membre » et memberNone « Aucun membre trouvé » : **OK**.

## Points

- **P1** : aucun.
- **P2 (1440)** :
  - **Colonne Démo trop étroite.** « Créer une fiche usager » passe sur deux lignes, et « Brouillon » se colle à la bordure basse de la ligne : les lignes font environ 58 px au lieu de 46.
  - **Membre parti.** Le nom est tronqué (« Sami Ler… ») et « Ancien membre » passe sur deux lignes à sa droite.
  - **Correctif demandé** :
    - colonne Date en `white-space: nowrap`, à la largeur de son contenu ;
    - colonne Démo, la plus large, avec 240 px au moins ;
    - colonne Membre en largeur auto, avec une troncature seulement au-delà de 200 px ;
    - « Ancien membre » et « Vous » **sous** le nom, en 12 px gris, comme « Version n » sous la démo ;
    - 2 px entre le nom de la démo et sa ligne de version, et au moins 10 px de retrait vertical dans la cellule.
- **P3 (390)** : sur la ligne de la clé d'accès, l'heure « 05 h 14 » passe seule à la ligne. Il faut garder « 13 déc. · 05 h 14 » d'un seul bloc (`nowrap` sur la date).
