# Décisions prises en autonomie (développeur)

Consigne du client (01/12) : le développeur décide seul, en suivant les specs de l'UX, les lois de l'UX, la sécurité et
la règle des composants partagés, et note ici chaque décision : contexte, choix, raison. Les plus récentes en bas.

## 01/12 · Vidéo gravée : graphe audio qui ne démarre pas (diagnostic 2d, 67baa375)

- **Contexte** : sans geste de la personne, l'AudioContext de la gravure des masques démarre « suspendu ». La vidéo
  branchée dessus ne joue pas : la préparation ne finissait jamais (constat du banc, pas seulement une piste muette).
- **Choix** : démarrer le graphe avant d'y brancher la vidéo ; s'il ne démarre pas en 1 s, graver sans son.
- **Raison** : une vidéo sans son vaut mieux qu'une préparation bloquée ; la personne garde la main (contrôle et
  liberté). Le cas normal (graphe démarré) garde le son, mesuré par l'e2e `burn-audio`.

## 01/12 · Agent A0 : plafonds par plan (c01b0d35)

- **Contexte** : la v4 crée `ai_agent_effort_max` et `ai_agent_runs_monthly` sans valeurs.
- **Choix** : Rapide pour free, Équilibré pour pro, Approfondi pour business et enterprise ; 20, 400, 2 000 et 10 000
  demandes pondérées par mois.
- **Raison** : progression régulière par plan, coût maîtrisé au plus bas ; valeurs modifiables par une migration, sans
  code.

## 01/12 · Agent A0 : la Console ne peut que baisser une zone (3e1c5b93, 2e412611)

- **Contexte** : la v4 permet à la Console de régler la matrice, « sans lever un X du code ».
- **Choix** : le plafond de chaque zone est son niveau par défaut ; la Console peut le baisser, jamais le monter
  (`ABOVE_CODE_MAX`).
- **Raison** : sécurité ; monter une zone au-delà du défaut validé par l'UX n'a pas de cas d'usage aujourd'hui.

## 01/12 · Agent A0 : emplacements des chemins d'interface (3e1c5b93)

- **Contexte** : `UI_PATHS` cite des libellés i18n et un emplacement (`where`).
- **Choix** : `where` est un identifiant fermé (en-tête, rail, menu Plus…), traduit au lot A1 avec le rendu des étapes.
- **Raison** : pas de clés i18n sans usage ; les libellés, eux, sont déjà contrôlés en FR et en EN (garde 6).

## 01/12 · Base d'aide : visites guidées exclues (9fe1fee9)

- **Contexte** : parité FR/EN exigée, liste d'exceptions vide ; les 14 visites guidées n'existent qu'en français.
- **Choix** : la base prend les 23 articles (43 fiches par langue) ; les visites entreront avec leur version anglaise.
- **Raison** : une fiche sans équivalent anglais casserait la parité ; les articles couvrent les mêmes sujets.

## 01/12 · Suppression douce des étapes : live_steps() plutôt qu'une vue

- **Contexte** : option A du chef (steps.deleted_at, RLS restrictive, filtre dans les fonctions security definer).
- **Choix** :
  - une fonction SQL `public.live_steps()` qui rend `setof public.steps` (non supprimées) ;
  - les fonctions qui montrent ou copient du contenu la lisent : `publish_demo`, `editor_load` (et les bulles des étapes
    supprimées), `duplicate_demo`, `save_demo_as_template`, `demo_step_counts`, `dashboard_home`, `demo_text`,
    `enforce_step_limit`, `remote_payload` ;
  - les autres lectures sont des exceptions motivées dans `scripts/check-live-steps.mjs` (médias encore utilisés par une
    étape restaurable, historiques d'analytics et de commentaires, déclencheurs, instantanés publiés) ;
  - garde CI dans `pnpm lint` : la dernière définition de toute fonction qui lit `public.steps` passe par
    `live_steps()` ou figure dans la liste.
- **Raison** : une vue figerait `*` à sa création et perdrait les colonnes futures ; le type d'une fonction `setof`
  suit la table. Les médias d'une étape restaurable ne doivent pas être dits libres avant la purge.
- **Suite** : l'éditeur appellera `soft_delete_steps` au lot A2 (avec la corbeille et Ctrl + Z) ; d'ici là, la
  suppression manuelle reste définitive. Les types (`packages/supabase-types`) suivront avec ces appels.

## 01/12 · Centre de formation : aides des étapes du guide en anglais (5b2ff411)

- **Contexte** : la proposition donne les titres anglais des 3 étapes, pas leurs aides.
- **Choix** : traduction en anglais britannique, au plus près du français et du vocabulaire unique (course, module).
- **Raison** : sans elles, le guide anglais serait incomplet ; la garde de l'anglais britannique les contrôle.

## 01/12 · Agent A0 : plafond d'effort de l'espace

- **Contexte** : `ai_reserve_run` lit `workspaces.settings.ai.agentEffortMax`, protégé (écriture par RPC seulement).
- **Choix** : son réglage (`set_ai_settings`) arrive avec l'écran des réglages, au lot A1.
- **Raison** : pas de RPC sans interface ni appelant ; la lecture est déjà testée (le plafond de l'espace ne peut que
  baisser celui du plan).
