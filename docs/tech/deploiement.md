# Déploiement FlowDSIML (GitHub + Supabase)

Ce document décrit la mise en production : base de données, Edge Functions, front (app + player) sur GitHub Pages, extension Chrome. **Aucune valeur secrète ne figure dans le dépôt.**

## 1. Vue d'ensemble

| Élément | Où | Déployé par |
|---|---|---|
| Schéma SQL, RLS, RPC, buckets, pg_cron | Supabase `ffzlhlxfratcbitkuvli` | `.github/workflows/deploy.yml`, job `supabase` (`supabase db push`) |
| Edge Function `track` | Supabase | même job (`supabase functions deploy`) |
| App (éditeur, dashboard) | GitHub Pages `/<repo>/` | job `pages` |
| Player public | GitHub Pages `/<repo>/player/` | job `pages` |
| Extension Chrome (.zip) | artefact GitHub Actions → Chrome Web Store (manuel) | `.github/workflows/extension.yml` (tag `ext-v*`) |

Le workflow `Deploy` se lance tout seul après une CI réussie sur `main`, ou à la main (*Actions → Deploy → Run workflow*). L'option « skip_database » permet de ne redéployer que le front.

### Garde : pas de mise en ligne sans CI verte

- **Lancement automatique** : `Deploy` ne part que si la CI du commit a la conclusion « success ». Une CI rouge ou annulée ne déploie rien.
- **Lancement à la main** : la tâche `garde` interroge l'API GitHub (jeton du workflow, lecture seule) et cherche une CI réussie sur le commit exact. Sans CI verte, le déploiement est refusé avant toute étape Supabase ou Pages.
- **Lancement automatique (après une CI verte de main)** : la tâche `garde` vérifie aussi que le commit est encore la tête de `main`. Sinon, rien n'est mis en ligne : la CI du commit plus récent s'en chargera. Sans ce contrôle, une CI lente (celle de nuit, par exemple) finie après un commit plus récent remettait l'ancien commit en ligne, front et fonctions Edge.
- **Urgence** : cocher `force` au lancement. Le déploiement part sans CI verte, et le résumé du run l'écrit en toutes lettres (commit, compte qui a lancé). Chaque usage de `force` se note dans `docs/tech/decisions-autonomes.md`, avec la raison.
- La CI dure 15 à 20 minutes (voir `docs/tech/ci.md`) : attendre son résultat est la règle, `force` l'exception.

### Règle : `main` rouge, on s'arrête

Une CI rouge sur `main` bloque la mise en ligne automatique. Tant qu'elle est rouge :

1. aucun nouveau lot n'est intégré sur `main` ;
2. le lead identifie l'étape rouge (onglet Actions, ou `docs/tech/ci-etapes-rouges.md` si elle est connue) et la transmet au dev ;
3. le dev la corrige avant de reprendre son lot ; un test ne se désactive pas pour passer ;
4. le lot suivant n'est intégré qu'une fois la CI revenue au vert.

La règle vaut aussi pour le contrôle de nuit : une nuit rouge se traite le lendemain matin, avant le premier lot.

## 2. Secrets et variables GitHub Actions

À créer dans *Settings → Secrets and variables → Actions*. Les secrets du job `supabase` vont de préférence dans l'**environnement `production`** (*Settings → Environments*), avec une règle d'approbation.

### Secrets (valeurs confidentielles)

| Nom | Où l'obtenir | Utilisé par |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → *Account → Access Tokens* (jeton personnel d'un membre du projet) | CLI : `link`, `db push`, `functions deploy` |
| `SUPABASE_DB_PASSWORD` | *Project Settings → Database → Database password* (le réinitialiser si inconnu) | `db push` |

### Variables (non secrètes)

| Nom | Valeur | Utilisé par |
|---|---|---|
| `SUPABASE_PROJECT_REF` | `ffzlhlxfratcbitkuvli` | job `supabase` |
| `VITE_SUPABASE_URL` | `https://ffzlhlxfratcbitkuvli.supabase.co` | builds web, player, extension |
| `VITE_SUPABASE_ANON_KEY` | *Project Settings → API → anon / publishable key*. Publique par conception, car la sécurité repose sur RLS | builds web, player, extension |
| `SITE_URL` *(optionnel)* | URL publique de l'app si domaine perso, ex. `https://app.exemple.com` | job `pages`, extension |
| `BASE_PATH` *(optionnel)* | `/` avec un domaine perso (défaut : `/<repo>/`) | job `pages` |
| `VITE_SUPPORT_EMAIL` *(optionnel)* | Adresse du bouton « Nous contacter » (page Plans) ; bouton masqué si vide | job `pages` |
| `VITE_PLAYER_URL` *(optionnel)* | URL du player si elle est séparée de l'app (recommandé avant la bêta) | job `pages` |

**Ne jamais** mettre la clé `service_role` dans GitHub ni dans le front. Les Edge Functions la reçoivent automatiquement de Supabase (`SUPABASE_SERVICE_ROLE_KEY`).

### Secrets des Edge Functions (côté Supabase)

Aucun n'est nécessaire au MVP. Ils seront à ajouter plus tard via `supabase secrets set NOM=valeur` (ou *Edge Functions → Secrets*) :

