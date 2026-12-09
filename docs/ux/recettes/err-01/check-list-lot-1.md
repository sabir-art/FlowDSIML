# Recette ERR-01, lot 1 : check-list

Spec : `../../specs/err-01-erreurs-chargement.md` (f80de1f1). Faux Supabase et données fictives (Acme, example.com) uniquement.

## Comment injecter l'échec

Dans Playwright, après `install(page, seed())` :

```js
// panne : une lecture répond 500
await page.route(PATTERN, (r) => r.fulfill({ status: 500, contentType: 'application/json',
  body: JSON.stringify({ message: 'internal server error', code: 'XX000' }) }));
// délai : la lecture est retenue 12 s, puis passe (chargement long, puis réussite)
await page.route(PATTERN, async (r) => { await new Promise((ok) => setTimeout(ok, 12000)); await r.fallback(); });
```

`PATTERN` est l'expression de la colonne « Lecture à faire tomber ». Les lectures ont été relevées sur l'app à 9c374d1b.

Chaque ligne se teste **4 fois** : 1 440 et 390 px, en clair et en sombre. Les cases **communes** valent pour toutes les lignes.

## Cases communes (chaque ligne, chaque passe)

- [ ] Aucun état vide (« Ajoutez votre premier… », « Aucun… pour l'instant », « 0 », « Pas encore de données ») tant que la lecture n'a pas réussi.
- [ ] `LoadError` affiché, avec `role="alert"` (une seule fois dans l'arbre) et le focus sur son titre.
- [ ] Titre `loading.pageError` (« Impossible de charger cette page ») ou titre dédié, corps `loading.errorBody`, et bouton « Réessayer ».
- [ ] « Réessayer », quand la panne est levée : le vrai contenu s'affiche, et le focus va au premier élément utile, jamais sur la page.
- [ ] Le texte « internal server error » ou « XX000 » n'apparaît nulle part.
- [ ] À 390 px : pas de défilement horizontal, et le bouton est entier et atteignable.
- [ ] En sombre : `LoadError` lisible, contrastes identiques à ceux de Démos.
- [ ] **Délai de 12 s** : squelette pendant l'attente (pas de valeurs par défaut, pas de contrôle modifiable), puis le vrai contenu, sans saut du focus.

## Lot 1, par écran

| # | Écran (route) | Lecture à faire tomber | Résultat attendu | Cases propres |
|---|---|---|---|---|
| 1.1 | Paramètres › Général `/#/settings/workspace` | `**/rest/v1/demos*` en HEAD et `**/rest/v1/leads*` en HEAD (chiffres de la zone de danger) | Le formulaire est normal. Dans la zone de danger, « Réessayer » remplace les chiffres. | [ ] « Supprimer l'espace » reste possible ; la confirmation ne cite ni « 0 » ni de chiffre manquant. [ ] Panne de `**/rest/v1/workspaces*` : toute l'app affiche « Impossible de charger votre espace » (déjà le cas), et aucun champ n'apparaît. |
| 1.2a | Paramètres › Sécurité, carte Règles de partage `/#/settings/security` | `**/rest/v1/share_rules*` | Squelette pendant le délai. En panne, `LoadError` **dans la carte**. | [ ] Aucune case ni liste modifiable dans la carte. [ ] La carte Captures HTML reste utilisable. [ ] « Enregistrer » n'envoie que Captures HTML (vérifier la requête). [ ] **Délai** : une modification faite pendant l'attente est impossible, car il n'y a aucun contrôle. |
| 1.2b | Sécurité, carte Captures HTML | la lecture du réglage dans `**/rest/v1/workspaces*` (GET propre à la page, après le chargement de l'espace) | Même règle, par carte. | [ ] Les deux cartes en panne : ni « Enregistrer » ni « Annuler » dans la barre. |
| 1.3 | Paramètres › Notifications `/#/settings/notifications` | `**/rest/v1/notification_settings*` et `**/rest/v1/notification_mutes*` | `LoadError` à la place du tableau et de « Démos coupées ». | [ ] Aucun interrupteur visible, ni activé par défaut. [ ] Jamais « Aucune démo coupée. » en panne. |
| 1.4 | Paramètres › Assistance IA `/#/settings/ai` | `**/rest/v1/rpc/ai_status*` | `ai.settings.loadError` (« Le réglage n'a pas pu être chargé. Rechargez la page. ») en `role="alert"`. | [ ] Aucun interrupteur « Activer l'Assistance IA » affiché désactivé. [ ] Aucune case de fonction. |
| 1.5 | Centre de formation › Adresse `/#/center` | `**/rest/v1/rpc/center_slug_available*`, après la saisie d'une adresse | `center.slugCheckError` (« La disponibilité n'a pas pu être vérifiée. Réessayez. »), en `role="status"`, avec l'icône `info`. | [ ] Jamais « Cette adresse est déjà prise. » en panne. [ ] Bordure normale du champ, sans l'icône d'erreur. [ ] « Publier le centre » est possible. [ ] Même contrôle sur Page publique `/#/settings/brand/page`, si la vérification passe par le même chemin. |
| 1.6a | Analytics, vue d'ensemble `/#/analytics` | `**/rest/v1/rpc/workspace_analytics*` et `**/rest/v1/rpc/analytics_series*` | `LoadError` à la place des indicateurs et des graphiques. Les filtres restent visibles. | [ ] Jamais « 0 » ni « Pas encore de données » en panne. |
| 1.6b | Analytics › Leads `/#/analytics?tab=leads` | `**/rest/v1/rpc/workspace_leads*` | `LoadError` à la place de la liste. | [ ] Jamais « Aucun lead pour l'instant ». |
| 1.6c | Paramètres › Équipe `/#/settings/members` | `**/rest/v1/rpc/list_members*` et `**/rest/v1/invitations*` | `LoadError` à la place du tableau. « Inviter » reste actif. | [ ] Jamais « 0 membre ». |
| 1.6d | Glossaire `/#/settings/glossary` | `**/rest/v1/glossary_terms*` | `LoadError`. « Ajouter un terme » et « Importer un CSV » sont en `aria-disabled` jusqu'au chargement. | [ ] Jamais « Ajoutez votre premier terme ». |
| 1.6e | Variables `/#/settings/variables` | `**/rest/v1/variables*` | `LoadError`. « Nouvelle variable » est en `aria-disabled`. | [ ] Jamais « Créez votre première variable ». |
| 1.6f | Étiquettes `/#/settings/tags` | `**/rest/v1/tags*` | `LoadError`. « Nouvelle étiquette » est en `aria-disabled`. | [ ] Jamais « Créez votre première étiquette ». |
| 1.6g | Clés d'accès `/#/settings/keys` | `**/rest/v1/api_keys*` | `LoadError`. « Créer une clé » est en `aria-disabled`. | [ ] Jamais « Aucune clé pour l'instant ». La section « Utiliser l'API » peut rester. |
| 1.6h | Médiathèque `/#/media` | `**/rest/v1/media_files*` | `LoadError` à la place de la grille. « Importer… » reste actif. | [ ] Jamais « La médiathèque est vide » ni « Importer votre premier fichier ». |
| 1.6i | Centre › Formations visibles `/#/center` | `**/rest/v1/paths*` et `**/rest/v1/path_modules*` | `LoadError` dans la carte. Le reste suit 1.1. | [ ] Jamais « Aucune formation à afficher » ni « Aucune formation pour le moment » dans l'aperçu. |
| 1.7 | Message de secours (toute action) | Une écriture qui répond 500 avec un message inconnu, par exemple créer une étiquette avec `**/rest/v1/tags*` en POST, ou ajouter un accès dans Partager › Accès | « L'action n'a pas pu aboutir. Réessayez dans un instant. » | [ ] Pas de `{{message}}` brut. [ ] Le message brut est présent dans la console. [ ] Tags, Partager › Accès et l'e-mail d'accès passent par `errorMessage()`. |

## Contre-épreuve

- [ ] Avec un espace **vide** (réponses réussies et vides), chaque écran ci-dessus montre bien son **état vide** EMPTY-01, et pas `LoadError`.
- [ ] Les e2e du dev (lot 1) sont verts. Sur le code d'avant, ils sont rouges pour 1.2, 1.4, 1.5 et 1.6.

## Outils de recette (UX)

`$S/err/probe.cjs`, avec les modes `erreur` et `vide`, et `$S/err/reads.cjs` (relevé des lectures par écran), dans le bloc-notes de la session UX. Ils seront relancés tels quels à la livraison.
