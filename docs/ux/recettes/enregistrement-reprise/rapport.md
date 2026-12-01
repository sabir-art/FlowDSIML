# Recette : une écriture refusée n'est plus perdue (éditeur)

**Branche** : claude/dev-mvp, commits 320b21b7 (`saveQueue.ts`, branché dans `useDemoEditor`) et 734e291d (e2e). Recette réelle sur 734e291, faux Supabase, données fictives.

## Verdict : VERT

| # | Point | Résultat |
| --- | --- | --- |
| 1 | Réseau coupé sur le PATCH : l'indicateur affiche « Erreur d'enregistrement » (EN « Save failed ») | VERT |
| 2 | Pendant la coupure, la valeur n'est pas en base | VERT |
| 3 | Nouvelle frappe, réseau revenu : « Enregistré » (EN « Saved ») et la valeur la plus récente est en base | VERT |
| 4 | L'ancienne valeur n'écrase pas la récente ; un seul PATCH, sans doublon ni chevauchement | VERT |
| 5 | Aucune étape ajoutée ni perdue | VERT |
| 6 | Retour du réseau (`online`) sans frappe : l'écriture repart seule | VERT |
| 7 | Aucune erreur de page ; `saveQueue.test.ts` 5/5 | VERT |
| 8 | Aucun changement visuel : l'indicateur garde sa place, sa taille et sa couleur (zoom ×3, FR et EN) | VERT |

e2e `enregistrement-reprise` : 9/9 ok. Capture : `captures/planche-indicateur.png` (DSF 3 : FR erreur, FR enregistré, EN erreur, EN enregistré).

## Mesures

- L'indicateur est le `<span role="status" aria-live="polite">` de l'en-tête de l'éditeur : l'annonce est polie et ne se fait qu'au changement d'état.
- **Il n'y a pas de nouvel essai à minuterie.** L'écriture repart à la prochaine frappe, à la prochaine action, ou à l'événement `online`. Après 3 s sans action, l'indicateur dit toujours « Erreur d'enregistrement ». Si le serveur refuse (5xx) alors que le réseau n'est pas coupé, aucun événement `online` n'arrive : rien ne repart tant que la personne ne touche à rien.
- L'erreur a la même couleur que « Enregistré » (gris atténué `rgb(79, 89, 102)`), sans icône : elle se lit au texte seulement. C'est l'existant, hors de ce lot.

## Libellé : on change

« Erreur d'enregistrement » laisse croire que la modification est perdue, ce qui n'est plus vrai. On aligne sur les cartes AGENT-01 (§2 : état écrit en texte, ton rassurant).

| Clé | FR | EN |
| --- | --- | --- |
| `editor.save_error` | Non enregistré · nouvel essai automatique | Not saved · retrying automatically |

**Condition** : le libellé ne doit pas promettre ce qui n'arrive pas. Le dev ajoute un nouvel essai à minuterie quand l'écriture est en échec (par exemple 5 s, puis 15 s, puis 30 s, puis toutes les 30 s), en plus de la frappe, de l'action et de `online`, sans chevauchement (la file le garantit déjà). Sans cette minuterie, prendre plutôt :

| Clé | FR | EN |
| --- | --- | --- |
| `editor.save_error` | Non enregistré · nouvel essai à la prochaine modification | Not saved · will retry on your next change |

Le reste ne change pas : `save_saving` « Enregistrement… » / « Saving… », `save_saved` « Enregistré » / « Saved ». Le `role="status"` reste poli. La largeur ne bouge pas en 1440 ; à vérifier à 390 px lors de la reprise (texte plus long).

**Plus tard, hors de ce lot** : une icône Lucide `cloud-off` et la couleur d'avertissement pour l'état en échec, pour qu'il ne se lise pas seulement au texte.

Demandes concernées : recette « une écriture refusée n'est plus perdue » (320b21b7, 734e291d) ; libellé de l'indicateur d'enregistrement.
