# AGENT-01 · Historique de la démo

Maquette : `docs/ux/maquettes/refonte/agent-01-historique/historique.html`. Captures : `historique-clair.png`, `historique-sombre.png`, `historique-planche.png`. Données fictives.

Lot UX confié par le chef le 08/12. Il doit entrer avec la bascule de l'agent (A3d). Source : la table `demo_agent_log`, une ligne par action appliquée par l'assistant. Il n'y a **jamais de texte de conversation** et jamais de donnée masquée (AGENT-01 §2.6).

## 1. Accès

- Menu « … » de l'éditeur : l'entrée « Historique des versions · Bientôt » devient **« Historique »**, active, icône `history`. Elle est visible pour tout membre qui voit la démo : la lecture suit `demo_agent_log_select`, Lecteur compris.
- L'Historique s'ouvre comme un **panneau d'outil** de l'éditeur, à la place du panneau ouvert (320 px, même en-tête que les autres panneaux : titre « Historique », icône `history`, Fermer). Le canevas reste visible, pour que « Aller à l'étape » ait un sens.
- Échap ferme le panneau et rend le focus à « … ».
- Les versions publiées pourront rejoindre ce panneau plus tard. Le nom « Historique » est choisi pour cela, mais ce lot ne montre que les actions de l'assistant.

## 2. Contenu

Intro, 12,5 px atténué : « Les modifications faites avec l’assistant dans cette démo. Les conversations ne sont pas gardées. »

Les actions sont rangées du plus récent au plus ancien (`at desc`) :

1. **Par jour** : titre de section en petites capitales, « Aujourd’hui », « Hier », puis la date (« 3 déc. 2026 », ou « 3 déc. » dans l'année en cours).
2. **Par demande** (`run_id`) : une carte par demande.
   - En-tête : tuile `sparkles` (fond `--fd-color-primary-soft`), « {Personne}, avec l’assistant », puis en dessous « {heure} · {n} modification(s) ». L'heure s'écrit « 10 h 42 ».
   - La personne : « Vous » pour soi-même, le nom du membre sinon, « Ancien membre » si le compte n'existe plus.
   - Une ligne sans `run_id` forme sa propre carte.
   - Chevron pour replier ou déplier (`aria-expanded`). Les demandes d'aujourd'hui sont dépliées, les plus anciennes repliées.
3. **Par action** : une ligne par entrée.
   - Icône de l'outil : bulle `message-square`, étape `file-text`, bouton d'action `mouse-pointer-click`, textes `type`, suppression `trash-2`.
   - Titre : le libellé de `summary_key` (« Bulle modifiée », « Étape modifiée », « Bouton d’action modifié », « Textes réécrits »…). Ce sont les mêmes libellés que la carte d'actions du panneau de l'agent.
   - Sous-titre : la cible tirée de `summary_params`, sur le modèle de la carte (« Étape 1 · Bulle 1 »).
   - Si `confirm_label` est rempli (action de classe C) : une ligne `shield-check`, « Confirmé : « {confirm_label} » », le libellé exact accepté.
   - Bouton « Voir » (secondaire, 28 px). Il devient « Masquer » une fois ouvert (`aria-expanded`). Il n'apparaît que si `before` ou `after` existe.

## 3. « Voir » : avant / après

- La ligne ouverte montre « Avant », barré et atténué, puis « Après », tirés de `before` et `after`.
- Les **variables s'affichent en pastille** avec leur nom, comme dans l'éditeur. On ne montre jamais la syntaxe `{{…}}`. C'est la même règle que l'écart A3a.
- Un champ vide s'écrit « (vide) », en atténué.
- Pour une suppression, on ne montre que l'avant. Pour une création, que l'après.
- « Aller à l’étape {n} » (lien, `locate-fixed`) sélectionne l'étape et la cible dans le canevas, sans fermer l'Historique. Si l'étape n'existe plus, le lien est remplacé par le texte atténué « Étape supprimée depuis ».
- On ne peut **pas annuler** depuis l'Historique : l'annulation reste dans la conversation (§2.2). Pas de bouton « Rétablir » dans ce lot.

## 4. États

| État | Rendu |
| --- | --- |
| Chargement | 3 cartes fantômes de la hauteur d'un en-tête de demande, sans animation si le mouvement est réduit. |
| Vide | Tuile `history` 40 px, « Aucune modification de l’assistant », « Quand l’assistant modifie cette démo, chaque action s’affiche ici, avec l’avant et l’après. » |
| Erreur | Même tuile, « L’historique n’a pas pu être chargé », « Vérifiez votre connexion, puis réessayez. », bouton « Réessayer ». |
| Plus de 50 actions | « Afficher plus », bouton secondaire en pleine largeur, qui charge les 50 suivantes. |
| Nouvelle action pendant que le panneau est ouvert | Elle s'ajoute en tête, sans déplacer le focus. Annonce polie : « Historique mis à jour. » |

## 5. Accessibilité

- Le panneau est une `region` nommée « Historique ». Chaque jour est un titre `h3`, chaque demande une liste `ul`.
- Nom accessible du chevron : « Replier : Alice, avec l’assistant, 10 h 42, 3 modifications ».
- « Voir » porte `aria-controls` vers son bloc avant / après.
- Ordre du clavier : Fermer, puis les demandes et leurs lignes, puis « Afficher plus ».

## 6. Textes EN (britannique)

« History » · « Changes made with the assistant in this demo. Conversations are not kept. » · « Today » · « Yesterday » · « {Name}, with the assistant » · « You, with the assistant » · « Former member » · « {n} change(s) » · « View » / « Hide » · « Before » / « After » · « (empty) » · « Go to step {n} » · « Step since deleted » · « Confirmed: “{label}” » · « No changes from the assistant » · « When the assistant changes this demo, each action appears here, with the before and after. » · « The history could not be loaded » · « Check your connection, then try again. » · « Try again » · « Show more » · « History updated. »
