-- Tests pgTAP : liste des versions publiées d'une démo (20261225150000_versions_publiees.sql).
begin;
set search_path = public, extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000019a1', 'auteur@acme.example'),
  ('00000000-0000-0000-0000-0000000019a2', 'ailleurs@globex.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000019a1');
create temp table ctx as select (public.create_workspace('Versions')).id as ws;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000019d1', (select ws from ctx), 'Fiche', auth.uid());
insert into public.steps (demo_id, workspace_id, position, kind, title)
select '00000000-0000-0000-0000-0000000019d1', ws, 0, 'text', 'Une' from ctx;

create function pg_temp.publier() returns uuid language sql as $$
  select (public.publish_demo('00000000-0000-0000-0000-0000000019d1', '{"reviewed": true, "fictional": true}') ->> 'versionId')::uuid;
$$;
create temp table v as select 1 as n, pg_temp.publier() as id;
select is((select count(*)::int from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1')), 0,
  'publication interrompue (ni fichier, ni mise en ligne) : absente de la liste');
select public.finalize_publication((select id from v where n = 1));
-- Nouvelle démo : réservée au domaine de la personne par défaut
select results_eq($$select number, steps, access_mode, online from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1')$$,
  $$values (1, 1, 'domain', true)$$, 'version en ligne : numéro, étapes, accès choisi');
select is((select published_by from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1')),
  '00000000-0000-0000-0000-0000000019a1'::uuid, 'la personne qui a publié');

-- Deuxième version, une étape et un accès différents
insert into storage.objects (bucket_id, name) values ('published', '00000000-0000-0000-0000-0000000019d1/v1.json');
insert into public.steps (demo_id, workspace_id, position, kind, title)
select '00000000-0000-0000-0000-0000000019d1', ws, 1, 'text', 'Deux' from ctx;
select public.set_demo_password('00000000-0000-0000-0000-0000000019d1', 'motdepasse-fictif');
insert into v select 2, pg_temp.publier();
select public.finalize_publication((select id from v where n = 2));
select results_eq($$select number, steps, access_mode, online from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1')$$,
  $$values (2, 2, 'password', true), (1, 1, 'domain', false)$$, 'la plus récente d''abord ; l''accès de chaque version reste le sien');

select public.unpublish_demo('00000000-0000-0000-0000-0000000019d1');
select is((select count(*)::int from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1') where online), 0,
  'publication retirée : aucune version en ligne');

select is((select count(*)::int from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1') where restorable), 2,
  'chaque version a la copie de son brouillon');

-- Droits
select pg_temp.login('00000000-0000-0000-0000-0000000019a2');
select is((select count(*)::int from public.demo_versions_list('00000000-0000-0000-0000-0000000019d1')), 0,
  'personne d''un autre espace : rien');
select throws_ok($$select count(*) from private.demo_drafts$$, '42501', null, 'copies des brouillons : aucun accès direct');
reset role;
select is((select count(*)::int from private.demo_drafts where demo_id = '00000000-0000-0000-0000-0000000019d1'), 2, 'une copie par version');
select ok(not has_function_privilege('anon', 'public.demo_versions_list(uuid)', 'execute'), 'aucun droit anonyme');
select ok(not has_function_privilege('authenticated', 'public.demo_versions_access()', 'execute'), 'déclencheur : aucun appel direct');
select ok((select prosecdef and proconfig::text like '%search_path=%' from pg_proc where proname = 'demo_versions_list'),
  'chemin de recherche fixé');

select * from finish();
rollback;
