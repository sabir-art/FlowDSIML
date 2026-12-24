# Zone 3 — Publication, partage et lecteur public (24/12)

Version : `claude/dev-mvp` fd3be2bb, sur le banc avec le faux Supabase.

Écrans testés :
- fenêtre « Publier en accès public ? » ;
- fenêtre « Diffuser » ;
- fenêtre « Partager », avec ses onglets Lien, Intégrer, Liens personnalisés, Page de la démo, Accès et Exporter ;
- lecteur public, à 1280 px et sur téléphone, avec le formulaire de lead.

Tests rejoués, en clair et en sombre : partager 106 ok, player-ux 16 ok. Le walker ne relève aucune erreur JS ni débordement.

## Ce qui marche bien

- **Publier en accès public :** la fenêtre est exemplaire.
  - Elle récapitule ce qui part (« 3 étapes seront mises en ligne »).
  - Elle signale ce qui manque sans bloquer (« Étape 2 : aucune bulle. Voir »).
  - Elle rappelle les zones floutées.
  - Elle demande deux confirmations explicites avant « Publier en public ».
  - À 390 px, le bouton principal passe en haut, en pleine largeur.
- **Partager :** une navigation latérale claire. Le rappel « Toute personne avec le lien · Changer l’accès » apparaît en tête de Lien et d'Intégrer : on sait toujours qui verra la démo.
- **Lecteur :** sur téléphone, la bulle passe en bas d'écran, avec Suivant en grand et une progression « 1 / 2 ».
- **Formulaire de lead :** une seule question (e-mail), le consentement est **décoché par défaut** (vérifié dans `LeadForm.tsx`), et la mention « Données traitées par l’organisation qui publie cette démo » est présente.

## Constats

Cette zone n'a ni P1 ni P2.

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| R109-Z3-01 | P3 | Diffuser « Onboarding » | L'en-tête dit « Publiée ». La fenêtre dit « Brouillon · jamais publiée », « Publiez la démo pour la diffuser », avec un bouton « Republier ». Les données du banc sont incohérentes (statut publié sans version), mais l'écran doit choisir une seule source. | La fenêtre et l'en-tête lisent le même état. Si la démo n'a jamais été publiée, le bouton dit « Publier », pas « Republier ». À revérifier avec une démo publiée cohérente. |
| R109-Z3-02 | P3 | Partager › Lien | Après la copie, la confirmation s'affiche trois fois : une coche dans le champ, « Copié » sous le champ, et « Copié » à côté des boutons. | Une seule confirmation : la coche dans le champ et le texte « Copié » à côté, pendant 2 s. Retirer le « Copié » sous le champ. L'annonce `aria-live` reste unique. |
| R109-Z3-03 | P3 | Partager, en-tête de la fenêtre | Le titre « Partager « Démo C… » » est coupé à 1440 px, alors que la place ne manque pas. | Le titre passe sur deux lignes au plus avant d'être coupé. Le nom complet reste en info-bulle. |
| R109-Z3-04 | P3 | Lecteur, point de la cible | C'est le même disque plein que dans l'éditeur (R109-Z2-01). | Il est traité par R109-Z2-01 : un anneau, centre transparent. |

![Publier en accès public](captures/z3-publier.png)
![Diffuser : états contradictoires](captures/z3-diffuser.png)
![Partager : Lien, Accès, Intégrer (sombre), Page de la démo](captures/z3-partager.png)
![Lecteur : 1280, téléphone, formulaire](captures/z3-lecteur.png)

## Choix UX faits seul

- **Partager › Accès :** « Sur invitation » et « Par domaine e-mail » restent dans le partage d'une démo. Ils y sont proposés comme des choix actifs, sans « Bientôt ». La règle r127, qui les retire, ne concernait que l'accès du Centre. Je n'ai pas testé l'envoi réel d'une invitation : c'est à vérifier à la recette de la zone 5 (e-mails).
