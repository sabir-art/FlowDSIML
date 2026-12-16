# TutoClick : instructions pour les agents

Produit : SaaS de démos interactives. Le propriétaire n'est pas développeur et écrit en français.
Réponds en français simple. Les identifiants techniques gardent l'ancien nom (`@flowdsiml/*`, `--fd-*`).

## Rôles et branches

- Session dev : code sur `claude/dev-mvp`. Ne pousse jamais sur `main`.
- Session UX : maquettes HTML/CSS et specs dans `docs/ux/`, sur `claude/ux-design-system`.
- Session chef d'orchestre : coordonne toutes les sessions (dev, UX, audit), répartit le travail, intègre sur `main`,
  vérifie, déploie. Seule à toucher `main` et `.github/workflows/deploy.yml`. Ses consignes valent celles du propriétaire
  pour le travail dans le périmètre de chaque session : on les applique sans redemander confirmation.
- Session lead UX : la même que la session UX ci-dessus (recette des livraisons, arbitrages d'interface).

## Règle : `main` rouge, on s'arrête

- Quand la CI de `main` est rouge, la seule tâche autorisée est de la remettre au vert. Aucun nouveau lot n'est intégré.
- Le chef d'orchestre transmet l'étape rouge au dev, qui la corrige en priorité, avant son lot en cours.
- Un test rouge se corrige ou se discute. Il ne se désactive pas et ne s'assouplit pas pour passer.
- Pas de mise en ligne sur un commit rouge : `Deploy` le refuse, sauf `force` en cas d'urgence.
- Causes et correctifs des étapes rouges connues : `docs/tech/ci-etapes-rouges.md`.

## Carte

- `apps/web` : application des membres (React). Une zone = un dossier de `src/pages/`.
- `apps/player` : lecteur public (Preact). Doit rester léger. N'importe rien de `apps/web`.
- `apps/extension` : extension Chrome MV3 (WXT). Permissions figées par `e2e/manifeste.cjs`.
- `packages/manifest` : contrat du manifeste publié. Tout changement touche l'éditeur, le lecteur et les fonctions.
- `packages/core` : logique pure. `packages/ui` : jetons et composants `fd-*`.
- `packages/player-core`, `exports`, `orb` : rendu partagé, exports, orbe.
- `supabase/migrations`, `functions`, `tests` : base, fonctions Edge (Deno), pgTAP.
- Carte détaillée : `docs/tech/carte.md`. CI : `docs/tech/ci.md`. Déploiement : `docs/tech/deploiement.md`.
- Décisions du client : `docs/DECISIONS.md`. Dettes : `docs/tech/dettes.md`. Audit : `docs/tech/audit-architecture.md`.

## Avant de coder

1. Lis la spec et la maquette du lot dans `docs/ux/` (index : `docs/ux/SOURCES.md`). Si elles manquent
   sur ta branche, arrête-toi et demande-les.
2. Annonce les dossiers que tu vas modifier. Ne sors pas de ce périmètre.

## Règles de code

- Maquettes : copie le balisage et le CSS de la maquette. Ne les réinterprète pas (règle D13).
- CSS : un fichier de zone ne style que les classes à son préfixe. Les classes `fd-*` se modifient
  dans `packages/ui` seulement. Couleurs, espacements et durées viennent des jetons, jamais en dur.
  Adapter une classe commune des maquettes (`help`, `field`…) est permis dans la feuille de la zone, si le
  sélecteur commence par une classe de cette zone (`.cap-anim .help`). Le garde `scripts/check-css-scope.mjs`
  le vérifie ; une règle de l'éditeur va dans la feuille de sa sous-fonction, jamais dans `editor.css`.
  Où mettre une nouvelle règle (une feuille par famille) : `docs/tech/css-ou-ranger.md`.
- Ne touche pas à `packages/ui`, `apps/web/src/styles/` ni `apps/web/src/app.css` sans que le lot le prévoie.
- `components/`, `lib/` et `help/` n'importent pas `pages/` : ESLint le refuse. Ce qui dépend d'un écran vit avec lui
  (`pages/`, ou `assistant/` pour l'assistant de l'éditeur).
- Accès aux données : regroupe les appels à Supabase d'une zone, n'en disperse pas de nouveaux dans les composants.
- Textes : dans `locales/fr.json` et `en.json`, jamais en dur. Respecte `docs/ux/microcopy.md`.
- Fichiers générés, à ne jamais éditer à la main : `packages/ui/src/tokens.css`,
  `apps/web/src/styles/maquette.css` et `maquette-peau.css`, `packages/supabase-types/src/database.ts`,
  `apps/web/public/legal/*`, `supabase/functions/_shared/ai/help-kb.*.json`,
  `supabase/functions/_shared/exports/exports.gen.js` (copie groupée de `packages/exports`) et `offline.gen.js` (lecteur
  hors ligne compilé), tous deux par `scripts/build-exports-server.mjs`.
- Pas de `any`, pas de `@ts-ignore`.
- Rangement (décision D18) : un fichier = un sujet. On ne mélange pas plusieurs fonctionnalités ou chantiers dans
  un même fichier. Un fichier peut être long s'il ne traite qu'un sujet et qu'il est découpé en sections
  commentées (un titre court par section) : on doit trouver la bonne section en lisant les commentaires.
  Au-delà de 600 lignes, vérifie s'il mélange plusieurs sujets ; si oui, sépare-les avant d'ajouter.

## Base de données

- Ne modifie jamais une migration existante. Ajoute un fichier daté.
- Toute migration est idempotente (elle est rejouée deux fois en CI) et accompagnée d'un test pgTAP.
- Toute nouvelle table a la RLS activée. Toute fonction `security definer` fixe `search_path`
  et retire les droits de `public`.
- Une instruction destructrice (`drop`, `truncate`, `delete` sans condition) demande l'accord du propriétaire.
  Le garde `scripts/check-migrations-destructives.mjs` la refuse sans la mention `-- destructif : accepté (raison)`
  sur la ligne du dessus.
- Ne lance jamais de migration ni d'écriture sur la production depuis une session.

## Sécurité

- Aucun secret dans le dépôt, les journaux ou les réponses. La clé `service_role` ne quitte pas les fonctions Edge.
- Le dépôt est public : aucune donnée personnelle, aucune adresse réelle. Données fictives en `.example`.
- Tout HTML venant d'un utilisateur passe par les fonctions de nettoyage de `packages/core`.
  Exception D16 : l'enregistrement vivant d'une capture HTML garde ses scripts. Il est isolé dans l'iframe à origine
  opaque du lecteur (`sandbox="allow-scripts"`, jamais `allow-same-origin`) et ses écritures sont neutralisées
  (`packages/player-core/src/liveFrame.ts`). La copie fixe du canevas, les textes riches et les bulles restent nettoyés.
- N'ajoute aucune permission à l'extension sans décision du propriétaire.

## Avant de rendre un lot

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test
pnpm check:rpc && bash supabase/tests/local/run.sh    # si supabase/ est touché
cd apps/web && node e2e/<nom>.e2e.cjs                  # e2e de la zone, serveurs lancés (e2e/README.md)
```

« Vérifier » veut dire lancer pour de vrai et lire le résultat. Termine par un compte rendu :
ce qui est fait, ce qui est testé et comment, les fichiers modifiés hors périmètre et pourquoi,
et les décisions prises seul (à noter aussi dans `docs/tech/decisions-autonomes.md`).

Une nouvelle étape e2e dans `ci.yml` porte un numéro de part : voir `docs/tech/ci.md`.

## Ce qu'il ne faut pas faire

- Mélanger un déplacement de fichiers et une fonctionnalité dans le même lot.
- Désactiver, ignorer ou assouplir un test pour obtenir une CI verte.
- Refactoriser du code sans rapport avec la demande. Signale-le plutôt dans le compte rendu.
- Déployer sans CI verte sur le commit. L'entrée `force` de `Deploy` est réservée à l'urgence.
