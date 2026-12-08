# Plan de rangement du code

> Date : 2 décembre 2026. Base : `main` `2d59e667`, après le chantier CSS de l'éditeur.
> Sources : `docs/tech/audit-architecture.md` (tableau récapitulatif et plan de migration), `docs/tech/plan-css.md`,
> `docs/tech/bilan-css-editeur.md`.
> Ce document est un plan. Il liste les chantiers dans l'ordre, leur durée estimée et les fichiers à geler pour le dev.

## 1. En bref

Le but : que l'équipe puisse travailler sans se marcher dessus. Quatre familles de chantiers, toutes sans changement
de comportement :

1. **CSS** : finir l'isolation des feuilles de style, zone par zone.
2. **Gros fichiers** : découper les fichiers de plus de 600 lignes.
3. **Accès aux données** : un module par zone pour les appels à Supabase.
4. **Divers** : dépendances entre dossiers, traductions, dépendances, tests, poids du dépôt.

Règle commune : un chantier ne contient aucune fonctionnalité, s'annule par `git revert`, et n'est intégré que si sa
preuve est faite et la CI de `main` verte. Une seule intégration à la fois.

## 2. Ce que chaque famille peut prouver

Le niveau de preuve n'est pas le même partout. Il faut le savoir avant de commencer.

| Famille | Preuve | Solidité |
|---|---|---|
| CSS | Instantané des styles calculés entre deux builds, ordre des règles vérifié, build identique quand c'est possible | Forte : tout l'écran est comparé |
| Gros fichiers | Typage, tests unitaires, e2e de la zone, et aucun changement dans le code déplacé (déplacement pur, un par commit) | Moyenne : ce que les tests n'exercent pas n'est pas prouvé |
| Accès aux données | Typage, e2e de la zone, mêmes requêtes envoyées (comparaison des appels reçus par le faux Supabase) | Moyenne à forte selon la zone |
| Divers | CI | Selon le point |

Conséquence : pour les gros fichiers, je ne fais que des déplacements de code à l'identique. Je ne réécris rien, même
quand le code s'y prête.

## 3. État mesuré

| Mesure | Valeur |
|---|---|
| Fichiers de code de plus de 600 lignes (hors tests et fichiers générés) | 37 |
| Les plus gros | `Player.tsx` 2 400, `LearnersPage.tsx` 1 891, `DemosPage.tsx` 1 678, `EditorPage.tsx` 1 590, `DistributeDialog.tsx` 1 511, `ExportDialog.tsx` 1 507, `SharePage.tsx` 1 415, `background.ts` 1 340 |
| Fichiers CSS de plus de 1 500 lignes | 5 : `player.css` 3 675, `maquette-ajouts.css` 3 180, `app.css` 2 904, `demos.css` 2 331, `inspector.css` 1 675 |
| Classes définies dans plusieurs fichiers (garde) | 266 |
| Fichiers de l'app qui appellent Supabase directement | 104, dont `settings` 20, `editor` 15, `share` 11, `demos` 10, `analytics` 10, `console` 9 |
| Fichiers `api.ts` de zone | 0 |
| Traductions de l'app | `fr.json` 339 Ko, `en.json` 306 Ko |
| Dossier `docs/` | 146 Mo, surtout des captures de recette |

## 4. Les chantiers, dans l'ordre

Les durées sont des journées d'agent, estimées. Le chantier de l'éditeur, prévu pour 4 jours, a tenu en une session :
ces chiffres sont donc des plafonds.

### Famille 1 : CSS

| N° | Chantier | Fichiers gelés pour le dev | Durée | Preuve |
|---|---|---|---|---|
| C0 | Instantané en CI sur les branches de chantier. Garde : l'adaptation locale d'une classe commune (`.cap-anim .help`) est permise quand le sélecteur commence par une classe de la zone. Règle écrite dans `CLAUDE.md` et `plan-css.md` | Aucun | 0,5 | Tests du garde ; la liste des écarts ne fait que baisser |
| C1 | Importer les trois feuilles « maquette » une seule fois | Les 8 fichiers qui les importent (une ligne chacun) | 0,5 | Instantané selon deux parcours |
| C2 | Z3 : répartir `styles/maquette-ajouts.css` dans les feuilles des écrans | `maquette-ajouts.css` et les feuilles d'arrivée, lot par lot | 1,5 | Instantané et ordre des règles, par lot |
| C3 | Z1 : découper `components/inspector/inspector.css` par composant | `inspector.css` | 0,5 | Build identique à l'octet |
| C4 | Z4 : `app.css`, séparer la coque des morceaux d'écrans | `app.css` | 1 | Instantané et ordre des règles |
| C5 | Z2 : `pages/demos/demos.css` | `demos.css`. **Zone en cours du dev (Nouvelle démo)** : à faire quand son lot est intégré | 1 | Idem |
| C6 | Z5 : `settings.css`, `integrations.css`, `share-dialog.css`, `present.css`, `console.css`, `learners.css`. **Écarté le 2 décembre** : voir 6 bis | Un fichier par lot | 2 | Idem |
| C7 | Z6 : lecteur, `player.css` et `center.css` | Les deux fichiers. **Le Centre de formation est en cours chez le dev** | 1,5 | Instantané étendu au lecteur |
| C8 | Z7 : `@layer` | Tous les CSS d'une application | 1 | Voir section 6 : je ne le recommande pas maintenant |

