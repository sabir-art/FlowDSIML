# Recette UX de l'extension 0.4.3 (claude/dev-extension 9a7f0083), 24/12

C'est une demande du chef, priorité du propriétaire : « surtout améliorer le UI/UX ».

## Écrans regardés

- popup : connexion, choix du mode, vues des 4 modes, réglages, menu, erreurs ;
- barre de capture normale, à 500, 600 et 640 px, en pause ;
- barre réduite en pastille ;
- écran de vérification avant envoi, à 1440 px et en fenêtre étroite ;
- messages d'erreur ;
- ouverture dans l'app (test external).

Tous ces écrans sont en clair et en sombre.

Tests rejoués (build e2e, faux Supabase) :

| Test | Résultat |
| --- | --- |
| popup | 157 ok |
| barre-etroite | 270 ok |
| barre-reduite | 12 ok |
| verif-bouton | 9 ok |
| erreurs-francais | 8 ok |
| demarrage-sans-barre | 25 ok |
| a11y | 56 ok |
| guided | 19 ok |
| ajout-popup | 4 ok |
| external | 17 ok (build sans débogage) |

`permissions` échoue sur le banc pour une seule raison : la construction de test garde `host_permissions` (wxt.config, `WXT_E2E=1`), alors que la construction de production le retire. Ce n'est pas un défaut.

![Popup : connexion, modes clair et sombre, vue Captures, vue Vidéo (sombre), réglages, menu (sombre), erreur](popup.png)
![Vérification étroite, erreur de connexion, erreur de démarrage, barres à 500, 600 et 640 px](erreurs-et-barres.png)
![Vérification à 1440 px](verification-1440.png)

## Ce qui marche bien

- **Popup :** clair et court. Un mode par carte, avec sa phrase. La destination (« Dans Acme · Nouvelle démo · Changer ») est toujours visible.
- **Barre :** elle se replie proprement à toutes les largeurs. En pause, elle dit « Rien n’est enregistré ».
- **Vérification :** le bandeau suit l'état. La légende (Sera floutée / Détectée, non floutée / Sélectionnée) est claire. En fenêtre étroite, l'action principale reste fixée en bas.
- **Erreurs :** elles sont en français et disent quoi faire. Sur une page interdite, les modes sont grisés.

## Constats

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| EXT-043-01 | **P1** | Connexion | Le popup ne propose que l'e-mail et le mot de passe. Il n'a ni « Mot de passe oublié ? », ni connexion Google, ni lien de connexion par e-mail, alors que l'app propose les trois. Une personne **inscrite avec Google n'a pas de mot de passe** : elle ne peut pas se connecter à l'extension, et rien ne lui dit quoi faire. | **Tout de suite :** sous le bouton « Se connecter », ajouter « Mot de passe oublié ? », qui ouvre la page de l'app dans un nouvel onglet. Ajouter aussi la ligne « Inscrit avec Google ? Définissez un mot de passe dans TutoClick › Profil, puis connectez-vous ici. », avec le lien « Ouvrir mon profil ». **Ensuite (à arbitrer par le chef, revue de sécurité) :** un bouton « Se connecter avec TutoClick » qui ouvre l'app et rend la session au popup par le canal existant (`externally_connectable`). Il ne faut aucune nouvelle permission. |
| EXT-043-02 | **P2** | Connexion, e-mail non confirmé | Le message « Votre adresse e-mail n’est pas encore confirmée. Ouvrez le lien de l’e-mail de confirmation… » est une impasse si l'e-mail est perdu. | Ajouter un bouton « Renvoyer l’e-mail de confirmation » dans le bandeau. Après l'envoi, le bandeau dit « E-mail renvoyé à c•••@•••.example. » pendant 60 s, et le bouton est désactivé pendant ce temps. |
| EXT-043-03 | P3 | Vue Captures, « Rédaction automatique » | Le bloc est sur fond rose (`primary-soft`) : c'est la zone la plus voyante de la vue, pour une option facultative et désactivée. | Fond `surface` et filet `border`, comme les autres réglages, avec une petite pastille « IA » à côté du titre. Le rose est réservé à l'action principale. |
| EXT-043-04 | P3 | Pied du popup, « Données vérifiées » | On ne sait pas ce qui est vérifié ni par qui. | Info-bulle et nom accessible : « Les captures sont analysées dans votre navigateur avant tout envoi. », comme la phrase de l'écran de vérification. |
| EXT-043-05 | P3 | Vérification, « L’envoi a échoué. Réessayez. » | Le message ne dit pas pourquoi. | Distinguer deux cas : réseau (« Pas de connexion à Internet. Vos captures sont gardées : réessayez quand la connexion revient. ») et serveur (texte actuel). Le bouton reste « Flouter et envoyer… ». |
| EXT-043-06 | P3 | Réglages et vue du mode | « Cadre par défaut » est réglable à deux endroits (Réglages de capture et vue Captures). On ne sait pas lequel gagne. | Un seul endroit : la vue du mode. Les Réglages de capture ne gardent que ce qui vaut pour tous les modes, et y renvoient : « Le cadre se règle dans la vue Captures d’écran. » |

