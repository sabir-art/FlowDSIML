-- Tests pgTAP : suppression douce des étapes (assistant agent A0, option A). Une étape supprimée n'apparaît ni dans
-- l'éditeur ni dans la démo publiée, ni dans une copie ; elle revient à la restauration ; purge après 30 jours.
begin;
set search_path = public, extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a8e01', 'olga-corbeille@acme.example'),
  ('00000000-0000-0000-0000-0000000a8e02', 'vera-corbeille@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000a8e01');
create temp table ctx as select (public.create_workspace('Corbeille')).id as ws;
grant all on ctx to anon, authenticated;
update public.workspaces set public_links_enabled = true;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000a8ed1', (select ws from ctx), 'Démo corbeille', auth.uid());
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-0000000a8eb1', '00000000-0000-0000-0000-0000000a8ed1', (select ws from ctx), 0, 'text', 'Bienvenue', 'Un'),
  ('00000000-0000-0000-0000-0000000a8eb2', '00000000-0000-0000-0000-0000000a8ed1', (select ws from ctx), 1, 'text', 'À supprimer', 'Deux'),
  ('00000000-0000-0000-0000-0000000a8eb3', '00000000-0000-0000-0000-0000000a8ed1', (select ws from ctx), 2, 'text', 'Fin', 'Trois');
reset role;
insert into public.members (workspace_id, user_id, role) values ((select ws from ctx), '00000000-0000-0000-0000-0000000a8e02', 'viewer');
create temp table titles(f text);
grant all on titles to authenticated;

-- Droits
select pg_temp.login('00000000-0000-0000-0000-0000000a8e02');
select throws_ok($$ select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a8eb2'::uuid]) $$,
  '42501', 'FORBIDDEN', 'Lecteur : ne supprime pas');

-- Suppression douce
select pg_temp.login('00000000-0000-0000-0000-0000000a8e01');
select is(public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a8eb2'::uuid]), 1, 'éditeur : étape mise à la corbeille');
select is((select count(*)::int from public.steps where demo_id = '00000000-0000-0000-0000-0000000a8ed1'), 2,
  'lecture de l’app (RLS) : l’étape supprimée n’apparaît plus');
select is((select jsonb_array_length(public.editor_load('00000000-0000-0000-0000-0000000a8ed1') -> 'steps')), 2,
  'éditeur (editor_load) : 2 étapes');
select ok(not exists (select 1 from jsonb_array_elements(public.editor_load('00000000-0000-0000-0000-0000000a8ed1') -> 'steps') e
  where e ->> 'id' = '00000000-0000-0000-0000-0000000a8eb2'), 'éditeur : l’étape supprimée n’est pas chargée');
select is((select count(*)::int from public.steps where id = '00000000-0000-0000-0000-0000000a8eb2'), 0,
  'modification directe impossible : l’étape supprimée est invisible');

-- Publication
create temp table pub as select public.publish_demo('00000000-0000-0000-0000-0000000a8ed1', '{"reviewed": true, "fictional": true}') as r;
reset role;
select is((select jsonb_array_length(v.manifest -> 'steps') from public.demo_versions v where v.id = ((select r from pub) ->> 'versionId')::uuid), 2,
  'démo publiée : 2 étapes');
select ok(not exists (select 1 from public.demo_versions v, jsonb_array_elements(v.manifest -> 'steps') e
  where v.id = ((select r from pub) ->> 'versionId')::uuid and e ->> 'title' = 'À supprimer'),
  'démo publiée : l’étape supprimée n’y est pas');

-- Copie de la démo
select pg_temp.login('00000000-0000-0000-0000-0000000a8e01');
create temp table dup as select public.duplicate_demo('00000000-0000-0000-0000-0000000a8ed1') as d;
reset role;
select is((select count(*)::int from public.steps s where s.demo_id = (select (case when jsonb_typeof(to_jsonb(d)) = 'object' then (to_jsonb(d) ->> 'id') else (d)::text end)::uuid from dup)), 2,
  'copie de la démo : sans l’étape supprimée');

-- Restauration
select pg_temp.login('00000000-0000-0000-0000-0000000a8e01');
select is(public.restore_step('00000000-0000-0000-0000-0000000a8eb2'), true, 'restaurée');
select is((select jsonb_array_length(public.editor_load('00000000-0000-0000-0000-0000000a8ed1') -> 'steps')), 3,
  'éditeur : l’étape revient');
select is((select e ->> 'title' from jsonb_array_elements(public.editor_load('00000000-0000-0000-0000-0000000a8ed1') -> 'steps') with ordinality x(e, i) where i = 2),
  'À supprimer', 'à sa position d’origine');
select is(public.restore_step('00000000-0000-0000-0000-0000000a8eb2'), false, 'déjà restaurée : sans effet');
create temp table pub2 as select public.publish_demo('00000000-0000-0000-0000-0000000a8ed1', '{"reviewed": true, "fictional": true}') as r;
reset role;
select is((select jsonb_array_length(v.manifest -> 'steps') from public.demo_versions v where v.id = ((select r from pub2) ->> 'versionId')::uuid), 3,
  'republiée : l’étape restaurée est dans la démo publiée');

-- Purge
select pg_temp.login('00000000-0000-0000-0000-0000000a8e01');
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a8eb3'::uuid]);
reset role;
select is(public.purge_deleted_steps(), 0, 'purge : rien avant 30 jours');
update public.steps set deleted_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-0000000a8eb3';
select is(public.purge_deleted_steps(), 1, 'purge : supprimée depuis plus de 30 jours, effacée');
select throws_ok($$ set local role authenticated; select public.purge_deleted_steps() $$, '42501', null, 'purge : pas exécutable par un client');

select * from finish();
rollback;
