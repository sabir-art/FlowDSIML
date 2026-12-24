# Recette r109, parcours complet (lancée le 24/12)

C'est la demande du propriétaire, relayée par le chef : tester l'outil comme un utilisateur, écran par écran, puis corriger, améliorer et adapter.

## Méthode

- **Version testée :** la dernière de `claude/dev-mvp`, sur le banc local avec le faux Supabase. La production n'est pas touchée : aucun compte de test, données fictives seulement (Acme, `example`).
- **Affichages :** chaque écran à 1440 et 390 px, en clair et en sombre. On relève aussi le débordement horizontal, les erreurs JS et le temps d'affichage.
- **Hors du banc :** la vraie extension, la vraie vidéo et le vrai popup ne se testent pas ici. Ils sont sur la page de vérifications à la main 0.4.0 (`docs/tech/extension-verif-0.4.0.md`).
- **Numérotation :** R109-Zn-xx, où n est le numéro de zone. Les priorités suivent la règle habituelle :
  - **P1** bloque le parcours ;
  - **P2** gêne vraiment ;
  - **P3** est du poli.

## Zones

| N° | Zone | Fichier | État |
| --- | --- | --- | --- |
| 1 | Accès (connexion, inscription), Mes démos, nouvelle démo, Sandbox, Médiathèque, Analytics, Extension, accueil | [01-acces-et-demos.md](01-acces-et-demos.md) | Fait le 24/12 |
| 2 | Éditeur (captures, HTML, vidéo) | [02-editeur.md](02-editeur.md) | Fait le 24/12 |
| 3 | Publication, partage, lecteur public | [03-publication-partage-lecteur.md](03-publication-partage-lecteur.md) | Fait le 24/12 |
| 4 | Centre de formation, Apprenants, formations | [04-centre-et-apprenants.md](04-centre-et-apprenants.md) | Fait le 24/12 |
| 5 | Paramètres, Équipe, Console | [05-parametres-equipe-console.md](05-parametres-equipe-console.md) | Fait le 24/12 |

## Bilan du premier passage (24/12)

Il n'y a **aucun P1**. Les parcours vont au bout, sans erreur JS ni débordement sur 35 écrans × 4 affichages (et les captures des tests de l’éditeur, du partage et du lecteur).

**8 P2 à corriger**, par ordre conseillé :
1. **R109-Z1-01, R109-Z4-02 :** les états vides portent leur action principale (Nouvelle démo, Nouveau Sandbox, Créer une formation).
2. **R109-Z5-01 :** les illustrations d'état vide ne portent plus de faux noms ni de fausses clés.
3. **R109-Z2-01 :** le point de la cible devient un anneau, qui ne cache plus le libellé (éditeur et lecteur).
4. **R109-Z4-01 :** les réglages de l'étape « Avant / Après » ne sont plus écrasés.
5. **R109-Z2-02 :** l'éditeur HTML nomme les éléments pour un humain, plus de sélecteurs.
6. **R109-Z1-02 :** sur téléphone, les chiffres de Mes démos tiennent sur une bande.
7. **R109-Z1-03 :** la page Extension n'est plus une impasse pour la propriétaire. Il faut vérifier le lien en production.

Il reste **19 P3**, à faire par lots après les P2. La règle des onglets coupés (Z1-07) en couvre trois à elle seule.

Je ferai la recette de chaque correction. Un second passage complet suivra une fois les P2 livrés.

**Améliorations UI/UX** (demande du propriétaire) : voir [ameliorations.md](ameliorations.md). Le lot A est spécifié, avec sa planche.
