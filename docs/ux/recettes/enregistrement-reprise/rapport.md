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

---

## Contre-recette e4ffd56a, 7bb0145f, 68a2f37c : VERT

Recette réelle sur 68a2f37, faux Supabase, données fictives.

| # | Point | Résultat |
| --- | --- | --- |
| 1 | Nouvel essai à minuterie : un refus 500 sans frappe repart seul (5,6 s), en un seul PATCH | VERT |
| 2 | Frappe, action et `online` relancent toujours ; l'ancienne valeur n'écrase pas la récente ; aucune étape perdue | VERT |
| 3 | `editor.save_error` : « Non enregistré · nouvel essai automatique » / « Not saved · retrying automatically ». Le texte est vrai, puisque la minuterie existe | VERT |
| 4 | `role="status"` `aria-live="polite"` gardé | VERT |
| 5 | e2e `enregistrement-reprise` 13/13 sur deux passages ; `saveQueue` 8/8 (dont 3 à horloge simulée) | VERT |

## Décision sur l'en-tête : règle SAVE-01

**Constat** (mesuré, FR, état d'échec) : à 1 024 px, l'état d'enregistrement est entièrement masqué (0 px visible sur 236) ; à 1 280 px, il est coupé (175 px sur 236) ; à 1 440 px, il est entier, mais l'auteur est déjà réduit à « A… ». C'était déjà le cas avec l'ancien texte. Le client dit « on ne sait pas si c'est enregistré » : c'est la priorité.

**Règle SAVE-01 : l'état d'enregistrement est toujours visible, entier, à toutes les largeurs où l'éditeur est proposé (≥ 1 024 px).**

1. **Priorité absolue** : le bloc d'état d'enregistrement ne se coupe jamais et ne se masque jamais (`flex: none`, `white-space: nowrap`).
2. **Icône d'état à gauche du texte** (Lucide, 14 px, `aria-hidden`), à toutes les largeurs :
   - Enregistrement : `loader-circle`, qui tourne. Avec mouvement réduit, il ne tourne pas.
   - Enregistré : `cloud-check`, couleur atténuée actuelle.
   - Échec : `cloud-off`, texte et icône en `--fd-color-warning`, graisse 500. L'état ne se lit plus seulement au texte.
3. **Texte visible court, texte entier annoncé.** En échec, l'en-tête affiche « Non enregistré » (EN « Not saved »). Le texte entier « Non enregistré · nouvel essai automatique » (EN « Not saved · retrying automatically ») reste :
   - dans le `role="status"`, en texte masqué à l'écran (`sr-only`), donc annoncé ;
   - dans l'infobulle du bloc (`data-tip`, même composant que les autres infobulles).
   
   Nouvelle clé : `editor.save_errorShort` : « Non enregistré » | « Not saved ». « Enregistrement… » et « Enregistré » sont déjà courts : ils ne changent pas.
4. **Ordre de repli quand la place manque**, du premier au dernier :
   1. l'auteur se tronque (« … »), puis disparaît sous 1 280 px avec son point séparateur ;
   2. sous 1 280 px, le statut de publication ne garde que sa pastille, avec son texte en `sr-only` et dans l'infobulle ;
   3. sous 1 280 px, le retour « Démos » ne garde que sa flèche ; son `aria-label` « Retour aux démos » et son infobulle restent ;
   4. le titre de la démo se tronque (« … », infobulle déjà en place).
   
   Le dev peut faire les seuils par requête de conteneur sur `.ed-bar__l` plutôt que par largeur d'écran : le résultat attendu est le même.
5. **e2e** à 1 024, 1 280 et 1 440 px, FR et EN, pour « Enregistrement… », « Enregistré » et l'échec : le `role="status"` est entier dans la boîte de `.ed-state` (non coupé) ; le texte annoncé est le texte entier ; l'icône est présente ; pas de défilement horizontal.

**Mesures avec la maquette injectée dans le vrai éditeur** (`maquette-save-01.css`) : l'état est entier à 1 024, 1 280 et 1 440 px, en FR (107 px) et en EN (80 px). À 1 280 et 1 440 px, l'auteur et le statut restent entiers. À 1 024 px, le titre « Démo CRM » est entier (91 px au lieu de 67).

**Planche** : `captures/planche-entete.png`, avant et après, à 1 024, 1 280 et 1 440 px, échec et enregistré, FR et EN. Dans la maquette, l'écart entre l'icône et « Non enregistré » est un peu plus grand que pour « Enregistré » : c'est un artefact de l'injection. Le dev garde 4 px partout.

**Grille de décision** : valeur forte (réponse directe au client) ; risque pour l'expérience faible (l'auteur et le texte du statut cèdent la place seulement en largeur réduite et restent accessibles) ; réversible ; clarté ✓. **Oui.**

