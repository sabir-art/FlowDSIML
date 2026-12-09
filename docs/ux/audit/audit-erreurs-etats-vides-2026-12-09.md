# Audit des messages d'erreur et des états vides · app réelle · 09/12/2026

**Périmètre.** Démos, Sandbox, Éditeur, Partager, Analytics (et Leads), Apprenants, Centre de formation, Paramètres (13 pages), Médiathèque et fenêtres d'IA. À 1 440 et à 390 px.

**Référence.** `microcopy.md` §1 et §2 (ton, une idée par phrase, « ce qui s'est passé, puis quoi faire », pas de jargon, pas de reproche) et EMPTY-01. Rôles attendus : `role="alert"` pour une erreur, `role="status"` pour une information qui arrive, rien pour un état vide statique.

**Méthode** (claude/dev-mvp à 9c374d1b, faux Supabase, données fictives) :

1. **Textes** : lecture des 7 002 chaînes FR et EN, dont 518 retenues (erreurs, refus, états vides). Contrôles : « Erreur : » en tête, message vague, jargon, absence d'issue, reproche, emoji.
2. **Écrans en échec** : 23 écrans ouverts avec toutes les lectures de données en échec (réponse 500), sauf la session et l'espace.
3. **Écrans vides** : les mêmes 23 écrans, ouverts avec un espace vide.
4. **Code** : relevé des rôles là où chaque message est affiché.

Captures : `erreurs-etats-vides-chargement-1440.png`, `-1440-b.png` (en échec) et `erreurs-etats-vides-390.png`.

## Écarts, par impact

| # | Impact | Écart | Où | Cible |
|---|---|---|---|---|
| 1 | **Majeur** | **Un échec de chargement s'affiche comme un état vide ou comme des valeurs par défaut.** Rien ne dit que les données n'ont pas pu être lues. La personne croit avoir tout perdu, recrée ce qui existe déjà, ou enregistre des réglages par défaut par-dessus les vrais (les formulaires restent modifiables, avec « Enregistrer » actif). | Analytics (« 0 », « Pas encore de données »), Leads, Équipe (« 0 membre »), Glossaire, Variables, Étiquettes, Clés d'accès, Médiathèque (« Importer votre premier fichier »), Centre (formations), Notifications, Général et Sécurité (champs vides ou valeurs par défaut) | Le composant existant `LoadError` (déjà utilisé par Démos et Éditeur) remplace le contenu : `role="alert"`, focus sur le titre, « Réessayer », et la clé existante `loading.errorBody`. Un formulaire de réglages ne s'affiche pas tant que ses valeurs ne sont pas chargées. Un état vide ne s'affiche **que** sur une réponse réussie et vide. |
| 2 | **Majeur** | **Cause inventée.** Un échec de vérification est présenté comme un refus. | Centre : « Cette adresse est déjà prise. » quand la vérification de l'adresse échoue. Assistance IA : l'interrupteur apparaît **désactivé** quand le réglage n'a pas pu être lu, alors que la clé `ai.settings.loadError` (« Le réglage n'a pas pu être chargé. Rechargez la page. ») existe sans être affichée. | Centre : sur échec, ne rien conclure. Message « La disponibilité n'a pas pu être vérifiée. Réessayez. » (nouveau texte, à valider) et pas d'icône d'erreur sur le champ. Assistance IA : afficher `ai.settings.loadError` en `role="alert"` à la place de l'interrupteur. |
| 3 | **Majeur** | **Message de secours qui affiche le texte brut du serveur** : « Une erreur est survenue : {{message}} », par exemple « Une erreur est survenue : internal server error », ou un message technique en anglais. C'est vague, c'est du jargon, et il n'y a pas d'issue. | `errors.generic`, renvoyé par `errorMessage()` (27 appels) quand aucune erreur connue ne correspond, et appelé directement par Tags, Partager › Accès et AccessEmail | Texte de secours sans le message brut : « L'action n'a pas pu aboutir. Réessayez dans un instant. » / « The action couldn't be completed. Try again in a moment. » (nouvelle clé, à valider). Le message brut ne va qu'à la console. |
| 4 | Moyen | **Chargement sans fin.** En cas d'échec, « Chargement… » reste affiché indéfiniment, sans erreur et sans « Réessayer ». | Paramètres › Utilisation | `LoadError`, comme au n° 1. |
| 5 | Moyen | **Erreur de chargement sans issue.** Le bandeau « Impossible de charger le suivi des apprenants. » (`role="alert"`) n'a pas de bouton « Réessayer », et les onglets restent affichés au-dessous, vides. | Apprenants, à 1 440 et 390 px | `LoadError`, avec « Réessayer », à la place du contenu, comme sur Démos. |
| 6 | Moyen | **« … n'a pas pu … » sans quoi faire.** 26 messages s'arrêtent au constat. Ceux de l'IA (`ai.error`) et des réglages (`ai.settings.saveError`) disent déjà « Réessayez. ». | Par exemple : `share.page.error`, `analytics.adv.seg.error`, `analytics.adv.al.error`, `notifSettings.saveError`, `editor.comments.errorSend`, `editor.image.error`, `members.inv.long.failed`, `access.inv.linkError`, `help.fb.error`, `glossary.importError`, `agent.act.error.generic` (liste complète en annexe) | Ajouter « Réessayez. » (« Try again. ») là où l'action peut être refaite. Si l'écran n'offre aucun moyen de refaire l'action, ajouter aussi le bouton `ai.retry`. Pour `glossary.importError`, préciser le format attendu : « Vérifiez que c'est un CSV séparé par des virgules. » |
| 7 | Mineur | **Erreur masquée sur téléphone.** À 390 px, quand l'éditeur ne se charge pas, on voit « L'éditeur s'utilise sur ordinateur », avec « Voir la démo » inactif, sans dire que le chargement a échoué. | Éditeur, Partager à 390 px | Montrer `LoadError` avant l'avis « sur ordinateur ». |
| 8 | Mineur | **Codes techniques.** « HTTP {{status}} en {{ms}} ms » pour un test de webhook. C'est acceptable pour ce public (configuration technique), mais la cause n'est pas traduite. | `integrations.testKo`, `integrations.testFailed` | Garder le code, et ajouter la cause en clair pour 401, 403, 404, 5xx et un délai dépassé, avec les clés `integrations.advice_*` existantes. Exception validée : la doc de l'API (`accessKeys.api.errors`, 401, 403, 429), destinée aux développeurs. |
| 9 | Mineur | **Guide en contradiction.** `microcopy.md` §2.2 demande l'orthographe américaine. La règle du projet et les textes actuels (« Analyse the demo ») sont en anglais britannique. | `microcopy.md` §2.2 | Aligner le guide sur l'anglais britannique. C'est une modification de doc, à faire après ton accord. |

