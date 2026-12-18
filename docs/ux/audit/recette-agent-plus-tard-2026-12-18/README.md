# Recette · agent : derniers outils « plus tard » (18/12)

Code : `claude/dev-mvp` à 48921b1a (avec 437f3f0c et 53e30fdc). J'ai lancé l'e2e `agent-plus-tard` en clair et en sombre : 24/24, axe sans violation. Faux fournisseur, données fictives. La CI du dev tournait encore pendant la recette.

**Verdict : OK.** Les outils suivent la spec `agent-01-outils-plus-tard.md`.

| Outil | Ce que j'ai vu |
| --- | --- |
| `add_image_layer` | Aperçu « Image ajoutée : logo-acme.png » et « Texte alternatif : « Logo Acme » ». L'image est posée au centre, à 30 %. Les deux refus s'affichent en mots, avec une ligne à l'infinitif. « Annuler » retire l'image. |
| `set_image_layer` | « Position : au centre → en haut à gauche » et « Taille : 30 % → 40 % de la largeur ». Si seul l'affichage change, la ligne dit « Masquer l’image » → « Image masquée ». « Annuler » réaffiche l'image. |
| `set_next_rules` | « Si Entreprise est « Acme » → Étape 3 », avec la variable en puce, puis la ligne « Sinon ». L'encart « L’étape 3 ne sera plus jamais montrée. » reste visible même quand les détails sont repliés, et aucune fenêtre ne s'ouvre. « Retirer les règles » donne « Règles retirées ». Le refus `lt` hors score s'affiche. |
| `add_form_field`, `set_form_field` | « Nouveau champ : Téléphone (téléphone, facultatif) », ligne sans étape, champ ajouté en dernier. « Libellé : … → … », « Obligatoire : non → oui », puis « Champ « Téléphone » modifié ». Le refus sur l'e-mail obligatoire s'affiche. « Annuler » remet le champ. |

## Écarts du dev, tous validés (spec mise à jour)

1. Refus de `set_image_layer` : « Je ne trouve pas cette image dans la démo. », car l'outil ne reçoit pas l'étape.
2. Une image qui déborderait est ramenée dans la capture, au plus près. L'aperçu montre la zone réelle.
3. La ligne « Sinon » dit le réglage réel de l'étape, pas toujours « étape suivante ».
4. **Tranché :** « Si la réponse à l’étape 2 » au lieu de « … à la question 2 », pour ne pas confondre avec le quiz.
5. Les étapes injoignables sont calculées comme dans la vérification avant publication.
6. Une ligne échouée sans nom connu dit « Modifier un champ du formulaire ».
7. Les lignes « En attente » sont à l'infinitif.

## À vérifier hors de cette recette

Après une action échouée, la bulle de l'assistant dit « C'est fait. ». C'est probablement le texte fixe du faux fournisseur : à confirmer par le dev. Avec un vrai modèle, l'agent ne doit jamais dire « C'est fait. » après une ligne échouée (AGENT-01 §2.7).

## Captures

`agent-image-ajoutee`, `agent-image-modifiee`, `agent-suite`, `agent-suite-injoignable`, `agent-champ-ajoute` (avec `-sombre` pour le thème sombre).
