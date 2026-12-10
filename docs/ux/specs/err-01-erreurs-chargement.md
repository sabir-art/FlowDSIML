# ERR-01 : erreurs de chargement et messages d'échec, cible de livraison

Source : `../audit/audit-erreurs-etats-vides-2026-12-09.md` (98bb42b6). Le chef a validé les textes des n°s 2 et 3, ainsi que la correction de `microcopy.md` §2.2.

## Règle commune (pour tous les écrans)

- **Un état vide ne s'affiche que sur une réponse réussie et vide.** Si une lecture échoue, l'écran ne montre ni état vide, ni « 0 », ni valeur par défaut.
- **Composant unique : `LoadError`** (`src/components/Skeleton.tsx`, déjà utilisé par Démos et l'Éditeur).
  - Il remplace la zone de contenu de la page. Le titre de la page et la navigation restent visibles.
  - Il porte `role="alert"`, et le focus va sur son titre.
  - Corps : `loading.errorBody`.
  - Bouton « Réessayer » (`loading.retry`), qui relance seulement la lecture en échec.
- **Formulaire de réglages** : il ne s'affiche pas tant que ses valeurs ne sont pas chargées.
  - Pendant le chargement : le squelette existant.
  - En échec : `LoadError`.
  - « Enregistrer » et « Annuler » sont absents, jamais actifs sur des valeurs par défaut.
- **Ne jamais conclure sans réponse** : l'échec d'une vérification n'est jamais présenté comme un refus (adresse prise, IA désactivée…).
- En clair comme en sombre, et à 1 440 comme à 390 px, comme le `LoadError` actuel de Démos (capture `../audit/erreurs-etats-vides-390.png`).

### Textes

| Clé | FR | EN | Statut |
|---|---|---|---|
| `loading.errorBody` | Vérifiez votre connexion, puis réessayez. Vos modifications enregistrées ne sont pas perdues. | Check your connection, then try again. Your saved changes are not lost. | existe |
| `loading.retry` | Réessayer | Retry | existe |
| `loading.pageError` | Impossible de charger cette page | Couldn’t load this page | **nouveau, validé** (titre de `LoadError` pour les pages sans titre dédié) |
| `errors.generic` | L’action n’a pas pu aboutir. Réessayez dans un instant. | The action couldn’t be completed. Try again in a moment. | **valeur modifiée, validée** (n° 3) ; sans `{{message}}` |
| `center.slugCheckError` | La disponibilité n’a pas pu être vérifiée. Réessayez. | Availability couldn’t be checked. Try again. | **nouveau, validé** (n° 2) |
| `ai.settings.loadError` | Le réglage n’a pas pu être chargé. Rechargez la page. | The setting could not be loaded. Reload the page. | existe, pas encore affiché |

`loading.pageError` a été validé par le chef le 09/12.

---

## Lot 1 : n°s 1, 2 et 3 (à livrer d'abord)

Ordre : Général et Sécurité d'abord (risque d'écraser les réglages), puis les autres réglages, puis les listes.

### 1.1 Paramètres › Général (`WorkspaceSettings.tsx`) : priorité 1

