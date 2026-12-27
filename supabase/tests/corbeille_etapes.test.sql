-- Tests pgTAP : AG3-6 « Corbeille de la démo » (migration 20261227120000). Une étape supprimée à la main a sa ligne dans
-- l'Historique, se rétablit à sa place pendant 30 jours, et la ligne dit si elle est encore en ligne. Données fictives.
begin;
set search_path = public, extensions;
select plan(39);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c0b01', 'editrice-corbeille@acme.example'),
  ('00000000-0000-0000-0000-0000000c0b02', 'lectrice-corbeille@acme.example'),
  ('00000000-0000-0000-0000-0000000c0b03', 'autre-corbeille@globex.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.id(k int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c0b' || lpad(k::text, 2, '0'))::uuid
$$;
select pg_temp.login(pg_temp.id(1));
create temp table ctx as select (public.create_workspace('Corbeille')).id as ws;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.members (workspace_id, user_id, role) values ((select ws from ctx), pg_temp.id(2), 'viewer');
insert into public.demos (id, workspace_id, title) values
  (pg_temp.id(10), (select ws from ctx), 'Corbeille'), (pg_temp.id(20), (select ws from ctx), 'Autre');
insert into public.steps (id, demo_id, workspace_id, position, kind, title, image_path)
  select pg_temp.id(10 + k), pg_temp.id(10), (select ws from ctx), k - 1, 'image', 'Écran ' || k, 'x/' || k || '.webp' from generate_series(1, 5) k;
insert into public.steps (id, demo_id, workspace_id, position, kind, title) values (pg_temp.id(21), pg_temp.id(20), (select ws from ctx), 0, 'text', 'Ailleurs');
create temp view lignes as select * from public.demo_agent_log where demo_id = pg_temp.id(10) order by id;
grant select on lignes to authenticated;
create temp table res (n int, r jsonb);
grant all on res to authenticated;
create function pg_temp.ordre() returns text language sql as $$
  select string_agg(right(id::text, 2), ' ' order by position, created_at) from public.live_steps() where demo_id = pg_temp.id(10)
$$;

-- ===== Démo jamais publiée =====
select pg_temp.login(pg_temp.id(1));
insert into res select 1, public.trash_steps(pg_temp.id(10), array[pg_temp.id(12), pg_temp.id(21)]);
select is((select r from res where n = 1), '{"count": 1, "online": false}'::jsonb, 'étape supprimée ; celle d''une autre démo est ignorée');
select is(pg_temp.ordre(), '11 13 14 15', 'elle quitte la démo');
select is((select count(*)::int from lignes), 1, 'une ligne dans l''Historique');
select is((select summary_params from lignes), '{"manual": true, "step": 2, "count": 1, "title": "Écran 2", "image": "x/2.webp"}'::jsonb, 'numéro, titre et image de l''étape');
select is((select restore_ref from lignes), jsonb_build_object('kind', 'steps', 'ids', jsonb_build_array(pg_temp.id(12))), 'rétablissable, pas en ligne');
select is((select user_id from lignes), pg_temp.id(1), 'auteur');
select is(public.trash_steps(pg_temp.id(10), array[pg_temp.id(12)]), '{"count": 0, "online": false}'::jsonb, 'déjà supprimée : rien');
select is((select count(*)::int from lignes), 1, 'et pas de deuxième ligne');

-- ===== Annulée tout de suite =====
select ok(public.restore_step(pg_temp.id(12)), '« Annuler » : l''étape revient');
select is((select count(*)::int from lignes), 0, '« Annuler » ne laisse pas de ligne');

-- ===== Droits =====
select throws_ok($$ select public.trash_steps(pg_temp.id(10), '{}') $$, '22023', 'INVALID', 'liste vide : refusée');
reset role;
select pg_temp.login(pg_temp.id(2));
select throws_ok($$ select public.trash_steps(pg_temp.id(10), array[pg_temp.id(12)]) $$, '42501', 'FORBIDDEN', 'lecteur : refusé');
reset role;
select pg_temp.login(pg_temp.id(3));
select throws_ok($$ select public.trash_steps(pg_temp.id(10), array[pg_temp.id(12)]) $$, null, null, 'autre espace : refusé');
reset role;
select is(has_function_privilege('anon', 'public.trash_steps(uuid, uuid[])', 'execute'), false, 'visiteur : pas d''accès');

