# Carte du projet (architecture réelle)

À jour au 1ᵉʳ décembre 2026. Ce document décrit le code tel qu'il est. L'analyse d'avant-projet est
dans `architecture.md` ; les mesures et les chantiers proposés sont dans `audit-architecture.md`.

## Le produit en une phrase

L'extension capture un parcours dans une application web ; l'app permet de l'éditer et de le
publier ; le lecteur public le rejoue ; Supabase stocke, protège et sert les données.

```
 apps/extension ──► Supabase (stockage, base) ◄──► apps/web (éditeur, partage, analytics)
                          │
                          └──► manifeste publié ──► apps/player (lecteur public)
```

## Applications

| Dossier | Rôle | Technique | Entrées |
|---|---|---|---|
| `apps/web` | App des membres : démos, éditeur, partage, exports, analytics, apprenants, centre de formation, paramètres, console | React 19, Vite, react-router (HashRouter), i18next | `src/main.tsx`, routes dans `src/App.tsx` |
| `apps/player` | Lecteur public : démo guidée, page HTML capturée, vidéo, quiz, centre de formation, page publique | Preact, Vite | `src/main.tsx`, `src/Player.tsx` |
| `apps/extension` | Capture : captures d'écran, HTML, vidéo ; vérification avant l'envoi | WXT, Manifest V3, sans framework | `entrypoints/background.ts`, `entrypoints/popup`, `entrypoints/*-review` |

### Rangement de `apps/web/src`

| Dossier | Contenu |
|---|---|
| `pages/<zone>/` | Une fonctionnalité par dossier : `editor`, `demos`, `share`, `export`, `analytics`, `learners`, `center`, `present`, `settings`, `console`, `auth`, `media`, `extension`, `demo` |
| `pages/editor/<sous-fonction>/` | `voice`, `comments`, `html`, `video`, `quiz`, `images`, `capture`, `vars`, `styles`, `panels`, `presence`, `ab`, `data`, `format` |
| `components/` | Composants partagés de l'app (`Toast`, `Menu`, `ConfirmDialog`, `Layout`, `inspector/`, `notifications/`, `ai/`) |
| `lib/` | Fonctions techniques et pures (`supabase.ts`, `errors.ts`, `useAction.ts`, `format.ts`, `publish.ts`) |
| `help/`, `aide/` | Aide intégrée et ses articles |
| `auth/`, `workspace/` | Session et espace courant |
| `styles/` | Feuilles communes : `maquette.css` et `maquette-peau.css` (générées), `maquette-ajouts.css` |
| `locales/` | Textes français et anglais |
| `../e2e/` | Tests de bout en bout (scripts Node avec Playwright, faux Supabase) |

## Paquets

| Paquet | Rôle | Dépend de |
|---|---|---|
| `packages/manifest` | Schéma Zod du manifeste publié : contrat entre l'éditeur, le lecteur et les fonctions | rien |
| `packages/core` | Logique pure : variables, texte riche sûr, données personnelles, nettoyage du HTML, rôles, plans ; `agent/` : outils de l'assistant | rien |
| `packages/ui` | Jetons de design (`tokens.ts` génère `tokens.css`) et composants de base `fd-*` | rien |
| `packages/player-core` | Rendu partagé entre l'éditeur et le lecteur : cadre HTML isolé, animations, recadrage | `manifest` |
| `packages/exports` | PDF, GIF, MP4, version accessible, parties pures du paquet SCORM (`scorm.ts`) | `manifest`, `core` |
| `packages/orb` | Moteur de l'orbe, repris tel quel de la maquette | rien |
| `packages/supabase-types` | Types de la base, générés | rien |

Règle : les applications importent les paquets, jamais l'inverse.

## Supabase

| Dossier | Contenu |
|---|---|
| `supabase/migrations/` | Schéma, RLS, fonctions RPC, stockage, tâches planifiées. Historique : la version en vigueur d'une fonction est dans la dernière migration qui la définit |
| `supabase/functions/` | 13 fonctions Edge (Deno) : `ai`, `api`, `exports`, `media`, `html-ingest`, `html-recheck`, `open-demo`, `open-center`, `track`, `access-email`, `invite-email`, `notify-email`, `webhooks-dispatch` ; commun dans `_shared/`. Fichiers générés : `_shared/exports/exports.gen.js`, copie groupée de `packages/exports`, et `_shared/exports/offline.gen.js`, lecteur hors ligne compilé (`scripts/build-exports-server.mjs`, ne pas éditer à la main) |
| `supabase/tests/` | Tests pgTAP ; `tests/local/run.sh` rejoue les migrations deux fois puis lance les tests |
| `supabase/config.toml` | Réglages, dont `verify_jwt` par fonction |

## Outillage

| Élément | Rôle |
|---|---|
| `scripts/check-*.mjs` | Scripts de garde lancés par `pnpm lint` et la CI |
| `scripts/build-*.mjs`, `maquette-css.py` | Générateurs (pages légales, base d'aide, CSS des maquettes) |
| `.github/workflows/ci.yml` | CI, décrite dans `ci.md` |
| `.github/workflows/deploy.yml` | Mise en ligne, décrite dans `deploiement.md` |
| `.github/workflows/e2e-complet.yml` | Tous les e2e de l'app, chaque nuit |
| `.github/workflows/extension.yml` | Archive de l'extension pour la boutique |

## Documentation

| Dossier | Contenu |
|---|---|
| `docs/ux/` | Specs, maquettes, textes : propriété de l'UX (index : `docs/ux/SOURCES.md`) |
| `docs/tech/` | Notes techniques par sujet, dettes, décisions prises en autonomie, audit |
| `docs/DECISIONS.md` | Décisions du client |
