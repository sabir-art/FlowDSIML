-- Tests pgTAP : écran du journal des téléchargements (migration 20261216130000, L27 partie c).
-- Lecture réservée aux administrateurs, période, filtres (format, résultat, membre, clé), recherche, totaux,
-- pagination, membre parti, démo à la corbeille, liste du filtre « Membre », ticket de l'export CSV.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000f1001', 'proprietaire-journal@example.com'),
  ('00000000-0000-0000-0000-0000000f1002', 'editrice-journal@example.com'),
  ('00000000-0000-0000-0000-0000000f1003', 'parti-journal@example.com'),
  ('00000000-0000-0000-0000-0000000f1004', 'autre-journal@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000f1001');
create temp table ctx as select (public.create_workspace('Journal')).id as ws;
grant all on ctx to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000f1004');
insert into ctx select (public.create_workspace('Ailleurs')).id;
reset role;
create temp table w as select
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000f1001')) as a,
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000f1004')) as b;
grant all on w to authenticated;
update public.profiles set full_name = 'Camille Durand' where id = '00000000-0000-0000-0000-0000000f1001';
update public.profiles set full_name = 'Sami Leroy' where id = '00000000-0000-0000-0000-0000000f1002';
update public.profiles set full_name = 'Ancien Membre' where id = '00000000-0000-0000-0000-0000000f1003';
insert into public.members (workspace_id, user_id, role)
  values ((select a from w), '00000000-0000-0000-0000-0000000f1002', 'editor');
insert into public.demos (id, workspace_id, title, status, deleted_at) values
  ('00000000-0000-0000-0000-0000000f10d1', (select a from w), 'Onboarding CRM', 'published', null),
  ('00000000-0000-0000-0000-0000000f10d2', (select a from w), 'Relances clients', 'published', now());
insert into public.api_keys (id, workspace_id, name, scopes, last4, key_hash) values
  ('00000000-0000-0000-0000-0000000f10a1', (select a from w), 'LMS Acme', array['demos'], 'abcd', repeat('a', 64));
-- Journal de A : 6 lignes sur 30 jours, 1 ligne vieille de 60 jours ; 1 ligne dans B
insert into public.export_log
  (workspace_id, demo_id, demo_title, version_number, format, origin, actor_id, api_key_id, result, reason, size_bytes, created_at)
values
  ((select a from w), '00000000-0000-0000-0000-0000000f10d1', 'Onboarding CRM', 3, 'scorm', 'server', '00000000-0000-0000-0000-0000000f1001', null, 'ok', null, 2400000, now() - interval '1 hour'),
  ((select a from w), '00000000-0000-0000-0000-0000000f10d1', 'Onboarding CRM', 3, 'pdf', 'client', '00000000-0000-0000-0000-0000000f1002', null, 'ok', null, null, now() - interval '2 hours'),
  ((select a from w), '00000000-0000-0000-0000-0000000f10d2', 'Relances clients', 1, 'html', 'server', '00000000-0000-0000-0000-0000000f1002', null, 'refused', 'rule', null, now() - interval '3 hours'),
  ((select a from w), '00000000-0000-0000-0000-0000000f10d1', 'Onboarding CRM', 3, 'html', 'server', '00000000-0000-0000-0000-0000000f1003', null, 'failed', 'failed', null, now() - interval '4 hours'),
  ((select a from w), '00000000-0000-0000-0000-0000000f10d1', 'Onboarding CRM', 3, 'scorm', 'server', null, '00000000-0000-0000-0000-0000000f10a1', 'ok', null, 1000, now() - interval '5 hours'),
  ((select a from w), null, 'Démo effacée', 2, 'pdf', 'client', '00000000-0000-0000-0000-0000000f1001', null, 'refused', 'rate', null, now() - interval '6 hours'),
  ((select a from w), '00000000-0000-0000-0000-0000000f10d1', 'Onboarding CRM', 2, 'gif', 'client', '00000000-0000-0000-0000-0000000f1001', null, 'ok', null, null, now() - interval '60 days'),
  ((select b from w), null, 'Ailleurs', 1, 'pdf', 'client', '00000000-0000-0000-0000-0000000f1004', null, 'ok', null, null, now() - interval '1 hour');

-- ===== Structure =====
select ok(
  (select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
    where oid in ('public.export_log_page(uuid, int, text, text, text, text, int, int)'::regprocedure,
                  'public.export_log_actors(uuid)'::regprocedure, 'public.export_log_csv(uuid)'::regprocedure)),
  'fonctions : security definer, search_path fixé'
);
select is(has_function_privilege('anon', 'public.export_log_page(uuid, int, text, text, text, text, int, int)', 'execute'),
  false, 'export_log_page : interdit à anon');
