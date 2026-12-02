# Recette BADGE-01, lot D2 : pastilles de statut hors Équipe

Spec : `docs/ux/specs/invite-01.md` §8. Le lot D1 (Paramètres › Équipe) a sa recette dans `../invite-01-lot-c/`.

Chaque capture existe en clair (`-clair`) et en sombre (`-sombre`). Données fictives (faux Supabase).

| Zone | Captures | Statuts visibles |
|---|---|---|
| Démos, grille | `demos-grille-*` | Publiée (vert), Modifiée (orange, « Modifications non publiées » en infobulle), Brouillon (ardoise), Accès à régler (orange) |
| Démos, liste | `demos-liste-*` | les mêmes, en tableau |
| Diffuser, en-tête | `diffuser-entete-publiee-*`, `-modifiee-*`, `-brouillon-*` | Publiée, Modifiée, Brouillon |
| Diffuser, « Où elle est diffusée » | `diffuser-ou-diffusee-*` | Actif (vert), Version ancienne (orange) |
| Analytics › Alertes | `alertes-*` | Active (vert), En pause (ardoise) |
| Apprenants | `apprenants-*` | Quiz non validé (framboise), À relancer (orange), Terminé (vert), En cours (bleu) ; formations en étiquettes neutres à contour |
| Analytics › Leads | `leads-*` | Terminée (vert) |
| Analytics › Tests | `tests-ab-*` | En cours · jour n (bleu) |
| Partager › Importer (CSV) | `import-liens-*` | Prêt (vert), une pastille framboise par erreur, 4 px entre deux pastilles empilées, au moins 8 px à droite |
| Paramètres › Webhooks | `webhooks-*` | Actif (vert), Suspendu (orange, arrêt automatique, « 6 échecs » dessous), Désactivé (ardoise) |
| Paramètres › Intégrations | `integrations-*` | 2 actifs (vert), Connecté (vert) ; « Bientôt » reste en texte gris |
| Paramètres › Clés d'accès | `cles-revoquee-*` | Révoquée (framboise) ; accès « Démos », « Statistiques » en étiquettes neutres à contour |
| Paramètres › Utilisation | `utilisation-*` | Limite atteinte (framboise), Bientôt atteinte (orange) |

« Terminé » des tests A/B (ardoise) est vérifié par l'e2e ; la capture montre le test en cours.

## Vérifications automatiques

- `e2e/badge-statuts.e2e.cjs` (CI, part 5) : toutes les zones ci-dessus sauf Diffuser « Où » et Clés, en clair et en
  sombre. Pour chaque pastille : famille attendue pour son libellé (couleur du texte égale au jeton 800 en clair,
  200 en sombre), rayon 6 px, 22 px de haut, contraste ≥ 4,5. Plus : aucun point d'état restant dans la zone.
- `e2e/distribute.e2e.cjs` : « Où elle est diffusée ». `e2e/cles-acces.e2e.cjs` : « Révoquée ».
  `e2e/ab-editor.e2e.cjs` : « En cours » dans l'éditeur. `e2e/l48a-navigation.e2e.cjs` : Utilisation.
- Mesure partagée : `e2e/badge-check.cjs`.

## Retouches de la recette UX (02/12)

1. Apprenants : les formations ne sont pas des statuts. Étiquettes neutres : contour ardoise (`--fd-color-border`),
   fond surface, rayon 6 px.
2. Webhooks : l'arrêt automatique s'appelle « Suspendu » (orange), pour ne pas le confondre avec « En pause » des
   Alertes (ardoise).
3. Import CSV : colonnes Ligne et Contrôle à 8 px de marge intérieure ; le tableau tient dans sa zone, sans
   défilement horizontal.
4. Clés d'accès : les accès sont des étiquettes neutres, comme au point 1.

Contrôlé par `badge-statuts` (étiquettes, « 6 échecs » sous « Suspendu », écarts de l'import) et `cles-acces`.

## Statuts de l'inventaire absents de l'app

Rien à convertir : Démos « Planifiée » et « Lien expiré » (tons déjà prévus dans `pages/demos/demoStatus.ts`),
Leads « Qualifié » et « Nouveau », Exports « En préparation » et « Échec », Membres « Désactivé », Webhooks « Lent »,
Clés « Active » (une clé active montre sa date de dernière utilisation).
