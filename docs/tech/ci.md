# CI : comment elle est organisée

Fichier : `.github/workflows/ci.yml`. Mesures et raisons : `docs/tech/audit-architecture.md`, axe 8.

## Les tâches

| Tâche | Contenu | Durée mesurée |
|---|---|---|
| Lint, types, tests, build | Prettier, scripts de garde, `turbo run lint typecheck test build`, poids du lecteur (`check-poids-lecteur.mjs`), tests Deno | environ 2 min 30 |
| Secrets | gitleaks sur tout l'historique | 30 s |
| Migrations SQL + pgTAP | migrations rejouées deux fois, puis tests, puis `database.ts` comparé au schéma obtenu (`scripts/check-db-types.mjs` : noms, types des colonnes de Row, Insert, arguments des fonctions) | 1 min 30 |
| Accessibilité et e2e de l'app | 11 parts en parallèle (voir plus bas) | environ 17 min 30 par part (calculé le 26 décembre) |
| E2E publication | éditeur vers lecteur | 2 à 4 min |
| Pages vivantes | les six e2e `vivant-*` sur Firefox et sur WebKit (moteur de Safari), une machine chacun ; ces navigateurs ne sont installés que là | environ 3 min |
| Instantané des styles | branches `claude/chantier*` et `claude/rangement*` seulement : styles calculés du build de la branche comparés à ceux de son point de départ sur `main` (`e2e/styles-instantane.cjs`) | 12 min 30 (mesuré le 2 décembre) |
| E2E extension | 3 parts en parallèle (voir plus bas) : manifeste figé, banc de capture, e2e de l'extension | environ 14 min par part (calculé le 26 décembre) |

Durée totale mesurée sur la CI `46765430009` du 1ᵉʳ décembre 2026 : 20 minutes, contre 1 h 50 avant.

La suite complète tourne à chaque push, sur toutes les branches, puis une fois chaque nuit.

À part, `e2e-complet.yml` tourne chaque nuit et à la demande. Il ne compte pas pour la mise en ligne. Sa tâche
`e2e-lent` passe les e2e de l'app avec un faux serveur retardé de 800 ms (`scripts/e2e-lent.sh`), en 4 parts de 80 min
au plus.

## Les 11 parts de la tâche « Accessibilité et e2e de l'app »

Avant, cette tâche enchaînait 116 étapes sur une seule machine : 1 h 50. Les mêmes étapes sont
maintenant réparties sur 11 machines (matrice `shard: [1..11]`). Chaque étape porte le numéro de sa
part dans sa condition :

```yaml
- name: Nom de l'étape
  if: ${{ !cancelled() && matrix.shard == 3 }}
  run: cd apps/web && node e2e/mon-test.e2e.cjs
```

- La répartition équilibre les durées mesurées sur la CI verte `51925538661` du 26 décembre 2026 : environ
  990 secondes de tests par part, plus 1 minute d'installation. Avec 8 parts, la même charge (3 h de tests) ferait
  au mieux 24 minutes par part : d'où 11 parts depuis cette date.
- Une CI demande 20 machines en même temps (11 parts de l'app, 3 de l'extension, 6 autres tâches). L'offre gratuite de GitHub en donne 20 : deux CI lancées ensemble s'attendent en
  partie. C'est la raison de ne pas ajouter d'autres parts sans besoin.
- Le test des espacements (19 minutes à lui seul) est lancé en deux étapes, `WIDTHS=1440` et
  `WIDTHS=390`. Les deux réunies contrôlent exactement ce que l'étape unique contrôlait.
- `!cancelled()` remplace `always()` : une étape en échec n'empêche pas les suivantes, mais une CI
  annulée s'arrête tout de suite.
- `fail-fast: false` : une part en échec n'arrête pas les autres. La CI donne la liste complète.
- Le rapport axe-core (`a11y-report`) est publié par la part qui lance l'audit.

### Ajouter une étape

1. Écrire l'étape dans la tâche `a11y`, avec `if: ${{ !cancelled() && matrix.shard == N }}`.
2. Choisir pour N la part la plus courte de la dernière CI verte (durées visibles dans l'onglet
   Actions).
3. Lancer `pnpm check:workflows` et `pnpm format:check`.

Une étape sans numéro de part tournerait sur les 11 machines : ne jamais l'oublier. Un numéro absent de la matrice est refusé
par `pnpm check:workflows` : l'étape ne tournerait jamais.

### Installer un navigateur

Toujours par `bash scripts/ci-navigateur.sh chromium` (ou `firefox`, `webkit`) : 3 minutes au plus par essai, trois essais.
Un téléchargement bloqué usait sinon la limite de la tâche.

### Rééquilibrer

Si une part dépasse 20 minutes, déplacer une ou deux de ses étapes vers la part la plus courte en
changeant leur numéro. Si un seul test dépasse 10 minutes, le lancer en plusieurs étapes (par thème
ou par largeur). N'ajouter une part que si la charge totale, divisée par le nombre de parts, dépasse elle-même 18 minutes.

## Les 3 parts de la tâche « E2E extension »

Avant le 26 décembre, cette tâche enchaînait ses 82 étapes sur une seule machine : 28 min 36, la plus longue de la
CI. Les mêmes étapes, dans le même ordre, sont réparties sur 3 machines (matrice `shard: [1, 2, 3]`), comme pour l'app.
La troisième part date de la version 0.4.24 de l'extension, dont le test du popup au zoom dure 6 minutes.

