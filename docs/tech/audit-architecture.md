# Audit d'architecture de TutoClick

> Date : 1ᵉʳ décembre 2026. Branche auditée : `main`, commit `5510b5b`.
> Audit en lecture seule : aucun fichier de code n'a été modifié, aucune migration n'a été lancée, aucun appel en écriture n'a été fait vers Supabase ou la production.
> Ce document est le seul fichier créé. Il ne contient ni secret ni donnée personnelle.

## Comment lire ce document

Chaque constat porte une étiquette :

- **[Mesuré]** : le chiffre vient d'une commande lancée sur le dépôt ou de l'API GitHub (durées de CI). La méthode est décrite en annexe A.
- **[Opinion]** : c'est un jugement d'architecte, à discuter.
- **[Hypothèse]** : un point que je n'ai pas pu vérifier depuis le dépôt. Les hypothèses sont regroupées en annexe B.

Les priorités vont de P0 (à faire tout de suite) à P2 (quand l'occasion se présente). L'effort va de S (moins d'une demi-journée d'agent) à M (un à deux jours) et L (plus de deux jours).

---

## 1. Synthèse

### Le verdict en trois phrases

Le socle est sain : la structure en monorepo est bonne, le code est typé strictement, presque sans duplication, la base de données est sérieusement protégée et très bien testée. La difficulté ne vient pas d'une mauvaise architecture, elle vient de la vitesse : le projet a pris environ 250 000 lignes en quinze jours, et trois choses n'ont pas suivi, à savoir les feuilles de style, la chaîne de contrôle (CI) et la documentation destinée aux agents. Il ne faut donc rien reconstruire ; il faut poser quelques garde-fous et découper une poignée de très gros fichiers, par petites étapes.

### Les dix points les plus importants

1. **La branche `main` est rouge et le déploiement contourne la CI.** Sur les 100 dernières CI de `main`, 34 seulement sont vertes, et les 8 dernières ont échoué. Le 1ᵉʳ décembre, trois déploiements ont été lancés à la main à la seconde même du push, sans attendre la CI. Le contrôle existe, mais il ne protège plus la production. (P0)
2. **La CI dure 1 h 50 à cause d'un seul job.** Le job d'accessibilité enchaîne 116 étapes en série pendant 110 à 122 minutes. Les cinq autres jobs durent entre 26 secondes et 6 minutes. Neuf étapes pèsent à elles seules 74 % du temps. En les répartissant sur plusieurs machines en parallèle, on garde exactement les mêmes contrôles en 15 à 20 minutes environ. (P0)
3. **Le contrôle complet de nuit échoue depuis au moins dix nuits de suite,** et personne ne le lit. Un contrôle toujours rouge ne signale plus rien. (P0)
4. **Il n'existe aucun fichier d'instructions pour les agents** (`CLAUDE.md`), et la carte du projet est périmée : le README oublie trois paquets, et `docs/tech/architecture.md` décrit le projet tel qu'il était imaginé avant d'écrire le code. Chaque session d'agent redécouvre donc le dépôt. (P0, effort faible)
5. **Les maquettes et les specs de l'UX ne sont pas sur `main`.** Elles vivent sur une branche qui a 383 commits d'avance et 1 301 de retard. `main` contient 37 specs, la branche UX en contient 118. Le développeur code donc d'après des fichiers qu'il n'a pas sous les yeux : c'est la première cause de « réinterprétation » des maquettes. (P1)
6. **Toutes les feuilles de style sont globales.** 44 000 lignes de CSS, 3 715 classes, dont 429 sont stylées dans plusieurs fichiers à la fois. Rien n'empêche la feuille d'un écran de modifier un autre écran : c'est la cause mécanique des refontes qui cassent les écrans voisins. (P1)
7. **Quelques fichiers concentrent trop de choses.** La feuille de l'éditeur fait 5 290 lignes et contient les styles de sous-fonctions qui ont déjà leur propre dossier. Le composant du lecteur est une seule fonction de 1 641 lignes avec 76 « hooks ». (P1)
8. **L'accès aux données est dispersé dans l'interface.** 636 appels à Supabase sont écrits dans 109 fichiers, dont 88 composants d'écran. Changer une fonction de la base oblige à chercher partout. (P1, progressif)
9. **La sécurité de la base est un point fort, mais deux réglages du front sont à revoir.** L'app et le lecteur public sont servis par défaut depuis la même origine, et l'app n'a pas de politique CSP. (P1, dépend d'une décision sur le nom de domaine)
10. **Le dépôt pèse 124 Mo, dont 105 Mo d'images de preuve dans `docs/`.** Cela ralentit chaque clonage par un agent et chaque job de CI. (P2)

### Ce qui est bien fait et qu'il faut garder

- Le découpage en applications et paquets, et le sens des dépendances entre eux : aucun paquet ne dépend d'une application, et il n'y a aucune boucle entre paquets.
- Le typage strict (une seule occurrence de `any` dans tout le code), l'absence de `TODO` oubliés, et une duplication de code de 0,1 %.
- La base : toutes les tables exposées ont la RLS, les 460 fonctions privilégiées fixent leur `search_path`, les migrations sont rejouées deux fois à chaque CI, et 107 fichiers de tests pgTAP les couvrent.
- L'extension : permissions minimales, accès aux sites facultatif, manifeste figé par un test.
- Les petits scripts de garde (`scripts/check-*.mjs`), les jetons de design générés depuis une source unique, la recherche de secrets sur tout l'historique, le journal des décisions et la liste des dettes.

### Gains rapides (chacun en moins d'une demi-journée)

| Gain rapide | Effet attendu |
|---|---|
| Ajouter `CLAUDE.md` à la racine (proposition en section 7) | Chaque agent démarre avec les règles et la carte du projet |
| Exiger une CI verte avant un déploiement manuel | La production ne peut plus recevoir un commit non vérifié |
| Répartir le job d'accessibilité sur 6 à 8 machines | CI en 15 à 20 minutes au lieu de 1 h 50 |
| Annuler les CI devenues inutiles sur `main` quand un commit plus récent arrive | Moins de 2 h d'attente par lot au lieu de 6 h pour trois push rapprochés |
| Corriger les trois étapes rouges et adopter la règle « main rouge, on s'arrête » | La CI redevient un signal fiable |
| Mettre à jour la section « Structure » du README | La carte correspond au terrain |

---

## 2. Le projet en chiffres [Mesuré]

| Zone | Contenu | Taille |
|---|---|---|
| `apps/web/src` | Application (React 19, Vite 7) | 235 fichiers `.tsx` (70 000 lignes), 195 `.ts` (16 000), 48 `.css` (32 000) |
| `apps/web/e2e` | Tests de bout en bout (scripts Node, Playwright) | 199 fichiers, 55 000 lignes |
| `apps/player` | Lecteur public (Preact) | 11 700 lignes de code, 5 000 de CSS |
| `apps/extension` | Extension Chrome MV3 (WXT) | 15 300 lignes de code, 10 000 lignes de tests e2e |
| `packages/*` | 7 paquets (`core`, `ui`, `orb`, `manifest`, `player-core`, `exports`, `supabase-types`) | environ 15 000 lignes |
| `supabase/functions` | 12 fonctions Edge (Deno) | 10 000 lignes |
| `supabase/migrations` | 135 migrations en 15 jours | 24 700 lignes de SQL |
| `supabase/tests` | 107 fichiers pgTAP | 9 700 lignes |
| `docs/` | Specs, maquettes, preuves | 889 fichiers, 105 Mo |
| Dépôt entier | 2 404 fichiers suivis | 124 Mo |

Les 14 plus gros fichiers de code :

| Lignes | Fichier |
|---:|---|
| 5 290 | `apps/web/src/pages/editor/editor.css` |
| 3 779 | `apps/web/e2e/fake-supabase.cjs` |
| 3 675 | `apps/player/src/player.css` |
| 3 180 | `apps/web/src/styles/maquette-ajouts.css` |
| 2 904 | `apps/web/src/app.css` |
| 2 423 | `apps/player/src/Player.tsx` |
| 2 331 | `apps/web/src/pages/demos/demos.css` |
| 1 891 | `apps/web/src/pages/learners/LearnersPage.tsx` |
| 1 694 | `apps/web/src/pages/demos/DemosPage.tsx` |
| 1 664 | `supabase/migrations/20261122100000_acces_dossiers.sql` |
| 1 586 | `apps/web/src/pages/editor/EditorPage.tsx` |
| 1 511 | `apps/web/src/pages/share/DistributeDialog.tsx` |
| 1 507 | `apps/web/src/pages/export/ExportDialog.tsx` |
| 1 334 | `apps/extension/entrypoints/background.ts` |

---

## 3. Analyse détaillée par axe

### Axe 1. Architecture et organisation globale

#### Ce qui est bien fait

