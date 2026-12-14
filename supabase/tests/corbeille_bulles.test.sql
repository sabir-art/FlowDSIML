-- Tests pgTAP : corbeille des bulles supprimées par l'assistant (migration 20261213160000, suite d'AGENT-03).
-- Droits, ids qui ne font pas foi, place d'origine, étape à la corbeille, délai, purge, branches d'AGENT-03 intactes.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000b07a1', 'editrice-bulles@example.com'),
  ('00000000-0000-0000-0000-0000000b07a2', 'lecteur-bulles@example.com'),
  ('00000000-0000-0000-0000-0000000b07a3', 'autre-espace-bulles@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- Espace A (éditrice, lecteur), espace B ; démo A : 2 étapes, 3 bulles sur l'étape 1, 1 sur l'étape 2
select pg_temp.login('00000000-0000-0000-0000-0000000b07a1');
create temp table ctx as select (public.create_workspace('Bulles')).id as ws;
grant all on ctx to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000b07a3');
insert into ctx select (public.create_workspace('Ailleurs')).id;
reset role;
create temp table w as select
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000b07a1')) as a,
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000b07a3')) as b;
grant all on w to authenticated;
insert into public.members (workspace_id, user_id, role)
  values ((select a from w), '00000000-0000-0000-0000-0000000b07a2', 'viewer');
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000b07d1', (select a from w), 'Créer une fiche', '00000000-0000-0000-0000-0000000b07a1'),
  ('00000000-0000-0000-0000-0000000b07d2', (select b from w), 'Ailleurs', '00000000-0000-0000-0000-0000000b07a3');
delete from public.demo_access where demo_id in ('00000000-0000-0000-0000-0000000b07d1', '00000000-0000-0000-0000-0000000b07d2');
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-0000000b07b1', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 0, 'text', 'Un', ''),
  ('00000000-0000-0000-0000-0000000b07b2', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 1, 'text', 'Deux', ''),
  ('00000000-0000-0000-0000-0000000b07b3', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 2, 'text', 'Trois', ''),
  ('00000000-0000-0000-0000-0000000b07b9', '00000000-0000-0000-0000-0000000b07d2', (select b from w), 0, 'text', 'Autre', '');
insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, title, position) values
  ('00000000-0000-0000-0000-0000000b07e1', '00000000-0000-0000-0000-0000000b07b1', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 0.1, 0.1, 'B1', 0),
  ('00000000-0000-0000-0000-0000000b07e2', '00000000-0000-0000-0000-0000000b07b1', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 0.2, 0.2, 'B2', 1),
  ('00000000-0000-0000-0000-0000000b07e3', '00000000-0000-0000-0000-0000000b07b1', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 0.3, 0.3, 'B3', 2),
  ('00000000-0000-0000-0000-0000000b07e4', '00000000-0000-0000-0000-0000000b07b2', '00000000-0000-0000-0000-0000000b07d1', (select a from w), 0.4, 0.4, 'B4', 0),
  ('00000000-0000-0000-0000-0000000b07e9', '00000000-0000-0000-0000-0000000b07b9', '00000000-0000-0000-0000-0000000b07d2', (select b from w), 0.5, 0.5, 'Autre', 0);
-- Liens : B1 mène à l'étape 2, B4 à l'étape 3
update public.hotspots set action = '{"type": "goto", "stepId": "00000000-0000-0000-0000-0000000b07b2"}'
 where id = '00000000-0000-0000-0000-0000000b07e1';
update public.hotspots set action = '{"type": "goto", "stepId": "00000000-0000-0000-0000-0000000b07b3"}'
 where id = '00000000-0000-0000-0000-0000000b07e4';
create function pg_temp.log(p_ref jsonb) returns bigint language sql as $$
  insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, restore_ref)
  values ('00000000-0000-0000-0000-0000000b07d1', (select a from w), '00000000-0000-0000-0000-0000000b07a1',
          'delete_hotspots', 'agent.history.delete_hotspots', p_ref)
  returning id;
$$;
create function pg_temp.titles(p_step uuid) returns text[] language sql as $$
  select array_agg(title order by position) from public.hotspots where step_id = p_step;
$$;

-- ===== 1. Droits, ids qui ne font pas foi =====
select pg_temp.login('00000000-0000-0000-0000-0000000b07a2');
select throws_ok($$ select public.trash_hotspots('00000000-0000-0000-0000-0000000b07d1', array['00000000-0000-0000-0000-0000000b07e1'::uuid]) $$,
  '42501', null, 'lecteur : trash_hotspots refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000b07a3');
select throws_ok($$ select public.trash_hotspots('00000000-0000-0000-0000-0000000b07d1', array['00000000-0000-0000-0000-0000000b07e1'::uuid]) $$,
  '42501', null, 'autre espace : trash_hotspots refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000b07a1');