### Famille 2 : gros fichiers

Méthode : un déplacement par commit (un hook, un sous-composant ou un groupe de fonctions part dans son fichier), sans
modifier le code déplacé. Après chaque fichier : typage, tests unitaires, e2e de la zone.

| N° | Chantier | Fichiers gelés | Durée |
|---|---|---|---|
| G1 | Partage et export : `SharePage.tsx`, `DistributeDialog.tsx`, `ExportDialog.tsx`. **Fait le 2 décembre** (1 412 → 1 016, 1 507 → 394, 1 507 → 917 lignes) | `pages/share/`, `pages/export/` | 1,5 |
| G2 | Apprenants : `LearnersPage.tsx`, `PathsDialog.tsx`. **Fait le 2 décembre** pour `LearnersPage.tsx` (1 896 → 432 lignes) ; `PathsDialog.tsx` (628 lignes) est un seul composant, laissé tel quel | `pages/learners/` | 1 |
| G3 | Paramètres, analytics, console, présentateur : `Members.tsx`, `PublicPage.tsx`, `BrandSettings.tsx`, `AccessKeys.tsx`, `AnalyticsPage.tsx`, `ConsoleModels.tsx`, `ConsoleBacklog.tsx`, `PresenterPage.tsx`. **Fait le 2 décembre** pour `AnalyticsPage.tsx` (825 → 516), `ConsoleModels.tsx` (812 → 170), `ConsoleBacklog.tsx` (677 → 287) ; les fichiers des Paramètres sont déjà sous 600 lignes ; `PresenterPage.tsx` (757) est un seul composant, laissé tel quel | Le dossier du fichier en cours | 2 |
| G4 | Lecteur : `Player.tsx` (un hook par commit : voix, sous-titres, clavier, suivi), `Center.tsx`, `i18n.ts` | `apps/player/src/`. **Vidéo, zoom et Centre en cours chez le dev** | 2 |
| G5 | Éditeur : `EditorPage.tsx`, `useDemoEditor.ts`, `Canvas.tsx`, `StepList.tsx`, `SandboxPlan.tsx`, `CommentsPanel.tsx` | `pages/editor/`. **Vidéo et zoom en cours chez le dev** | 2,5 |
| G6 | Démos et Centre : `DemosPage.tsx`, `CenterSettings.tsx` | `pages/demos/`, `pages/center/`. **Zones en cours du dev** | 1,5 |
| G7 | Extension : `background.ts`, `popup/main.ts`, `html-review/main.ts`, `video-review/main.ts`, `review/main.ts`, `lib/i18n.ts` | `apps/extension/` | 2 |
| G8 | Paquets et fonctions : `manifest/src/index.ts`, `htmlFrame.ts`, `exports/layout.ts`, `core/agent/tools.ts`, `functions/ai/` | Le fichier en cours. **`agent/tools.ts` : agent A1-A4 en cours** | 1,5 |

`packages/ui/src/tokens.ts` (657 lignes) est une table de jetons : je ne le découpe pas.

### Famille 3 : accès aux données

Méthode : un fichier `api.ts` par zone. Les appels à Supabase d'une zone y sont déplacés tels quels, les composants
appellent ces fonctions. Pas de cache ni de nouvelle abstraction. Preuve : la liste des requêtes reçues par le faux
Supabase pendant les e2e de la zone est la même avant et après.

