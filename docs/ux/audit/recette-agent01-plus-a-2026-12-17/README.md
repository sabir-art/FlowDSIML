# Recette AGENT-01 §4.1 (a) « + Ajouter du contexte » et finition r091 (claude/dev-mvp c17afbd1)

Commits : 50115957 (compteur r091), c8328371 (« + » partie a, CI verte), c17afbd1 (« @ » en combobox ; sa CI tournait encore au moment de la recette). Faux Supabase, données fictives, en clair et en sombre.

| Banc | Clair | Sombre |
| --- | --- | --- |
| `assistant-contexte.e2e` | 24 ok | 24 ok |
| `voix-transcription-variables.e2e` | 6 ok | 6 ok |

Capture : `etapes-et-puces-clair-sombre.png`. Dans l'ordre : liste des étapes en clair, puces en clair, liste en sombre, puces en sombre.

## r091 compteur de la transcription (50115957) : OK

« 57 car. · ≈ 4 s » est aligné à droite, sous le champ. r091 est clos.

## « + » de l'Assistant, partie (a) (c8328371, c17afbd1) : OK, conforme à la planche agent-01-hd et à la spec mise à jour (fcde7bc3)

- **Bouton « + »** : 32 px, avant le bouclier. Le menu propose « Mentionner une étape » et « Mode Plan » (case à cocher). Le focus entre dans le menu, et Échap le ferme en rendant le focus à « + ». Axe ne signale aucune violation.
- **Mode Plan** : la puce « Mode Plan » apparaît au-dessus du champ, avec sa croix, et le focus revient au champ. La demande part avec `plan: true`. Après l'envoi, le Mode Plan reste actif ; la croix le retire.
- **« Mentionner une étape » depuis « + »** : un sous-menu « Étapes de la démo » liste les étapes numérotées. Choisir l'étape 2 ajoute la puce « @Étape 2 · Écran 2 ».
- **« @ » tapé dans le champ** :
  - la liste s'ouvre en combobox et le focus reste dans le champ, avec `aria-controls`, `aria-activedescendant` et `aria-autocomplete` ;
  - « @Mer » filtre la liste et annonce « 1 étape » ;
  - les flèches déplacent l'option active ;
  - Entrée insère la puce sans envoyer le message, et retire le « @ » tapé ;
  - « @x » annonce qu'aucune étape ne correspond ;
  - Échap ferme la liste sans vider le champ ni fermer le panneau.
  - C'est la précision demandée le 17/12.
- **Envoi** :
  - l'agent reçoit le numéro des étapes mentionnées, pas leur titre (« Étapes mentionnées : 2. »), ce qui limite les données envoyées ;
  - la note sous le message dit « Mode Plan · @Étape 2 · Écran 2 » ;
  - les mentions sont retirées après l'envoi.
- Le rendu est lisible en clair comme en sombre, avec les puces dans le champ, au-dessus du texte.

Rien à corriger. Les parties (b), commandes `/`, et (c), fichier joint (`specs/agent-01-fichier-joint.md`), restent à livrer.