## Conforme

- **Démos et Éditeur, en échec** : `LoadError` en `role="alert"`, avec le focus sur le titre, « Vérifiez votre connexion, puis réessayez. Vos modifications enregistrées ne sont pas perdues. », « Réessayer » et « Retour aux démos ». Lisible à 390 px. C'est le modèle à étendre (n°s 1, 4, 5 et 7).
- **Fenêtres d'IA** : `ai.error` et `ai.unavailable` sont en `role="alert"`, avec « Réessayer ». Désactivée, quota et statut lent suivent L30 §0 (recetté ce soir).
- **États vides, espace vide** (Démos, Sandbox, Apprenants, Centre, Glossaire, Variables, Étiquettes, Clés, Médiathèque, Leads) : ils suivent EMPTY-01, avec une illustration, un titre encourageant, une phrase d'explication et une action. Pas de rôle, ce qui est correct. Bon ton : « Créez votre première démo », « Ajoutez votre premier terme ».
- Aucun « Erreur : » en tête de message, aucun emoji, aucun reproche (« Vous avez saisi… ») et aucun tutoiement dans les 518 chaînes.

## Pas de correctif avant ton accord

Les n°s 2 et 3 demandent **deux nouveaux textes** (FR et EN), à valider. Tout le reste réutilise des clés et des composants existants.

## Annexe : les 26 messages sans « quoi faire » (n° 6)

`members.inv.long.failed`, `editor.comments.errorSend`, `editor.html.error`, `editor.stepMenu.downloadFailed`, `editor.image.error`, `editor.publishDiff.error` (déjà une issue : « Vous pouvez publier quand même. », conforme), `share.page.error`, `analytics.adv.seg.error`, `analytics.adv.al.error`, `access.inv.linkError`, `learners.loadError`, `export.errImageMp4`, `export.errStageHtml`, `help.fb.error`, `integrations.slack.testKo`, `glossary.importError`, `loading.demosError`, `loading.editorError` et `loading.workspaceError` (titres suivis de `loading.errorBody`, conformes), `console.loadError`, `console.err.generic`, `notifSettings.saveError`, `publicPage.refusal.links` et `publicPage.refusal.demos` (refus expliqués, conformes), `agent.act.error.generic`, `agent.act.error.VOICE_FAILED`.

Il reste donc 20 messages à compléter, dont `learners.loadError`, traité au n° 5.
