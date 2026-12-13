# Recette du 13/12 : lot 6, PLAN-01 — claude/dev-mvp 3cefa4fa..b478b8b3

- Référence : spec 6289263a.
- Testé dans l'app locale, faux backend qui refuse comme la vraie base, données fictives.
- `plan-01.e2e` : 24/24 en clair et en sombre. J'ai ajouté une capture à chaque contrôle (`p*.png`).

**Verdict : KO, à cause d'un seul écart (P2).** Tout le reste est conforme.

## L'écart P2 : « Inviter » a l'air actif quand l'espace est complet (`p01`, `p03`)

- **Ce qui marche** : le bouton est bien en `aria-disabled`, atteignable au clavier et décrit par la raison.
- **Le problème** :
  - à l'écran, il garde le style principal plein, comme un bouton actif ;
  - au clic, rien ne se passe : aucune infobulle ni rien qui montre la raison.
- **Ce que la spec §1.2 demande** :
  - un bouton qui **paraît** désactivé ;
  - au clic, la raison qui s'affiche.
- **Correctif** :
  - appliquer le style désactivé habituel des boutons en `aria-disabled`, le même que « Envoyer 2 invitations » dans la fenêtre (`p08`) ;
  - au clic, afficher l'infobulle de la raison, ou donner le focus à la phrase « l'espace est complet… ».

## Conforme

- **Compteur de l'équipe** : « 1 membre et 1 invitation sur 2 places : l'espace est complet… Voir l'utilisation ». L'invitation expirée n'est pas comptée.
- **Retrait d'une invitation** : « 1 place libérée. », et le compteur se met à jour sans recharger.
- **Fenêtre d'invitation** :
  - « Il reste 1 place. » ;
  - avec 2 adresses : alerte et envoi désactivé, avec la raison. Pas d'envoi partiel ;
  - deux administrateurs en même temps : refus du serveur, la fenêtre reste ouverte avec l'alerte.
- **Aide du rôle** : elle suit le rôle choisi et elle est reliée par `aria-describedby`.
- **Personne invitée** (`p13`) : « Cet espace est complet pour l’instant… », l'invitation n'est pas consommée.
- **Publication à 3 sur 3** (`p14`) : alerte en tête, cases masquées, bouton désactivé avec la raison, rien n'est publié.
- **Utilisation** (`p16`) :
  - la jauge Membres compte membres et invitations ;
  - les phrases d'effet du stockage et de la voix sont affichées.
- **Supprimer l'espace** (`p17`) : liste qui ne montre que les lignes non nulles, puis « Cette action est définitive. ».
- **Retirer un membre** : la nouvelle phrase.
- axe vert sur les écrans testés.

## Petites remarques (P3, sans bloquer)

1. **Fenêtre d'invitation** : avec une adresse pour une place, l'aide affiche « Il reste 0 place. ».
   - Proposition `_zero` : « Cet envoi utilise la dernière place. »
2. **Date longue** : « bloquée jusqu’au 1 décembre 2026 », alors que la ligne au-dessus écrit « le 1er décembre ».
   - En français, le premier jour du mois s'écrit « 1er ». À corriger dans `formatDate` (utile aussi pour l'attestation, ATT-01).

## Le choix du dev : fenêtres de quota de la médiathèque et de la voix

**Oui, ces fenêtres doivent prendre les nouveaux textes.** On les voit au moment où l'on agit, et le nouveau texte dit quoi faire.

- **Médiathèque** (`MediaLibrary`, `MediaPage`) :
  - aujourd'hui : `usage.blocked.storage` (« Ajout de fichiers bloqué (images, vidéos, voix off). ») ;
  - à remplacer par `usage.effect.storage` (« Nouveaux imports bloqués : libérez de la place dans la médiathèque. »).
- **Voix** (`AiQuotaDialog`, clé `tts`) : `usage.effect.tts`, avec la date longue.
- **Assistance IA et sous-titres** : ils gardent `usage.blocked.*`. Les dater de la même façon est facultatif.

## Re-recette sur bf2494f1 : OK

- `plan-01.e2e` vert en clair et en sombre. Mes captures sont dans `bf2494f1/`.

**Écart P2 corrigé**
- « Inviter » a maintenant l'aspect de l'action principale indisponible : prune clair en thème clair, prune sombre en thème sombre (`p02`, `p04`).
- Au clic, le focus va sur « l'espace est complet… », avec un anneau visible (`p04`).

**Fenêtres de quota**
- La médiathèque affiche `usage.effect.storage`.
- La voix affiche `usage.effect.tts`, avec la date longue.

**Les deux remarques P3 sont corrigées**
- « Cet envoi utilise la dernière place. »
- « jusqu’au 1er décembre 2026 » (`p20`).

**Une nouvelle remarque, sans bloquer**
- L'anneau autour de la phrase « l'espace est complet… » touche le texte : le « 1 » de « 1 membre » est collé au bord gauche.
- Correctif : `outline-offset: 2px`, ou 2 à 4 px de marge intérieure sur cette phrase quand elle a le focus.
