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

## Superposition avec la maquette (demande du chef)

`superposition-maquette-1440.png` : en haut, la maquette et l'écran réel en fondu à 50 % ; en bas, les pixels qui diffèrent (seuil 40). Les données diffèrent d'un écran à l'autre (noms, nombres) : seules les positions comptent.
- **En-tête** (titre, phrase, recherche, « Exporter en CSV ») : identique au pixel.
- **Période** (7 j à 12 mois) : identique.
- **Filtres** : décalage de 4 à 8 px dans la largeur des boutons, dû à l'espace avant « : » et à l'écart entre boutons. Accepté.
- **Colonnes du tableau** : Membre, Démo et Format sont décalées de 8 à 34 px. Ce décalage est le P2 des largeurs de colonnes ci-dessus.

## Décisions du dev, tranchées

1. Format « Hors ligne » : **OK** (voir plus haut).
2. Trois classes de la maquette non restylées à cause du garde des feuilles (`.list-toolbar__filters`, `.stg-info-btn svg`, `.stg-search`), remplacées par `jt-filters` et `jt-res__info` : **OK**. Le rendu est conforme (superposition), et ne pas toucher aux classes d'autres feuilles est la bonne règle.
3. En-tête du tableau lu par les lecteurs d'écran sous 768 px, alors que la règle commune des tableaux de Paramètres le retire : **OK**, c'est ce que demande la spec §4. La règle commune devrait suivre : à reporter dans la dette a11y des tableaux de Paramètres.
4. Heure sur deux chiffres : **OK** (voir plus haut).

## Contre-recette fcaab849 (16/12) — OK final

- **Journal à 1440** (58f116d9) : e2e journal-telechargements à 20 ok en clair et 20 ok en sombre.
  - La date tient sur une ligne et la démo aussi (« Créer une fiche usager »).
  - « Vous » et « Ancien membre » sont sous le nom, et « Sami Leroy » s'affiche en entier.
  - Les lignes sont régulières (environ 64 px), sans débordement.
  - Deux adaptations du dev, **validées** : la taille du fichier passe sous la pastille de format, sur le modèle de la version sous la démo ; le retrait horizontal des cellules passe à 8 px (12 px en vertical).
  - Captures : `contre-recette-plein-{clair,sombre}-1440.png`.
- **SCORM, capture illisible** (7747846c) :
  - alerte « Le paquet n’a pas pu être généré. La capture de l’étape 3 est illisible. Remplacez-la dans l’éditeur, puis relancez la génération. » ;
  - lien « Ouvrir l’étape 3 », sans « Réessayer » ;
  - pied avec « Annuler » et « Générer le paquet » ;
  - réglages gardés. **OK**. Capture : `contre-recette-scorm-capture-illisible.png`.
  - Compteur « Captures n sur N » (cef4625f) : OK selon la règle annoncée.
- **P3 à 390 px** (heure coupée) : passé en dette (`dettes.md`), sur décision du chef.
- **À noter** : en local, distribute.e2e s'arrête plus loin, sur un timeout dans la partie popup.js (page d'intranet fictive), après 74 ok. Cette partie ne touche pas aux écrans recettés ici. La CI doit confirmer qu'elle passe.

## Dette n°7 : journal à 390 px (1f10933f, 16/12) — OK

D'après les captures du dev (`docs/tech/recettes/journal-390/`), regroupées en clair et en sombre dans `dette7-390-clair-sombre.png` :
- le nom long se tronque (« Clé d’accès « Plateforme de … ») ;
- la date et l'heure (« · 13 déc. · 06 h 51 ») restent d'un bloc sur la ligne ;
- aucune carte ne déborde.
- **P3 facultatif** : « 2,4 Mo » est centré sous la pastille SCORM ; l'aligner à droite, sur le bord de la pastille.

- **P3 réglé** (ddc66f2b) : « 2,4 Mo » est aligné à droite sous la pastille de format, en clair et en sombre (`dette7-p3-taille-alignee.png`). Clos.
