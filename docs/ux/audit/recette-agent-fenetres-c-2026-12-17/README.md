# Recette · agent : fenêtres C de l'image, du formulaire et des variables (17/12)

Code : `claude/dev-mvp` à f7077ecc (328cf3b5 pour l'image, 829a7cff pour le formulaire, f7077ecc pour les variables). J'ai lancé l'e2e `agent-suppressions-c` en clair et en sombre : 23/23, axe sans violation sur chaque fenêtre. Faux fournisseur, données fictives.

**Verdict : OK, avec 1 P2 et 1 P3.**

| Fenêtre | Verdict | Ce que j'ai vu |
| --- | --- | --- |
| `delete_image_layer` | **OK** | Le nom est coupé au milieu, extension gardée (« capture-ecran-tableau-d…finale-final.png »). Le corps et la phrase « Annuler » suivent la spec. Le focus s'ouvre sur « Annuler ». La ligne devient « Image supprimée · Étape 2 ». « Tout annuler » remet l'image au même rang. Le titre tient sur 4 lignes avec un nom long : c'est accepté. |
| `delete_form` | **OK** | Champs, leads (« Les 2 leads déjà reçus restent dans Leads. »), puis la phrase « Annuler ». Les leads sont bien gardés. « Tout annuler » remet le formulaire et son branchement. |
| `set_variable`, variable utilisée ailleurs | **OK** | Tuile `braces`, bouton principal non danger « Modifier la variable », ligne « Libellé : Entreprise → Structure ». La démo non visible n'est pas nommée. « Tout annuler » remet le libellé. |
| `delete_variable`, variable inutilisée | **OK** | Fenêtre réduite « Elle n’est utilisée nulle part. », bouton danger. |

Les textes choisis par le dev sont validés et reportés dans agent-01-confirmations §1 quater, sauf un détail (P3 ci-dessous). L'arbitrage du chef est reporté aussi : une variable utilisée n'est pas supprimée par l'agent (refus `VAR_USED`).

## P2 · Ligne d'un refus écrite au passé

Quand l'agent refuse de supprimer une variable utilisée, la ligne de la carte dit « Échouée · Variable supprimée » : on lit d'abord que la variable est supprimée. La règle C3 ne met au passé que les lignes **faites**. Une ligne échouée, refusée ou annulée garde le libellé de l'action à l'infinitif : « Échouée · Supprimer la variable « Produit » ». À vérifier pour tous les outils : la ligne « Annulée par vous · Supprimer le bouton d… » est déjà juste.

## P3

- Au-delà de 3 titres : « Démo CRM, Accueil, Rapports et 2 autres », sans « … » collé à « Rapports ».

## Non vérifié

- « Formulaire rétabli · à rebrancher sur l’étape n » : ce cas n'est pas couvert par l'e2e. Je le verrai quand un test l'ajoutera.

## Captures

`agent-c-image(-sombre).png`, `agent-c-formulaire(-sombre).png`, `agent-c-variable(-sombre).png`, `agent-c-variable-supprimee(-sombre).png`.

## Suite · c7fc4bc3 (dev, 18/12)

- **P2, levé.** Une ligne échouée garde l'infinitif, ou son texte « non … » quand il existe : « Échouée · Supprimer la variable ». Le dev a vérifié tous les outils. Le nom de la variable n'apparaît pas, parce qu'un refus avant calcul n'a pas d'aperçu : c'est accepté, le texte du refus juste dessous suffit.
- **P3, levé.** « … Rapports et 2 autres ».
- **« À rebrancher sur l’étape n » : accepté sans e2e.** Brancher un autre formulaire ferme l'assistant et efface la conversation, donc « Annuler » n'existe plus. Le cas est presque inatteignable, et le dev garde le code par prudence.

Je n'ai pas relancé l'e2e : le commit n'était pas encore poussé. Le dev annonce 23/23 en clair et en sombre.