## Ouverture dans l'app

Le test external (17 ok) couvre l'envoi et l'ouverture de la démo. Le vrai passage du popup à l'app reste sur la page de vérification à la main (point 3.4).

## Choix faits seule

- **EXT-043-01 en P1 :** c'est un blocage complet pour tous les comptes créés avec Google. La correction en deux temps donne une issue tout de suite, et laisse la vraie connexion par l'app à la revue de sécurité.

## Clôture, 25/12/2026 (extension 0.4.5, claude/dev-extension 5688db34)

- **EXT-043-01 :** clos. La connexion par l’app, « Se connecter avec TutoClick », est recettée sur 0.4.4. EXT-044-01 est corrigé.
- **EXT-043-02 à 06 :** clos. Les textes sont dans `lib/frStrings.ts` : renvoi de l’e-mail, « Données vérifiées », erreur réseau, « Le cadre se règle dans la vue Captures d’écran. ». Ils sont vérifiés par `popup-recette-043` (20 ok le 24/12).
- **Rédaction automatique :** sur fond `surface`, avec la pastille « IA », vu en capture.
- **Reste à voir en capture :** la carte « capture non envoyée » (§5 de `capture-en-direct.md`) et la carte « capture d’un autre compte ». Leurs textes sont vérifiés dans le code (68c2d8db), mais leur rendu n’a pas été recetté.

## Cartes « capture non envoyée » et « autre compte » — rendu vu le 25/12 (banc du popup, 3afa3b18)

- **Rendu :** les états 20 à 23 du banc, en clair et en sombre, sont conformes au §5 de `capture-en-direct.md`.
- **Capture :** `captures/cartes-capture-non-envoyee.png`.
- **Contrastes, par les jetons :** rouge plein `#c42b1c` avec texte blanc, 5,9:1 en clair ; corail `#f97066` avec texte `#080808`, 7,7:1 en sombre. Les deux dépassent 4,5:1.

Arbitrage des constats du dev extension, pour le lot 0.4.6 :

| N° | Priorité | Décision |
| --- | --- | --- |
| C1 | P3 | Accepté. Un seul mot, « capture » : le bouton de confirmation dit « Supprimer la capture » dans tous les cas. Le nombre d’étapes reste dans la phrase (« L’étape n’a pas été envoyée : elle sera perdue. », « Les 3 étapes n’ont pas été envoyées… »). Cela remplace « Supprimer les n étapes » du §5. |
| C2 | P3 | Accepté. Titre : « Capture d’un autre compte ». Aide : « Elle n’appartient pas à ce compte. Supprimez-la pour en démarrer une nouvelle. » |
| C3 | P3 | Accepté. Ajout d’une issue neutre, « Changer de compte » (bouton secondaire neutre), avant « Supprimer ». Il déconnecte et rouvre la connexion, pour que la personne puisse envoyer la capture avec l’autre compte. Le nom de l’autre compte n’est toujours pas montré. |
| C4 | — | Rejeté. Les modes masqués et l’aide de la carte suffisent, comme décidé au §5. |
| C5 | P3 | Accepté, côté tests seulement. Les états 20 à 23 entrent dans le contrôle d’accessibilité de la CI (axe), en clair et en sombre. Aucun défaut de contraste n’a été vu. |

L’anneau de focus visible sur 21 et 22 seulement n’est pas un défaut : il vient de la saisie au clavier juste avant, dans le banc.

## Recette du lot 0.4.6 — 31e286fc (claude/dev-extension)

- **Banc :** j’ai relancé le banc du popup ; les états 20 à 23 sont conformes en clair et en sombre.
- **Accessibilité :** les 4 états passent dans `a11y.e2e` (66 contrôles), d’après le dev.
- **C1, OK :** « Supprimer la capture » dans tous les cas, vidéo comprise. C’est bien ce que voulait dire « dans tous les cas ». Le nombre d’étapes reste dans la phrase.
- **C2, OK :** le titre « Capture d’un autre compte » tient sur une ligne, et l’aide sur deux.
- **C3, OK :** « Changer de compte » (neutre), puis « Supprimer » (contour rouge).
  - **Choix du dev validé :** le focus va sur « Changer de compte » à l’ouverture. L’action sans perte passe en premier.
- **C5, OK :** les 4 états sont dans le contrôle d’accessibilité.
- **Texte vu depuis l’app, mis à jour :** « Une capture d’un autre compte attend sur ce navigateur. Ouvrez l’extension pour changer de compte ou la supprimer avant d’en démarrer une. »
- **Capture :** `captures/lot-046-cartes.png`.
- **Verdict :** OK, à valider quand la CI de 31e286fc sera verte et le texte de l’app changé.

**Validation finale du lot 0.4.6 :** tête 47d260a7, CI verte (15 contrôles réussis, 1 ignoré, vérifiés par l’UX). Le texte vu depuis l’app est dans `lib/frStrings.ts`. Le lot est validé sans réserve.
