# PLAN-01 : les limites de l'offre, là où on agit

Source : `docs/ux/audit/audit-espace-equipe-2026-12-10.md` (P1-1, P2-1, P3-2, et les textes de P2-2, P2-3 et P3-1), validé par le chef le 10/12. Données fictives.

**Principe** : on apprend qu'une limite est atteinte **avant** d'agir, à l'endroit où l'on agit. Jamais après une confirmation, et jamais par une personne qui ne peut rien y faire.

Paramètres › Utilisation reste la page de synthèse. Elle garde ses jauges et sa phrase « Aucun paiement : pour aller au-delà, faites une demande à la DSI. ».

## 1. Places de l'espace : membres et invitations

### 1.1 Ce qui occupe une place

- **Une place = un membre ou une invitation en attente.** Est en attente une invitation envoyée, ni acceptée, ni retirée, ni expirée. La limite `members` de l'offre compte les deux.
- **Une invitation libère sa place** dans trois cas :
  - quand elle **expire** : 14 jours après l'envoi, la règle actuelle « Les invitations expirent au bout de 14 jours. » ;
  - quand un administrateur la **retire** (menu « … » › « Retirer l’invitation ») ;
  - quand elle est **acceptée**. La place passe alors du côté des membres, et le total ne change pas.
- **Renvoyer** une invitation ne prend pas de place en plus. Le délai de 14 jours repart de zéro.
- **Un membre libère sa place** quand il est retiré, ou quand il quitte l'espace.

### 1.2 Page Équipe

Le compteur, sous « Membres » :

| Situation | Texte FR | Texte EN |
|---|---|---|
| Places libres | « 3 membres et 1 invitation sur 5 places. Les invitations expirent au bout de 14 jours. » | “3 members and 1 invitation of 5 seats. Invitations expire after 14 days.” |
| Sans invitation | « 3 membres sur 5 places. … » | “3 members of 5 seats. …” |
| Sans limite | « 3 membres, sans limite. » (inchangé) | “3 members, no limit.” |
| **Complet** | « 2 membres sur 2 places : l’espace est complet. Retirez un membre ou une invitation, ou demandez plus de places à la DSI. » puis le lien « Voir l’utilisation » | “2 members of 2 seats: the workspace is full. Remove a member or an invitation, or ask IT for more seats.” and “See usage” |

Pluriels en `_one` et `_other`, pour les membres comme pour les invitations.

**Bouton « Inviter » quand l'espace est complet** :
- il reste visible, en `aria-disabled="true"`, et non en `disabled` : il reste atteignable au clavier ;
- son info-bulle et son `aria-describedby` pointent vers la phrase « l’espace est complet… » ;
- un clic ne fait rien d'autre que l'afficher.

**Places qui se libèrent** :
- quand un retrait de membre ou d'invitation libère une place, le compteur et le bouton se mettent à jour tout de suite, sans recharger la page ;
- le toast de retrait ajoute « 1 place libérée. » / “1 seat freed.” quand l'espace était complet ;
- une invitation qui expire ne prévient personne : elle passe à l'état « Expirée » dans la liste (état existant), et le compteur la retire.

### 1.3 Fenêtre « Inviter des membres »

- Sous le champ « Adresses e-mail », une aide qui se met à jour à chaque adresse ajoutée :
  - FR : « Il reste 2 places. » (`_one` : « Il reste 1 place. ») ;
  - EN : “2 seats left.” (`_one` : “1 seat left.”).
- **Plus d'adresses que de places** : alerte attention sous le champ.
  - FR : « Il reste 1 place : retirez des adresses pour en garder 1 au plus. » / EN : “1 seat left: remove addresses to keep 1 at most.”
  - « Envoyer les invitations » est désactivé (`aria-disabled`, avec cette raison) tant que le nombre ne tient pas.
  - On ne fait pas d'envoi partiel : la personne choisit elle-même qui inviter.
- **Contrôle du serveur à l'envoi** : le dev le chiffre, comme l'a demandé le chef. Si une place a été prise entre-temps (deux administrateurs en même temps), le serveur refuse l'envoi (`PLAN_LIMIT:members`). La fenêtre reste ouverte, avec l'alerte : « L’espace est complet depuis l’ouverture de cette fenêtre. Aucune invitation n’a été envoyée. » / “The workspace became full while this window was open. No invitations were sent.”

### 1.4 La personne invitée

- **Cas normal** : avec le contrôle à l'envoi, une invitation acceptée a toujours sa place, car elle était réservée.
- **Cas restant** : l'offre a baissé, ou une ancienne invitation date d'avant cette règle. La page d'invitation affiche alors, à la place de « Limite de membres atteinte… Voir Paramètres › Utilisation » :
  - FR : « Cet espace est complet pour l’instant. Prévenez la personne qui vous a invité : elle doit libérer une place. »
  - EN : “This workspace is full for now. Let the person who invited you know: they need to free up a seat.”
- L'invitation n'est pas consommée. Elle pourra être acceptée plus tard, si elle n'a pas expiré.

## 2. Démos publiées

**Fenêtre de publication, limite atteinte**, avec une démo qui n'est pas encore publiée :
- L'encart de tête (« Première publication » ou les différences) est remplacé par une alerte attention :
  - FR : « Limite de 3 démos publiées atteinte. Dépubliez une démo, ou demandez plus à la DSI. » puis le lien « Voir l’utilisation » ;
  - EN : “3 published-demo limit reached. Unpublish a demo, or ask IT for more.” and “See usage”.
