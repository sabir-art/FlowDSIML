-- Tests pgTAP : ticket et journal des exports (migration 20261216090000, L27 partie a).
-- Membre et lecteur, autre espace, dossier restreint, règle « Téléchargement des exports », démo non publiée, format,
-- plafond par heure, journal (nom et version, origine, auteur, résultat et raison, refus et échecs), lecture seule
-- réservée aux administrateurs, purge à 12 mois.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(32);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000e1001', 'proprietaire-exports@example.com'),
  ('00000000-0000-0000-0000-0000000e1002', 'lecteur-exports@example.com'),
  ('00000000-0000-0000-0000-0000000e1003', 'autre-espace-exports@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- Espace A (propriétaire, lecteur), espace B
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
create temp table ctx as select (public.create_workspace('Exports')).id as ws;
grant all on ctx to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000e1003');
insert into ctx select (public.create_workspace('Ailleurs')).id;
reset role;
create temp table w as select
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000e1001')) as a,
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000e1003')) as b;
grant all on w to authenticated;
insert into public.members (workspace_id, user_id, role)
  values ((select a from w), '00000000-0000-0000-0000-0000000e1002', 'viewer');
-- Démos de A : publiée, brouillon, publiée dans un dossier restreint ; démo publiée de B
insert into public.folders (id, workspace_id, name) values
  ('00000000-0000-0000-0000-0000000e10f1', (select a from w), 'Direction');
insert into public.demos (id, workspace_id, folder_id, title, status) values
  ('00000000-0000-0000-0000-0000000e10d1', (select a from w), null, 'Créer une fiche', 'published'),
  ('00000000-0000-0000-0000-0000000e10d2', (select a from w), null, 'Brouillon', 'draft'),
  ('00000000-0000-0000-0000-0000000e10d3', (select a from w), '00000000-0000-0000-0000-0000000e10f1', 'Budget', 'published'),
  ('00000000-0000-0000-0000-0000000e10d9', (select b from w), null, 'Ailleurs', 'published');
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000000e10e1', '00000000-0000-0000-0000-0000000e10d1', (select a from w), 1, '{}'),
  ('00000000-0000-0000-0000-0000000e10e3', '00000000-0000-0000-0000-0000000e10d3', (select a from w), 1, '{}'),
  ('00000000-0000-0000-0000-0000000e10e9', '00000000-0000-0000-0000-0000000e10d9', (select b from w), 1, '{}');
update public.demos set current_version_id = '00000000-0000-0000-0000-0000000e10e1' where id = '00000000-0000-0000-0000-0000000e10d1';
update public.demos set current_version_id = '00000000-0000-0000-0000-0000000e10e3' where id = '00000000-0000-0000-0000-0000000e10d3';
update public.demos set current_version_id = '00000000-0000-0000-0000-0000000e10e9' where id = '00000000-0000-0000-0000-0000000e10d9';
update public.folders set restricted = true where id = '00000000-0000-0000-0000-0000000e10f1';

-- ===== Structure =====
select has_table('public', 'export_log', 'table export_log');
select is((select relrowsecurity from pg_class where oid = 'public.export_log'::regclass), true, 'RLS activée');
select ok(
  (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
    where oid = 'public.export_begin(uuid, text)'::regprocedure),
  'export_begin : security definer, search_path fixé'
);
select is(has_function_privilege('anon', 'public.export_begin(uuid, text)', 'execute'), false,
  'export_begin : interdit à anon');

-- ===== Ticket du lecteur : accepté, ligne écrite =====
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
create temp table t1 as select (public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'pdf') ->> 'id')::uuid as id;
reset role;
select is(
  (select concat_ws('|', format, origin, result, coalesce(reason, '-'), demo_title, version_id, version_number, actor_id)
     from public.export_log where id = (select id from t1)),
  'pdf|client|ok|-|Créer une fiche|00000000-0000-0000-0000-0000000e10e1|1|00000000-0000-0000-0000-0000000e1002',
  'lecteur : ticket accepté ; format, origine client, résultat ok, nom et version de la démo, auteur'
);

-- ===== Refus =====
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select is(public.export_begin('00000000-0000-0000-0000-0000000e10d9', 'pdf') ->> 'code', 'FORBIDDEN',
  'démo d''un autre espace : refusé');
select is(public.export_begin('00000000-0000-0000-0000-0000000e10d3', 'pdf') ->> 'code', 'FORBIDDEN',
  'démo d''un dossier restreint sans accès : refusé');
select is(public.export_begin('00000000-0000-0000-0000-0000000e10d2', 'pdf') ->> 'code', 'NOT_PUBLISHED',
  'démo non publiée : refusé');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'docx') $$,
  '22023', 'BAD_FORMAT', 'format inconnu : erreur');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', null) $$,
  '22023', 'BAD_FORMAT', 'format absent : erreur');
