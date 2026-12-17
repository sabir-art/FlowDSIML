# Recette AGENT-01 §4.2, partie (b) : commandes « / » (claude/dev-mvp 409a41e7)

Référence : spec AGENT-01 §4.2 et §4.5, planche `specs/agent-01-planche-hd/`. Faux Supabase, données fictives, en clair et en sombre. La CI de 409a41e7 tournait encore au moment de la recette.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `assistant-commandes.e2e` | 19 ok | 19 ok |
| `assistant-contexte.e2e` (partie a, non-régression) | 24 ok | 24 ok |

Capture `commandes-liste-menu-clair-sombre.png` : la liste ouverte en tapant « / », puis le menu « + » › « Commandes », en clair, puis en sombre.

## Verdict : OK, avec un P3

Conforme à la spec :
- Les 6 commandes sont dans l'ordre de la spec, avec leurs libellés mot pour mot (« Créer un quiz à partir des étapes », « Écrire les scripts de voix off », « Traduire la démo », « Découper en chapitres », « Vérifier avant publication », « Poser une question sur TutoClick »).
- « / » en début de message ouvre un combobox, et le focus reste dans le champ (`aria-controls`, `aria-activedescendant`, `aria-autocomplete`). Axe ne signale aucune violation.
  - « /v » filtre la liste et annonce « 2 commandes » ; « /zz » annonce qu'aucune commande ne correspond.
  - Les flèches déplacent l'option active. Entrée ou Tab insère la commande sans envoyer, et Échap ferme la liste sans vider le champ.
- Un « / » au milieu d'une phrase n'ouvre rien, et la liste se ferme après un espace.
- « + » › « Commandes » (avec l'aide « ou tapez / en début de message ») et Ctrl + / ouvrent la même liste en menu. Choisir une commande rend le focus au champ.
- La commande part dans le texte du message. Une commande inconnue part comme du texte, et l'agent répond en mode aide. Les commandes ne donnent aucun droit de plus.
- Écrire les commandes sans accent (`/verifier`) est accepté : elles sont plus rapides à taper, et le libellé garde l'accent.

**P3, option active de la liste « / »** : elle est entourée d'un contour primaire, comme un focus, alors que la liste « @ » et le menu marquent l'option active par un fond surligné (`--fd-color-surface-hover`). Le focus reste dans le champ : le contour fait croire qu'il est dans la liste. Il faut le même fond que la liste « @ », sans contour.

Partie restante : (c), le fichier joint (`specs/agent-01-fichier-joint.md`).
