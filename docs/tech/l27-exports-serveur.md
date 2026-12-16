# L27 : exports vérifiés par le serveur

Décision du propriétaire (15/12, « on fait tout le plan ») : (a) ticket et journal, (b) PDF, HTML et SCORM fabriqués
par le serveur, (c) écran du journal (spec et maquette UX à venir).

Limite à garder en tête : un membre qui peut ouvrir une démo en voit le contenu. Aucun export côté serveur n'empêche
de le recopier ou d'en faire des captures d'écran. L27 garantit que l'app et son API ne fabriquent aucun fichier
d'export quand la règle l'interdit, et qu'on sait qui a exporté quoi.

## (a) Ticket et journal

Migration `20261216090000_journal_exports.sql`, test `supabase/tests/journal_exports.test.sql` (21 tests).

- Table `export_log` : espace, démo, version publiée, format (`pdf`, `html`, `gif`, `mp4`, `scorm`, `offline`),
  origine (`client` : fichier fabriqué dans le navigateur avec un ticket ; `server` : partie b), auteur, taille, date.
  RLS : lecture par les administrateurs et le propriétaire de l'espace ; aucune écriture directe.
- `export_begin(p_demo, p_format)`, security definer : refuse `FORBIDDEN` (pas membre, autre espace, dossier
  restreint sans accès), `RULE_EXPORTS` (règle de l'espace), `NOT_PUBLISHED`, `BAD_FORMAT`, `RATE_LIMIT` (60 exports
  par heure et par personne) ; sinon écrit une ligne et rend son identifiant. Tout membre peut exporter (lecteur
  compris), comme aujourd'hui dans Partager › Exporter.
- Purge : `private.purge_export_log()`, chaque nuit (pg_cron), lignes de plus de 12 mois.
- Client : `apps/web/src/pages/export/exportTicket.ts`. Le ticket est demandé avant de fabriquer chaque fichier :
  fenêtre d'export (PDF, HTML accessible, GIF, MP4), paquet SCORM et version hors ligne (Diffuser). Un refus montre
  l'écran d'erreur de l'export avec la phrase du refus ; SCORM et hors ligne montrent leur erreur « serveur »
  existante.
- e2e : `export-ticket` (CI part 5) ; `distribute` et `hors-ligne` vérifient le ticket `scorm` et `offline`.

Ce que (a) ne garantit pas : le fichier reste fabriqué dans le navigateur. Un membre qui contourne l'app peut en
produire un sans ticket, donc sans ligne au journal. (b) ferme ce point pour PDF, HTML et SCORM.