- **Le sens des dépendances est propre.** [Mesuré] Les applications importent les paquets, jamais l'inverse. Entre paquets, seuls `exports` et `player-core` dépendent de `manifest` et de `core`. Il n'y a aucune boucle entre paquets.
- **Le contrat central est au bon endroit.** `packages/manifest` porte le schéma du manifeste publié, partagé par l'éditeur, le lecteur et les fonctions. C'est la bonne colonne vertébrale.
- **L'app web est déjà rangée par fonctionnalité.** `apps/web/src/pages/` contient un dossier par zone (`editor`, `share`, `settings`, `analytics`, `learners`, etc.), et l'éditeur a des sous-dossiers par sous-fonction (`voice`, `comments`, `html`, `video`, `quiz`, etc.). Il faut garder ce rangement.
- **Les pages sont chargées à la demande.** `apps/web/src/App.tsx` charge chaque page au moment où elle est ouverte.

#### Problème 1.1. Quelques fichiers concentrent trop de responsabilités

- **État actuel.** [Mesuré] Dans `apps/player/src/Player.tsx`, la fonction `Player` commence à la ligne 169 et s'étend sur 1 641 lignes ; le fichier compte 76 appels de hooks. `apps/web/src/pages/editor/EditorPage.tsx` fait 1 586 lignes pour 3 fonctions et 39 hooks, et importe 64 fichiers. `apps/extension/entrypoints/background.ts` fait 1 334 lignes et 42 fonctions.
- **Limite.** Un agent doit lire tout le fichier pour modifier un détail, et chaque modification risque de toucher un état voisin. Le dépôt compte 83 désactivations de la règle `react-hooks/exhaustive-deps`, ce qui est le symptôme habituel de composants trop gros.
- **Solution recommandée.** Extraire, une par une, des unités déjà délimitées : pour le lecteur, la voix, les sous-titres, la navigation au clavier et le suivi d'audience deviennent chacun un hook dans son fichier ; pour l'éditeur, même chose pour la sauvegarde, la présence et les raccourcis ; pour le service worker de l'extension, un fichier par type de capture (captures d'écran, HTML, vidéo). Une extraction par lot, sans changer le comportement.
- **Bénéfice.** Des fichiers de 200 à 400 lignes, qu'un agent lit en entier et modifie sans effet de bord.
- **Priorité P1, effort M par fichier, risque moyen.** Le risque est maîtrisé par les e2e existants du lecteur et de l'éditeur. Ne pas le faire pendant la refonte visuelle des panneaux de l'inspecteur.

#### Problème 1.2. La feuille de style de l'éditeur est un fourre-tout

- **État actuel.** [Mesuré] `apps/web/src/pages/editor/editor.css` fait 5 290 lignes, 541 classes et environ 140 sections. Les préfixes de classes montrent qu'elle contient les styles de sous-fonctions qui ont pourtant leur dossier : 49 classes `cm-` (commentaires), 39 `vo-` (voix), 35 `canvas-`, 15 `crop-`, 15 `cap-` (capture), 12 `blurm-` (flou). Sur ses 541 classes, 132 sont aussi stylées dans un autre fichier.
- **Limite.** Toute modification visuelle de l'éditeur passe par ce fichier. Deux agents qui travaillent sur deux sous-fonctions se marchent dessus, et la revue d'un diff est difficile.
- **Solution recommandée.** Découper mécaniquement le fichier par préfixe, en plaçant chaque morceau à côté de son composant (`comments/comments.css`, `voice/voice.css`, etc.), et en gardant l'ordre exact des règles grâce à un fichier d'index qui importe les morceaux dans l'ordre d'origine. C'est un déplacement, pas une réécriture : le CSS produit doit être identique.
- **Bénéfice.** Le style d'une sous-fonction se trouve à côté de son code. Les conflits entre agents diminuent.
- **Priorité P1, effort M, risque faible** si l'ordre est conservé. Vérification : comparer le CSS construit avant et après, et lancer les e2e de l'éditeur. À faire après la fusion de la refonte de l'inspecteur.

#### Problème 1.3. Le dépôt contient 105 Mo d'images de preuve

- **État actuel.** [Mesuré] `docs/tech/conformite` contient 399 images, `docs/ux/recette` 96, `docs/tech/captures` 84, `docs/tech/recettes` 48.
- **Limite.** Chaque session d'agent et chaque job de CI clone ces images. Elles grossiront à chaque recette, et l'historique Git ne les oublie jamais.
- **Solution recommandée.** Publier les preuves comme artefacts de CI (conservés 90 jours) ou sur une branche dédiée sans historique commun, et ne garder sur `main` que le rapport en texte avec un lien.
- **Bénéfice.** Clonage plus rapide, dépôt lisible.
- **Priorité P2, effort S, risque faible.** L'historique existant garde son poids ; le gain porte sur la croissance future.

### Axe 2. Modularité

#### Ce qui est bien fait

- [Mesuré] Le graphe des imports (645 fichiers hors tests e2e) ne contient que 2 boucles, toutes deux petites.
- [Mesuré] Les imports entre zones de `pages/` sont peu nombreux : une quarantaine au total, par exemple 5 de `editor` vers `share` et 4 de `settings` vers `editor`.

#### Problème 2.1. Les feuilles de style sont globales et se chevauchent

- **État actuel.** [Mesuré] 72 fichiers CSS, 44 000 lignes, aucun module CSS, aucun `@layer`, aucun `@scope`. Sur 3 715 classes distinctes, 429 sont stylées dans plus d'un fichier, dont 75 dans quatre fichiers ou plus. Exemples dans l'app web : `fd-btn` est stylée dans 15 fichiers, `fd-input` dans 13, `btn` dans 10, `field` dans 10. Les composants de `packages/ui/src/controls.css` sont re-stylés par `pages/demos/demos.css` (20 classes) et par `components/toolbar/toolbar.css` (9 classes).
- **Limite.** Le résultat visuel d'un écran dépend de l'ordre de chargement des feuilles et de la spécificité des sélecteurs, pas d'une règle écrite. Corriger un bouton dans un écran peut le changer dans un autre. Le fichier `apps/web/src/styles/maquette.css` en porte la trace à la ligne 17 : un lien violet sur fond violet, invisible, corrigé après un signalement client.
- **Solution recommandée, en trois temps.**
  1. Poser une règle simple : un fichier CSS de fonctionnalité ne style que les classes qui portent son préfixe ; les composants partagés (`fd-*`) ne sont modifiés que dans `packages/ui` ou par une variante déclarée (`fd-btn--compact`).
  2. Faire respecter la règle par un script de garde, `scripts/check-css-scope.mjs`, dans l'esprit des scripts existants. Il part d'une liste des 429 écarts actuels et refuse seulement les nouveaux : la liste ne peut que diminuer.
  3. Plus tard, déclarer l'ordre des couches avec `@layer` (jetons, base, maquette, application, fonctionnalité), pour que la priorité ne dépende plus de l'ordre des imports.
- **Bénéfice.** Une refonte visuelle ne peut plus toucher un autre écran sans que la CI le dise.
- **Priorité P1, effort S pour le script, M pour résorber la liste, L pour `@layer`.** Risque faible pour les deux premiers temps. Le passage à `@layer` change la cascade : il doit être fait d'un bloc par application, avec une comparaison visuelle de tous les écrans.

#### Problème 2.2. Trois feuilles « maquette » importées de huit endroits

- **État actuel.** [Mesuré] `maquette.css` (1 375 lignes) est générée depuis les maquettes par `scripts/maquette-css.py` : c'est un bon principe. Mais `maquette-ajouts.css`, dont la première ligne dit « Garder minimal », fait 3 180 lignes, soit 2,3 fois la feuille générée. Ces feuilles et `maquette-peau.css` sont importées ensemble depuis 8 fichiers différents (`Toast.tsx`, `AnalyticsPage.tsx`, `AuthLayout.tsx`, `DemoViewShell.tsx`, `EditorPage.tsx`, `SettingsShell.tsx`, etc.).
- **Limite.** La feuille d'ajouts est devenue une seconde feuille globale, écrite à la main, qui redéfinit 37 classes de la feuille générée. On ne sait plus ce qui vient de la maquette et ce qui a été ajouté.
- **Solution recommandée.** Importer ces trois feuilles une seule fois, dans `main.tsx`. Répartir progressivement `maquette-ajouts.css` : ce qui concerne un écran va dans la feuille de cet écran, ce qui manque à la maquette remonte à l'UX pour être ajouté à la source.
- **Bénéfice.** Une seule origine pour le style commun, et un chemin clair pour corriger une maquette.
- **Priorité P1, effort S pour l'import unique, M pour la répartition, risque faible.**

#### Problème 2.3. Du code partagé dépend de l'éditeur

