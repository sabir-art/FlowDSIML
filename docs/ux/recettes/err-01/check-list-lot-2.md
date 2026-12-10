# Recette ERR-01, lot 2 : check-list

Spec : `../../specs/err-01-erreurs-chargement.md`, § « Lot 2 ». Faux Supabase et données fictives uniquement. L'injection se fait comme dans la check-list du lot 1 (`route` + 500, ou lecture retenue).

Les **cases communes du lot 1** valent pour les n°s 4, 5 et 7 :
- `LoadError` en `role="alert"`, avec le focus sur son titre ;
- « Réessayer », puis le focus dans le contenu rechargé ;
- jamais « internal server error » à l'écran ;
- 390 px sans défilement horizontal ;
- en sombre, aussi lisible qu'en clair.

Chaque ligne se teste à 1 440 et 390 px, en clair et en sombre.

| # | Écran (route) | Injection | Résultat attendu | Cases propres |
|---|---|---|---|---|
| 4a | Paramètres › Utilisation `/#/settings/usage` | `**/rest/v1/rpc/workspace_usage*` en 500 (et `email_budget_today`) | `LoadError` (`loading.pageError`) à la place des jauges | [ ] Plus jamais « Chargement… » sans fin. |
| 4b | Utilisation | `workspace_usage` retenu 11 s | Squelette ou « Chargement… » jusqu'à 10 s, puis `LoadError` | [ ] `LoadError` apparaît entre 10 et 11 s, pas avant. [ ] « Réessayer » relance la lecture, puis les jauges s'affichent. |
| 5 | Apprenants `/#/learners` | `**/rest/v1/rpc/learners_progress*` en 500 | `LoadError` titré « Impossible de charger le suivi des apprenants » (sans point final), avec « Réessayer » | [ ] Les onglets « Tous les apprenants » et « Par formation » sont absents en panne. [ ] Plus de bandeau rose sans action. [ ] Après « Réessayer », la liste s'affiche, ou l'état vide si elle est vide. |
| 6 | 19 messages complétés | Voir le tableau ci-dessous | Chaque message finit par une issue (« Réessayez. », ou « Vérifiez que c'est un fichier CSV. ») | [ ] `i18n-check` vert : les 19 clés existent en FR et en EN. [ ] Les déclenchements ci-dessous montrent le nouveau texte. [ ] `console.err.generic` est en anglais dans `en.json` (relevé du dev). |
| 7 | Éditeur et Partager à 390 px `/#/demos/<id>/edit` | Toutes les lectures de la démo en 500 (comme au lot 1) | `LoadError` « Impossible de charger l'éditeur », avec « Réessayer » et « Retour aux démos » | [ ] L'avis « L'éditeur s'utilise sur ordinateur » n'apparaît **pas** en panne. [ ] Démo chargée, à 390 px : l'avis s'affiche comme avant (contre-épreuve). |
| 8 | Intégrations › Webhooks, « Tester » | `state.dispatchResult` du faux Supabase : `{status:404}`, `{status:401}`, `{status:403}`, `{status:500}`, puis `{status:0, error:'timeout', duration_ms:10000}` | Sous « HTTP {{status}} en {{ms}} ms », la ligne de conseil en clair | [ ] 404 → `advice_notFound`. [ ] 401 et 403 → `advice_refused`. [ ] 500 → `advice_server`. [ ] Délai → `advice_timeout`. [ ] Autre (par exemple 418) → `advice_other`. [ ] Même chose dans le détail du webhook (`WebhookDetail`, journal des envois). |

## N° 6 : où déclencher chaque message (échantillon obligatoire, en gras)

| Clé | Déclencheur |
|---|---|
| **`editor.comments.errorSend`** | Éditeur › Commentaires : envoi d'un message, avec l'écriture des commentaires en 500 |
| **`share.page.error`** | Partager › Page de la démo : « Enregistrer », avec l'écriture en 500 |
| **`analytics.adv.seg.error`** | Analytics › Segments : enregistrer un segment, avec `segments` en POST 500 |
| **`notifSettings.saveError`** | Paramètres › Notifications : basculer un interrupteur, avec `notification_settings` en écriture 500 |
| **`glossary.importError`** | Glossaire › Importer un CSV : déposer un fichier `.txt` illisible |
| `members.inv.long.failed` | Équipe : invitation avec l'envoi d'e-mail en échec (`invite-email` en 500) |
| `editor.image.error`, `editor.stepMenu.downloadFailed`, `editor.html.error` | Éditeur : ajout d'image, téléchargement de capture, page HTML, avec le stockage en 500 |
| `analytics.adv.al.error` | Analytics › Alertes : enregistrer une alerte, en 500 |
| `access.inv.linkError` | Partager › Accès : créer un lien d'accès, en 500 |
| `export.errImageMp4`, `export.errStageHtml` | Export : image d'étape manquante (vidéo), page HTML en échec |
| `help.fb.error` | Centre d'aide : envoyer un commentaire, en 500 |
| `integrations.slack.testKo` | Slack › Tester, avec `state.slackTestFails = true` |
| `console.loadError`, `console.err.generic` | Console (admin plateforme) : lecture, puis action en 500 |
| `agent.act.error.generic`, `agent.act.error.VOICE_FAILED` | Agent : action en échec, génération de voix en échec |

Les messages hors échantillon sont contrôlés par la lecture des fichiers `fr.json` et `en.json`, valeur par valeur, d'après le tableau de la spec.

## Contre-épreuve

- [ ] Espace vide : Utilisation et Apprenants montrent leur état normal ou vide, pas `LoadError`.
- [ ] Les e2e du dev (lot 2) sont verts. Sur le code d'avant, ils sont rouges pour les n°s 4, 5, 7 et 8.
