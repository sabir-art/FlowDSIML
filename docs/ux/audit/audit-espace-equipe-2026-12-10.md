# Audit du parcours « vie d'un espace d'équipe », 10/12/2026

**Périmètre** : `claude/dev-mvp` à 76ac7f9e. Faux Supabase. Données fictives : espace Acme, Alice propriétaire, Bob éditeur, Chloé lectrice, invitation en attente pour dan@acme.example.

Le parcours suivi :
1. inviter un collègue, avec les rôles, et ce que voit chaque rôle ;
2. les réglages de l'espace (Général) ;
3. l'utilisation et les limites de l'offre ;
4. retirer un membre ;
5. supprimer l'espace.

**Conditions** : FR et EN, à 1 440 et 390 px, en clair. J'ai joué l'atteinte des limites avec l'offre Free (3 démos publiées, 2 membres). J'ai aussi lu les règles du serveur dans les migrations, parce que le faux serveur n'applique pas les limites.

**Résultat de ma sonde** : axe vert sur les 27 passages FR et les 27 passages EN. Pas de débordement à 390 px. `lang` est juste.

Captures : `captures-espace-equipe-2026-12-10/`.

**Synthèse** :
- Les écrans sont propres : Équipe, fenêtre d'invitation, retrait d'un membre, Général avec sa zone de danger, Utilisation.
- Les rôles cachent bien ce qu'ils doivent : un éditeur ne voit ni « Inviter », ni les actions sur les membres, ni Intégrations, ni Clés d'accès.
- Le seul problème sérieux concerne **les limites de l'offre**. Elles sont affichées dans Utilisation, mais pas là où on agit. Et pour les membres, la page affirme un blocage qui n'existe pas.

## P1

### P1-1. À la limite de membres, l'invitation part, puis c'est le collègue invité qui se heurte au refus

- **Écran** : Paramètres › Équipe à 2 membres sur 2 (`inviter-a-la-limite.png`), puis l'acceptation de l'invitation par le collègue.
- **Constat** :
  - Paramètres › Utilisation dit : « Membres : 2 sur 2 · Limite atteinte · Nouvelles invitations bloquées. » (`utilisation-limites.png`).
  - Pourtant, Équipe affiche seulement « 2 membres sur 2 », et le bouton « Inviter » reste actif. La fenêtre d'invitation s'ouvre sans avertissement, et « Envoyer les invitations » envoie le courriel.
  - Le serveur ne bloque qu'au moment où le collègue **accepte** (`accept_invitation` : `PLAN_LIMIT:members`).
  - Le collègue, une personne extérieure à l'espace, voit alors : « Limite de membres atteinte pour l’espace. Voir Paramètres › Utilisation pour demander plus à la DSI. » Or il n'a pas accès à ces paramètres. L'administrateur, lui, n'apprend rien.
- **Proposition** :
  1. Quand la limite est atteinte (membres plus invitations en attente ≥ limite) :
     - « Inviter » reste visible mais devient `aria-disabled`, avec la raison en info-bulle et sous le compteur : « Limite de 2 membres atteinte. Retirez un membre ou demandez plus de places à la DSI. » / “2-member limit reached. Remove a member or ask IT for more seats.”
     - Un lien « Voir l’utilisation » / “See usage” accompagne ce texte.
  2. Dans la fenêtre d'invitation, si les adresses saisies dépassent les places restantes, une alerte attention : « Il reste 1 place : seule la première adresse pourra rejoindre l’espace. » / “1 seat left: only the first address can join the workspace.” Le bouton d'envoi reste actif pour les places restantes.
  3. Côté invité, si la limite est atteinte à l'acceptation, le message ne renvoie plus à des paramètres qu'il ne voit pas : « Cet espace est complet pour l’instant. Prévenez la personne qui vous a invité : elle doit libérer une place. » / “This workspace is full for now. Let the person who invited you know: they need to free up a seat.”
  4. Le compteur compte les invitations en attente : « 2 membres et 1 invitation sur 2 places ». Une invitation envoyée réserve une place.