- **État actuel.** [Mesuré] 13 imports vont des dossiers partagés vers `pages/`. `components/ai/*` importe `pages/editor/useDemoEditor.ts` et `pages/editor/types.ts` (7 imports). `lib/publish.ts` importe `pages/editor/images/layers.ts`. `components/Layout.tsx` et `help/HelpDrawer.tsx` importent `pages/console/platform.ts`. `pages/editor/types.ts` est importé par 64 fichiers, dont des fichiers de `share`, `settings` et `present`. Les deux boucles sont `components/ai/AiChart.tsx` avec `pages/editor/html/ChartFields.tsx`, et trois fichiers de `pages/console/`.
- **Limite.** Le dossier `components/ai` n'est pas réutilisable : c'est en réalité une partie de l'éditeur. Avec l'agent assistant prévu, ce nœud va grossir.
- **Solution recommandée.** Créer une zone `apps/web/src/assistant/` pour l'assistant et l'agent, qui dépend de l'éditeur de façon assumée. Déplacer les types du modèle de démo utilisés partout (`pages/editor/types.ts`) vers `apps/web/src/lib/demoModel.ts` ou vers `packages/manifest`. Déplacer `platform.ts` et `layers.ts` dans `lib/`. Ajouter ensuite une règle ESLint (`no-restricted-imports`) : `components/`, `lib/`, `help/` n'importent jamais `pages/`.
- **Bénéfice.** La règle « le partagé ne connaît pas les écrans » devient vérifiable par la CI, et l'agent assistant a une place nette.
- **Priorité P1, effort M, risque faible** (déplacements de fichiers vérifiés par le typage).

#### Problème 2.4. Copies de logique entre le front et les fonctions Edge

- **État actuel.** [Mesuré] `supabase/functions/ai/lib.ts` (ligne 69) contient une copie du détecteur de données personnelles de `packages/core/src/pii.ts`. `supabase/functions/html-ingest/security.ts` (lignes 2 et 51) réécrit les règles de `packages/core/src/htmlSanitize.ts`. Les gabarits d'e-mail se répètent entre `invite-email/mail.ts`, `access-email/mail.ts` et `notify-email/lib.ts`.
- **Limite.** Deux versions d'une règle de sécurité peuvent diverger sans bruit.
- **Solution recommandée.** Ne pas chercher à partager le code entre Node et Deno. Écrire plutôt un test de parité : un même jeu d'exemples est passé aux deux versions, et le résultat doit être identique. Regrouper les morceaux communs des e-mails dans `supabase/functions/_shared/`.
- **Bénéfice.** La divergence devient impossible sans que la CI échoue.
- **Priorité P1, effort S, risque faible.** [Hypothèse] Je n'ai pas vérifié si un tel test de parité existe déjà pour l'une des deux copies.

### Axe 3. Maintenabilité et évolutivité

#### Ce qui est bien fait

- [Mesuré] La duplication est très faible : 0,1 % des lignes de code source et 1,1 % des lignes de tests e2e se trouvent dans un bloc de dix lignes répété ailleurs.
- [Mesuré] Le code contient une seule occurrence de `any`, aucune de `@ts-ignore`, aucun `TODO` ni `FIXME`.
- Les dettes sont tenues dans `docs/tech/dettes.md`, avec leur date et leur remède, et les décisions prises seul par le développeur sont notées dans `docs/tech/decisions-autonomes.md`.

#### Problème 3.1. L'accès aux données est dispersé dans les composants

- **État actuel.** [Mesuré] 636 appels à Supabase (`.from(`, `.rpc(`, stockage, fonctions) sont répartis dans 109 fichiers, dont 88 fichiers `.tsx`. Les zones les plus chargées sont `pages/settings` (124 appels) et `pages/editor` (120). L'app appelle 136 fonctions RPC différentes, dont 29 depuis plusieurs endroits.
- **Limite.** Quand une fonction de la base change de signature, il faut retrouver tous ses appels dans des écrans. Le typage de `packages/supabase-types` attrape les erreurs de noms, mais pas les différences de traitement des erreurs ou de mise en forme d'un écran à l'autre.
- **Solution recommandée.** Un fichier `api.ts` par zone (`pages/settings/api.ts`, `pages/share/api.ts`, etc.), qui contient de simples fonctions asynchrones nommées. Les composants appellent ces fonctions et n'importent plus `lib/supabase`. Pas de couche « dépôt » générique ni de bibliothèque de cache supplémentaire : le besoin actuel ne le justifie pas. La migration se fait zone par zone, quand une zone est touchée par un lot.
- **Bénéfice.** Pour savoir ce qu'une zone lit et écrit, on ouvre un fichier. Les tests unitaires d'un écran peuvent remplacer ce fichier par un faux.
- **Priorité P1, effort M par zone, risque faible à moyen.** Commencer par une petite zone (`pages/learners`, 30 appels) pour roder le modèle.

#### Problème 3.2. Les noms des tests suivent les lots, pas les fonctionnalités

- **État actuel.** [Mesuré] Sur 181 tests e2e de l'app, beaucoup portent un code de lot : `l48a-navigation`, `l48g-liens`, `l49-rapport`, `l50-transverses`, `l52-etiquettes`. Les commentaires du code citent des références comme « EXT-02 §6.2 » ou « INSPECTOR-01 v1.1 », dont la spec n'est pas sur `main`.
- **Limite.** Pour trouver les tests du partage ou du lecteur, il faut connaître l'histoire des lots. Un agent nouveau ne peut pas la deviner.
- **Solution recommandée.** Ranger les tests par zone dans des sous-dossiers (`e2e/tests/editor/`, `e2e/tests/share/`, etc.) et garder le code de lot dans l'en-tête du fichier. Le renommage se fait en une fois, avec le manifeste des tests proposé à l'axe 8.
- **Bénéfice.** La question « quels tests couvrent cette zone ? » a une réponse immédiate, et la CI peut lancer les tests d'une zone.
- **Priorité P2, effort S, risque faible.**

#### Problème 3.3. Trois systèmes de traduction

- **État actuel.** [Mesuré] L'app utilise i18next avec `apps/web/src/locales/fr.json` et `en.json` (environ 330 Ko chacun, modifiés dans 21 des 50 derniers commits). Le lecteur a son propre `apps/player/src/i18n.ts` (876 lignes) et l'extension le sien, `apps/extension/lib/i18n.ts` (1 051 lignes).
- **Limite.** [Opinion] C'est un choix défendable : le lecteur doit rester léger et l'extension n'a pas React. Le seul vrai défaut est le fichier unique de 330 Ko, qui provoque des conflits de fusion à presque chaque lot.
- **Solution recommandée.** Garder les trois systèmes. Découper `fr.json` et `en.json` par zone (un fichier par dossier de `pages/`), puisque `vite.locales.ts` sait déjà charger les textes en plusieurs morceaux.
- **Priorité P2, effort M, risque faible.**

### Axe 4. Modernité

#### Ce qui est bien fait

[Mesuré] La pile est récente et cohérente : React 19, Vite 7, TypeScript 5.9 en mode strict avec `noUncheckedIndexedAccess`, ESLint 9 en configuration plate, pnpm 10, Node 22, Manifest V3 avec WXT, Deno 2 pour les fonctions, Zod pour le manifeste. Il n'y a pas d'implémentation obsolète à remplacer d'urgence.

#### Problème 4.1. Aucune routine de mise à jour des dépendances

- **État actuel.** [Mesuré] `pnpm outdated -r` signale 52 dépendances en retard, dont ces versions majeures : Tiptap 2.27 (la 3.35 existe), Vite 7 (8), Vitest 3 (5), TypeScript 5.9 (7), ESLint 9 (10), `eslint-plugin-react-hooks` 5 (7), i18next 25 (27), lucide 0.577 (1.85), Preact 10 (11). Le dossier `.github/` ne contient ni Dependabot ni Renovate.
- **Limite.** Rien n'est urgent, mais le retard s'accumule, et les correctifs de sécurité n'arrivent pas seuls.
- **Solution recommandée.** Un lot « dépendances » par mois, confié à l'agent dev : d'abord les mises à jour mineures groupées, puis une majeure à la fois, chacune validée par la CI. Activer Dependabot pour les seules alertes de sécurité.
- **Priorité P2, effort S par mois, risque moyen** pour Tiptap 3 et TypeScript 7, à traiter isolément.

#### Problème 4.2. Un quart du dépôt n'est ni typé ni analysé

- **État actuel.** [Mesuré] Les tests e2e sont 236 scripts CommonJS (`.cjs`), soit 66 000 lignes. Les commandes `lint` ne couvrent que `src` (app, lecteur) et `entrypoints lib` (extension). Chaque script lance son propre navigateur (180 appels à `chromium.launch`) et signale ses résultats par des lignes « ok » ou « NOT OK ».
- **Limite.** Une faute de frappe dans un test n'est vue qu'à l'exécution, après parfois une heure de CI.
- **Solution recommandée.** Étendre ESLint aux dossiers `e2e/` avec les règles de base (variables non définies, variables inutilisées). [Opinion] Je ne recommande pas de migrer vers l'outil de test de Playwright (`@playwright/test`) : réécrire 66 000 lignes coûterait cher pour un gain que le lanceur proposé à l'axe 8 apporte presque entièrement.
- **Priorité P2, effort S, risque faible.**

#### Problème 4.3. Réglages de sécurité des workflows

- **État actuel.** [Mesuré] `.github/workflows/ci.yml` n'a pas de bloc `permissions` (les trois autres workflows en ont un). Les actions sont épinglées par étiquette de version majeure (`actions/checkout@v4`), pas par empreinte de commit. Un seul des six jobs a une durée maximale, sur une étape.
- **Solution recommandée.** Ajouter `permissions: contents: read` en tête de `ci.yml`, et une durée maximale à chaque job. Épingler par empreinte au moins les actions utilisées par `deploy.yml`, qui manipule les secrets de production.
- **Priorité P1, effort S, risque faible.**

