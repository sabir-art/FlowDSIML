# Recette INVITE-01, lot B : page d'un lien d'invitation

Captures produites par `apps/web/e2e/invitation-etats.e2e.cjs` (faux Supabase, données fictives), à gauche la
planche UX (`docs/ux/propositions/invite-01/planche-invite-01.png`), à droite le rendu réel.

| Fichier | Cas |
|---|---|
| `a-expiree.png`, `a-expiree-390-sombre.png` | a) Lien expiré |
| `b-annulee.png` | b) Invitation annulée par l'espace |
| `c-deja-acceptee.png` | c) Déjà acceptée |
| `d-mauvais-compte.png`, `d-mauvais-compte-390-sombre.png` | d) Mauvais compte connecté |
| `e2-lien-remplace.png` | e′) Lien remplacé (absent de la planche, d'après la spec §2) |
| `e-lien-non-valide.png` | e) Lien inconnu ou abîmé |
| `confirmation.png` | Confirmation après « Demander une nouvelle invitation » |
| `confirmation-deja-demandee.png` | Demande déjà faite dans les 24 h : la page s'ouvre sur la confirmation |
| `limite-par-connexion.png` | Plus de 5 demandes depuis la même connexion |

Les dates diffèrent de la planche : elles viennent des données du test.