- Part 1 : manifeste figé, banc de la capture HTML, puis les e2e jusqu’à « Démarrage sans barre », et quatre e2e qui ouvrent l’éditeur à son adresse par défaut (servie par l’étape « L60 lot B »). Part 2 : la suite,
  dont les trois reconstructions de l'extension (canal de l'app, outil de débogage, boutique). Part 3 : sept e2e
  qui n'ont besoin que de la construction des tests et du faux Supabase (accessibilité, lisibilité des masques sur
  les captures et en vidéo, page aux styles forts, vidéo abandonnée, images clés, popup au zoom).
- L'installation et l'étape « Extension construite pour les tests et faux Supabase » tournent dans les trois parts.
  La construction n'est pas partagée par un fichier déposé : elle dure 6 secondes, alors qu'une tâche de construction
  à part ferait attendre les trois parts et ajouterait une machine.
- Durées prévues d'après la CI verte du 26 décembre (`45094746a`, 15 min 51 et 16 min 50 à deux parts) : environ
  12 min, 14 min 30 et 14 min pour les parts 1, 2 et 3, installation comprise.
- Nouvelle étape : `if: ${{ !cancelled() && matrix.shard == N }}`, dans la part la plus courte. Un e2e qui ouvre
  l'éditeur sur le faux serveur (`e2e/build-app-url.cjs`) va en part 2, après « Extension reconstruite pour les
  tests ». Un test du banc (`e2e/banc/`) va en part 1, où tourne le serveur du banc.
- Si une part dépasse 20 minutes : déplacer des étapes vers la plus courte. Pas de quatrième part : les 20 machines
  de l'offre gratuite sont toutes prises. Un e2e sans éditeur ni banc va en part 3 ou en part 1.

## Annulation des CI dépassées

Un commit plus récent sur la même branche annule la CI en cours, sur `main` aussi. Seul le dernier
commit est déployé : une CI annulée a la conclusion « cancelled », et `deploy.yml` ne déploie que sur
« success ». La CI de nuit et la CI d'un push sont dans deux groupes différents et ne s'annulent pas.

Conséquence à connaître : si des commits arrivent sur `main` toutes les dix minutes, aucun n'est
déployé avant que le dernier ait fini sa CI. Intégrer par lots.

## Règle : `main` rouge, on s'arrête

Voir `CLAUDE.md` et `docs/tech/deploiement.md`.

## Actions épinglées et durées maximales

Dans `ci.yml`, chaque action est appelée par l'empreinte de son commit, avec la version en commentaire
(`actions/checkout@11d5960a… # v4.4.0`). Une étiquette comme `@v4` peut être déplacée par son auteur ; une
empreinte, non. Pour mettre une action à jour : lire la nouvelle empreinte avec
`git ls-remote https://github.com/<auteur>/<action> 'refs/tags/v<version>^{}' 'refs/tags/v<version>'`
(la ligne `^{}` quand elle existe, sinon l'autre), puis remplacer l'empreinte et le commentaire partout.

Chaque tâche a une durée maximale (`timeout-minutes`), environ quatre fois sa durée habituelle : une tâche bloquée
s'arrête seule au lieu d'occuper un exécuteur pendant six heures.

Le téléchargement du dépôt (`actions/checkout`) s'est déjà bloqué plus de dix minutes chez GitHub. Dans `ci.yml`,
`e2e-complet.yml` et `extension.yml`, chaque tâche lui laisse 2 minutes (4 avec tout l'historique), puis fait un
second essai avec le même délai. Le premier essai ne rend pas la tâche rouge ; le second, si. Ces deux étapes sont
répétées dans chaque tâche : une action commune du dépôt ne peut pas servir avant que le dépôt soit téléchargé. Une
nouvelle tâche les reprend telles quelles.

Les trois autres workflows gardent leurs étiquettes : `deploy.yml` n'est modifié que par le chef d'orchestre.
Le cache de Turbo n'est pas branché : la tâche « Lint, types, tests, build » dure deux minutes, le gain serait
faible (audit 8.3).


## Régénérer `database.ts` (types de la base)

Dans une session avec Docker (démon lancé : `dockerd` en arrière-plan) :

```bash
npx -y supabase@3.2.0 start -x gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,edge-runtime,logflare,vector,supavisor,studio
npx -y supabase@3.2.0 gen types typescript --local --schema public > /tmp/database.gen.ts
npx prettier --stdin-filepath packages/supabase-types/src/x.ts < /tmp/database.gen.ts > packages/supabase-types/src/database.ts
npx -y supabase@3.2.0 stop --no-backup
```

La version de la CLI est celle du déploiement (`deploy.yml`). Prettier est appelé sous un autre nom de fichier :
`database.ts` est exclu du formatage (`.prettierignore`). Ensuite : `turbo run typecheck` et la garde
`scripts/check-db-types.mjs` (job « Migrations SQL + pgTAP »).

## Pages capturées : ce que l'extension envoie, contre la vraie base

Le faux serveur de l'extension n'applique pas les contraintes de la base. `scripts/build-extension-html-meta.mjs` fait tourner le
vrai code d'envoi de l'extension et en tire le test pgTAP `supabase/tests/extension_html_meta.test.sql` : démo Sandbox
(`sandbox_ok`), pages et liens hors limites (`html_meta_ok`).

- Lint rouge (« n'est plus à jour ») : l'extension écrit autre chose dans `html_meta` ou `sandbox`. Relancer le script, puis les tests pgTAP.
- Lint rouge (« ne répond pas comme la base ») : `apps/web/e2e/_formes-base.cjs`, qui fait refuser ces formes au faux Supabase de
  l'app (code 23514), et la liste des cas limites du script ne disent plus la même chose. Une règle changée par une migration se
  change aussi dans ce fichier.
- pgTAP rouge : la base refuse cette valeur. Il faut une migration, en ligne **avant** la diffusion de l'extension.