- **Spec** : oui, courte (PLAN-01 : limites de l'offre, là où on agit). Elle couvre aussi P2-1.

## P2

### P2-1. Limite de démos publiées : on ne l'apprend qu'après avoir confirmé la publication

- **Écran** : fenêtre de publication, à 3 démos publiées sur 3. J'ai lu le code : le faux serveur n'applique pas la limite.
- **Constat** :
  - La fenêtre « Publier en accès public ? » ne lit pas l'utilisation. On coche les deux confirmations, on clique, et c'est le serveur qui refuse (`PLAN_LIMIT:published_demos`). Le message arrive en erreur : « Limite de démos publiées atteinte… ».
  - La liste des démos n'en dit rien non plus.
- **Proposition** : à la limite, l'encart en tête de la fenêtre de publication devient une alerte attention, à la place de « Première publication » : « Limite de 3 démos publiées atteinte. Dépubliez une démo ou demandez plus à la DSI. » / “3 published-demo limit reached. Unpublish a demo or ask IT for more.” Le bouton de publication est désactivé, avec cette raison. Republier une démo déjà publiée reste possible.
- **Spec** : PLAN-01.

### P2-2. Supprimer l'espace : la fenêtre ne dit pas tout ce qui disparaît

- **Écran** : Général › Zone de danger › « Supprimer l’espace » (`equipe-retirer-supprimer-utilisation.png`, en bas à gauche).
- **Constat** :
  - Le garde-fou est bon : il faut saisir « Acme » pour confirmer, et le bouton est « Supprimer définitivement ».
  - Mais le corps cite seulement les démos, leurs statistiques et les leads.
  - Il ne dit pas que les 3 membres perdent l'accès (la zone de danger le dit, pas la fenêtre).
  - Il ne cite pas le centre de formation, les apprenants et leurs attestations, ni la médiathèque.
- **Proposition** : corps en liste, en ne citant que ce qui existe :
  - « 2 démos, leurs statistiques et 1 lead » ;
  - « 3 membres perdront l’accès » ;
  - « le centre de formation et 48 apprenants, avec leurs attestations » ;
  - « 12 fichiers de la médiathèque ».

  Puis « Cette action est définitive. ». EN sur le même modèle.
- **Spec** : non, retouche de texte (clés `workspace.deleteBody*`). Les compteurs existent dans `workspace_overview`.

### P2-3. Le rôle se choisit sans voir ce qu'il permet

- **Écran** : fenêtre « Inviter des membres », liste « Rôle » (`inviter-a-la-limite.png`).
- **Constat** : la liste propose « Éditeur », « Lecteur »… La différence n'est expliquée que par l'icône « ? » de l'en-tête « Rôle » de la table, pas dans la fenêtre au moment du choix.
- **Proposition** : sous la liste, une ligne d'aide qui suit le rôle choisi.
  - « Éditeur : crée et modifie les démos, sans gérer l’équipe ni les réglages de l’espace. »
  - « Lecteur : voit les démos et leurs statistiques, sans rien modifier. »
  - « Administrateur : tout, sauf supprimer l’espace. »

  EN sur le même modèle.
- **Spec** : non, trois textes. À aligner sur les droits réels de `has_role` (le dev confirme la phrase de l'administrateur).

## P3

### P3-1. « perdra l’accès à l’espace et à ses démos » est ambigu en français

- **Écran** : « Retirer Bob Exemple ? ».
- **Constat** : « ses démos » peut se lire « les démos de Bob ». La phrase suivante corrige (« Les démos de l’espace ne sont pas modifiées. »), mais seulement après coup. L'anglais (“its demos”) n'a pas ce défaut.
- **Proposition** : « Bob perdra l’accès à l’espace. Les démos qu’il a créées restent dans l’espace, sans changement. »
- **Spec** : non.

### P3-2. Stockage et voix de synthèse : la page Utilisation les montre, sans dire ce qui se passe à la limite

- **Écran** : Utilisation, « Stockage » (0 Mo sur 500 Mo) et « Voix de synthèse » (0 sur 5 min).
- **Constat** :
  - Les jauges sont claires.
  - Pour les démos et les membres, la page dit quoi est bloqué à la limite. Pour le stockage et la voix, elle ne dit rien.
  - Pour la voix, la fenêtre C de l'assistant le gère déjà (« Environ 40 s nécessaires, 25 s restantes ce mois-ci »). Je n'ai pas pu tester le stockage plein (pas de réglage dans le faux serveur).
- **Proposition** : même ligne d'effet sous ces jauges quand elles sont pleines.
  - « Nouveaux imports bloqués. » / “New uploads are blocked.”
  - « Génération de voix bloquée jusqu’au 1er janvier. » / “Voice generation blocked until 1 January.”
- **Spec** : PLAN-01, une ligne chacun.

## Ce qui va bien

- **Équipe** :
  - recherche, rôle et statut ;
  - une invitation en attente montre son état d'envoi ;
  - le menu « … » est présent pour chaque membre, sauf soi-même.
- **Rôles** : un éditeur et un lecteur ne voient ni « Inviter » ni les actions. Les sections réservées (Intégrations, Clés d'accès, Page publique) sont masquées.
- **Retirer un membre** : fenêtre MODAL-01, bouton danger « Retirer le membre », focus sur Annuler.
- **Supprimer l'espace** : saisie du nom, bouton « Supprimer définitivement » désactivé jusqu'à la saisie, zone de danger séparée.
- **Utilisation** :
  - jauges avec « Limite atteinte » et l'effet en clair ;
  - ressources du mois, avec leur date de remise à zéro ;
  - « Aucun paiement : pour aller au-delà, faites une demande à la DSI. », juste pour le contexte des Missions Locales.

## Limites

- **Limites du serveur** : le faux serveur ne les applique pas. Le refus à l'acceptation (P1-1) et à la publication (P2-1) est lu dans les migrations (`accept_invitation`, `PLAN_LIMIT:*`), pas vu à l'écran.
- **Stockage plein et quota de voix épuisé** : pas joués.
- **Changement de rôle et transfert de propriété** : pas testés en détail.
- **EN** : vérifié par la sonde (axe, `lang`) et par les clés. Les fenêtres « Retirer » et « Supprimer l’espace » ne sont pas capturées en EN.
