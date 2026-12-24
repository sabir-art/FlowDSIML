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
| 5 | Paramètres, Équipe, Console | à venir | |