Constat du dev du 09/12 : les champs (nom, adresse, site, confidentialité, contact d'aide) viennent de l'espace déjà chargé. Si l'espace ne se charge pas, toute l'app affiche déjà « Impossible de charger votre espace », avec « Réessayer ». Il n'y a donc pas de formulaire par défaut.

- Seul écart : la **zone de danger**. Si ses chiffres (démos publiées, leads) ne se chargent pas, on affiche à leur place le bouton « Réessayer » (`loading.retry`), qui ne relance que cette lecture. Le texte d'aide existant reste au-dessus.
- « Supprimer l'espace » reste possible : la confirmation par saisie du nom protège déjà l'action. Si les chiffres manquent, la confirmation ne les cite pas, et elle n'affiche jamais « 0 ».

### 1.2 Paramètres › Sécurité (`SecuritySettings.tsx`) : priorité 1

Constat du dev : `useShareRules` et `useHtmlCapture` affichent les valeurs **par défaut**, modifiables, pendant le chargement **et** en échec. Une modification est alors effacée à l'arrivée des vraies valeurs, ou enregistrée par-dessus elles.

- **Par carte**, et non pour toute la page :
  - pendant le chargement, chaque carte (Captures HTML, Règles de partage) montre le **squelette** existant, sans aucun contrôle ;
  - en échec, la carte montre `LoadError` à sa place : titre `loading.pageError`, corps `loading.errorBody`, et « Réessayer », qui ne relance que cette carte.
- **« Enregistrer » et « Annuler » (barre de page)** :
  - ils ne prennent en compte que les cartes chargées ;
  - ils sont absents tant qu'aucune carte n'est chargée ;
  - une carte en échec ou en chargement n'entre jamais dans l'enregistrement.
- Jamais de valeur par défaut affichée dans un contrôle modifiable.

### 1.3 Paramètres › Notifications (`NotificationSettings.tsx`)

- En échec : `LoadError` à la place du tableau des interrupteurs et de « Démos coupées ». On ne montre ni les valeurs par défaut (interrupteurs activés) ni « Aucune démo coupée. ».

### 1.4 Paramètres › Assistance IA (`AiSettings.tsx`) : n° 2

- En échec : on affiche `ai.settings.loadError`, en `role="alert"`, à la place de l'interrupteur « Activer l'Assistance IA » et des cases de fonctions. On ne montre jamais un interrupteur désactivé.

### 1.5 Centre de formation › Adresse (`CenterSettings.tsx`) : n° 2

- Vérification de l'adresse en échec : texte d'aide `center.slugCheckError`, en `role="status"`, avec une icône neutre `info` et pas l'icône d'erreur. Le champ garde sa bordure normale.
- `center.slug_taken` ne s'affiche que sur une réponse « prise ».
- « Publier le centre » reste possible : le serveur revérifie l'adresse à la publication.
- À vérifier aussi : Page publique, avec `publicPage.addressTaken`, si sa vérification suit le même chemin.

### 1.6 Listes et données (n° 1) : `LoadError` à la place de l'état vide

| Écran | Aujourd'hui en échec | Cible |
|---|---|---|
| Analytics, vue d'ensemble | KPI à 0, « Pas encore de données sur cette période » | `LoadError` à la place des KPI et des graphiques. Les filtres restent affichés. |
| Analytics › Leads | « Aucun lead pour l'instant » | `LoadError` à la place de la liste |
| Paramètres › Équipe | « 0 membre », tableau vide | `LoadError` à la place du tableau. « Inviter » reste actif. |
| Glossaire, Variables, Étiquettes | « Ajoutez votre premier terme » ou « Créez votre première… » | `LoadError`. Les boutons de création de l'en-tête restent visibles mais inactifs (`aria-disabled`) jusqu'au chargement, pour éviter les doublons. |
| Clés d'accès | « Aucune clé pour l'instant » | `LoadError`. « Créer une clé » est inactif jusqu'au chargement. |
| Médiathèque | « Importer votre premier fichier » | `LoadError`. « Importer… » reste actif : un envoi ne dépend pas de la liste. |
| Centre › Formations visibles | « Aucune formation à afficher » | `LoadError` dans la carte. Le reste du formulaire suit 1.1. |

### 1.7 Message de secours (`lib/errors.ts`) : n° 3

- `errorMessage()` renvoie `errors.generic` (nouvelle valeur), **sans le message brut**. Le message brut part dans `console.error`, jamais à l'écran.
- Les 3 appels directs (`Tags.tsx`, `AccessPanel.tsx`, `AccessEmail.tsx`) passent par `errorMessage()`.
- Le rôle reste celui du lieu d'affichage : `role="alert"` dans un formulaire, un toast pour une action.

### e2e du lot 1

Lectures en échec (réponse 500), à 1 440 et 390 px, en clair et en sombre :
- aucun état vide de la liste ci-dessus ne s'affiche ;
- `LoadError` est présent, avec `role="alert"`, et le focus est sur son titre ;
- Général et Sécurité : aucun champ ni « Enregistrer » dans le DOM ;
- Centre : jamais `center.slug_taken` quand la vérification échoue ;
- le texte « internal server error » n'apparaît jamais à l'écran ;
- « Réessayer » recharge, puis le contenu réel s'affiche.

---

## Lot 2 : n°s 4 à 8 (après le lot 1)

| # | Écran | Cible | Clés |
|---|---|---|---|
| 4 | Paramètres › Utilisation (`UsagePage.tsx`) | « Chargement… » ne dure jamais plus de 10 s. Au-delà, ou en échec : `LoadError`. | `loading.pageError`, `loading.errorBody`, `loading.retry` |
| 5 | Apprenants (`LearnersPage.tsx`) | Le bandeau sans action est remplacé par `LoadError`, avec « Réessayer ». Les onglets « Tous les apprenants » et « Par formation » ne sont pas affichés en échec. | titre `learners.loadError` (point final retiré pour un titre : « Impossible de charger le suivi des apprenants »), `loading.errorBody`, `loading.retry` |
| 6 | 20 messages « … n'a pas pu … » | Ajouter « Réessayez. » ou « Try again. » à la fin. Un bouton `ai.retry` est ajouté là où l'écran n'offre pas de moyen évident de refaire l'action. Liste ci-dessous. | valeurs modifiées |
| 7 | Éditeur et Partager à 390 px | En échec, `LoadError` (`loading.editorError`) s'affiche avant l'avis « L'éditeur s'utilise sur ordinateur ». L'avis ne s'affiche que si la démo est chargée. | existantes |
| 8 | Intégrations, test de webhook | Sous « HTTP {{status}} en {{ms}} ms », la ligne de conseil en clair : 404 ou injoignable → `advice_notFound` ou `advice_unreachable` ; 401 ou 403 → `advice_refused` ; 5xx → `advice_server` ; délai dépassé → `advice_timeout` ; autre → `advice_other`. | `integrations.advice_*` existantes |

### Liste du n° 6 (nouvelles valeurs)

| Clé | FR | EN |
|---|---|---|
| `members.inv.long.failed` | L’invitation n’a pas pu être envoyée. Réessayez. | The invitation couldn’t be sent. Try again. |
| `editor.comments.errorSend` | **inchangée** : un bouton ou un lien « Réessayer » suit déjà le message (décision du 10/12) | — |
| `editor.html.error` | La page n’a pas pu être chargée. Réessayez. | The page couldn’t be loaded. Try again. |
| `editor.stepMenu.downloadFailed` | La capture n’a pas pu être téléchargée. Réessayez. | The capture couldn’t be downloaded. Try again. |
| `editor.image.error` | L’image n’a pas pu être ajoutée. Réessayez. | The image couldn’t be added. Try again. |
| `share.page.error` | La page n’a pas pu être enregistrée. Réessayez. | The page couldn’t be saved. Try again. |
| `analytics.adv.seg.error` | Le segment n’a pas pu être enregistré. Réessayez. | The segment couldn’t be saved. Try again. |
| `analytics.adv.al.error` | L’alerte n’a pas pu être enregistrée. Réessayez. | The alert couldn’t be saved. Try again. |
| `access.inv.linkError` | Le lien d’accès n’a pas pu être créé. Réessayez. | The access link couldn’t be created. Try again. |
| `export.errImageMp4` | La capture de l’étape {{n}} n’a pas pu être chargée : la vidéo n’a pas été créée. Réessayez. | Step {{n}}’s capture couldn’t be loaded, so the video wasn’t created. Try again. |
| `export.errStageHtml` | La page n’a pas pu être créée. Réessayez. | The page couldn’t be created. Try again. |
| `help.fb.error` | **inchangée** : un bouton ou un lien « Réessayer » suit déjà le message (décision du 10/12) | — |
| `integrations.slack.testKo` | Le test n’a pas pu être envoyé. Réessayez. | The test couldn’t be sent. Try again. |
| `glossary.importError` | Ce fichier n’a pas pu être lu. Vérifiez que c’est un fichier CSV. | This file couldn’t be read. Check that it’s a CSV file. |
| `console.loadError` | **inchangée** : un bouton ou un lien « Réessayer » suit déjà le message (décision du 10/12) | — |
| `console.err.generic` | L’action n’a pas pu être enregistrée. Réessayez. | The action couldn’t be saved. Try again. |
| `notifSettings.saveError` | Le réglage n’a pas pu être enregistré. Réessayez. | The setting couldn’t be saved. Try again. |
| `agent.act.error.generic` | La modification n’a pas pu être faite. Réessayez. | The change couldn’t be made. Try again. |
| `agent.act.error.VOICE_FAILED` | La voix off n’a pas pu être générée. Rien n’a été décompté. Réessayez. | The voice-over couldn’t be generated. Nothing was counted. Try again. |

`learners.loadError` est traité au n° 5.

**Précisions du 10/12 (questions du dev)** :
- **Pas de doublon « Réessayez. [Réessayer] »** : quand un bouton ou un lien « Réessayer » suit le message, la phrase « Réessayez. » n'est pas ajoutée. C'est le cas de `editor.comments.errorSend`, `help.fb.error` et `console.loadError`. Règle générale : le texte dit l'issue seulement si aucun bouton ne la porte.
- **`editor.html.error`** : ajouter `ai.retry` à côté du message, pour relancer la lecture de la page.
- **Agent** (`agent.act.error.generic`, `VOICE_FAILED`) : pas de bouton, puisque relancer l'outil seul touche au moteur de l'agent, hors ERR-01. La valeur avec « Réessayez. » est gardée : on refait la demande dans le composeur.
- Les autres écrans du n° 6 laissent l'action facile à refaire (bouton, menu ou interrupteur toujours là) : la valeur avec « Réessayez. » suffit, sans bouton ajouté.

### e2e du lot 2

- Utilisation : avec la lecture retenue 11 s, puis en échec, `LoadError` s'affiche.
- Apprenants : en échec, `LoadError` avec « Réessayer ».
- 390 px : une démo en échec montre `LoadError` et non l'avis « sur ordinateur ».
- Webhook : un test qui renvoie 404, 401, 500 ou dépasse le délai affiche la ligne de conseil correspondante.
- `i18n-check` : les 19 clés modifiées existent en FR et en EN.