-- ===== Démo publiée, liste renumérotée par l'éditeur, plusieurs étapes =====
select pg_temp.login(pg_temp.id(1));
insert into res select 2, public.publish_demo(pg_temp.id(10), '{"reviewed": true, "fictional": true}');
reset role;
-- La mise en ligne (fichiers copiés) est faite par l'app : on la note ici
update public.demos set status = 'published', current_version_id = (select (r ->> 'versionId')::uuid from res where n = 2) where id = pg_temp.id(10);
select pg_temp.login(pg_temp.id(1));
insert into res select 3, public.trash_steps(pg_temp.id(10), array[pg_temp.id(14), pg_temp.id(13)]);
select is((select r from res where n = 3), '{"count": 2, "online": true}'::jsonb, 'démo publiée : encore en ligne');
select is((select restore_ref ->> 'online' from lignes), (select r ->> 'versionId' from res where n = 2), 'la ligne garde la version qui la montre');
select is((select restore_ref -> 'ids' from lignes), jsonb_build_array(pg_temp.id(13), pg_temp.id(14)), 'une seule ligne pour deux étapes, dans l''ordre');
select is((select summary_params ->> 'step' from lignes), '3', 'numéro de la première');
reset role;
update public.steps set position = 2 where id = pg_temp.id(15);
select pg_temp.login(pg_temp.id(2));
select is((select count(*)::int from lignes), 1, 'lecteur : voit la ligne');
select throws_ok($$ select public.restore_agent_action((select id from lignes)) $$, '42501', 'FORBIDDEN', 'lecteur : ne rétablit pas');
reset role;
select pg_temp.login(pg_temp.id(1));
select is(public.restore_agent_action((select id from lignes)), '{"kind": "steps", "count": 2, "step": 3}'::jsonb, 'rétablies ensemble');
select is(pg_temp.ordre(), '11 12 13 14 15', 'à leur place, les suivantes décalées');
select ok((select restored_at is not null and restored_by = pg_temp.id(1) from lignes), 'la ligne reste, marquée rétablie');
select throws_ok($$ select public.restore_agent_action((select id from lignes)) $$, 'P0001', 'ALREADY_RESTORED', 'une seule fois');

-- ===== L'assistant : sa ligne dit aussi si l'étape est en ligne =====
select public.soft_delete_steps(array[pg_temp.id(15)]);
insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, restore_ref)
  values (pg_temp.id(10), (select ws from ctx), pg_temp.id(1), 'delete_steps', 'agent.history.delete_steps',
          jsonb_build_object('kind', 'steps', 'ids', jsonb_build_array(pg_temp.id(15)), 'online', 'faux'));
select is((select restore_ref ->> 'online' from lignes where restored_at is null), (select r ->> 'versionId' from res where n = 2), 'assistant : version calculée par la base');
select ok(public.restore_step(pg_temp.id(15)), 'assistant : annulée pendant la session');
select is((select count(*)::int from lignes where restored_at is null), 1, 'assistant : sa ligne reste, comme avant');
reset role;

-- ===== Suppressions d'avant ce lot =====
update public.steps set deleted_at = now() - interval '3 days', deleted_by = pg_temp.id(1) where id in (pg_temp.id(12), pg_temp.id(13));
update public.steps set deleted_at = now() - interval '40 days', deleted_by = pg_temp.id(1) where id = pg_temp.id(21);
select is(private.log_old_trash(), 1, 'deux étapes supprimées ensemble : une ligne ; plus de 30 jours : rien');
create temp table avant as select count(*) as n from public.demo_agent_log;
select is(private.log_old_trash(), 0, 'rejouée : aucune ligne de plus');
select is((select count(*) from public.demo_agent_log), (select n from avant), 'rejouée : même nombre de lignes, toutes démos comprises');
select is((select count(*)::int from (select 1 from public.demo_agent_log l, jsonb_array_elements_text(l.restore_ref -> 'ids') e
             where l.restored_at is null and l.restore_ref ->> 'kind' = 'steps' and l.tool = 'delete_steps'
               and l.summary_params -> 'manual' = 'true' group by l.demo_id, e having count(*) > 1) x), 0,
  'aucune étape citée par deux lignes en attente');
select is((select summary_params ->> 'count' || ' ' || (at < now() - interval '2 days')::text from lignes order by id desc limit 1), '2 true', 'nombre et date de la suppression');
select pg_temp.login(pg_temp.id(1));
select is(public.restore_agent_action((select max(id) from lignes)) ->> 'count', '2', 'rétablissables aussi');
reset role;

-- ===== Délai passé =====
select pg_temp.login(pg_temp.id(1));
insert into res select 4, public.trash_steps(pg_temp.id(10), array[pg_temp.id(11)]);
reset role;
update public.steps set deleted_at = now() - interval '31 days' where id = pg_temp.id(11);
select pg_temp.login(pg_temp.id(1));
select throws_ok($$ select public.restore_agent_action((select max(id) from lignes)) $$, 'P0001', 'EXPIRED', '30 jours passés : refusé');
reset role;
select ok(public.purge_deleted_steps() >= 1, 'purge de la corbeille');
select is((select summary_params ->> 'title' from lignes order by id desc limit 1), 'Écran 1', 'la ligne reste après la purge');
select ok((select r #> '{manifest,steps}' @> jsonb_build_array(jsonb_build_object('id', pg_temp.id(11))) from res where n = 2), 'la version en ligne garde l''étape');

-- ===== Étape masquée supprimée : pas en ligne =====
select is(private.steps_online(pg_temp.id(10), array['00000000-0000-0000-0000-000000000000']), null, 'étape absente de la version en ligne');
update public.demos set status = 'draft' where id = pg_temp.id(10);
select is(private.steps_online(pg_temp.id(10), array[pg_temp.id(12)::text]), null, 'démo dépubliée : rien n''est en ligne');

select * from finish();
rollback;