### Axe 5. Collaboration avec l'IA

#### Ce qui est bien fait

- Les commentaires du code sont en français, expliquent le pourquoi et citent la règle d'origine.
- Les scripts de garde transforment des conventions en contrôles automatiques : c'est exactement ce qu'il faut pour des agents.
- `apps/web/e2e/README.md` explique clairement comment lancer un test.

#### Problème 5.1. Aucune instruction pour les agents, et une carte périmée

- **État actuel.** [Mesuré] Le dépôt ne contient ni `CLAUDE.md`, ni `AGENTS.md`, ni dossier `.claude/`. Seul `apps/web/e2e` a un README de zone. La section « Structure » du `README.md` ne cite ni `packages/orb`, ni `packages/exports`, ni `packages/player-core`, et décrit encore les jetons de design comme « provisoires ». `docs/tech/architecture.md` (617 lignes) est l'analyse faite avant le code : elle parle de Stripe, de ClickHouse et d'un dossier `packages/integrations` qui n'existent pas. Les règles de travail (« ne jamais pousser sur `main` », « vérifier veut dire tester pour de vrai ») sont dans `docs/tech/passation-dev.md`, une note datée du 25 novembre.
- **Limite.** Chaque session part de zéro, relit de gros fichiers pour comprendre où elle est, et peut suivre un document périmé. Les règles importantes ne sont pas là où un agent les cherche.
- **Solution recommandée.** Un `CLAUDE.md` court à la racine (proposition complète en section 7), un `CLAUDE.md` de dix à vingt lignes par zone (`apps/web`, `apps/player`, `apps/extension`, `supabase`, `packages/ui`), et un document `docs/tech/carte.md` qui décrit l'architecture réelle en deux pages. Déplacer les documents datés dans `docs/tech/archive/`, avec une ligne d'en-tête qui dit qu'ils sont historiques.
- **Bénéfice.** Un agent sait en une minute où travailler, quoi ne pas toucher et quoi lancer avant de rendre son travail.
- **Priorité P0, effort S, risque nul.**

#### Problème 5.2. Les sources de l'UX ne sont pas sur `main`