| N° | Zones | Durée |
|---|---|---|
| D1 | `learners`, `present`, `center`, `media`, `export` (peu de fichiers : mise au point de la méthode). **Fait le 2 décembre** : `learners` (`api.ts`, 30 appels), `present` (`api.ts`, 13 appels), `media` (`api.ts`, 1 appel) ; `center` (`api.ts`, 22 appels) ; `export` était déjà regroupé dans `exportData.ts` | 1 |
| D2 | `settings` (20 fichiers). **Fait le 3 décembre** : un `api.ts` par sous-dossier et un à la racine, 113 appels ; `integrations/webhooks.ts` et `team/invites.ts` étaient déjà des modules de données | 1,5 |
| D3 | `share`, `analytics`, `console`. **Fait le 3 décembre** : un `api.ts` par zone (`console` 28 appels, `analytics` 49, `share` 63), un commit par zone | 2 |
| D4 | `editor`, `demos`, `components` (après les lots du dev). **Fait le 7 décembre pour `editor` (100 appels), `demos` (48) et `demo` (2)** : un `api.ts` par zone. **`components/` fait le 7 décembre** : `components/api.ts` (18 appels), `media/api.ts` (8), `notifications/api.ts` (19) | 2 |
| D5 | Socle et écrans isolés : `auth`, `workspace`, `assistant`, `help`, `pages/auth`, premiers pas, désabonnement, écran de l'extension. **Fait le 7 décembre** : 7 modules, 41 appels | 1 |

Ces chantiers suivent les découpages de la famille 2 sur la même zone : on ne gèle chaque dossier qu'une fois.

**Intention (ajoutée le 2 décembre).** Le propriétaire prévoit de remplacer Supabase par une base PostgreSQL directe.
Chaque module de zone est donc écrit pour que ce remplacement ne touche que ces modules : aucun appel à Supabase ne
reste dans un composant. Un module par zone suffit, sans couche générique en plus.

### Famille 4 : divers

