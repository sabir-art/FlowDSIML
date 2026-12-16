# L27 · Journal des téléchargements

Décision du propriétaire (15/12, transmise par le chef) :
- chaque téléchargement est tracé ;
- les PDF, HTML et paquets SCORM sont fabriqués par le serveur, qui applique la règle « Téléchargement des exports » (L27 §4.2, règle 4). Cela règle la dette du 19/11 (« exports générés dans le navigateur ») ;
- un écran « journal des téléchargements » montre ces traces.

Cette spec couvre l'écran. La partie serveur appartient au dev.

Maquette : `docs/ux/maquettes/refonte/l27-journal/`. Elle est injectée dans l'app locale avec le faux backend et des données fictives (Acme, Camille Durand, Sami Leroy) ; le script `maquette-journal.cjs` la régénère.

| Capture | État |
|---|---|
| `journal-full-{light,dark}-1440.png` | Journal rempli : filtres, période, 8 lignes, « Afficher 50 de plus » |
| `journal-filtered-{light,dark}-1440.png` | Filtres actifs (HTML, Camille Durand) et infobulle de la raison d'un refus |
| `journal-noresult-{light,dark}-1440.png` | Aucun résultat (EMPTY-01, sorte 2) |
| `journal-empty-{light,dark}-1440.png` | Premier usage (EMPTY-01, sorte 1, avec aperçu) |
| `journal-full-{light,dark}-390.png`, `journal-empty-{light,dark}-390.png` | Mobile |

## 1. Place dans l'outil

- **Paramètres › Espace › Téléchargements**, dernière entrée du groupe, après Confidentialité. Route `/settings/downloads`. Icône Lucide `file-down` en 16 px, comme les autres entrées (NAV-02 §11.7.2).
- **Accès** : propriétaires et administrateurs (`workspace.settings`). Les éditeurs et les lecteurs ne voient pas l'entrée, et la route les renvoie vers Paramètres.
  - Raison : le journal nomme des membres et montre leur activité.
- **Fil d'Ariane** : « Espace › Téléchargements ».
- **Lien d'entrée depuis Sécurité** : sous la règle 4 « Téléchargement des exports » de la carte « Règles de partage », ajouter le lien « Voir le journal des téléchargements ».
  - Pour un plan qui n'a pas les règles (L27 §4.6), ce lien reste actif : le journal ne dépend pas du plan (voir §8, question 1).

## 2. En-tête (SETTINGS-HDR-01)

- **Titre (h1)** : « Téléchargements ».
- **Phrase** : « Chaque fichier exporté depuis l’espace : qui, quelle démo, quel format et quand. »
- **Actions** :
  - Recherche « Démo ou membre ». Nom accessible : « Rechercher une démo ou un membre ». Raccourci Ctrl K, comme Équipe.
  - Bouton secondaire « Exporter en CSV » (icône `download`). Il exporte les lignes qui correspondent aux filtres et à la période.
    - À 390 px, il devient un bouton à icône seule, avec le même nom accessible.
    - Journal vide : `aria-disabled="true"`, avec l'infobulle « Rien à exporter pour l’instant. ».
    - Cet export est lui-même tracé, au format « CSV » et avec la démo « Journal des téléchargements ».

## 3. Filtres et période (COL-01, PAGE-01 : en 1re ligne, sous l'en-tête)

- **Filtres** : composants `fd-filter` d'Analytics, à gauche.
  - « Format » : Tous, PDF, HTML, SCORM, MP4, GIF, Hors ligne (export hors ligne de Diffuser ; EN « Offline »), CSV.
  - Pas de filtre « Démo » : la recherche « Démo ou membre » couvre ce besoin, avec la même logique que dans Équipe.
  - « Membre » : Tous, puis les membres et les clés d'accès, avec une recherche dans le menu au-delà de 8 entrées.
  - « Résultat » : Tous, Téléchargé, Refusé, Échec.
  - Un filtre actif prend le style `fd-filter--active` et n'affiche que sa valeur, comme dans Analytics.
