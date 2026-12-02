# Recette Centre de formation : guide en 3 étapes (guide v2)

Proposition : `docs/ux/propositions/centre-formation-clarte/proposition.md` §2.4 et §2.4 bis (planche
`planche-guide-v2.png`, sur la branche UX). Captures de la vraie page, faux Supabase, données fictives.

| Capture | Ce qu'elle montre |
|---|---|
| `guide-vide-1024.png` | aucune formation : liste (carte de 846 px intérieurs, sous le seuil de 880), étape 1 « À faire maintenant » avec « Créer une formation » |
| `guide-vide-1280.png`, `guide-vide-1440.png` | même état en 3 colonnes |
| `guide-brouillon-1440.png` | formations visibles, centre jamais publié : étapes 1 et 2 « Fait », étape 3 à faire ; « Gérer les formations » dans l'étape 1 |
| `guide-fait-1440.png` | centre publié : la carte se replie en une ligne, « Gérer les formations » et « Masquer le guide » |
| `guide-vide-sombre-1280.png` | sombre |
| `guide-vide-390.png` | 390 px : étapes l'une sous l'autre, bouton sous l'aide |
| `guide-vide-en-1440.png` | anglais |

## Comportement

- Carte au-dessus des deux colonnes (réglages et aperçu), sur toute leur largeur.
- 3 colonnes quand la carte fait au moins 880 px intérieurs (requête de conteneur), sinon une ligne par étape.
- États calculés : formation créée, au moins une formation visible publiable, centre publié. La première étape non
  faite est « À faire maintenant » (fond de marque léger, numéro plein) ; les suivantes « Plus tard » (lu par les
  lecteurs d'écran). L'état est écrit en pastille, pas seulement en couleur.
- À l'état vide, l'avertissement jaune disparaît : « Publier le centre » inactif est décrit par l'étape à faire.
- « Créer une formation » ouvre la fenêtre « Formations et structures » sur le champ de la nouvelle formation.
- « Masquer le guide » (3 étapes faites) est gardé par personne et par espace dans le navigateur.
- Catalogue de démos : pas de guide (il ne parle que de formations).

## Vérifications

`e2e/centre-guide.e2e.cjs` (CI, part 3), 45 contrôles : états des 3 cas, disposition à 1 024, 1 280 et 1 440 px,
titres sur une ligne, aide sur 2 lignes au plus en colonnes et 1 en liste, boutons dans leur étape, carte au-dessus
des colonnes, pas d'avertissement en double, focus sur le champ de la nouvelle formation, guide replié puis masqué
après rechargement, 390 px sans défilement horizontal, sombre, anglais, axe sans violation.
`e2e/center.e2e.cjs` : 67/67 (le contrôle de l'avertissement de l'état vide vise désormais le guide).

## Reste à faire

- Entrée de la barre latérale (§2.1 : « Centre de formation » dans la section Formation, icône `school`) :
  `components/Layout.tsx` est sous le gel du chantier A1. À faire au signal du chef.
- Rouvrir le guide masqué depuis l'aide de la page (?) : `help/HelpDrawer.tsx` est sous le même gel.