| Nom | Quand |
|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | intégration du paiement |
| `AI_API_KEY` | V2 : génération de textes, traductions |
| `AGENT_RUN_SECRET` | assistant agent (AGENT-01, fonction `ai`) : **obligatoire** avant de l'activer. Valeur aléatoire d'au moins 16 caractères (32 conseillés). Sans elle, la tâche `agent` répond 503 et rien ne part vers un modèle. |
| `AGENT_FAKE_PROVIDER` | `1` seulement pour une recette sans clé de modèle ; **jamais en production** |
| `SMTP_*` | si une fonction envoie des emails elle-même (sinon, SMTP configuré dans Supabase Auth) |
| `ACCESS_SIGNING_SECRET` | secret dédié à la signature des liens d'accès par e-mail et des clés de comptage du débit (`access-email`, `open-demo`, `open-center`). Facultatif : sans lui, ces fonctions utilisent la clé de service, comme avant. |
| `ACCESS_SIGNING_LEGACY_UNTIL` | date de fin de la transition (ISO, ex. `2027-01-20T00:00:00Z`), à poser en même temps qu'`ACCESS_SIGNING_SECRET` |

#### Poser le secret de signature dédié

1. Générer sur votre ordinateur une valeur d'au moins 32 caractères (`openssl rand -base64 48`). Ne la collez jamais dans une conversation, un ticket ou le dépôt.
2. Supabase › *Edge Functions › Secrets* : ajouter `ACCESS_SIGNING_SECRET` (la valeur) et `ACCESS_SIGNING_LEGACY_UNTIL` (date du jour + 8 jours, format ISO : un lien vit 7 jours, plus 1 jour de marge).
3. Redéployer `access-email`, `open-demo` et `open-center`, ou attendre le prochain déploiement.
4. Pendant la transition, les nouveaux liens sont signés avec le secret et les anciens restent acceptés. Après la date, seuls les nouveaux le sont. Laisser la date en place : sans elle, l'ancienne clé serait de nouveau acceptée.
5. Effet ponctuel : les compteurs anti-abus par IP repartent de zéro.
6. Ne jamais changer `ACCESS_SIGNING_SECRET` sans refaire cette marche.

## 3. Première mise en production (checklist)

1. **Supabase, Auth** (*Authentication → URL Configuration*) :
   - Site URL : `https://sabir-art.github.io/FlowDSIML/` (ou le domaine perso) ; **déjà configuré** ;
   - Redirect URLs : la même URL suivie de `**`, et `http://localhost:5173/**` pour le dev.
2. **Supabase, Auth → Providers** : Email activé, confirmation d'email activée. Google est optionnel (client OAuth Google requis).
3. **Supabase, SMTP** (*Authentication → Emails → SMTP Settings*) : **obligatoire avant la bêta**. Le SMTP intégré n'envoie qu'aux membres de l'équipe du projet, avec un débit très faible.
4. **GitHub Pages** : *Settings → Pages → Build and deployment → Source : GitHub Actions*.
5. **Secrets et variables** du §2.
6. **Branche `main`** : la créer à partir de la branche d'intégration validée, puis pousser. Le workflow `Deploy` :
   - affiche les migrations (`--dry-run`) puis les applique ;
   - déploie la fonction `track`, sans JWT (`supabase/config.toml`) ;
   - construit et publie l'app et le player.
7. **Vérifications** :
   - inscription, puis email reçu, puis création d'un workspace ;
   - capture avec l'extension (chargée non empaquetée), édition, publication ;
   - ouverture du lien public ; les vues apparaissent dans Analytics.

### Migrations : règles

- Uniquement additives et idempotentes (`create … if not exists`, `create or replace`). **Aucun `drop` de données.**
- Testées en CI sur un Postgres 16 vierge, avec deux passages pour vérifier l'idempotence, plus pgTAP (`supabase/tests`).
- Pour régénérer les types après une migration : `pnpm db:types` (CLI Supabase connectée), puis commiter `packages/supabase-types/src/database.ts`.

## 4. Extension Chrome

- **Développement** : `pnpm --filter @flowdsiml/extension build`, puis `chrome://extensions` → mode développeur → « Charger l'extension non empaquetée » → `apps/extension/.output/chrome-mv3`.
- **Publication** : pousser un tag `ext-vX.Y.Z`. Le workflow `Extension` produit le `.zip` (artefact), qui est ensuite téléversé à la main dans le tableau de bord Chrome Web Store. Il faut :
  - un compte développeur (frais d'inscription uniques) ;
  - une politique de confidentialité publique ;
  - la justification des permissions. `<all_urls>` sert à réinjecter l'enregistreur après une navigation ; la revue sera plus longue.

## 5. Limites connues de l'hébergement GitHub Pages

- **Même origine pour l'app et le player** (`sabir-art.github.io`). Le player, embarqué chez des tiers, partage l'origine de la session de l'éditeur. Parades en place :
  - le player ne lit jamais la session ;
  - tout le texte utilisateur passe par un rendu échappé ;
  - aucun HTML capturé n'est exécuté.

  **Avant la bêta** : un domaine perso avec `app.` et `play.` (variables `SITE_URL` et `VITE_PLAYER_URL`), ou le player publié depuis une organisation GitHub distincte.
- **Pas d'en-têtes HTTP** (CSP, `frame-ancestors`) sur Pages. La liste des sites autorisés à intégrer une démo est vérifiée par le player : c'est une protection contournable.
- **Pas de rendu serveur.** Les liens de démo ne génèrent pas d'aperçu Open Graph spécifique.

## 6. Retour arrière

- **Front** : relancer `Deploy` (option `skip_database`) sur un commit antérieur, ou rétablir un déploiement précédent dans *Settings → Pages*.
- **Démo publiée** : chaque publication crée un manifeste versionné (`published/<demo>/v<n>.json`). Republier remet `latest.json` à jour.
- **Base** : pas de retour automatique. Toute correction se fait par une nouvelle migration additive.