Demandes concernées : recette e4ffd56a, 7bb0145f, 68a2f37c ; décision sur l'état d'enregistrement masqué dans l'en-tête de l'éditeur (« on ne sait pas si c'est enregistré »).

---

## Recette SAVE-01 et 5375c544 : VERT

Recette réelle sur 54d81a6 (0654162b, 54d81a65, et 5375c544), faux Supabase, données fictives, en mode développement (StrictMode actif).

| # | Point | Résultat |
| --- | --- | --- |
| 1 | e2e `entete-enregistrement` 86/86 (deux passages) ; `enregistrement-reprise` 13/13 ; `saveQueue` 10/10 | VERT |
| 2 | État entier dans `.ed-state` à 1 024, 1 280 et 1 440 px, FR et EN, pour les 3 états ; pas de défilement horizontal | VERT |
| 3 | Icône Lucide à gauche du texte dans les 3 états (`loader-circle`, `cloud-check`, `cloud-off`), 4 px d'écart | VERT |
| 4 | Échec : « Non enregistré » / « Not saved » à l'écran, en couleur d'avertissement ; le texte court est `aria-hidden` ; le `role="status"` n'annonce que le texte entier (sr-only), sans doublon ; infobulle seulement en échec | VERT |
| 5 | Sous 1 280 px : auteur masqué, statut réduit à sa pastille, « Démos » réduit à sa flèche ; le titre « Démo CRM » reste entier | VERT |
| 6 | Écart du bloc de gauche resserré de 6 à 4 px sous 1 280 px pour que « Enregistrement… » tienne à 1 024 px (marge mesurée : 0 px en FR, 21 px en EN) | VERT, **écart accepté** : 2 px ne se voient pas à 1 024 px, et c'était la seule façon de garder le texte entier sans le raccourcir |
| 7 | 5375c544 : page quittée pendant un échec : un dernier envoi part au démontage, puis **aucun** nouvel essai pendant 32 s (minuterie arrêtée) | VERT |
| 8 | 5375c544 : sous StrictMode, la minuterie n'est pas coupée par le démontage puis remontage (un refus 500 repart seul en 5 s) | VERT |

Planches à zoom ×3 : `captures/planche-save01-fr.png` et `captures/planche-save01-en.png` (3 largeurs × 3 états).

**Remarque pour plus tard, hors de ce lot** : si le dernier envoi au démontage échoue aussi, la modification est perdue sans que la personne le sache. Proposition pour un prochain lot : quand l'état est « Non enregistré », quitter l'éditeur ouvre une fenêtre MODAL-01 « Des modifications ne sont pas enregistrées » (« Rester » par défaut, « Quitter sans enregistrer »).

Demandes concernées : recette SAVE-01 (0654162b, 54d81a65) et 5375c544 (arrêt de la minuterie, StrictMode).

---

## Recette c518d480 : mention sans modèle résolu (assistant actuel) : VERT, avec un texte à corriger dans le même lot

Recette réelle sur c518d48, faux Supabase.

| # | Point | Résultat |
| --- | --- | --- |
| 1 | En Auto, la mention dit « Généré par IA (Auto), à vérifier », sans le modèle choisi en coulisse | VERT |
| 2 | Modèle choisi : la mention dit le libellé du menu, même si le serveur s'est replié sur un autre ; modèle inconnu : mention simple, sans identifiant technique | VERT (`modelMention` 3/3) |
| 3 | e2e `assistant-modele` 15/15, `assistant` 18/18, aucune erreur JS | VERT |
| 4 | Texte d'aide de la Console `console.ai.autoHelp` : « Le modèle réellement utilisé s'affiche sur chaque réponse (« Auto · Claude Sonnet »). » est devenu **faux** | **À corriger dans le même lot** |

Texte de remplacement pour `console.ai.autoHelp` :
- FR : « Chaque réponse indique le réglage choisi (« Auto » ou le nom du modèle), jamais le modèle utilisé en coulisse. »
- EN : « Each answer shows the chosen setting (“Auto” or the model name), never the model used behind the scenes. »

**Format intermédiaire** : « Généré par IA (Auto), à vérifier » est accepté jusqu'à l'agent. Avec l'agent et l'effort, la mention passe au format AGENT-01 §5 : « Généré par IA · Auto · Équilibré ».

**Écart plus ancien, hors de ce commit, à décider (lot séparé)** : le menu des modèles de l'assistant, côté personne, affiche « Claude Sonnet », « Claude Opus », « Claude Haiku ». Ce sont les libellés du serveur (`supabase/functions/ai/lib.ts`). Dès qu'on choisit un modèle, la mention les reprend (« Généré par IA (Claude Opus) »). Cela contredit la règle « aucun nom de fournisseur », comme le point relevé dans la v6. Proposition, cohérente avec AGENT-01 §4.3 : la Console donne à chaque modèle un **nom d'usage** (« Modèle standard », « Modèle avancé », « Modèle léger », avec son aide d'une ligne). Le menu, la mention et les réglages de l'espace affichent ce nom. Le nom du fournisseur reste dans la Console, où les opérateurs en ont besoin.

Demandes concernées : recette c518d480 (mention sans fournisseur dans l'assistant actuel) ; noms des modèles côté personne.