- **État actuel.** [Mesuré] La branche `claude/ux-design-system` a 383 commits d'avance sur `main` et 1 301 de retard. Elle contient 118 fichiers de specs et 736 pages de maquettes HTML ; `main` en contient 37 et 77. Elle contient aussi une vieille copie de `apps/` (141 fichiers, contre 1 028 sur `main`). Les specs citées par les derniers lots (`INSPECTOR-01`, `EMPTY-01`, `MOTION-01`) ne sont pas sur `main`.
- **Limite.** L'agent dev travaille sur une branche où la maquette n'existe pas. Il doit aller la lire ailleurs, ou la reconstituer de mémoire : c'est là que naît la réinterprétation. De son côté, l'UX dessine sur une copie de l'app vieille de 1 301 commits.
- **Solution recommandée.**
  1. Les livrables de l'UX (specs, maquettes HTML, CSS des maquettes) sont intégrés sur `main` dans `docs/ux/` par la session lead, avant que le lot de développement ne commence.
  2. La branche UX repart régulièrement de `main`, pour dessiner sur l'app réelle.
  3. Chaque lot visuel reçoit une fiche de contrat courte : identifiant de la spec, chemin de la maquette HTML, liste des classes et des écrans concernés, liste des écrans qui ne doivent pas changer.
  4. La règle D13 (« le CSS des maquettes est repris à l'identique ») est étendue à la structure HTML : l'agent dev copie le balisage de la maquette, il ne le réécrit pas.
  5. Le script `apps/web/e2e/conformite.cjs`, qui produit déjà des images « Maquette | App » côte à côte, devient un contrôle : il compare les styles calculés d'une liste de sélecteurs entre la maquette et l'app, et échoue s'ils diffèrent.
- **Bénéfice.** La maquette est la source, elle est sous les yeux de l'agent, et l'écart est mesuré par une machine plutôt que jugé à l'œil.
- **Priorité P1, effort M, risque faible.** Le point 5 demande de choisir quels écrans sont assez stables pour être contrôlés.

#### Problème 5.3. Rien ne limite le périmètre d'un lot

- **État actuel.** [Mesuré] Il n'y a pas de fichier `CODEOWNERS`, pas de règle de périmètre par lot. Les CSS globales (problème 2.1) font qu'un lot visuel peut modifier, sans le vouloir, des écrans hors de son sujet.
- **Solution recommandée.** Dans chaque demande faite à l'agent dev, indiquer les dossiers autorisés. Demander à l'agent de terminer par la liste des fichiers modifiés hors de ces dossiers, avec une justification pour chacun. La session lead refuse un lot qui touche `packages/ui`, `apps/web/src/styles/` ou `app.css` sans que ce soit prévu. Le script de garde CSS (problème 2.1) automatise la partie la plus risquée.
- **Priorité P1, effort S, risque nul.**

### Axe 6. Fiabilité et non-régression

#### Ce qui est bien fait

- [Mesuré] 150 fichiers de tests unitaires (77 dans l'app, 18 dans `core`, 18 dans l'extension, 10 dans le lecteur), 107 fichiers pgTAP, 181 tests e2e pour l'app et 35 pour l'extension, dont un banc de sites fictifs.
- [Mesuré] `supabase/tests/local/run.sh` rejoue toutes les migrations deux fois pour prouver qu'elles sont idempotentes, puis lance les tests.
- `scripts/check-rpc-signatures.mjs` vérifie que les appels RPC des fonctions Edge correspondent aux signatures des migrations.
- Le traitement des erreurs de l'app passe par des outils communs (`lib/errors.ts`, importé par 25 fichiers ; `lib/useAction.ts`, par 35 ; `components/Toast.tsx`, par 75).

#### Problème 6.1. `main` est rouge, et le déploiement manuel contourne la CI

- **État actuel.** [Mesuré] Sur les 100 dernières CI terminées de `main` (du 24 novembre au 1ᵉʳ décembre), 34 ont réussi. Les 8 dernières ont échoué, sur trois étapes du job d'accessibilité (« Bulle Afficher Précédent », « Mode présentateur complet », « Assistant de démarrage »). `deploy.yml` ne déploie automatiquement qu'après une CI verte, mais il accepte aussi un lancement manuel sans condition. Le 1ᵉʳ décembre, trois déploiements manuels ont réussi à 18 h 16, 18 h 30 et 18 h 43, à la seconde des push correspondants, pendant que les déploiements automatiques étaient ignorés parce que la CI était rouge.
- **Limite.** Des commits partent en production, migrations comprises, sans qu'aucun test n'ait tourné dessus. La raison est compréhensible (attendre deux heures une CI qui sera rouge n'a pas de sens), mais le garde-fou est neutralisé.
- **Solution recommandée.** D'abord rendre la CI rapide (axe 8), car c'est la cause. Ensuite : le lancement manuel de `deploy.yml` vérifie que la CI du commit est verte, sauf si une case « urgence » est cochée, et ce cas est noté dans `docs/tech/decisions-autonomes.md`. Enfin, une règle de travail : quand `main` est rouge, la seule tâche autorisée est de la réparer.
- **Bénéfice.** La CI redevient ce qui autorise la mise en production.
- **Priorité P0, effort S, risque faible.**

#### Problème 6.2. Le contrôle complet de nuit est rouge en permanence

- **État actuel.** [Mesuré] Les 10 dernières exécutions de `e2e-complet.yml` ont échoué. La dernière a duré 7 190 secondes pour une limite de 120 minutes : le job lance les 181 tests à la suite et atteint presque son plafond.
- **Limite.** Les 60 tests qui ne tournent que la nuit ne protègent rien tant que le résultat est toujours rouge.
- **Solution recommandée.** Utiliser le même lanceur parallèle que la CI (axe 8). Tenir une liste de quarantaine explicite : un test connu comme cassé y est inscrit avec une date et une raison, il tourne mais ne fait pas échouer le workflow, et la liste est revue chaque semaine. Le workflow redevient vert, et tout nouveau rouge est un vrai signal.
- **Priorité P0, effort S après l'axe 8, risque faible.** La quarantaine ne s'applique qu'au contrôle de nuit, jamais à la CI de `main`.

#### Problème 6.3. Le faux Supabase des tests est écrit à la main

- **État actuel.** [Mesuré] `apps/web/e2e/fake-supabase.cjs` fait 3 779 lignes et imite la base, le stockage et les fonctions Edge pour 161 tests. C'est un bon choix pour la vitesse. Mais rien ne vérifie qu'il reste fidèle à la vraie base : le contrôle des signatures RPC ne couvre que les fonctions Edge.
- **Limite.** Un test e2e peut rester vert alors que la vraie fonction RPC a changé.
- **Solution recommandée.** Un script de garde qui vérifie que chaque nom de RPC et chaque nom de table servis par le faux existent dans `packages/supabase-types/src/database.ts`. Découper le fichier par domaine (démos, partage, apprenants, etc.) dans `e2e/support/`.
- **Priorité P2, effort S pour le garde, M pour le découpage, risque faible.**

#### Problème 6.4. Pas de mesure de couverture, pas de filet visuel

- **État actuel.** [Mesuré] Aucune configuration de couverture n'existe dans les fichiers `package.json` ni dans les configurations Vite. Je n'ai donc pas de taux à donner. Il n'y a pas non plus de comparaison d'images automatique entre deux versions d'un écran.
- **Solution recommandée.** Activer la couverture de Vitest sur `packages/core`, `packages/manifest` et `packages/player-core`, là où un chiffre a du sens, sans seuil bloquant au départ. Pour le visuel, le contrôle des styles calculés proposé au problème 5.2 est plus stable qu'une comparaison de pixels.
- **Priorité P2, effort S, risque nul.**

#### Problème 6.5. Les migrations partent en production sans garde particulière

- **État actuel.** [Mesuré] `deploy.yml` fait un aperçu (`db push --dry-run`) puis applique aussitôt. Il n'y a pas d'environnement de préproduction. Le rythme est élevé : 135 migrations en 15 jours, dont 37 le 1ᵉʳ décembre. Les migrations sont prudentes : je n'ai trouvé qu'une suppression de colonne et une suppression de table réelle dans tout l'historique. La fonction `publish_demo` a été redéfinie 22 fois ; au total, 562 définitions pour 387 fonctions distinctes.
- **Limite.** Pour connaître la version en vigueur d'une fonction, il faut trouver la dernière des migrations qui la redéfinit. Une instruction destructrice écrite par erreur irait en production sans alerte spécifique.
- **Solution recommandée.**
  1. Un script de garde qui signale toute nouvelle migration contenant `drop table`, `drop column`, `truncate` ou `delete from` sans condition, et exige un commentaire `-- destructif : accepté` pour passer.
  2. Un instantané généré du schéma, `supabase/schema/` (un fichier par domaine, produit par `pg_dump --schema-only` sur la base de test de la CI, avec une option `--check`). Il n'est jamais édité à la main ; il sert de lecture pour savoir « quelle est la version actuelle de cette fonction ».
  3. Ne jamais réécrire une migration déjà appliquée, règle à inscrire dans `CLAUDE.md`.
- **Bénéfice.** Un agent lit l'état courant de la base en un endroit, et une suppression accidentelle est arrêtée avant la production.
- **Priorité P1, effort S pour le garde, M pour l'instantané, risque faible.**

### Axe 7. Sécurité et données

#### Ce qui est bien fait

- **RLS.** [Mesuré] Les migrations créent 99 tables. La RLS est activée sur toutes les tables du schéma `public`, soit explicitement, soit par des boucles (`20261117130100_rls.sql`, lignes 13 et 107 ; `20261125120000_console.sql`, ligne 107). Les tables du schéma `private` ne sont pas exposées. `supabase/tests/security.test.sql` vérifie la RLS sur les partitions d'événements et l'absence de droits pour `anon`. Seules trois politiques sont ouvertes à tous (`using (true)`), sur des tables de référence : `plans`, `help_tours`, `builtin_styles`.
- **Fonctions privilégiées.** [Mesuré] 460 définitions `security definer`, et aucune sans `set search_path` selon mon analyse automatique. 360 instructions `revoke … from public` contre 17 droits donnés à `anon`. `docs/tech/securite-revue.md` documente une revue des fonctions exécutables par `anon`.
- **Secrets.** [Mesuré] gitleaks analyse tout l'historique à chaque CI, avec des règles propres au projet et un binaire dont la somme de contrôle est vérifiée. `.env.example` ne contient que des valeurs publiques. La clé `service_role` n'est utilisée que dans les fonctions Edge.
- **Extension.** [Mesuré] `apps/extension/wxt.config.ts` ne demande que `activeTab`, `storage`, `scripting` et les permissions liées à la capture ; l'accès aux sites est facultatif (`optional_host_permissions`) ; seule l'origine exacte de l'app peut parler à l'extension (`externally_connectable`). Le test `e2e/manifeste.cjs` fige le manifeste.
- **Contenu capturé.** [Mesuré] Le HTML capturé est rejoué dans une iframe `sandbox="allow-scripts"` sans `allow-same-origin`, avec une CSP propre (`packages/player-core/src/htmlFrame.ts`, lignes 868 et 885). Les 11 usages de `dangerouslySetInnerHTML` passent tous par une fonction de nettoyage (`html(…)`, `rich(…)`, `vp.html(…)`). L'assainissement est refait côté serveur dans `html-ingest`.

#### Problème 7.1. L'app et le lecteur public partagent la même origine

- **État actuel.** [Mesuré] `deploy.yml` publie l'app à la racine du site GitHub Pages et le lecteur dans `/player/`, sous le même nom d'hôte, sauf si la variable `VITE_PLAYER_URL` indique un autre domaine. L'app garde la session Supabase dans le stockage du navigateur (`apps/web/src/lib/supabase.ts`, `persistSession: true`). [Hypothèse] D'après `docs/tech/dettes.md`, le domaine personnalisé attend une décision : la production est donc probablement dans ce cas par défaut.
- **Limite.** Deux pages de même origine partagent leur stockage. Si une faille d'injection était un jour trouvée dans le lecteur, qui affiche du contenu créé par des tiers, elle donnerait accès à la session d'un membre connecté. Les protections en place (nettoyage, iframe isolée) rendent ce scénario peu probable, mais l'isolation par origine est la défense prévue dans l'analyse initiale (`docs/tech/architecture.md`, §1.3).
- **Solution recommandée.** Servir le lecteur depuis un autre nom d'hôte (par exemple un sous-domaine dédié). Il suffit d'un second site Pages ou d'un domaine personnalisé, puis de renseigner `VITE_PLAYER_URL`.
- **Priorité P1, effort S côté code, dépend d'une décision du propriétaire sur le nom de domaine. Risque : les liens déjà partagés doivent continuer à fonctionner (redirection à prévoir).**

#### Problème 7.2. L'app n'a pas de politique CSP

- **État actuel.** [Mesuré] `apps/web/index.html` ne contient pas de balise `Content-Security-Policy`. GitHub Pages ne permet pas d'envoyer des en-têtes personnalisés.
- **Solution recommandée.** Ajouter une CSP par balise `meta` dans `apps/web/index.html` et `apps/player/index.html` : scripts limités à l'origine (le petit script du thème reçoit une empreinte), connexions limitées à l'adresse Supabase et aux hôtes nécessaires. La tester d'abord sur un déploiement de vérification.
- **Priorité P1, effort S, risque moyen** (une CSP trop stricte casse l'app : les e2e sur le build de production la valideront).

#### Problème 7.3. Sept fonctions Edge sans vérification de jeton, CORS ouvert partout

- **État actuel.** [Mesuré] Dans `supabase/config.toml`, `track`, `open-demo`, `access-email`, `open-center`, `webhooks-dispatch`, `api` et `notify-email` ont `verify_jwt = false`. C'est voulu : elles servent des visiteurs anonymes, des appels planifiés ou l'API par clé. `supabase/functions/_shared/cors.ts` renvoie `access-control-allow-origin: *` pour toutes les fonctions, y compris celles réservées aux membres.
- **Limite.** [Opinion] Le CORS ouvert n'est pas une faille en soi, car l'authentification passe par un jeton et non par un cookie. Mais chaque fonction sans jeton doit porter sa propre protection (secret partagé, plafond de débit), et rien ne le vérifie de façon systématique. [Hypothèse] Je n'ai pas relu en détail le contrôle d'accès de chacune des sept.
- **Solution recommandée.** Un tableau dans `supabase/CLAUDE.md` : pour chaque fonction, qui a le droit de l'appeler et par quel mécanisme. Un test par fonction sans jeton qui prouve qu'un appel sans le bon secret est refusé. Restreindre le CORS à l'origine de l'app pour les fonctions réservées aux membres (`ai`, `media`, `html-ingest`, `html-recheck`, `invite-email`).
- **Priorité P1, effort S, risque faible.**

### Axe 8. Vitesse de la CI et des tests

#### État actuel [Mesuré]

Durées des jobs sur la CI verte du commit `af80913` (1ᵉʳ décembre) :

| Job | Durée |
|---|---:|
| Accessibilité | 6 590 s (1 h 50) |
| E2E extension | 372 s |
| E2E publication | 146 s |
| Lint, types, tests, build | 141 s |
| Migrations et pgTAP | 75 s |
| Secrets | 28 s |

Le job d'accessibilité compte 116 étapes. Neuf d'entre elles totalisent 4 895 secondes, soit 74 % du job :

| Étape | Durée |
|---|---:|
| Espacements mesurés §18.6 | 1 143 s |
| Aucun contrôle natif visible | 723 s |
| Audit axe-core | 707 s |
| Aucun bouton à l'apparence native | 565 s |
| FIELD-01, indicateur de focus | 527 s |
| Aucun défilement horizontal | 508 s |
| Infobulles L44 | 289 s |
| Chevrons des listes déroulantes | 273 s |
| Tableau et panneau côte à côte | 160 s |

Les 107 autres étapes durent en moyenne 16 secondes. La durée moyenne d'une CI de `main` sur les 100 dernières est de 108 minutes. Sur `main`, chaque commit garde sa CI jusqu'au bout : trois push à dix minutes d'intervalle lancent trois CI de deux heures.

Deux observations expliquent pourquoi le parallélisme est facile ici. D'abord, chaque test est un script autonome : il lance son propre navigateur et installe son propre faux Supabase dans la page, donc deux tests ne partagent aucun état. Ensuite, le nom du job est trompeur : il contient l'accessibilité, mais aussi une soixantaine de tests fonctionnels (partage, exports, lecteur, commentaires).

#### Problème 8.1. Un job en série de près de deux heures

- **Limite.** Le retour arrive trop tard pour être utile. La conséquence est visible : `main` reste rouge et les déploiements passent à la main (problème 6.1).
- **Solution recommandée, en gardant la même protection.**
  1. **Un manifeste des tests**, `apps/web/e2e/manifest.json` : pour chaque test, sa zone (`editor`, `player`, `share`, `settings`, `transverse`, etc.), ses variantes (thème sombre, largeur 390 px), son poids en secondes, et s'il tourne à chaque push ou seulement la nuit. La liste de 116 étapes de `ci.yml` disparaît au profit de ce fichier.
  2. **Un petit lanceur**, `apps/web/e2e/run.cjs` (une centaine de lignes) : il lit le manifeste, lance plusieurs tests en même temps sur la machine (3 ou 4), garde le journal de chacun, et affiche à la fin la liste des échecs. Il accepte `--shard 2/6` et `--zone editor`.
  3. **Une matrice de 6 à 8 machines** dans `ci.yml`, chacune avec une part équilibrée d'après les poids.
  4. **Découper les six tests les plus longs** par thème et par largeur, qu'ils parcourent aujourd'hui en boucle interne. Sans cela, le test de 1 143 secondes fixe à lui seul la durée minimale.
  5. **Servir le build de production** (`vite preview`) au lieu du serveur de développement. [Opinion] Le serveur de développement envoie des centaines de petits fichiers à chacun des 180 navigateurs ; le build en envoie quelques-uns. Le gain est à mesurer. L'étape « Cloche sur le build de production » fait déjà ainsi.
- **Bénéfice.** Estimation à partir des durées mesurées : 6 586 secondes de travail réparties sur 6 machines donnent environ 18 minutes par machine, installation comprise ; avec 8 machines et les gros tests découpés, environ 15 minutes. Cette estimation n'a pas été testée.
- **Priorité P0, effort M, risque faible.** Le premier passage révélera peut-être des tests qui dépendent d'un port ou d'un fichier temporaire commun ; ils resteront en série dans une part dédiée le temps d'être corrigés.

#### Problème 8.2. Tout tourne à chaque push, quelle que soit la modification

- **État actuel.** [Mesuré] `ci.yml` se déclenche sur chaque push de chaque branche et lance tout. Une modification de documentation coûte deux heures de machine.
- **Solution recommandée, après le problème 8.1.**
  - **Sur les branches de travail** : ne lancer que les zones touchées. Un filtre de chemins associe les dossiers aux zones du manifeste. Une modification de `docs/` seule ne lance aucun e2e. Une modification de `supabase/` lance pgTAP et les tests des fonctions. Une modification de `packages/ui`, de `apps/web/src/styles/`, de `app.css` ou des jetons lance tout, parce que les CSS sont globales.
  - **Sur `main`** : la suite « à chaque push » complète, sans filtre. C'est elle qui autorise le déploiement.
  - **La nuit** : la suite entière, avec le même lanceur.
  - **Sur `main`, annuler la CI d'un commit quand un commit plus récent arrive**, puisque seul le dernier sera déployé.
- **Bénéfice.** Un retour en quelques minutes sur les branches, sans rien retirer à la protection de `main`.
- **Priorité P1, effort M, risque moyen.** Tant que les CSS sont globales, le filtrage par zone peut laisser passer une régression visuelle sur une branche ; elle sera attrapée sur `main`. C'est pourquoi `main` reste complet.

#### Problème 8.3. Le cache de Turbo n'est pas exploité en CI

- **État actuel.** [Mesuré] `turbo.json` déclare les tâches, mais la CI n'a ni cache distant ni cache du dossier `.turbo`. Le job principal ne dure que 141 secondes : le gain possible est faible.
- **Solution recommandée.** Ne rien faire maintenant. [Opinion] Ce n'est pas le goulot.
- **Priorité P2.**

---

## 4. Arborescence cible

La cible garde la structure actuelle. Elle n'ajoute que ce qui manque : des instructions, une place pour l'assistant, un rangement des tests et un instantané du schéma. Les lignes marquées « nouveau » sont les seuls ajouts.

```
FlowDSIML/
├── CLAUDE.md                     nouveau · règles et carte pour les agents (section 7)
├── README.md                     structure mise à jour
├── apps/
│   ├── web/                      application des membres (React)
│   │   ├── CLAUDE.md             nouveau · règles propres à l'app
│   │   ├── e2e/
│   │   │   ├── manifest.json     nouveau · liste des tests, zone, variantes, poids
│   │   │   ├── run.cjs           nouveau · lanceur parallèle
│   │   │   ├── support/          nouveau · faux Supabase découpé, jeux de données, aides
│   │   │   └── tests/<zone>/     tests rangés par zone
│   │   └── src/
│   │       ├── App.tsx, main.tsx     routes et démarrage
│   │       ├── auth/, workspace/     session et espace courant
│   │       ├── lib/                  fonctions pures et accès technique ; n'importe jamais pages/
│   │       ├── components/           composants partagés de l'app ; n'importe jamais pages/
│   │       ├── help/                 aide intégrée
│   │       ├── assistant/            nouveau · assistant et agent (ancien components/ai)
│   │       ├── styles/               feuilles communes, importées une seule fois
│   │       ├── locales/              textes, découpés par zone à terme
│   │       └── pages/<zone>/         une zone = un dossier
│   │           ├── api.ts            nouveau · tous les accès aux données de la zone
│   │           ├── <Zone>Page.tsx    écran
│   │           ├── <zone>.css        ne style que les classes au préfixe de la zone
│   │           └── <sous-fonction>/  composant, style et tests côte à côte
│   ├── player/                   lecteur public (Preact), léger, aucune dépendance à l'app
│   │   ├── CLAUDE.md             nouveau
│   │   └── src/                  Player.tsx découpé en hooks (voix, sous-titres, clavier, suivi)
│   └── extension/                extension Chrome MV3 (WXT)
│       ├── CLAUDE.md             nouveau · permissions figées, build de test et build boutique
│       ├── entrypoints/          une entrée par surface ; background.ts découpé par type de capture
│       ├── lib/                  logique testable sans navigateur
│       └── e2e/                  tests et banc de sites fictifs
├── packages/
│   ├── manifest/                 contrat du manifeste publié (Zod)
│   ├── core/                     logique pure sans interface ; core/agent : outils de l'assistant
│   ├── ui/                       jetons et composants de base, seule source des classes fd-*
│   ├── orb/                      moteur de l'orbe, repris de la maquette
│   ├── player-core/              rendu partagé entre l'éditeur et le lecteur
│   ├── exports/                  PDF, GIF, MP4, version accessible
│   └── supabase-types/           types générés de la base, jamais édités à la main
├── supabase/
│   ├── CLAUDE.md                 nouveau · règles des migrations, tableau des fonctions Edge
│   ├── migrations/               historique, jamais réécrit
│   ├── schema/                   nouveau · instantané généré de l'état courant, lecture seule
│   ├── functions/<nom>/          une fonction Edge par dossier ; _shared/ pour le commun
│   └── tests/                    pgTAP
├── scripts/                      scripts de garde et de génération
├── docs/
│   ├── DECISIONS.md              décisions du client
│   ├── tech/
│   │   ├── carte.md              nouveau · architecture réelle en deux pages
│   │   ├── audit-architecture.md ce document
│   │   └── archive/              nouveau · documents datés (passation, état final, analyse initiale)
│   └── ux/                       specs et maquettes, intégrées sur main avant chaque lot
└── .github/workflows/            ci (matrice), deploy (gardé par la CI), nuit, extension
```

### Les couches et leurs règles

| Couche | Rôle | Peut importer | Ne doit pas importer |
|---|---|---|---|
| `packages/manifest`, `packages/core` | Contrats et logique pure | Rien d'autre que des bibliothèques | Une application, React, le DOM de l'app |
| `packages/ui`, `orb`, `player-core`, `exports` | Briques de rendu | `manifest`, `core` | Une application |
| `apps/*/src/lib` | Technique de l'application | Les paquets | `pages/`, `components/` |
| `apps/web/src/components`, `help` | Composants partagés de l'app | `lib`, les paquets | `pages/` |
| `apps/web/src/assistant` | Assistant et agent | `lib`, `components`, les paquets, l'API publique de l'éditeur | Les autres zones de `pages/` |
| `apps/web/src/pages/<zone>` | Une fonctionnalité | Tout ce qui précède | L'intérieur d'une autre zone, sauf import explicite et rare |
| `supabase/functions` | Serveur | `_shared/` | Les paquets Node (copie contrôlée par un test de parité) |

Ce que la cible ne fait pas, volontairement : elle ne renomme pas `pages/` en `features/`, elle n'ajoute pas de couche « services » ou « repositories » générique, elle ne crée pas de nouveau paquet, et elle ne remplace pas l'outil de test. Chacun de ces changements coûterait plus qu'il ne rapporte à la taille actuelle du projet.

---

## 5. Tableau récapitulatif

| N° | Problème | Priorité | Effort | Risque |
|---|---|:---:|:---:|---|
| 6.1 | `main` rouge, déploiement manuel sans CI | P0 | S | Faible |
| 8.1 | Job d'accessibilité en série, 1 h 50 | P0 | M | Faible |
| 6.2 | Contrôle de nuit rouge depuis dix nuits | P0 | S | Faible |
| 5.1 | Pas de `CLAUDE.md`, carte périmée | P0 | S | Nul |
| 5.2 | Specs et maquettes absentes de `main` | P1 | M | Faible |
| 2.1 | CSS globales, 429 classes partagées entre fichiers | P1 | S puis M | Faible |
| 1.2 | `editor.css`, 5 290 lignes | P1 | M | Faible |
| 2.2 | Trois feuilles « maquette », ajouts de 3 180 lignes | P1 | S puis M | Faible |
| 2.3 | Code partagé qui dépend de l'éditeur, 2 boucles | P1 | M | Faible |
| 1.1 | `Player`, `EditorPage`, `background.ts` trop gros | P1 | M par fichier | Moyen |
| 3.1 | 636 appels Supabase dispersés dans 109 fichiers | P1 | M par zone | Faible à moyen |
| 6.5 | Migrations sans garde, état courant difficile à lire | P1 | S puis M | Faible |
| 7.1 | App et lecteur sur la même origine | P1 | S | Liens existants à préserver |
| 7.2 | Pas de CSP sur l'app | P1 | S | Moyen |
| 7.3 | Fonctions sans jeton non tabulées, CORS ouvert | P1 | S | Faible |
| 2.4 | Copies de règles entre front et fonctions Edge | P1 | S | Faible |
| 4.3 | `ci.yml` sans `permissions`, actions non épinglées | P1 | S | Faible |
| 5.3 | Aucun périmètre déclaré par lot | P1 | S | Nul |
| 8.2 | Tout tourne à chaque push | P1 | M | Moyen |
| 3.2 | Tests nommés par lot | P2 | S | Faible |
| 3.3 | Fichiers de traduction de 330 Ko | P2 | M | Faible |
| 4.1 | 52 dépendances en retard, pas de routine | P2 | S par mois | Moyen sur les majeures |
| 4.2 | Tests e2e ni typés ni analysés | P2 | S | Faible |
| 6.3 | Faux Supabase de 3 779 lignes non contrôlé | P2 | S puis M | Faible |
| 6.4 | Pas de mesure de couverture | P2 | S | Nul |
| 1.3 | 105 Mo d'images dans `docs/` | P2 | S | Faible |
| 8.3 | Cache Turbo non exploité | P2 | S | Nul |

---

## 6. Plan de migration progressif

Chaque étape est indépendante, tient entre deux blocs de fonctionnalités, et se vérifie par la CI. L'ordre va du moins risqué et du plus rentable vers le plus long. Aucune étape ne demande d'arrêter le développement.

### Phase A. Rétablir le signal (une à deux journées au total)

| Étape | Contenu | Vérification |
|---|---|---|
| A1 | Ajouter `CLAUDE.md` à la racine et mettre à jour la structure du README. Aucun code touché. | Relecture par le propriétaire |
| A2 | Corriger les trois étapes rouges du job d'accessibilité. | CI verte sur `main` |
| A3 | `deploy.yml` : le lancement manuel vérifie que la CI du commit est verte, sauf case « urgence ». `ci.yml` : bloc `permissions`, durée maximale par job. | Un lancement manuel sur un commit rouge est refusé |
| A4 | Manifeste des tests et lanceur parallèle ; matrice de 6 machines. Le contenu des tests ne change pas. | Même nombre de tests exécutés qu'avant ; durée totale mesurée |
| A5 | Découper les six tests les plus longs par thème et largeur ; annuler les CI dépassées sur `main`. | Durée de la CI sous 20 minutes |
| A6 | Contrôle de nuit sur le même lanceur, avec liste de quarantaine datée. | Workflow de nuit vert |

### Phase B. Poser les garde-fous (une étape entre deux lots)

| Étape | Contenu | Vérification |
|---|---|---|
| B1 | Script `check-css-scope.mjs` avec la liste des écarts actuels. | La CI refuse une nouvelle classe stylée hors de son fichier |
| B2 | Déplacer `platform.ts`, `layers.ts` et les types du modèle de démo ; casser les 2 boucles ; règle ESLint « le partagé n'importe pas `pages/` ». | `pnpm lint` et `pnpm typecheck` |
| B3 | Garde des migrations destructrices ; test de parité pour les règles copiées dans les fonctions Edge. | La CI échoue sur une migration d'essai contenant `drop table` |
| B4 | Intégrer sur `main` les specs et maquettes de la branche UX ; repartir la branche UX de `main`. | Les specs citées par les lots en cours existent dans `docs/ux/specs/` |
| B5 | `CLAUDE.md` par zone ; `docs/tech/carte.md` ; archivage des documents datés. | Relecture |
| B6 | Tableau des fonctions Edge et test de refus pour chaque fonction sans jeton ; CORS restreint pour les fonctions réservées aux membres. | Tests Deno |

### Phase C. Découper, une pièce à la fois (après la fusion de la refonte de l'inspecteur)

| Étape | Contenu | Vérification |
|---|---|---|
| C1 | Importer les trois feuilles « maquette » une seule fois, dans `main.tsx`. | CSS construit identique ; e2e |
| C2 | Découper `editor.css` par préfixe, ordre conservé. Un préfixe par lot si besoin. | CSS construit identique avant et après |
| C3 | Créer `apps/web/src/assistant/` et y déplacer `components/ai`. À faire avant le premier lot de l'agent assistant. | Typage, e2e de l'assistant |
| C4 | `api.ts` pour une première zone (`learners`), puis une zone à chaque lot qui la touche. | Typage, e2e de la zone |
| C5 | Extraire un hook de `Player.tsx` par lot (voix, sous-titres, clavier, suivi). | Tests unitaires et e2e du lecteur |
| C6 | Même démarche pour `EditorPage.tsx`, puis `background.ts`. | E2E de l'éditeur, banc de l'extension |
| C7 | Instantané généré du schéma dans `supabase/schema/`. | `--check` en CI |

### Phase D. Confort et long terme

| Étape | Contenu |
|---|---|
| D1 | CI par zones touchées sur les branches (problème 8.2). |
| D2 | CSP par balise `meta` ; lecteur sur une origine séparée, après décision sur le domaine. |
| D3 | Rangement des tests par zone ; ESLint sur `e2e/` ; garde du faux Supabase. |
| D4 | Répartition de `maquette-ajouts.css` ; résorption de la liste des écarts CSS ; puis `@layer`. |
| D5 | Lot mensuel de dépendances ; preuves de recette hors du dépôt ; découpage des fichiers de traduction. |

### Règle de conduite pendant la migration

Une étape de migration ne se mélange jamais avec une fonctionnalité dans le même lot. Un lot de déplacement ne change aucun comportement, et un lot de fonctionnalité ne déplace rien. C'est ce qui rend chaque étape vérifiable et réversible.

---

## 7. Proposition de `CLAUDE.md` et de conventions pour les agents

Le texte ci-dessous est prêt à être copié à la racine du dépôt. Il est court exprès : un agent le lit à chaque session.

````markdown
# TutoClick : instructions pour les agents

Produit : SaaS de démos interactives. Le propriétaire n'est pas développeur et écrit en français.
Réponds en français simple. Les identifiants techniques gardent l'ancien nom (`@flowdsiml/*`, `--fd-*`).

## Rôles et branches

- Session dev : code sur `claude/dev-mvp`. Ne pousse jamais sur `main`.
- Session UX : maquettes HTML/CSS et specs dans `docs/ux/`, sur `claude/ux-design-system`.
- Session lead : intègre sur `main`, vérifie, déploie. Seule à toucher `main` et `.github/workflows/deploy.yml`.
- Si `main` est rouge, la seule tâche autorisée est de la réparer.

## Carte

- `apps/web` : application des membres (React). Une zone = un dossier de `src/pages/`.
- `apps/player` : lecteur public (Preact). Doit rester léger. N'importe rien de `apps/web`.
- `apps/extension` : extension Chrome MV3 (WXT). Permissions figées par `e2e/manifeste.cjs`.
- `packages/manifest` : contrat du manifeste publié. Tout changement touche l'éditeur, le lecteur et les fonctions.
- `packages/core` : logique pure. `packages/ui` : jetons et composants `fd-*`.
- `packages/player-core`, `exports`, `orb` : rendu partagé, exports, orbe.
- `supabase/migrations`, `functions`, `tests` : base, fonctions Edge (Deno), pgTAP.
- Architecture détaillée : `docs/tech/carte.md`. Décisions : `docs/DECISIONS.md`. Dettes : `docs/tech/dettes.md`.

## Avant de coder

1. Lis la spec et la maquette du lot dans `docs/ux/`. Si elles manquent sur ta branche, arrête-toi et demande-les.
2. Annonce les dossiers que tu vas modifier. Ne sors pas de ce périmètre.
3. Lis le `CLAUDE.md` de la zone concernée.

## Règles de code

- Maquettes : copie le balisage et le CSS de la maquette. Ne les réinterprète pas (règle D13).
- CSS : un fichier de zone ne style que les classes à son préfixe. Les classes `fd-*` se modifient
  dans `packages/ui` seulement. Couleurs, espacements et durées viennent des jetons, jamais en dur.
- Ne touche pas à `packages/ui`, `apps/web/src/styles/` ni `apps/web/src/app.css` sans que le lot le prévoie.
- `components/`, `lib/` et `help/` n'importent jamais `pages/`.
- Accès aux données : dans le fichier `api.ts` de la zone, pas dans les composants.
- Textes : dans `locales/fr.json` et `en.json`, jamais en dur. Respecte `docs/ux/microcopy.md`.
- Fichiers générés, à ne jamais éditer à la main : `packages/ui/src/tokens.css`,
  `apps/web/src/styles/maquette.css`, `packages/supabase-types/src/database.ts`, `apps/web/public/legal/*`.
- Pas de `any`, pas de `@ts-ignore`. Un fichier qui dépasse 600 lignes doit être découpé avant d'être allongé.

## Base de données

- Ne modifie jamais une migration existante. Ajoute un fichier daté.
- Toute migration est idempotente (elle est rejouée deux fois en CI) et accompagnée d'un test pgTAP.
- Toute nouvelle table a la RLS activée. Toute fonction `security definer` fixe `search_path`
  et retire les droits de `public`.
- Une instruction destructrice (`drop`, `truncate`, `delete` sans condition) demande l'accord du propriétaire.
- Ne lance jamais de migration ni d'écriture sur la production depuis une session.

## Sécurité

- Aucun secret dans le dépôt, les journaux ou les réponses. La clé `service_role` ne quitte pas les fonctions Edge.
- Le dépôt est public : aucune donnée personnelle, aucune adresse réelle. Données fictives en `.example`.
- Tout HTML venant d'un utilisateur passe par les fonctions de nettoyage de `packages/core`.
- N'ajoute aucune permission à l'extension sans décision du propriétaire.

## Avant de rendre un lot

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test
pnpm check:rpc && bash supabase/tests/local/run.sh   # si supabase/ est touché
node apps/web/e2e/run.cjs --zone <zone>               # e2e de la zone, serveurs lancés
```

« Vérifier » veut dire lancer pour de vrai et lire le résultat. Termine par un compte rendu :
ce qui est fait, ce qui est testé et comment, les fichiers modifiés hors périmètre et pourquoi,
et les décisions prises seul (à noter aussi dans `docs/tech/decisions-autonomes.md`).

## Ce qu'il ne faut pas faire

- Mélanger un déplacement de fichiers et une fonctionnalité dans le même lot.
- Désactiver, ignorer ou assouplir un test pour obtenir une CI verte.
- Refactoriser du code sans rapport avec la demande. Signale-le plutôt dans le compte rendu.
````

### Conventions complémentaires

- **Un `CLAUDE.md` par zone, de dix à vingt lignes** : à quoi sert la zone, ses fichiers d'entrée, ses pièges, ses tests. Exemple pour `apps/player` : « le lecteur ne doit pas dépasser un poids cible, n'importe ni React ni `apps/web`, et tout contenu capturé passe par l'iframe isolée de `packages/player-core` ».
- **Nommage.** Les fichiers de composants en `PascalCase.tsx`, les hooks en `useNom.ts`, la logique pure en `nom.ts` avec son `nom.test.ts` à côté, les styles en `zone.css` avec un préfixe de classe court et unique par zone. Les tests e2e portent le nom de la fonctionnalité ; le code du lot va dans l'en-tête.
- **Fiche de lot.** Chaque demande à l'agent dev suit le même gabarit : objectif, spec et maquette (chemins), dossiers autorisés, écrans qui ne doivent pas changer, tests attendus.
- **Trois sessions, trois responsabilités.** L'UX ne modifie que `docs/ux/` et, par accord, `packages/ui` ; le dev ne modifie pas `docs/ux/` ; le lead est le seul à modifier les workflows de déploiement.
- **Mise à jour des instructions.** Quand une erreur d'agent se répète, la correction durable est une ligne de plus dans le `CLAUDE.md` concerné ou, mieux, un script de garde.

---

## Annexe A. Méthode de mesure

- **Tailles.** `git ls-files` et `wc -l` sur le commit `5510b5b`, hors fichiers binaires et hors `pnpm-lock.yaml`.
- **Graphe des imports.** Script maison qui lit les `import` et `export … from` de 645 fichiers `.ts`, `.tsx`, `.js` et `.mjs` de `apps/` et `packages/` (hors `e2e/`), résout les chemins relatifs, puis calcule les composantes fortement connexes (boucles), le nombre d'importeurs de chaque fichier et les imports entre zones. Limite : l'alias `@/` de l'extension n'est pas résolu, donc je ne donne aucun chiffre de fichiers orphelins.
- **CSS.** Script maison qui extrait les classes des sélecteurs de 72 fichiers et compte, pour chaque classe, les fichiers qui la stylent. Limite : une classe stylée dans deux fichiers n'est pas toujours un conflit ; le chiffre mesure le chevauchement possible.
- **Duplication.** Script maison : fenêtres glissantes de 10 lignes (8 pour le CSS) identiques après suppression des espaces, entre fichiers différents. Cette méthode ne voit pas les copies légèrement modifiées.
- **SQL.** Script maison sur les 135 migrations : tables créées, activations de RLS, politiques, fonctions, `security definer`, `search_path`, droits. C'est une analyse de texte, pas une inspection d'une base réelle.
- **CI.** API GitHub en lecture (`gh api`) : liste des exécutions de `ci.yml`, `deploy.yml` et `e2e-complet.yml`, et durées par job et par étape des exécutions `46611114911` (verte) et `46718105421` (rouge).
- **Dépendances.** `pnpm outdated -r` le 1ᵉʳ décembre 2026.
- **Branches.** Comparaison par l'API GitHub entre `main` et les branches `claude/ux-design-system` et `claude/dev-mvp`.

## Annexe B. Hypothèses et limites

1. Le clone local ne contient que les 50 derniers commits. Les tendances longues viennent de l'API GitHub, pas de l'historique local.
2. Je n'ai pas installé les dépendances ni lancé les tests : la couverture n'est pas mesurée, et l'estimation de durée de la CI parallèle est un calcul, pas un essai.
3. Je n'ai pas lu les variables du dépôt GitHub. Le constat 7.1 suppose que `VITE_PLAYER_URL` n'est pas défini sur un autre domaine.
4. Je n'ai pas relu ligne à ligne les sept fonctions Edge sans jeton ni les 122 politiques RLS ; je m'appuie sur l'analyse automatique, les tests pgTAP et `docs/tech/securite-revue.md`.
5. La branche `claude/dev-mvp` affiche 427 commits d'avance sur `main`. Je suppose que le lead intègre par recopie de commits, ce qui explique cet écart permanent ; je n'en ai pas tiré de constat.
6. Conformément à la consigne, les panneaux de l'inspecteur, en cours de refonte sur une autre branche, n'ont pas été audités dans leur détail visuel. Les étapes C1 à C6 du plan sont à lancer après la fusion de cette refonte.
7. Les versions « les plus récentes » des dépendances sont celles du registre au jour de l'audit.

## Suivi

- **6.4 (09/12/2026).** Couverture Vitest activée sur `packages/core`, `packages/manifest` et `packages/player-core`, sans seuil bloquant : `pnpm test:coverage`. Taux mesurés (instructions / branches / fonctions / lignes) : core 96,7 / 87,6 / 95,7 / 96,7 % ; manifest 97,9 / 91,8 / 90,9 / 97,9 % ; player-core 71,1 / 84,7 / 79,2 / 71,1 %. Pas d'étape de CI pour l'instant.
- **6.4, suite (09/12/2026).** `player-core` : tests ajoutés (lecture vivante exécutée dans jsdom, écritures jamais transmises au site, D16 ; messages du cadre ; copie fixe ; rendu des étapes), sans changer le code testé ni trouver de défaut. Lignes : 71,1 → 84,4 % (instructions 71,1 → 84,4, branches 84,7 → 93,6, fonctions 79,2 → 92 %). `liveFrame.ts` 73,8 → 96,4 %, `htmlFrame.ts` 88,9 → 100 %, `index.ts` 69,4 → 100 %. Reste bas : `webcam.ts` (17 %, dessin sur canvas). La couche `LIVE_SHIM` est un texte exécuté dans l'iframe : ses 22 tests ne comptent pas dans ces taux.
