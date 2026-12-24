# Recette r109 — second passage (main 8723fb07, 24/12/2026)

Branche testée : `main` à `8723fb07`, qui contient les lots A, B et C et la page de connexion de l’extension.
Banc : faux Supabase, données fictives (Acme, example.com).

## Méthode

- 31 écrans :
  - l’accueil, le centre de formation, Analytics, Extension, Leads, Apprenants, la Médiathèque, Sandbox, les Nouveautés ;
  - les 6 vues d’une démo : éditeur, partage, analytics, leads, quiz, visiteurs ;
  - les 16 pages des réglages.
- Chaque écran est pris à 1440 et 390 px, en clair et en sombre : 124 captures.
- Mesures automatiques : débordement horizontal et erreurs JS.

## Bilan

- **0 débordement, 0 erreur JS** sur les 124 captures.
- Les corrections des lots A, B et C tiennent sur tous les écrans : en-têtes, états vides, gris du mode sombre, onglets défilants.
- **0 P1, 1 P2, 0 P3 nouveau.**

## Nouveau point

### R2-01 — P2 — Les libellés du filtre de source se chevauchent à 390 px

- **Où :** dans une démo, vue Visiteurs, filtre « Tous / Lien / Intégration / Liens personnalisés / Page de la démo ». Le code est dans `DemoVisitorsView.tsx`, `.dv-tools .fd-segmented`.
- **Constat :** à 390 px, les boutons rétrécissent. « Intégration », « Liens personnalisés » et « Page de la démo » se recouvrent et deviennent illisibles, en clair comme en sombre. Le défaut n’apparaît pas à 1440 px.
- **Capture :** `captures/r2-01-filtre-source-390.png`.
- **Correction attendue :**
  - sous 768 px, le groupe défile à l’horizontale, comme les onglets d’Analytics ;
  - les boutons ne rétrécissent pas (`flex: none`) et leur texte reste sur une ligne (`white-space: nowrap`) ;
  - le groupe a `overflow-x: auto`, sans barre visible, avec le même fondu en bord que les onglets ;
  - le bouton actif est ramené dans la vue (`scrollIntoView({ inline: 'nearest' })`).
- **Critère de recette :** à 390 px, aucun libellé ne se recouvre et chaque bouton fait au moins 44 px de haut. La sélection au clavier (flèches) fait défiler jusqu’au bouton choisi.