select throws_ok($$ select public.trash_hotspots('00000000-0000-0000-0000-0000000b07d1',
                     array['00000000-0000-0000-0000-0000000b07e1'::uuid, '00000000-0000-0000-0000-0000000b07e9'::uuid]) $$,
  '22023', 'INVALID', 'bulle d’une autre démo glissée dans la liste : refusé');
reset role;
select is((select count(*) from public.hotspots where id in ('00000000-0000-0000-0000-0000000b07e1', '00000000-0000-0000-0000-0000000b07e9'))::int,
  2, 'refus : aucune bulle supprimée');

-- ===== 2. Bulle du milieu et bulle d'une autre étape : à la corbeille, puis à leur place =====
select pg_temp.login('00000000-0000-0000-0000-0000000b07a1');
create temp table t1 as select public.trash_hotspots('00000000-0000-0000-0000-0000000b07d1',
  array['00000000-0000-0000-0000-0000000b07e2'::uuid, '00000000-0000-0000-0000-0000000b07e4'::uuid]) as id;
select is(pg_temp.titles('00000000-0000-0000-0000-0000000b07b1'), array['B1', 'B3'], 'étape 1 : la bulle du milieu est retirée');
-- Entre-temps, l'étape 3 (cible du lien de B4) part à la corbeille
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000b07b3'::uuid]);
select is((select jsonb_array_length(items) from public.hotspot_trash where id = (select id from t1)), 2,
  'corbeille : les 2 bulles gardées');
create temp table l1 as select pg_temp.log(jsonb_build_object('kind', 'bubbles', 'trash', (select id from t1))) as id;
select pg_temp.login('00000000-0000-0000-0000-0000000b07a2');
select is((select count(*) from public.hotspot_trash)::int, 1, 'lecteur : lit la corbeille de son espace');
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, '42501', null, 'lecteur : rétablir refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000b07a3');
select is((select count(*) from public.hotspot_trash)::int, 0, 'autre espace : ne voit pas la corbeille');
-- Étape de la bulle à la corbeille : rétablir l'étape d'abord
select pg_temp.login('00000000-0000-0000-0000-0000000b07a1');
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000b07b2'::uuid]);
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, 'P0001', 'STEP_DELETED',
  'bulle d’une étape supprimée : refusé, avec la raison');
select public.restore_step('00000000-0000-0000-0000-0000000b07b2');
create temp table r1 as select public.restore_agent_action((select id from l1)) as r;
select is((select r ->> 'kind' from r1), 'bubbles', 'rétablies : bulles');
select is((select r ->> 'count' from r1), '2', 'rétablies : 2 bulles');
select is((select r ->> 'step' from r1), '1', '« Aller à l’étape 1 » : la première bulle rétablie');
select is(pg_temp.titles('00000000-0000-0000-0000-0000000b07b1'), array['B1', 'B2', 'B3'],
  'bulle du milieu revenue à sa place, la suivante décalée');
select is(pg_temp.titles('00000000-0000-0000-0000-0000000b07b2'), array['B4'], 'bulle de l’étape 2 revenue');
select is((select r ->> 'unlinked' from r1), '1', 'une bulle reliée à une étape supprimée : comptée « sans lien »');
select is((select action ->> 'type' from public.hotspots where id = '00000000-0000-0000-0000-0000000b07e4'), 'next',
  'elle revient sans lien vers l’étape supprimée');
select is((select action ->> 'stepId' from public.hotspots where id = '00000000-0000-0000-0000-0000000b07e1'),
  '00000000-0000-0000-0000-0000000b07b2', 'une bulle restée en place garde son lien');
select ok((select count(*) = 1 from public.hotspots where id = '00000000-0000-0000-0000-0000000b07e2'),
  'même identifiant qu’avant');
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, 'P0001', 'ALREADY_RESTORED',
  'deuxième rétablissement : refusé');

-- ===== 3. Délai passé, purge =====
create temp table t2 as select public.trash_hotspots('00000000-0000-0000-0000-0000000b07d1',
  array['00000000-0000-0000-0000-0000000b07e3'::uuid]) as id;
create temp table l2 as select pg_temp.log(jsonb_build_object('kind', 'bubbles', 'trash', (select id from t2))) as id;
reset role;
update public.hotspot_trash set deleted_at = now() - interval '31 days' where id = (select id from t2);
select pg_temp.login('00000000-0000-0000-0000-0000000b07a1');
select throws_ok($$ select public.restore_agent_action((select id from l2)) $$, 'P0001', 'EXPIRED',
  'bulles supprimées il y a 31 jours : plus rétablissables');
reset role;
select public.purge_agent_trash();
select is((select count(*) from public.hotspot_trash where id = (select id from t2))::int, 0,
  'purge : bulles non rétablies de plus de 30 jours retirées');
update public.hotspot_trash set deleted_at = now() - interval '40 days' where id = (select id from t1);
select public.purge_agent_trash();
select is((select count(*) from public.hotspot_trash where id = (select id from t1))::int, 1,
  'purge : jamais une entrée rétablie');

select * from finish();
rollback;
