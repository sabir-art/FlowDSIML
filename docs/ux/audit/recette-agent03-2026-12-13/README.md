# Recette du 13/12 : AGENT-03, rétablir ce que l'assistant a supprimé — claude/dev-mvp c8b5b22d..2cb586e8

- Référence : spec 0e354db2, complétée en d5b41d3e.
- Testé dans l'app locale (`VITE_AGENT=1`, faux backend, données fictives).
- `agent-03.e2e` : 26/26 en clair et en sombre (52 contrôles réussis, `log.txt`), avec ses captures.

**Verdict : OK.** Aucun écart P1 ni P2.

| Point | Résultat |
|---|---|
| 1. Historique (`agent-03-historique*.png`) | « Rétablir » en secondaire, à côté de chaque ligne ; « Rétablissable jusqu’au 12 janvier 2027 » ; « Rétablie / Rétabli / Rétablies par vous le … » ; au-delà de 30 jours, « Supprimé définitivement », ligne atténuée, sans bouton. Les cas refusés sont en `aria-disabled`, avec la raison liée, et aussi écrite sous la ligne (étape supprimée, audio introuvable). `VOICE_FILE_MISSING` au clic : toast avec le texte, puis bouton désactivé |
| 2. « Remplacer la voix off actuelle ? » (`agent-03-remplacer*.png`) | Focus sur Annuler, ton neutre. L'ancienne voix revient, et la voix remplacée entre dans l'Historique. axe vert |
| 3. Toasts | « Voix off rétablie. », « Quiz rétabli. », « 2 étapes rétablies. », avec « Aller à l’étape n » |
| 4. Voix off (`agent-03-voix*.png`) | Rappel « La voix off de cette étape a été supprimée le 13 décembre. » avec « Rétablir ». Il disparaît après le rétablissement |
| 5. Quiz vide (`agent-03-quiz*.png`) | « Le quiz de cette démo a été supprimé le 13 décembre. », avec « Rétablir le quiz » à côté de l'action principale. Les 3 questions reviennent |
| 6. Textes du §3 | Les 5 phrases et la note de carte sont conformes, et aussi dans les e2e `agent-suppressions` et `agent-voix` |
| Lecteur | L'Historique est visible avec ses délais, sans « Rétablir » |
| Écarts pris par le dev | Clés `history.notice.*` : OK. `history.restoredOnBy` (« Rétablie le … » quand une autre personne a rétabli) : OK |

## Petites remarques (P3)

1. **Ligne sans bouton ni explication.** Si la même voix est déjà en place (rétablie par « Annuler » pendant la session), la ligne « Voix off supprimée · Étape 2 » n'a ni bouton ni mention. Il faudrait ajouter, en atténué : « Déjà en place. » (`history.alreadyBack`).
2. **La limite signalée par le dev (« Réessayer » enregistre le retrait plus tard, sans ligne d'Historique) : acceptable pour l'instant.** C'est rare, et une suppression sans ligne vaut mieux qu'une ligne fausse. À noter en dette : quand « Réessayer » réussit, il faudrait écrire la ligne d'Historique, avec sa référence de corbeille, pour qu'elle reste rétablissable.
3. **Bulles.** `delete_hotspots` dit encore « Vous pourrez les rétablir avec « Annuler ». ». C'est conforme, car les bulles sont hors du périmètre d'AGENT-03, mais ce sera à aligner si les bulles passent un jour à la corbeille.

## Contre-recette 3bd578d1 (14/12) : « Déjà en place. » — OK

- e2e agent-03 : 27 ok en clair, 27 ok en sombre, aucune erreur JS.
- Ligne « Voix off supprimée · Étape 2 » quand la même voix est revenue : « Déjà en place. » en `<small>`, 12 px, `--fd-color-text-muted` (clair rgb(79,89,102), sombre rgb(169,179,191)), **0 bouton** dans la ligne.
- Captures : `deja-en-place-clair.png`, `deja-en-place-sombre.png`.
- Aucun point ouvert.