| N° | Chantier | Durée |
|---|---|---|
| A1 | Dépendances entre dossiers : casser les 2 boucles d'import, règle ESLint « `components/`, `lib/` et `help/` n'importent pas `pages/` » (audit 2.3) | 1 |
| A2 | Garde de dérive de `database.ts` par rapport aux migrations (dette du 2 décembre). **Fait le 2 décembre** | 0,5 |
| A3 | Garde des migrations destructrices ; test de parité des règles copiées dans les fonctions Edge (audit 6.5, 2.4). **Fait le 2 décembre** : `scripts/check-migrations-destructives.mjs` et `scripts/check-parite-regles.mjs` | 1 |
| A4 | Traductions : découper `fr.json` et `en.json` par zone (audit 3.3) | 1 |
| A5 | Tests : ESLint sur `e2e/`, garde du faux Supabase (audit 4.2, 6.3). **Fait le 3 décembre** : `pnpm lint` analyse les 244 scripts e2e ; `scripts/check-faux-supabase.mjs` dans `pnpm lint` et dans la CI. Le découpage du faux (3 800 lignes) reste à faire | 1 |
| A6 | Dépendances : mises à jour mineures et correctifs seulement (audit 4.1). **Fait le 3 décembre** : 8 dépendances ; les majeures, Playwright, Supabase et les zones de la webcam restent à faire (liste dans `decisions-autonomes.md`) | 0,5 |
| A7 | CI : cache Turbo, actions épinglées (audit 8.3, 4.3). **Fait le 2 décembre** pour `ci.yml` (empreintes, durées maximales) ; cache Turbo écarté, `deploy.yml` laissé au chef d'orchestre | 0,5 |
| S1 | Sécurité : revue des 7 fonctions Edge sans jeton, tests de refus manquants (audit 7.3). **Placé en tête, à la demande du chef d'orchestre.** Résultat : `docs/tech/securite-fonctions-edge.md` | 0,5 |
| S2 | Sortir la logique de `track` et `open-demo` dans un fichier testable, puis tests de refus. **Fait le 2 décembre** | 1 |
| S3 | E-mails : un seul envoi dans `_shared` (trois copies aujourd'hui : `notify-email`, `access-email`, `invite-email`), pour changer de fournisseur en un endroit | 0,5 |
| A8 | Classes CSS mortes repérées par le chantier (5 dans l'éditeur) : suppression, avec preuve par l'instantané | 0,5 |

**Total estimé** : environ 35 journées d'agent au plafond. Au rythme constaté sur l'éditeur, nettement moins.

## 5. Ordre de passage et coordination

Le dev travaille sur Nouvelle démo, le Centre de formation, la vidéo, le zoom et l'agent A1-A4. Ces zones passent en
dernier, ou sur gel demandé au chef d'orchestre.

1. **Sans gêne pour le dev, tout de suite** : C0, C1, C2, C3, C4, puis A1, A2, A3.
2. **Zones calmes** : G1, G2, G3 avec D1, D2, D3 ; C6 ; G7 ; A4 à A8.
3. **Zones du dev, après ses lots** : C5, C7, G4, G5, G6, G8, D4.

Chaque chantier est envoyé au chef d'orchestre avec son SHA, sa preuve et les fichiers à geler pour le suivant. Je
n'envoie le suivant qu'après une CI verte de `main`.

## 6. Ce que je ne fais pas sans décision du propriétaire

| Sujet | Pourquoi une décision | Ma recommandation |
|---|---|---|
| Lecteur sur une origine séparée (audit 7.1) | Change les adresses publiques ; il faut un domaine | Le faire, avec redirection des anciens liens, quand le domaine est choisi |
| CSP stricte sur l'app (audit 7.2) | Peut bloquer des scripts ou des intégrations en production | Commencer par une CSP en mode « rapport seulement », décider au vu des rapports |
| Réécrire l'historique git pour alléger le dépôt (audit 1.3) | Casse les clones et les branches de toutes les sessions | Ne pas le faire. Sortir les futures captures du dépôt suffit |
| Sortir les captures de recette de `docs/` | Elles servent de preuve à l'UX | À décider avec l'UX : un stockage à part, avec les liens gardés dans les recettes |
| `@layer` (Z7) | Change l'ordre de priorité de toute une application d'un coup | Attendre la fin des chantiers CSS ; peut-être inutile |
| Mises à jour majeures de dépendances | Risque de changement de comportement | Une par une, chacune dans son lot |
| Fonctions Edge sans jeton, CORS (audit 7.3) | Restreindre le CORS peut casser une intégration cliente | Faire le tableau et les tests de refus ; ne restreindre qu'après accord |
| `maquette.css` qui n'est plus la sortie de son générateur | Touche le circuit de l'UX | Voir `docs/tech/dettes.md` |

### À faire lors de la migration d'infrastructure

Le propriétaire prévoit un vrai nom de domaine, une base PostgreSQL directe à la place de Supabase, et Azure pour les
e-mails à la place de Brevo. Tout ce qui en dépend est reporté à ce moment-là : lecteur sur une origine séparée, CSP
stricte liée aux domaines, CORS restreint à des origines fixes, secret dédié pour les liens d'accès. Les chantiers
D1 à D5 (accès aux données) et S3 (envoi des e-mails) préparent cette migration.

## 6 bis. Constats faits en cours de route (2 décembre)

- **C3 abandonné** : découper `inspector.css` donne un build identique, mais ajoute 23 écarts au garde sans rien
  isoler (un seul composant derrière ce fichier).
- **C2 et C4 rapportent peu** : sur 608 blocs de `maquette-ajouts.css`, 15 pouvaient rejoindre sans risque la feuille
  de leur classe (fait) ; pour `app.css`, 3 sur 470 (non fait). Les feuilles des écrans sont chargées à la demande,
  ces deux fichiers partout : déplacer une règle peut la faire manquer sur un écran.
- **C6 écarté** : ces cinq feuilles portent 38 des 239 classes en écart (settings 16, share-dialog 11, learners 7,
  present 4, console 0), presque toutes partagées avec `maquette-ajouts.css` et `app.css`. Même blocage que C2 et
  C4 : à reprendre avec l'UX, écran par écran.
- **G1 attend** le lot du dev sur `DistributeDialog` ; **C6 et G3 attendent** son lot sur les Paramètres.

## 6 ter. 8 décembre : tout le CSS d'`apps/web` rangé d'un coup (décision D17)

Le propriétaire a mis l'équipe en pause pour ranger d'un coup toutes les feuilles de plus de 600 lignes. C2, C3, C4,
C5 et C6 sont donc faits, autrement que prévu : on ne déplace plus les règles vers les feuilles des écrans (ce qui
butait sur les feuilles chargées à la demande), on découpe chaque feuille sur place, en familles, derrière un
sommaire d'`@import` qui garde l'ordre prouvé.

- 18 feuilles découpées, un commit chacune ; la plus longue feuille d'`apps/web` fait 565 lignes.
- Le garde refuse désormais une feuille de plus de 600 lignes, une règle hors de la feuille de sa famille, et une
  classe stylée que le code ne pose pas.
- Mode d'emploi : `docs/tech/css-ou-ranger.md`. Outils et preuves : `docs/tech/chantier-css/tout/README.md`.
- C7 fait le même jour : `player.css`, `center.css` du lecteur et `packages/ui/src/base.css`. Restent trois feuilles
  de l'extension, gelées par le garde : découpes prêtes, à poser par une session autorisée à écrire dans l'extension.

## 7. Fin du rangement

Un bilan global, `docs/tech/bilan-rangement.md` : ce qui est fait, les mesures avant et après, ce qui reste et
pourquoi, et les décisions en attente.