- **Période** : `fd-segmented` à droite, avec « 7 j », « 30 j » (par défaut), « 90 j » et « 12 mois ».
  - Pas de dates libres en v1 : l'export CSV couvre les besoins d'audit.
- **État dans l'URL** : filtres, période et recherche sont gardés dans l'URL (`?format=html&membre=…&resultat=…&periode=30`). Un lien copié rouvre la même vue.
- **Résumé sous les filtres** :
  - h2, selon la période : « 7 derniers jours », « 30 derniers jours », « 90 derniers jours » ou « 12 derniers mois ».
  - Sans filtre : « {{n}} téléchargements, dont {{r}} refusés. Le journal garde 12 mois. ». Sans refus : « {{n}} téléchargements. Le journal garde 12 mois. ».
  - Avec un filtre ou une recherche : « {{n}} téléchargements correspondent aux filtres. ».

## 4. Tableau (`stg-table`)

Les lignes vont de la plus récente à la plus ancienne ; il n'y a pas de tri par colonne en v1.

| Colonne | Contenu |
|---|---|
| Date | « 15 déc. 2026 · 14 h 32 », heure sur deux chiffres (« 08 h 57 »), comme dans l'Historique : heure locale du navigateur, chiffres tabulaires, gris. Élément `<time datetime="…">` avec la date ISO complète. Infobulle : date longue avec le fuseau (« lundi 15 décembre 2026, 14:32:08 (UTC+1) »). |
| Membre | Avatar et nom, avec « Vous » en gris pour soi. Clé d'API : icône `key-round` dans un rond gris, puis « Clé d’accès « {{nom}} » ». Membre parti : nom gardé, puis « Ancien membre » en gris. |
| Démo | Nom en lien vers l'éditeur de la démo, puis la version publiée en 12 px gris sur la ligne du dessous : « Version 12 ». Brouillon jamais publié : « Brouillon ». Démo supprimée : « Démo supprimée » en italique gris, sans lien. Export du journal : « Journal des téléchargements », sans lien. |
| Format | Pastille `stg-pill` : PDF, HTML, SCORM, MP4, GIF ou CSV. Si le serveur a fabriqué le fichier, sa taille s'affiche à droite de la pastille, en 12 px gris : « 2,4 Mo » (format français, virgule décimale). |
| Résultat | `fd-status-badge` : « Téléchargé » (success), « Refusé » (danger) ou « Échec » (attention), suivi d'un bouton `stg-info-btn` qui donne la raison (§6). Le texte porte le sens, la couleur ne fait que le doubler. |

- **Pagination** : 50 lignes. En bas, un bouton fantôme « Afficher 50 de plus », puis « {{shown}} sur {{total}} » en 12 px gris. Le focus se place sur la première ligne ajoutée.
- **Ligne** : rien n'est cliquable, à part le lien de la démo et le bouton d'information. Pas de menu ⋯ : une trace ne se modifie pas et ne se supprime pas.
- **390 px** (moins de 600 px) : une ligne devient une carte sur deux rangées.
  - 1re rangée : la démo à gauche, le format à droite.
  - 2e rangée : « {{membre}} · 15 déc. · 14 h 32 » en 12 px gris à gauche, le résultat à droite.
  - L'en-tête du tableau est masqué visuellement, mais il reste lisible par les lecteurs d'écran (pas de `display:none` sur `<thead>` en production : utiliser `sr-only`).

## 5. États

1. **Premier usage** (EMPTY-01, sorte 1, avec aperçu) :
   - **Titre** : « Aucun téléchargement pour l’instant ».
   - **Phrase** : « Chaque export d’une démo en PDF, HTML, SCORM ou MP4 s’affichera ici, avec le membre, le format et l’heure. »
   - **Aperçu** : 2 lignes (avatar, démo, « Camille Durand · 15 déc., 14 h 32 », pastille SCORM, puis la même chose avec PDF).
   - Pas de bouton : rien ne se crée ici. Les filtres et la période sont masqués.
2. **Aucun résultat** (EMPTY-01, sorte 2) :
   - Icône `search-x` en 20 px, titre « Aucun téléchargement ne correspond à ces filtres », phrase « Changez la période ou retirez un filtre. ».
   - Bouton « Effacer les filtres », qui remet aussi la période à 30 j.
