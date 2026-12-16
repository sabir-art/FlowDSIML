# L27 : exports vérifiés par le serveur

Décision du propriétaire (15/12, « on fait tout le plan ») : (a) ticket et journal, (b) PDF, HTML et SCORM fabriqués
par le serveur, (c) écran du journal (spec et maquette UX à venir).

Limite à garder en tête : un membre qui peut ouvrir une démo en voit le contenu. Aucun export côté serveur n'empêche
de le recopier ou d'en faire des captures d'écran. L27 garantit que l'app et son API ne fabriquent aucun fichier
d'export quand la règle l'interdit, et qu'on sait qui a exporté quoi.

## (a) Ticket et journal

Migration `20261216090000_journal_exports.sql`, test `supabase/tests/journal_exports.test.sql` (32 tests).

- Table `export_log` (colonnes de la spec UX `l27-journal-telechargements.md` §6) : espace, démo (identifiant, nom et
  numéro de version au moment de l'export), format (`pdf`, `html`, `gif`, `mp4`, `scorm`, `offline`, `csv`), origine
  (`client` : fichier fabriqué dans le navigateur avec un ticket ; `server` : partie b), membre ou clé d'accès,
  résultat (`ok`, `refused`, `failed`) et raison (`rule`, `access`, `failed`), taille, date. RLS : lecture par les
  administrateurs et le propriétaire de l'espace ; aucune écriture directe, même pour eux.
- `export_begin(p_demo, p_format)`, security definer, rend `{ok, id}` ou `{ok: false, code}` :
  - refus écrits au journal : `RULE_EXPORTS` (règle de l'espace) et `FORBIDDEN` pour un membre sans accès au dossier ;
  - `RATE_LIMIT` (60 demandes par heure et par personne, refus du plafond non comptés) : `minutes` avant une nouvelle
    place ; une ligne « refused / rate » au plus par heure et par personne ;
  - refus sans ligne : `FORBIDDEN` hors de l'espace, `NOT_PUBLISHED` ; `BAD_FORMAT` est une erreur.
  Tout membre peut exporter (lecteur compris), comme aujourd'hui dans Partager › Exporter.
- `export_failed(p_id)` : fichier impossible à fabriquer ou export annulé, la ligne passe en « Échec ».
- Purge : `private.purge_export_log()`, chaque nuit (pg_cron), lignes de plus de 12 mois.
- Client : `apps/web/src/pages/export/exportTicket.ts`. Le ticket est demandé avant de fabriquer chaque fichier :
  fenêtre d'export (PDF, HTML accessible, GIF, MP4), paquet SCORM et version hors ligne (Diffuser). Un refus montre
  l'écran d'erreur de l'export avec la phrase du refus ; SCORM et hors ligne montrent leur erreur « serveur »
  existante.
- e2e : `export-ticket` (CI part 5 : tickets, refus écrit au journal, échec) ; `distribute` et `hors-ligne` vérifient
  le ticket `scorm` et `offline`.

Ce que (a) ne garantit pas : le fichier reste fabriqué dans le navigateur. Un membre qui contourne l'app peut en
produire un sans ticket, donc sans ligne au journal. (b) ferme ce point pour PDF, HTML et SCORM.

## (b) Fabrication par le serveur

Décision du propriétaire et du chef (16/12) : PDF, HTML et SCORM fabriqués par le serveur quand c'est possible ; le
fichier est rendu dans la réponse, rien n'est stocké.

- Fonction Edge `exports` (`supabase/functions/exports/`, JWT vérifié). Elle demande le ticket `export_begin` au nom du
  membre (même règle, même accès, même journal que (a)), puis seulement lit la version publiée et ses captures avec
  la clé de service, et note la ligne du journal en origine « serveur » avec la taille, ou en « Échec ».
- Code partagé : `supabase/functions/_shared/exports/exports.gen.js`, copie groupée de `packages/exports`
  (`server.ts`) par `scripts/build-exports-server.mjs`, contrôlée au lint (`--check`). Ne jamais l'éditer à la main.
- Version accessible (HTML) : fabriquée par le serveur.
  - Captures entières, recadrées en CSS comme dans le lecteur public (`cropImageStyle`) ; la zone hors cadre reste
    dans le fichier, comme dans la démo publiée (dette notée).
  - Étape vidéo : pas de vignette (le serveur ne décode pas la vidéo).
  - Textes : modèles fournis par l'app ({{n}}, {{title}}, {{version}}), 300 caractères au plus, remplis et échappés
    par le serveur ; aucun HTML du client n'est repris.
  - Captures au-delà de 60 Mo : `TOO_BIG`, ligne en « Échec », aucun fichier.
- Tests : Deno `exports/lib_test.ts` ; e2e `version-accessible` (fichier du serveur, journal « serveur ») et
  `export-ticket` (refus du serveur sur la version accessible). Le faux Supabase des e2e exécute la vraie logique de
  la fonction (`lib.ts`, importé par Node).
- Paquet SCORM (Diffuser) : fabriqué par le serveur (`exports/scorm.ts`, format `scorm`), même contenu que le
  paquet que l'app assemblait.
  - Lecteur hors ligne : `supabase/functions/_shared/exports/offline.gen.js`, compilé comme le module virtuel de
    l'app (`bundleOffline` de `apps/web/vite.offline.ts`) par `scripts/build-exports-server.mjs`. Tout changement du
    lecteur hors ligne (`apps/player`, `packages/player-core`…) demande de relancer ce script : le lint échoue sinon.
  - Zip écrit en flux, fichier par fichier (fflate, regroupé dans `exports.gen.js`) : la mémoire de la fonction reste
    à la taille du plus gros fichier, ce qui garde le plafond de 500 Mo (spec L16 §4).
  - Contrôles avant le premier octet : ticket (403, 409, 429), taille de chaque fichier lue sans le télécharger
    (`info` du stockage) ; capture absente : 422 `IMAGE` avec l'étape (« Ouvrir l'étape n ») ; plus de 500 Mo :
    413 `TOO_BIG`. Chemins contrôlés (ni adresse, ni `..`, ni chemin absolu).
  - Capture illisible (recette UX, P2) : avant le flux, le serveur lit les 16 premiers octets de chaque capture
    (lecture d'une plage) ; une capture qui n'est ni PNG, ni JPEG, ni GIF, ni WebP donne 422 `IMAGE_UNREADABLE` avec
    l'étape. L'app affiche le même écran que pour une capture absente (« La capture de l'étape n est illisible… »,
    « Ouvrir l'étape n »), sans « Réessayer » : on corrige l'étape puis on relance avec « Générer le paquet ».
  - Pendant le flux : chaque capture est vérifiée de nouveau (premiers octets), et chaque fichier doit avoir la
    taille contrôlée (cas d'un fichier remplacé entre le contrôle et la lecture). Sinon le flux est coupé : le zip n'est jamais
    fermé (pas de fin de répertoire). La ligne du journal est notée « serveur » avec la taille réelle à la fin, ou
    « Échec » sur erreur ou interruption, une seule fois.
  - Taille exacte du zip annoncée avant le flux (`x-export-size`), calculée d'après les noms et les tailles
    (`zipSize`, vérifié contre la sortie de fflate). L'app compare les octets reçus : flux coupé ou taille
    différente, écran d'erreur « serveur » de Diffuser et aucun fichier gardé (consigne du chef, 16/12).
  - Ordre du zip : captures, voix, puis textes et lecteur. `x-export-images` et `x-export-images-size` donnent le
    nombre et les octets des captures : l'app affiche « Captures n sur N » d'après les octets reçus. Le compte ne
    recule jamais et n'atteint N qu'une fois le paquet entier reçu et vérifié (recette UX, P3).
  - Tests : Deno `exports/scorm_test.ts` (dont l'échec en cours de flux) ; vitest `exportServer.test.ts` (flux,
    avancement, erreurs, paquet incomplet) ; e2e `distribute` (paquet du serveur dézippé et joué dans un faux LMS,
    SCORM 1.2 et 2004, capture absente, flux coupé). Le faux
    serveur rend la réponse en une fois (Playwright ne sert pas de flux) : l'avancement est vérifié par vitest.
- PDF : reste fabriqué dans le navigateur avec un ticket (piste 2), tant que la mesure de conversion WebP → JPEG n'a
  pas pu être faite. MP4, GIF et version hors ligne : dans le navigateur avec un ticket.

## (c) Écran du journal des téléchargements

Spec UX `l27-journal-telechargements.md` (commit UX 47f2afbd, §8 536056f0), maquette `l27-journal`.

- Paramètres › Espace › Téléchargements (`/settings/downloads`), propriétaires et administrateurs ; les autres rôles
  sont renvoyés vers Paramètres. Lien « Voir le journal des téléchargements » sous la règle 4 de Sécurité.
- Base (migration `20261216130000_journal_ecran.sql`, pgTAP `journal_ecran.test.sql`) :
  - `export_log_page` : période (7, 30, 90 jours, 12 mois), format, résultat, membre (`u:…`) ou clé (`k:…`),
    recherche (démo, nom, adresse, clé), pagination, totaux et refus ; dit si le membre est parti et si la démo est
    effacée ou à la corbeille ;
  - `export_log_actors` : membres et clés du journal (filtre « Membre ») ;
  - `export_log_csv` : ligne « csv » de l'export du journal lui-même.
- App : `apps/web/src/pages/settings/downloads/` (api, mise en forme et CSV testés, ligne, page, feuille `jt-`).
- e2e `journal-telechargements` (part 6), en clair et en sombre.

