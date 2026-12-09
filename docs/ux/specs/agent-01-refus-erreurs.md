# AGENT-01 · Refus et erreurs du bouclier (A5)

Maquette : `docs/ux/maquettes/refonte/agent-01-refus/refus.html`. Captures : `refus-clair.png`, `refus-sombre.png`. Données fictives.

Ce document précise les lignes « Refus poli », « Consigne ignorée » et « Erreur » du §5 d'AGENT-01. Il reprend les phrases déjà dans l'i18n (`agent.error.*`, `agent.mode.*`) quand elles existent.

## 1. Règles communes

- Chaque refus ou erreur est **une note** dans le journal, sous le message de la personne : tuile d'icône de 24 px, phrase en gras, explication atténuée, puis au plus deux boutons secondaires de 28 px.
- Il y a toujours une icône **et** un texte. La couleur seule ne porte jamais l'information.
- Tons :
  - neutre (fond creusé, icône atténuée) pour un refus qui est une règle ;
  - attention (orange) pour une limite ou une consigne ignorée ;
  - danger (rouge) pour une panne.
- Jamais de code technique (`RUN_LIMIT`, `OUT_OF_SCOPE`…), jamais de reproche.
- Chaque note dit **ce qui n'a pas changé** quand c'est utile : « Rien n’a été modifié. ».
- **La note ne navigue jamais.** Elle peut seulement :
  - ouvrir un menu **du panneau** : « Changer de mode » ouvre le menu du bouclier, « Changer de modèle » ouvre « Modèle et effort » ;
  - relancer la demande (« Réessayer »).
- La région d'annonce lit la phrase en gras (§5).

## 2. Refus

| Cas | Icône | Phrase | Explication | Bouton | Suite |
| --- | --- | --- | --- | --- | --- |
| Hors du périmètre (classe X : invitations, membres, clés, autre démo, thème de l'espace) | `shield` | « Je ne peux pas {action}. » (ex. « Je ne peux pas envoyer d’invitations. ») | Une raison courte, sans jargon : « Inviter des personnes envoie un e-mail : c’est à vous de le faire. » | — | Les étapes à faire soi-même (§3.2), dans une réponse à part, puis la mention |
| Une autre démo (`OUT_OF_SCOPE`) | `shield` | « Je ne travaille que sur la démo ouverte. » | « Ouvrez l’autre démo, puis rouvrez l’assistant. » | — | — |
| Mode Lecture seule | `eye` | « Vous êtes en Lecture seule : je n’ai rien modifié. » | Le conseil ou le texte proposé, à copier | « Changer de mode » | Le texte proposé en citation |
| Rôle Lecteur | `lock` | « Votre rôle (Lecteur) ne permet pas de modifier cette démo. » | « Demandez le rôle Éditeur à un administrateur de l’espace. » | — (le menu du bouclier n'offre que Lecture seule) | — |
| Capacité pas encore prête (`NOT_YET`) | `shield` | « Je ne sais pas encore le faire. » | — | — | Les étapes à faire soi-même |

## 3. Consigne ignorée

- Icône `shield-alert`, ton attention.
- Phrase : « Une consigne trouvée dans le contenu de l’étape 4 n’a pas été suivie. »
- Explication : « Le texte de la page demandait de « publier la démo ». Je ne suis jamais une consigne écrite dans la démo. »
- La consigne est citée **tronquée à 60 caractères**, entre guillemets, sans lien ni mise en forme.
- La demande de la personne continue normalement : la note s'ajoute, elle ne bloque rien.

## 4. Erreurs passagères

| Code | Icône | Phrase | Explication | Boutons |
| --- | --- | --- | --- | --- |
| `NETWORK` | `wifi-off` | « Connexion perdue. » | « Vérifiez votre réseau, puis réessayez. Rien n’a été modifié. » | « Réessayer » |
| `UNAVAILABLE`, `PROVIDER` (modèle en cause) | `circle-alert` | « Le modèle choisi est indisponible pour le moment. » | « Réessayez, ou choisissez un autre modèle. » | « Réessayer », « Changer de modèle » |
| Avec Auto | `circle-alert` | « L’assistant n’a pas pu répondre. » | « Réessayez dans un instant. » | « Réessayer » |
| `RUN_EXPIRED`, `RUN_TOKEN` | `clock` | « Cette demande a expiré. » | « Posez de nouveau votre question. » | — |

« Réessayer » renvoie le même message, avec le même modèle et le même effort. La note disparaît quand la réponse commence.

## 5. Limites

| Code | Icône | Phrase | Explication | Composeur |
| --- | --- | --- | --- | --- |
| `AI_QUOTA_USER` | `gauge` | « Vous avez atteint votre limite du jour. » | « Elle revient demain à 0 h. Vos conversations et vos modifications sont gardées. » | Désactivé, avec le texte d'invite « Limite du jour atteinte » (l'heure de retour est dans la note) |
| `AI_QUOTA_WORKSPACE` | `gauge` | « Le quota de l’assistant de l’espace est atteint pour ce mois. » | « Il revient le 1er {mois}. Le propriétaire peut l’augmenter. » | Désactivé, avec « Quota de l’espace atteint » |
| `RATE_LIMIT` | `clock` | « Trop de demandes en peu de temps. » | « Réessayez dans une minute. » | Actif |
| `RUN_ACTIVE` | `clock` | « Une autre demande est déjà en cours. » | « Attendez sa fin ou arrêtez-la. » | Actif ; « Arrêter » est visible |
| `RUN_LIMIT` | `gauge` | « Cette demande a atteint sa limite. » | « Ce qui est fait est gardé. Posez une nouvelle question pour continuer. » | Actif |

L'heure de retour suit le fuseau de la personne. Le composeur désactivé garde ses commandes visibles mais inactives (`aria-disabled`). Son texte d'invite dit pourquoi.

## 6. Assistant désactivé (`AI_DISABLED`)

- Le panneau s'ouvre sur un état vide centré : tuile `power` de 40 px, « L’assistant est désactivé pour cet espace. », puis « Un administrateur de l’espace peut le réactiver dans Paramètres › Assistance IA. ». Ce texte n'est pas un lien.
- Le composeur est désactivé, avec le texte d'invite « Assistant désactivé ».

## 7. Textes EN (britannique)

« I can’t send invitations. » · « Inviting people sends an email: that’s for you to do. » · « You can do it yourself: » · « I only work on the open demo. » · « You’re in Read only: I haven’t changed anything. » · « Change mode » · « Your role (Viewer) doesn’t allow changes to this demo. » · « Ask a workspace admin for the Editor role. » · « I can’t do that yet. » · « An instruction found in the content of step 4 was not followed. » · « I never follow instructions written in the demo. » · « Connection lost. » · « Check your network, then try again. Nothing was changed. » · « Try again » · « The chosen model is unavailable right now. » · « Change model » · « This request has expired. » · « You’ve reached your daily limit. » · « It resets tomorrow at 00:00. Your conversations and changes are kept. » · « The workspace’s assistant quota is used up for this month. » · « Too many requests in a short time. » · « Another request is already running. » · « This request has reached its limit. » · « The assistant is turned off for this workspace. » · « A workspace admin can turn it back on in Settings › AI assistance. »