3. **Chargement** : 5 lignes squelettes, à la hauteur des vraies lignes, sans décalage à l'arrivée des données.
4. **Erreur de chargement** (ERR-01) : « Le journal n’a pas pu être chargé. », avec le bouton « Réessayer », à la place du tableau. Les filtres restent visibles.

## 6. Ce qui est tracé, et le texte de chaque résultat

Une ligne est écrite par le serveur **à chaque demande de fichier**, qu'elle réussisse ou non :
- exports PDF, HTML, SCORM, MP4 et GIF d'une démo, depuis l'app ou l'API (clé d'accès) ;
- export CSV de ce journal.

| Résultat | Quand | Raison (infobulle et nom accessible du bouton d'info) |
|---|---|---|
| Téléchargé | Le fichier a été remis. | — (pas de bouton) |
| Refusé | La règle « Téléchargement des exports » est désactivée. | « Les exports sont désactivés dans Sécurité › Règles de partage. » |
| Refusé | Le rôle ou le dossier ne le permet pas (L27 §4.5). | « Ce membre n’a pas accès à cette démo. » |
| Échec | Le serveur n'a pas pu fabriquer le fichier. | « Le fichier n’a pas pu être préparé. Rien n’a été téléchargé. » |
| Refusé (`RATE_LIMIT`) | Plus de 60 exports en une heure pour la même personne. | « Limite de 60 exports par heure atteinte. » |
| Refusé (cause inconnue) | Le serveur refuse sans code connu. | « Refusé pour une raison non précisée. » |

**Phrase sous la cause** : dans l'infobulle d'une ligne « Refusé », la cause est suivie de « Aucun fichier n’a été créé. » (EN “No file was created.”). Elle remplace le texte provisoire « Refusé par le serveur avant la création du fichier. » : on ne parle pas du « serveur » au membre, et la cause dit déjà pourquoi. Exemple : « Limite de 60 exports par heure atteinte. Aucun fichier n’a été créé. ».

**Message à la personne qui exporte** (décision du 16/12 : **écran d'erreur de la fenêtre d'export**, comme les autres erreurs d'export, et non un toast ; la personne garde ses réglages). Sous la phrase de la cause : « Détail : Aucun fichier n’a été créé. ». La fenêtre SCORM et la fenêtre hors ligne (Diffuser) affichent les mêmes phrases pour ces deux codes.

| Code | FR | EN (provisoire) |
|---|---|---|
| `RATE_LIMIT` (minutes connues) | Vous avez lancé 60 exports en une heure. Réessayez dans {{minutes}} min. | You’ve started 60 exports in an hour. Try again in {{minutes}} min. |
| `RATE_LIMIT` (sans délai) | Vous avez lancé 60 exports en une heure. Réessayez un peu plus tard. | You’ve started 60 exports in an hour. Try again a little later. |
| Cause inconnue | L’export n’a pas pu être lancé. Réessayez dans un instant. | The export couldn’t be started. Try again in a moment. |

Boutons :
- cause inconnue : « Réessayer » (principal, il relance avec les mêmes réglages) et « Fermer » ;
- `RATE_LIMIT` et les causes connues : « Fermer » seul.

À l'ouverture de l'écran d'erreur, le focus va sur le titre de l'erreur. La phrase est en `role="alert"`.


- **Toujours** : la démo (identifiant et nom au moment de l'export), la version publiée, le format, le membre ou la clé, l'heure exacte et le résultat. Si le serveur a fabriqué le fichier, sa taille aussi.
- **Origine** (`export_log`, retour du dev du 15/12) : « Serveur » quand le serveur a fabriqué le fichier, « Navigateur » quand le navigateur l'a fabriqué avec un ticket. On ne l'affiche pas dans le tableau, car c'est un détail technique pour le membre. Elle figure dans le CSV, et dans l'infobulle de la date : « … (UTC+1) · Fabriqué par le serveur » ou « … · Fabriqué dans le navigateur ».
- **Refus et échecs** : `export_log` doit aussi enregistrer les demandes refusées par la règle ou par l'accès, et les échecs de fabrication. Sans ces lignes, le résultat « Refusé » et le filtre « Résultat » n'ont pas de données. Les lignes sont **en lecture seule**, même pour le propriétaire.
- **Jamais** : l'adresse IP ou le navigateur. Ce n'est pas utile à la question « qui a exporté quoi », et Confidentialité limite déjà ce que l'espace mesure.
- **Conservation** : 12 mois, puis suppression automatique. La phrase « Le journal garde 12 mois. » du résumé le dit.
- **Côté membre qui exporte**, quand la règle est désactivée : rien ne change dans l'app, les menus restent désactivés (L27 §4.2). Le refus côté serveur ne se voit que si quelqu'un contourne l'interface : il reçoit le message d'erreur existant (`RULE_EXPORTS`).

## 7. Textes (FR ; anglais provisoire, D5)

| Clé proposée | FR | EN (provisoire) |
|---|---|---|
| `settings.downloads` | Téléchargements | Downloads |
| `downloads.desc` | Chaque fichier exporté depuis l’espace : qui, quelle démo, quel format et quand. | Every file exported from the workspace: who, which demo, which format and when. |
| `downloads.search` | Démo ou membre | Demo or member |
| `downloads.searchLabel` | Rechercher une démo ou un membre | Search for a demo or a member |
| `downloads.exportCsv` | Exporter en CSV | Export as CSV |
| `downloads.exportEmpty` | Rien à exporter pour l’instant. | Nothing to export yet. |
| `downloads.filter.format` / `.member` / `.result` | Format / Membre / Résultat | Format / Member / Result |
| `downloads.filter.all` | Tous | All |
| `downloads.period.7` / `30` / `90` / `365` | 7 j / 30 j / 90 j / 12 mois | 7 d / 30 d / 90 d / 12 months |
| `downloads.periodTitle.*` | 7 derniers jours / 30 derniers jours / 90 derniers jours / 12 derniers mois | Last 7 days / Last 30 days / Last 90 days / Last 12 months |
| `downloads.summary_one` / `_other` | {{count}} téléchargement / {{count}} téléchargements | {{count}} download / {{count}} downloads |
| `downloads.summaryRefused_one` / `_other` | , dont {{count}} refusé / , dont {{count}} refusés | , {{count}} refused |
| `downloads.retention` | Le journal garde 12 mois. | The log is kept for 12 months. |
| `downloads.summaryFiltered_one` / `_other` | {{count}} téléchargement correspond aux filtres. / {{count}} téléchargements correspondent aux filtres. | {{count}} download matches the filters. / {{count}} downloads match the filters. |
| `downloads.col.date` / `member` / `demo` / `format` / `result` | Date / Membre / Démo / Format / Résultat | Date / Member / Demo / Format / Result |
| `downloads.caption` | Journal des téléchargements | Download log |
| `downloads.key` | Clé d’accès « {{name}} » | Access key “{{name}}” |
| `downloads.formerMember` | Ancien membre | Former member |
| `downloads.deletedDemo` | Démo supprimée | Deleted demo |
| `downloads.version` | Version {{n}} | Version {{n}} |
| `downloads.draft` | Brouillon | Draft |
| `downloads.origin.server` | Fabriqué par le serveur | Made by the server |
| `downloads.origin.browser` | Fabriqué dans le navigateur | Made in the browser |
| `downloads.result.ok` / `refused` / `failed` | Téléchargé / Refusé / Échec | Downloaded / Refused / Failed |
| `downloads.why.rule` | Les exports sont désactivés dans Sécurité › Règles de partage. | Exports are turned off in Security › Sharing rules. |
| `downloads.why.access` | Ce membre n’a pas accès à cette démo. | This member doesn’t have access to this demo. |
| `downloads.why.failed` | Le fichier n’a pas pu être préparé. Rien n’a été téléchargé. | The file couldn’t be prepared. Nothing was downloaded. |
| `downloads.more` | Afficher 50 de plus | Show 50 more |
| `downloads.count` | {{shown}} sur {{total}} | {{shown}} of {{total}} |
| `downloads.empty.title` | Aucun téléchargement pour l’instant | No downloads yet |
| `downloads.empty.body` | Chaque export d’une démo en PDF, HTML, SCORM ou MP4 s’affichera ici, avec le membre, le format et l’heure. | Every PDF, HTML, SCORM or MP4 export of a demo will show here, with the member, the format and the time. |
| `downloads.none.title` | Aucun téléchargement ne correspond à ces filtres | No downloads match these filters |
| `downloads.none.body` | Changez la période ou retirez un filtre. | Change the period or remove a filter. |
| `downloads.none.clear` | Effacer les filtres | Clear filters |
| `downloads.loadError` | Le journal n’a pas pu être chargé. | The log couldn’t be loaded. |
| `downloads.logExport` | Journal des téléchargements | Download log |
| `security.rules.seeLog` | Voir le journal des téléchargements | See the download log |

- **Typographie** : espace insécable avant « : » ; « 14 h 32 » avec des espaces insécables ; « 7 j » insécable.
- **Dates** : en anglais, le format en-GB s'applique (spec `dates-en-gb.md`) : « 15 Dec 2026 · 14:32 ».
- **Tailles** : « 840 Ko », « 2,4 Mo », « 1,1 Go » (EN « 840 KB », « 2.4 MB »).

**Colonnes du CSV** : `date_iso`, `membre`, `email`, `cle_acces`, `demo`, `demo_id`, `version`, `format`, `taille_octets`, `origine` (serveur ou navigateur), `resultat`, `raison`. Le fichier est en UTF-8 avec BOM, séparateur « ; » pour l'ouverture directe dans un tableur français. Son nom : `telechargements-{{espace}}-{{AAAA-MM-JJ}}.csv`.

## 8. Décisions du chef (15/12)

1. **Plan** : le journal est disponible pour **tous les plans**. Les règles de partage restent Enterprise.
2. **Exports CSV des leads, des apprenants et d'Analytics** : ils seront tracés **en v2**. La v1 trace les exports de démo et l'export du journal lui-même.
3. **Conservation** : **12 mois**, aussi confirmée par le dev (`export_log`).

## 9. Accessibilité et recette

- `<table>` avec `<caption class="sr-only">Journal des téléchargements</caption>` et des `th scope="col"`.
- Le résumé (h2 et phrase) est en `aria-live="polite"` : il annonce le nouveau total après un changement de filtre.
- Les boutons d'information ont la raison comme nom accessible, et l'infobulle s'ouvre au focus comme au survol.
- Les filtres sont des boutons de menu (`aria-haspopup="menu"`). La période est un `radiogroup` nommé « Période ».

**e2e `journal-telechargements.e2e.cjs`**, en clair et en sombre, à 1440 et 390 px :
1. Un éditeur ne voit pas l'entrée, et `/settings/downloads` le renvoie vers Paramètres.
2. Un export PDF depuis l'éditeur écrit une ligne « Téléchargé » avec le bon membre, la bonne démo et le bon format.
3. Règle 4 désactivée, puis appel direct de l'export par le serveur : ligne « Refusé », avec la raison en nom accessible.
4. Les filtres Format, Membre et Résultat, puis la période 7 j, se reflètent dans l'URL et le résumé.
5. Avec un filtre sans résultat : état EMPTY-01 sorte 2, et « Effacer les filtres » rend toutes les lignes.
6. Journal vide : état premier usage, aucun bouton dans l'état vide, « Exporter en CSV » en `aria-disabled`.
7. L'export CSV contient les lignes filtrées et ajoute sa propre ligne « CSV ».
8. Une démo supprimée affiche « Démo supprimée » sans lien.
9. axe sans violation, et aucun débordement horizontal à 390 px.

## 10. Hors périmètre

- États des boutons d'export pendant la fabrication par le serveur (« Préparation du fichier… ») : à préciser si la fabrication dépasse 2 s. Je les ajouterai sur demande.
- Alertes, par exemple un e-mail au propriétaire en cas de refus.
- Tri par colonne et dates libres.
