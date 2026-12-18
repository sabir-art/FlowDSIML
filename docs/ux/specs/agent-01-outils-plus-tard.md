# AGENT-01 · Derniers outils « plus tard » : images, suite, champs du formulaire

Décision UX du 18/12, sur la proposition du dev. Elle complète AGENT-01 (§1.1 classes, §2.7 carte) et agent-01-confirmations.md (§1 quinquies pour les suppressions).

Tous ces outils sont des **M** : aperçu en mots dans la carte, appliqués selon le mode, annulables avec « Annuler » tant que la conversation est ouverte. Libellés de ligne selon C3 : infinitif tant que la ligne n'est pas faite (y compris échouée, refusée ou annulée), participe une fois faite.

## 1. `add_image_layer` {step, media, alt}

- L'image de la médiathèque est posée centrée sur la capture, à 30 % de sa largeur, au-dessus des autres images, et garde son ratio.
- **Texte alternatif proposé par l'agent**, court (120 caractères au plus), tiré de ce qu'il sait de l'image (nom, usage demandé). Si l'image est décorative, `alt` est vide et l'aperçu le dit. La personne peut le corriger dans l'éditeur.
- Aperçu :
  - « Image ajoutée : logo-acme.png » ; le nom est coupé au milieu, avec l'extension gardée et 40 caractères au plus, comme pour `delete_image_layer` ;
  - « Texte alternatif : « Logo Acme » », ou « Texte alternatif : aucun (image décorative) ».
- Lignes : « Ajouter une image · Étape 3 » → « Image ajoutée · Étape 3 ».
- Refus :
  - plus de 10 images sur l'étape : « L’étape 3 a déjà 10 images : retirez-en une avant d’en ajouter une autre. » ;
  - image introuvable : « Je ne trouve pas cette image dans la médiathèque. » ;
  - étape sans capture (écran de fin, chapitre) : « Cette étape n’a pas de capture où poser une image. ».

## 2. `set_image_layer` {layer, x, y, w, opacity, alt, hidden}

Champs : `x` et `y` sont le centre de l'image, en % de la capture ; `w` est la largeur, en % de la capture (de 5 à 100) ; `opacity` va de 10 à 100 % ; `alt` fait 120 caractères au plus ; `hidden` est un booléen. Seuls les champs donnés changent.

L'aperçu montre une ligne par champ modifié, en mots :

| Champ | Ligne d'aperçu |
| --- | --- |
| Position | « Position : en haut à gauche → au centre ». La capture est découpée en 9 zones : en haut, au milieu, en bas, puis à gauche, au centre, à droite. « au milieu au centre » s'écrit « au centre ». Dans la même zone : « Position : déplacée légèrement ». |
| Taille | « Taille : 30 % → 20 % de la largeur » |
| Opacité | « Opacité : 100 % → 60 % » |
| Texte alternatif | « Texte alternatif : aucun → « Logo Acme » » |
| Masquée | « Affichée → Masquée » (ou l'inverse) |

- Lignes : « Modifier l’image · Étape 3 » → « Image modifiée · Étape 3 ». Si seul `hidden` change : « Masquer l’image · Étape 3 » → « Image masquée · Étape 3 », ou « Afficher l’image » → « Image affichée ».
- Refus : image introuvable, « Je ne trouve pas cette image dans la démo. » (l'outil ne reçoit pas l'étape ; révisé le 18/12).
- Une position demandée qui ferait déborder l'image est ramenée au plus près dans la capture (le manifeste refuse une image qui déborde). L'aperçu montre la zone réelle.

## 3. `set_next_rules` {step, rules[]}

Les règles conditionnelles de l'étape sont **remplacées** : la liste donnée devient la liste entière. Les menus de choix de l'étape sont gardés. Une liste vide retire toutes les règles. Il y a 8 règles au plus.

Une ligne d'aperçu par règle, en mots, dans l'ordre d'évaluation, puis toujours une dernière ligne « Sinon → … » qui dit le réglage « Sinon » de l'étape tel qu'il est dans l'éditeur (« Sinon → étape suivante », « Sinon → Étape 1 »…). L'outil ne change pas ce réglage (révisé le 18/12). Dans l'aperçu, la variable est une puce avec le libellé de l'espace (jamais `{{…}}`).

| Source | En mots |
| --- | --- |
| `var` | « Si Entreprise … » |
| `answer` | « Si la réponse à l’étape 2 … » (2 = numéro de l'étape à menu de choix ; « question » prêtait à confusion avec le quiz, révisé le 18/12) |
| `score` | « Si le score du quiz … » |
| `ab` | « Si la version A/B … » |

| Opérateur | En mots |
| --- | --- |
| `is` / `isNot` | « est » / « n’est pas » |
| `contains` | « contient » |
| `lt` / `gt` | « est inférieur à » / « est supérieur à » |

Exemple : « Si Entreprise est « Acme » → Étape 5 · Tarifs ».

- **Pas de fenêtre C** pour des étapes devenues injoignables : l'action est annulable. Le calcul est celui de la vérification avant publication (« Précédent » compte comme un chemin). Dans ce cas, l'aperçu ajoute un encart attention (`triangle-alert`) : « Les étapes 6 et 7 ne seront plus jamais montrées. » La vérification avant publication les signale déjà.
- Lignes :
  - cas général : « Modifier la suite · Étape 3 » → « Suite modifiée · Étape 3 » ;
  - liste vide : « Retirer les règles · Étape 3 » → « Règles retirées · Étape 3 », toujours en M (c'est un réglage, pas un objet supprimé).
- Refus :
  - plus de 8 règles : « Une étape a 8 règles au plus. » ;
  - règle vers l'étape elle-même : « Une règle ne peut pas renvoyer vers la même étape. » ;
  - étape cible, variable ou question introuvable : « Je ne trouve pas l’étape 9 dans cette démo. » (même tournure pour « la variable … » et « la question … ») ;
  - opérateur `lt` ou `gt` sur une source qui n'est pas un nombre : « « Est inférieur à » ne s’applique qu’au score du quiz. ».

## 4. `add_form_field` / `set_form_field`

**Écart tranché : on garde les 3 types de l'éditeur, `email`, `text` et `tel`.** On n'ajoute pas de nouveau type de champ dans ce lot. Les types `choice`, `checkbox` et `company` du registre sont retirés de l'outil. `required` est un champ à part.

- **`add_form_field` {label, type: text | tel, required}.**
  - Le champ s'ajoute en dernier.
  - Aperçu : « Nouveau champ : Téléphone (téléphone, facultatif) ».
  - Lignes : « Ajouter un champ au formulaire » → « Champ ajouté au formulaire », sans étape.
- **`set_form_field` {field, label, required}.**
  - Aperçu : « Libellé : Téléphone → Numéro de téléphone », « Obligatoire : non → oui ».
  - Lignes : « Modifier le champ « Téléphone » » → « Champ « Téléphone » modifié ».
- Refus :
  - ajouter un deuxième e-mail : « Le formulaire a déjà un champ e-mail. » ;
  - rendre l'e-mail facultatif ou le retirer : « Le champ e-mail sert à recevoir les leads : il reste obligatoire. » ;
  - plus de 8 champs : « Le formulaire a 8 champs au plus. » ;
  - démo sans formulaire : « Cette démo n’a pas encore de formulaire. Créez-le dans l’onglet Formulaire de l’éditeur. ».
- Les leads déjà reçus ne changent pas. Un champ ajouté est vide pour eux dans Leads.
