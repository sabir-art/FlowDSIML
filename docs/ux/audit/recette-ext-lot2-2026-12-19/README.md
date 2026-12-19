# Recette extension, lot 2 : erreurs du popup en français (claude/dev-extension 54b8a4c9) · 19/12

Banc : build `WXT_E2E=1` et faux Supabase. J'ai lancé l'e2e `erreurs-popup` moi-même : **7 ok, 0 échec**.
- Le bandeau a `role="alert"`.
- Une erreur inconnue ne laisse jamais passer le texte brut du serveur ou de Chrome : elle est remplacée par la phrase de repli du moment.
- « Réessayer » efface le bandeau et garde la vue du mode.

**Verdict : OK, avec 2 textes corrigés.** Le dev les applique tels quels, dans `frStrings`.

| # | Proposé par le dev | Décision UX |
| --- | --- | --- |
| 1 | « Connexion impossible » / « Vérifiez votre connexion à Internet, puis réessayez. » | Validé |
| 2 | « Votre session a expiré. Reconnectez-vous. » | Validé |
| 3 | « Trop d’essais. Patientez une minute, puis réessayez. » | Validé |
| 4 | « Votre adresse e-mail n’est pas encore confirmée. Ouvrez le message de confirmation reçu. » | **Corrigé** : « Votre adresse e-mail n’est pas encore confirmée. Ouvrez le lien de l’e-mail de confirmation, puis reconnectez-vous. » On dit le geste exact et la suite. |
| 5 | « La connexion a échoué. Réessayez dans un instant. » | Validé |
| 6 | « Vos espaces n’ont pas pu être chargés. Fermez cette fenêtre, puis rouvrez-la. » | **Corrigé** : « Vos espaces n’ont pas pu être chargés. Fermez l’extension, puis rouvrez-la. » Pour la personne, le popup est « l’extension », pas une « fenêtre ». |
| 7 | « La capture n’a pas démarré. Rechargez la page à capturer, puis réessayez. » | Validé |
| 8 | « La dernière étape n’a pas été capturée. Refaites le clic. » | Validé |

Ces textes sont conformes aux règles : du français simple, qui dit quoi faire ensuite, sans code d'erreur, sans « veuillez » et sans nom technique.

Rappel du lot 1, pas encore livré : la phrase de pause en version courte, « Clics non capturés ».
