-- Tests pgTAP : ticket et journal des exports (migration 20261216090000, L27 partie a).
-- Membre et lecteur, autre espace, dossier restreint, règle « Téléchargement des exports », démo non publiée, format,
-- plafond par heure, journal (version, origine, auteur), lecture réservée aux administrateurs, purge à 12 mois.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(21);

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
create temp table t1 as select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'pdf') as id;
reset role;
select is(
  (select format || '|' || origin || '|' || version_id::text || '|' || actor_id::text from public.export_log
    where id = (select id from t1)),
  'pdf|client|00000000-0000-0000-0000-0000000e10e1|00000000-0000-0000-0000-0000000e1002',
  'lecteur : ticket accepté ; journal avec format, origine client, version publiée et auteur'
);

-- ===== Refus =====
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d9', 'pdf') $$,
  '42501', 'FORBIDDEN', 'démo d''un autre espace : refusé');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d3', 'pdf') $$,
  '42501', 'FORBIDDEN', 'démo d''un dossier restreint sans accès : refusé');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d2', 'pdf') $$,
  'P0001', 'NOT_PUBLISHED', 'démo non publiée : refusé');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'docx') $$,
  '22023', 'BAD_FORMAT', 'format inconnu : refusé');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', null) $$,
  '22023', 'BAD_FORMAT', 'format absent : refusé');
-- Écriture directe interdite
select throws_ok($$ insert into public.export_log (workspace_id, format) values ((select a from w), 'pdf') $$,
  '42501', null, 'écriture directe dans le journal : interdite');
-- Le lecteur ne lit pas le journal
select is((select count(*)::int from public.export_log), 0, 'lecteur : journal illisible');
reset role;

-- Le propriétaire passe le dossier : il y a accès (administrateur)
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select lives_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d3', 'scorm') $$,
  'propriétaire : dossier restreint accessible, ticket accepté');
-- Le propriétaire lit le journal de son espace, pas celui de B
select is((select count(*)::int from public.export_log), 2, 'propriétaire : lit les 2 lignes de son espace');
reset role;
insert into public.export_log (workspace_id, demo_id, format, actor_id)
  values ((select b from w), '00000000-0000-0000-0000-0000000e10d9', 'gif', '00000000-0000-0000-0000-0000000e1003');
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select is((select count(*)::int from public.export_log), 2, 'propriétaire : la ligne de l''autre espace reste cachée');
reset role;

-- Règle de l'espace : exports interdits
insert into public.share_rules (workspace_id, exports_allowed) values ((select a from w), false)
  on conflict (workspace_id) do update set exports_allowed = false;
select pg_temp.login('00000000-0000-0000-0000-0000000e1001');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'mp4') $$,
  'P0001', 'RULE_EXPORTS', 'règle « exports interdits » : refusé, même pour le propriétaire');
reset role;
update public.share_rules set exports_allowed = true where workspace_id = (select a from w);

-- Plafond : 60 exports en une heure par personne
insert into public.export_log (workspace_id, demo_id, format, actor_id)
  select (select a from w), '00000000-0000-0000-0000-0000000e10d1', 'pdf', '00000000-0000-0000-0000-0000000e1002'
  from generate_series(1, 59);
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select throws_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'html') $$,
  'P0001', 'RATE_LIMIT', '60 exports dans l''heure : le suivant est refusé');
reset role;
update public.export_log set created_at = now() - interval '2 hours'
  where actor_id = '00000000-0000-0000-0000-0000000e1002';
select pg_temp.login('00000000-0000-0000-0000-0000000e1002');
select lives_ok($$ select public.export_begin('00000000-0000-0000-0000-0000000e10d1', 'html') $$,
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
