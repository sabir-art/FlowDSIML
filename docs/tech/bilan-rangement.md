# Bilan du rangement du code

> État au 2 décembre 2026 (fin de journée). Plan : `docs/tech/plan-rangement.md`. Branche : `claude/chantier-css`.
> Ce bilan est provisoire : les chantiers marqués « en attente » dépendent des lots en cours du dev.
> Bilan détaillé de l'éditeur (première étape) : `docs/tech/bilan-css-editeur.md`.

## 1. En bref

- Le rangement n'a changé ni l'écran ni le comportement. Chaque étape a sa preuve (section 4).
- Fait : les feuilles de style de l'éditeur, les dépendances entre dossiers, la revue de sécurité des fonctions
  serveur, l'envoi unique des e-mails, le découpage de l'extension, et cinq gardes automatiques dans la CI
  (l'instantané des styles ne tourne que sur les branches de rangement).
- Pas fait : les écrans sur lesquels le dev travaille (Partage, Apprenants, Paramètres, Démos, Centre, lecteur,
  vidéo et zoom de l'éditeur). Ils attendent la fin de ses lots.
- CSS, 8 décembre : les 18 feuilles d'`apps/web` de plus de 600 lignes sont découpées en familles, et le garde
  empêche qu'une feuille repasse cette limite. Le lecteur et `base.css` sont découpés aussi. Restent trois feuilles
  de l'extension, gelées : leur découpe est prête, mais la session n'a pas eu le droit d'écrire dans l'extension.

## 2. Ce qui est fait

| Chantier | Contenu | État |
|---|---|---|
| Étape 0, E1, E2, E3 | Feuille de l'éditeur (5 300 lignes) découpée en 11 feuilles ; garde CSS ; instantané des styles | Fait, en ligne |
| C0 | Instantané des styles dans la CI des branches de rangement ; règle d'adaptation locale acceptée par le propriétaire | Fait |
| C1 | Les trois feuilles « maquette » importées une seule fois | Fait |
| C2 lot A | 15 blocs de `maquette-ajouts.css` rangés dans la feuille de leur classe | Fait |
| C2 à C6, autrement | Les 18 feuilles d'`apps/web` de plus de 600 lignes découpées en familles (sommaire d'`@import` + une feuille par famille) ; garde durci : 600 lignes, carte des familles, classes mortes ; 13 classes mortes retirées | Fait, envoyé au chef d'orchestre |
| A1 | Deux boucles d'import cassées ; ESLint refuse que `components/`, `lib/`, `help/` importent `pages/` | Fait |
| A2 | Garde de dérive de `database.ts` par rapport aux migrations | Fait |
| A3 | Garde des migrations destructrices ; garde de parité des règles de sécurité copiées dans les fonctions serveur | Fait |
| D4 | Accès aux données de l'éditeur, de la liste des démos, des vues d'une démo et des composants partagés : un `api.ts` par zone | Fait, envoyé au chef d'orchestre |
| D5 | Accès aux données du socle (session, espaces, aide, assistant) et des écrans isolés (connexion, inscription, premiers pas, désabonnement) | Fait, envoyé au chef d'orchestre |
| A6 | Mises à jour mineures de 8 dépendances | Fait, envoyé au chef d'orchestre |
| A5 | ESLint sur les 244 scripts e2e ; garde du faux Supabase des tests (chaque fonction et table servie existe dans la vraie base) | Fait, envoyé au chef d'orchestre |
| S1 | Revue de sécurité des 7 fonctions serveur sans jeton (`docs/tech/securite-fonctions-edge.md`) : aucune faille trouvée | Fait |
| S2 | Logique de `track` et `open-demo` sortie dans un fichier testable ; 17 tests ajoutés | Fait |
| S3 | Un seul envoi d'e-mail dans `_shared/email.ts` (trois copies avant) | Fait |
| A7 | Actions de `ci.yml` épinglées par empreinte, durée maximale sur chaque tâche | Fait (`deploy.yml` laissé au chef d'orchestre) |
| G7 | Extension : `background.ts` découpé, textes séparés par langue, données du popup regroupées | Fait pour ce qui est un déplacement |
| G1 | Partage et export : `SharePage.tsx`, `DistributeDialog.tsx`, `ExportDialog.tsx` découpés | Fait, en ligne |
| G2 | Apprenants : `LearnersPage.tsx` découpé | Fait, intégré |
| G3 | Analytics et Console : `AnalyticsPage.tsx`, `ConsoleModels.tsx`, `ConsoleBacklog.tsx` découpés | Fait, intégré |
| D1 | Accès aux données regroupé par zone : Apprenants, Présentateur, Médiathèque, Centre de formation (un fichier `api.ts` chacun) | Fait, envoyé au chef d'orchestre |
| D2 | Accès aux données des Paramètres : un `api.ts` par sous-dossier et un à la racine | Fait, envoyé au chef d'orchestre |
| D3 | Accès aux données de la Console, d'Analytics et de Partage : un `api.ts` par zone | Fait, envoyé au chef d'orchestre |

## 3. Mesures avant et après

| Mesure | Avant | Après |
|---|---:|---:|
| `pages/editor/editor.css` | 5 300 lignes | 14 lignes (sommaire de 11 feuilles) |
| Classes CSS définies dans plusieurs fichiers (garde) | 295 | 238 |
| Fichiers CSS de plus de 1 500 lignes | 6 | 0 |
| Feuilles d'`apps/web` de plus de 600 lignes (hors feuilles générées) | 19 | 0 (la plus longue : 565) |
| Feuilles découpées en familles, contrôlées par la carte du garde | 0 | 22 |
| Classes stylées que le code ne pose plus | 201 relevées | 20 (en doute, raison notée ; liste qui ne peut que diminuer) |
| Boucles d'import entre dossiers de l'app | 2 | 0 |
| Copies du code d'envoi d'e-mail | 3 | 1 |
| Tests de `track` et `open-demo` (fonctions serveur sans jeton) | 0 | 17 |
| `apps/extension/entrypoints/background.ts` | 1 340 lignes | 886 lignes |
| `apps/extension/lib/i18n.ts` | 1 051 lignes | 47 lignes (deux fichiers de textes à côté) |
| Appels directs à Supabase dans le popup de l'extension | 14 | 0 |
| Appels directs à Supabase dans les écrans et les composants de l'app | 555 | 0 |
| `SharePage.tsx` / `DistributeDialog.tsx` / `ExportDialog.tsx` | 1 412 / 1 507 / 1 507 lignes | 1 016 / 394 / 917 |
| `LearnersPage.tsx` | 1 896 lignes | 432 |
| `AnalyticsPage.tsx` / `ConsoleModels.tsx` / `ConsoleBacklog.tsx` | 825 / 812 / 677 lignes | 516 / 170 / 287 |
| Scripts e2e analysés par ESLint | 0 sur 244 | 244 sur 244 |
| Gardes automatiques ajoutés | | 6 (CSS, instantané des styles, types de la base, migrations destructrices, parité des règles, faux Supabase) |

## 4. Les preuves

| Type de changement | Preuve utilisée |
|---|---|
| Déplacement de règles CSS | Instantané : tous les styles calculés de tous les éléments, sur tous les écrans, clair et sombre, 1 440 et 390 px (416 états), comparés avant et après. Plus une vérification de l'ordre des règles pour les états que l'instantané ne voit pas (survols) |
| Découpage de fichiers CSS | Build de production identique à l'octet |
| Déplacement de code de l'app | Typage, tests unitaires, e2e de la zone ; feuilles de style produites identiques à l'octet |
| Regroupement de l'accès aux données | Les requêtes reçues par le faux Supabase pendant les e2e de la zone sont notées avant et après, puis comparées |
| Déplacement de code de l'extension | Typage, 108 tests unitaires, e2e de l'extension lancés en local (16 parcours, 535 vérifications) |
| Fonctions serveur | Tests Deno, dont les nouveaux tests de refus |
| Gardes | Chaque garde a ses tests et a été vu rouge sur un cas d'essai avant d'être branché |

Aucun test n'a été désactivé ni assoupli.

## 5. Ce qui n'est pas fait, et pourquoi

### En attente des lots du dev

| Chantier | Ce qui bloque |
|---|---|
| C5, G6 Démos et Centre | Nouvelle démo et Centre de formation en cours |
| C7, G4 Lecteur | Vidéo, zoom et Centre en cours |
| G5 Éditeur (gros fichiers) | Vidéo et zoom en cours |

### Abandonné ou réduit, avec la raison

- **C2, C3, C4 et C6 (`maquette-ajouts.css`, `inspector.css`, `app.css`, feuilles des Paramètres, du partage, du
  présentateur, de la console, des apprenants)** : abandonnés le 2 décembre sous leur première forme (déplacer les
  règles vers les feuilles des écrans : une règle déplacée pouvait manquer sur un écran, et le garde comptait des
  écarts de plus). **Repris le 8 décembre autrement** : chaque feuille est découpée sur place, en familles, derrière
  un sommaire qui garde l'ordre. Rien ne change de moment de chargement, le garde ne compte aucun écart de plus.
  Ce qui reste vrai : isoler vraiment ces classes (une classe, un écran) demande de réécrire des sélecteurs, donc
  un travail avec l'UX, écran par écran.
- **Gros composants restants** : le panneau de partage (900 lignes), `ExportDialog` (917), `PresenterPage` (757),
  `PathsDialog` (628). Chacun est un seul composant : le couper demande d'en extraire des morceaux de logique, ce
  n'est plus un déplacement.
- **63 règles `fd-*` nues dans `app.css`** : leur place est `packages/ui`. Décision de l'UX.
- **Popup et écrans de vérification de l'extension** : leur état est partagé par des variables de module. Les
  découper plus loin n'est plus un déplacement.

### Pas commencé

A4 (traductions par zone), le découpage du faux Supabase des tests (3 800 lignes, suite de A5),
A8 (5 classes CSS mortes de l'éditeur), G8 (paquets partagés : attend le lot vidéo et
zoom, qui touche `packages/manifest`). Épingler les actions de `deploy.yml` : au chef d'orchestre.

## 6. Décisions qui attendent le propriétaire

| Sujet | Recommandation |
|---|---|
| Lecteur sur une adresse séparée | À faire quand le nom de domaine est choisi, avec redirection des anciens liens |
| CSP stricte sur l'app | Commencer en mode « rapport seulement » |
| Réécrire l'historique git pour alléger le dépôt | Ne pas le faire |
| Sortir les captures de recette de `docs/` | À décider avec l'UX |
| `@layer` | Attendre ; peut-être inutile |
| Mises à jour majeures de dépendances | Une par une |
| CORS des fonctions serveur sans jeton | Ne restreindre qu'après accord |
| `maquette.css` qui n'est plus la sortie de son générateur | Voir `docs/tech/dettes.md` |

## 7. À faire lors de la migration d'infrastructure

Le propriétaire prévoit un vrai nom de domaine, une base PostgreSQL directe à la place de Supabase, et Azure à la
place de Brevo pour les e-mails. Reportés à ce moment-là :

- lecteur sur une origine séparée, CSP liée aux domaines, CORS restreint à des origines fixes ;
- secret dédié pour les liens d'accès ;
- remplacement de Supabase : les modules d'accès aux données (D1 à D5) sont faits pour que ce remplacement ne
  touche qu'eux. C'est maintenant le cas de toute l'app et du popup de l'extension : plus aucun écran ni
  composant n'appelle Supabase directement. Les appels se trouvent dans les `api.ts` de chaque zone et dans
  une douzaine de modules de données plus anciens (`lib/publish.ts`, `lib/ai.ts`, `lib/platform.ts`,
  `pages/export/exportData.ts`, `pages/invite/inviteApi.ts`…) ;
- changement de fournisseur d'e-mail : un seul fichier à modifier, `supabase/functions/_shared/email.ts`.

## 8. Pour plus tard

- Deux remarques sur `open-demo`, sans gravité, notées dans `docs/tech/dettes.md` (corps JSON `null`, taille
  maximale du jeton).
- `docs/ux/composants.md` cite encore l'ancien chemin de l'assistant (`components/ai/`) : document de l'UX, non
  touché.
- L'e2e vidéo de l'extension a une vérification (« focus visible sur #send ») qui échoue parfois en local et
  passe en CI.
- GitHub a lancé certaines CI avec 15 minutes de retard le 2 décembre : attendre avant de conclure qu'un envoi
  n'a pas déclenché de passage.

## 9. Risques restants

| Risque | Niveau | Quoi faire s'il se produit |
|---|---|---|
| Un état d'écran que ni l'instantané ni la relecture ne couvrent | Faible | `git revert` du commit concerné, puis ajouter l'état à l'instantané |
| Faux rouge de l'instantané en CI (écran lent) | Faible | L'outil rouvre déjà l'écran au calme ; relire le journal avant de conclure |
| Le garde des migrations ne voit pas une forme rare d'instruction destructrice | Faible | Il complète la relecture, il ne la remplace pas |

Retour arrière : chaque chantier est une suite de commits qui ne changent aucun comportement. Un `git revert`
suffit ; pour le CSS, relancer ensuite `node scripts/check-css-scope.mjs --init`.