-- Écriture directe interdite
select throws_ok($$ insert into public.export_log (workspace_id, format) values ((select a from w), 'pdf') $$,
  '42501', null, 'écriture directe dans le journal : interdite');
-- Le lecteur ne lit pas le journal
select is((select count(*)::int from public.export_log), 0, 'lecteur : journal illisible');
reset role;
-- Lignes écrites : le refus d'accès (dossier) oui ; l'autre espace et la démo non publiée non
select is(
  (select string_agg(concat_ws(':', result, reason, demo_id), ',' order by created_at) from public.export_log
    where result <> 'ok'),
  'refused:access:00000000-0000-0000-0000-0000000e10d3',
  'refus d''accès au dossier : ligne « refused / access » ; rien pour l''autre espace ni le brouillon'
);
select is((select count(*)::int from public.export_log where workspace_id = (select b from w)), 0,
  'aucune ligne écrite dans le journal de l''autre espace');

-- Le propriétaire passe le dossier : il y a accès (administrateur)
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select is((public.export_begin('00000000-0000-0000-0000-0000000e10d3', 'scorm') ->> 'ok')::boolean, true,
  'propriétaire : dossier restreint accessible, ticket accepté');
-- Le propriétaire lit le journal de son espace (ticket, refus, son ticket), pas celui de B
select is((select count(*)::int from public.export_log), 3, 'propriétaire : lit les 3 lignes de son espace');
reset role;
insert into public.export_log (workspace_id, demo_id, format, actor_id)
  values ((select b from w), '00000000-0000-0000-0000-0000000e10d9', 'gif', '00000000-0000-0000-0000-0000000e1003');
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select is((select count(*)::int from public.export_log), 3, 'propriétaire : la ligne de l''autre espace reste cachée');
-- Lecture seule, même pour le propriétaire
select throws_ok($$ update public.export_log set result = 'ok', reason = null where result = 'refused' $$,
  '42501', null, 'lecture seule : le propriétaire ne modifie pas une ligne');
select throws_ok($$ delete from public.export_log where result = 'refused' $$,
  '42501', null, 'lecture seule : le propriétaire ne supprime pas une ligne');
reset role;

-- Règle de l'espace : exports interdits ; le refus est écrit
insert into public.share_rules (workspace_id, exports_allowed) values ((select a from w), false)
  on conflict (workspace_id) do update set exports_allowed = false;
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select is(public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'mp4') ->> 'code', 'RULE_EXPORTS',
  'règle « exports interdits » : refusé, même pour le propriétaire');
reset role;
select is(
  (select concat_ws(':', format, result, reason) from public.export_log where reason = 'rule'),
  'mp4:refused:rule', 'refus de la règle : ligne « refused / rule »'
);
update public.share_rules set exports_allowed = true where workspace_id = (select a from w);

-- Échec de fabrication dans le navigateur : seulement l'auteur, une fois
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select is(public.export_failed((select id from t1)), false, 'échec : un autre membre ne peut pas marquer le ticket');
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select is(public.export_failed((select id from t1)), true, 'échec : l''auteur marque son ticket');
select is(public.export_failed((select id from t1)), false, 'échec : une seule fois');
reset role;
select is((select concat_ws(':', result, reason) from public.export_log where id = (select id from t1)),
  'failed:failed', 'échec : ligne « failed / failed »');

-- Plafond : 60 demandes en une heure par personne
insert into public.export_log (workspace_id, demo_id, format, actor_id)
  select (select a from w), '00000000-0000-0000-0000-0000000e10d1', 'pdf', '00000000-0000-0000-0000-0000000e1002'
  from generate_series(1, 58);
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
create temp table r1 as select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'html') as r;
select ok((select r ->> 'code' = 'RATE_LIMIT' and (r ->> 'minutes')::int between 1 and 60 from r1),
  '60 demandes dans l''heure : la suivante est refusée, avec les minutes restantes');
select is(public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'html') ->> 'code', 'RATE_LIMIT',
  'plafond : toujours refusé');
reset role;
select is((select count(*)::int from public.export_log where reason = 'rate'), 1,
  'plafond : une seule ligne « refused / rate » par heure, hors du décompte');
update public.export_log set created_at = now() - interval '2 hours'
  where actor_id = '00000000-0000-0000-0000-0000000e1002' and id <> (select id from t1);
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select is((public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'html') ->> 'ok')::boolean, true,
  'une heure plus tard : de nouveau accepté');
reset role;

-- ===== Purge à 12 mois =====
update public.export_log set created_at = now() - interval '13 months'
  where id = (select id from t1);
select is(private.purge_export_log() >= 1, true, 'purge : les lignes de plus de 12 mois partent');
select is((select count(*)::int from public.export_log where id = (select id from t1)), 0,
  'purge : la ligne de 13 mois est supprimée');
select is((select count(*)::int from public.export_log where created_at > now() - interval '12 months') > 0, true,
  'purge : les lignes récentes restent');

select * from finish();
rollback;