select is(has_function_privilege('anon', 'public.export_log_csv(uuid)', 'execute'), false, 'export_log_csv : interdit à anon');

-- ===== Accès : administrateurs de l'espace seulement =====
select pg_temp.login('00000000-0000-0000-0000-0000000f1002');
select throws_ok($$ select public.export_log_page((select a from w), 30) $$, '42501', 'FORBIDDEN',
  'éditrice : lecture refusée');
select throws_ok($$ select public.export_log_csv((select a from w)) $$, '42501', 'FORBIDDEN',
  'éditrice : export CSV refusé');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000f1004');
select throws_ok($$ select public.export_log_actors((select a from w)) $$, '42501', 'FORBIDDEN',
  'autre espace : liste refusée');
reset role;

-- ===== Lecture par la propriétaire =====
select pg_temp.login('00000000-0000-0000-0000-0000000f1001');
create temp table p30 as select public.export_log_page((select a from w), 30) as j;
select is((select (j ->> 'total')::int from p30), 6, '30 jours : 6 lignes (ni la ligne de 60 jours, ni l''autre espace)');
select is((select (j ->> 'refused')::int from p30), 2, '30 jours : 2 refus');
select is((select j -> 'rows' -> 0 ->> 'format' from p30), 'scorm', 'la plus récente en premier');
select is(
  (select concat_ws('|', r ->> 'actor_name', r ->> 'actor_email', r ->> 'actor_member', r ->> 'demo_live',
                    r ->> 'size_bytes', r ->> 'origin', r ->> 'version_number')
     from p30, jsonb_array_elements(j -> 'rows') r where r ->> 'format' = 'scorm' and r ->> 'key_name' is null),
  'Camille Durand|proprietaire-journal@example.com|true|true|2400000|server|3',
  'ligne : membre (nom, adresse), démo existante, taille, origine, version'
);
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 90) j), 7,
  '90 jours : la ligne de 60 jours en plus');
select is(
  (select r ->> 'actor_member' from p30, jsonb_array_elements(j -> 'rows') r where r ->> 'result' = 'failed'),
  'false', 'membre parti : actor_member faux, nom gardé'
);
select is(
  (select string_agg(r ->> 'demo_live', ',' order by r ->> 'created_at')
     from p30, jsonb_array_elements(j -> 'rows') r where r ->> 'result' = 'refused'),
  'false,false', 'démo effacée ou à la corbeille : demo_live faux'
);
select is(
  (select r ->> 'key_name' from p30, jsonb_array_elements(j -> 'rows') r where r ->> 'api_key_id' is not null),
  'LMS Acme', 'clé d''accès : nom de la clé'
);

-- Filtres et recherche
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 30, 'html') j), 2, 'filtre format');
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 30, null, 'refused') j), 2,
  'filtre résultat');
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 30, null, null,
  'u:00000000-0000-0000-0000-0000000f1002') j), 2, 'filtre membre');
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 30, null, null,
  'k:00000000-0000-0000-0000-0000000f10a1') j), 1, 'filtre clé d''accès');
select is((select (j ->> 'total')::int from public.export_log_page((select a from w), 30, null, null, null, 'sami') j), 2,
  'recherche : nom du membre, sans tenir compte de la casse');
select is(
  (select jsonb_array_length(j -> 'rows') || '/' || (j ->> 'total')
     from public.export_log_page((select a from w), 30, null, null, null, null, 4, 4) j),
  '2/6', 'pagination : 2 lignes après les 4 premières, total inchangé'
);

-- Liste du filtre « Membre » et ticket CSV
select is(
  (select string_agg(a ->> 'name', ',' order by a ->> 'name') from jsonb_array_elements(public.export_log_actors((select a from w))) a),
  'Ancien Membre,Camille Durand,LMS Acme,Sami Leroy', 'filtre « Membre » : membres (même partis) et clés du journal'
);
create temp table csv as select public.export_log_csv((select a from w)) as id;
reset role;
select is(
  (select concat_ws('|', format, origin, result, actor_id, coalesce(demo_title, '-'))
     from public.export_log where id = (select id from csv)),
  'csv|client|ok|00000000-0000-0000-0000-0000000f1001|-', 'export CSV : sa propre ligne « csv »'
);

select * from finish();
rollback;
