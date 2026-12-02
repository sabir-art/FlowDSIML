# Recette INVITE-01, lot E (L11) : e-mail d'invitation à une démo, avec message

Rendus réels du gabarit (`supabase/functions/access-email/mail.ts`, `renderInvitation`) et captures de la
modale (`apps/web/e2e/invitation-message.e2e.cjs`). Données fictives.

| Fichier | Recette (spec §6) |
|---|---|
| `email-fr-avec-message-clair.png`, `-sombre.png` | 1 et 8 : invitant nommé, message de 2 lignes, bloc cité neutre |
| `email-fr-sans-message-clair.png` | 2 : pas de bloc, pas d'espace vide |
| `email-fr-message-hostile-clair.png` | 3 : `<b>x</b>` et une adresse web restent du texte, aucun lien |
| `email-en-avec-message-clair.png` | 5 : anglais britannique, « “ ” » |
| `email-fr-sans-nom-clair.png` | 7 : sans nom affiché, l'espace remplace l'invitant |
| `modale-message-light.png`, `-dark.png` | Champ « Message (facultatif) », aide et compteur |
| `modale-sans-envoi-light.png` | 6 : sans service d'envoi, champ inactif avec son aide, sans compteur |

Écart validé par le chef : la validité écrite est la vraie durée du lien d'Auth (« valable 1 heure », lue
dans la configuration), pas une date. La langue est celle du profil de l'invitant (pas de réglage de langue
de démo, voir `dettes.md`).
