# Recette AGENT-01 §4.1 (c), livraison 3/3, et restes des recettes précédentes (claude/dev-mvp 58a89fbf)

Commits : 61755d6e (P3 de la liste « / »), 3751bf6b (P2 de la puce refusée), 1767154e (livraison 3 : PDF lu côté serveur, images refusées), 58a89fbf (texte du refus « image »). Faux Supabase, fichiers fictifs, en clair et en sombre. La CI tournait encore au moment de la recette ; les tests Deno du serveur (lecture du PDF) sont vérifiés par la CI, pas ici.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `assistant-fichiers.e2e` | 32 ok | 32 ok |
| `assistant-fichiers-envoi.e2e` | 17 ok | 16 ok au 1er passage, puis 17 ok deux fois (voir plus bas) |
| `assistant-commandes.e2e` | 20 ok | 20 ok |
| `assistant-contexte.e2e` | 24 ok | 24 ok |

Capture `refus-depot-commandes.png` : dans l'ordre, puces refusées en clair et en sombre, dépôt, puis liste « / ».

## Verdict : OK

- **P3 de la liste « / » (61755d6e) : levé.** L'option active a un fond surligné, sans contour (`outline: none`, `box-shadow: none`), comme la liste « @ ».
- **P2 de la puce refusée (3751bf6b) : levé.** La bordure et l'icône sont en danger, la raison en couleur de texte, et la puce refusée prend toute la largeur du champ. Le refus « 10 Mo » tient sur 2 lignes, le refus « type » sur 3. À la largeur par défaut, deux puces courtes se suivent sur une ligne ; le P3 des puces empilées est clos (décision du 17/12).
- **Images refusées (1767154e, 58a89fbf) : OK.** Le sélecteur ne propose que les PDF et les textes. Une image choisie, collée ou glissée donne le refus « image », avec mon texte mot pour mot, et aucun appel ne part à `agent-file`. Le refus « type » propose « un PDF ou un fichier texte (TXT, MD, CSV) ».
- **PDF (1767154e) : OK côté interface.** Les refus « mot de passe » et « trop long » (31 pages) fonctionnent, et le journal affiche « Fichier lu : « offre.pdf » (3 pages) ». La lecture du texte et son masquage sont vérifiés par les tests du serveur, dans la CI.
- À 320 px, les puces tiennent dans le panneau. Axe ne signale aucune violation, puces prêtes et refusées comprises.

**P3, typographie** : dans le refus « image », le « @. » final passe seul au début de la dernière ligne. Il faut une espace insécable avant « @ » (« avec\u00a0@ »), pour garder « avec @. » ensemble.

**Test instable, à signaler (hors interface)** : en sombre, au 1er passage, « « Réessayer » : la puce passe « Prêt » » a échoué, puis il a réussi deux fois. Le test lit la classe de la puce dès que `.ai-ctx-file__meta` apparaît, peut-être avant que l'état ne passe à « Prêt ». Il faut attendre l'état `is-ready` lui-même.

Avec les livraisons 1 et 2 (`recette-agent01-fichier-1-2026-12-17`, `recette-agent01-fichier-2-2026-12-17`), rien ne bloque l'intégration de la partie (c).