- Les cases de confirmation sont masquées. Le bouton principal est `aria-disabled`, avec cette raison.
- **Republier** une démo déjà publiée n'est pas concerné : elle occupe déjà sa place.
- Le refus du serveur (`PLAN_LIMIT:published_demos`) garde son message actuel, en filet de sécurité.

**Liste des démos** : pas de bandeau. La limite se voit dans Utilisation et au moment de publier.

## 3. Page Utilisation : l'effet de chaque limite

Chaque jauge pleine dit ce qui est bloqué, comme le font déjà les démos et les membres.

| Jauge | Texte quand elle est pleine (FR) | EN |
|---|---|---|
| Membres | « Nouvelles invitations bloquées. » (déjà là, et désormais vrai) | “New invitations are blocked.” |
| Démos publiées | « Publication de nouvelles démos bloquée. » (déjà là) | “Publishing new demos is blocked.” |
| Stockage | « Nouveaux imports bloqués : libérez de la place dans la médiathèque. » | “New uploads are blocked: free up space in the media library.” |
| Voix de synthèse | « Génération de voix bloquée jusqu’au {{date}}. » | “Voice generation blocked until {{date}}.” |

La date est celle de la remise à zéro déjà affichée (« Remise à zéro le 1er décembre »), en format long (dates-en-gb).

## 4. Textes des autres points de l'audit (sans spec propre)

**P2-2, « Supprimer l’espace »** : le corps devient une liste, où l'on ne cite que ce qui existe. Les compteurs viennent de `workspace_overview`.

| Ligne | FR | EN |
|---|---|---|
| Démos | {{demos}}, leurs statistiques et {{leads}} | {{demos}}, their analytics and {{leads}} |
| Membres | {{count}} membres perdront l’accès (`_one` : 1 membre perdra l’accès) | {{count}} members will lose access (`_one` : 1 member will lose access) |
| Formation | le centre de formation et {{count}} apprenants, avec leurs attestations | the training centre and {{count}} learners, with their certificates |
| Médiathèque | {{count}} fichiers de la médiathèque | {{count}} media library files |
| Fin | Cette action est définitive. | This cannot be undone. |

Titre « Supprimer « Acme » ? », saisie du nom et bouton « Supprimer définitivement » : inchangés.

**P2-3, rôle choisi dans la fenêtre d'invitation** : une aide sous la liste « Rôle », qui suit le rôle choisi.
- Les phrases sont tirées de la même source que le tableau « Ce que chaque rôle peut faire » (`RolesInfo`). Le dev les ajuste si un droit diffère.
- Lecteur : « Voit les démos et leurs statistiques, sans rien modifier. » / “Sees demos and their analytics, without changing anything.”
- Éditeur : « Crée, modifie et publie les démos. Ne gère ni l’équipe ni les réglages de l’espace. » / “Creates, edits and publishes demos. Doesn’t manage the team or workspace settings.”
- Admin : « Tout, y compris l’équipe et les réglages, sauf supprimer l’espace et gérer les propriétaires. » / “Everything, including the team and settings, except deleting the workspace and managing owners.”

**P3-1, « Retirer un membre »** (`members.removeLoses`) :
- FR : « {{name}} perdra l’accès à l’espace. Les démos qu’il ou elle a créées restent dans l’espace, sans changement. »
- EN, inchangé : “{{name}} will lose access to the workspace and its demos.”
- La phrase suivante actuelle, devenue redondante, est retirée.

## 5. Check-list de recette

Faux Supabase avec les limites appliquées (le faux serveur doit refuser comme le vrai). Offre Free : 2 places, 3 démos publiées. FR et EN, 1 440 et 390 px, clair et sombre.

- [ ] **Équipe** :
  - 1 membre et 1 invitation sur 2 : compteur « 1 membre et 1 invitation sur 2 places », « Inviter » en `aria-disabled` avec la raison et le lien « Voir l’utilisation » ;
  - retirer l'invitation : « 1 place libérée. », bouton réactivé sans recharger.
- [ ] **Invitation expirée** (date simulée) : « Expirée », retirée du compteur, place libre.
- [ ] **Fenêtre d'invitation** :
  - « Il reste 1 place. » ;
  - 2 adresses : alerte, envoi désactivé ; 1 adresse : envoi possible.
- [ ] **Course entre deux administrateurs** : le serveur refuse à l'envoi, la fenêtre affiche l'alerte, et rien n'est envoyé.
- [ ] **Personne invitée, espace complet à l'acceptation** : « Cet espace est complet pour l’instant… », invitation non consommée.
- [ ] **Publication**, 3 sur 3 et brouillon : alerte en tête, pas de cases, bouton désactivé avec la raison. Republier une démo publiée reste possible.
- [ ] **Utilisation**, stockage plein et voix épuisée : les phrases d'effet, avec la date longue.
- [ ] **« Supprimer l’espace »** : la liste ne montre que les lignes non nulles, en FR et EN.
- [ ] **Rôle** : l'aide change avec le rôle choisi, et la lecture d'écran passe par `aria-describedby`.
- [ ] **« Retirer un membre »** : la nouvelle phrase en FR.
- [ ] axe vert sur Équipe, les deux fenêtres, Publication et Utilisation.
