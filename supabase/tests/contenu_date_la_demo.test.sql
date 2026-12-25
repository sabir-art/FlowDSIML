-- Tests pgTAP : le contenu date la démo (20261225180000_contenu_date_la_demo.sql).
begin;
set search_path = public, extensions;
select plan(29);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000021a1', 'auteur@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
-- Tout le test est dans une transaction : now() y est fixe. La démo est vieillie avant chaque action.
create function pg_temp.vieillir() returns void language plpgsql security definer as $$
begin
  perform set_config('tutoclick.updated_at', (now() - interval '1 day')::text, true);
  update public.demos set updated_at = now() - interval '1 day' where id = '00000000-0000-0000-0000-0000000021d1';
  perform set_config('tutoclick.updated_at', '', true);
end $$;
create function pg_temp.datee() returns boolean language sql security definer as $$
  select updated_at = now() from public.demos where id = '00000000-0000-0000-0000-0000000021d1'
$$;
/** Joue une instruction sous le compte de l'auteur ; dit si elle a daté la démo. */
create function pg_temp.date_par(q text) returns boolean language plpgsql as $$
begin
  perform pg_temp.vieillir();
  execute q;
  return pg_temp.datee();
end $$;
grant execute on all functions in schema pg_temp to public;

select pg_temp.login('00000000-0000-0000-0000-0000000021a1');
create temp table ctx as select (public.create_workspace('Dates')).id as ws;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, settings, created_by) values
  ('00000000-0000-0000-0000-0000000021d1', (select ws from ctx), 'Démo', '{"locale":"fr"}', auth.uid());

-- Étape
select ok(pg_temp.date_par($$insert into public.steps (id, demo_id, workspace_id, position, kind, title)
  select x.id::uuid, '00000000-0000-0000-0000-0000000021d1', ws, x.p, 'text', 'Étape' from ctx,
  (values ('00000000-0000-0000-0000-0000000021b1', 0), ('00000000-0000-0000-0000-0000000021b2', 1), ('00000000-0000-0000-0000-0000000021b3', 2)) x(id, p)$$), 'étape ajoutée');
select ok(pg_temp.date_par($$update public.steps set title = 'Autre' where id = '00000000-0000-0000-0000-0000000021b1'$$), 'étape changée');
select ok(not pg_temp.date_par($$update public.steps set title = 'Autre' where id = '00000000-0000-0000-0000-0000000021b1'$$), 'étape réécrite à l''identique : non');
select ok(not pg_temp.date_par($$update public.steps set presenter_notes = 'Dire bonjour' where id = '00000000-0000-0000-0000-0000000021b1'$$), 'notes du présentateur : non');
-- Hotspot
select ok(pg_temp.date_par($$insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title)
  select x::uuid, y::uuid, '00000000-0000-0000-0000-0000000021d1', ws, 0.1, 0.1, 0.1, 0.1, 'Bulle' from ctx,
  (values ('00000000-0000-0000-0000-0000000021e1', '00000000-0000-0000-0000-0000000021b1'), ('00000000-0000-0000-0000-0000000021e2', '00000000-0000-0000-0000-0000000021b2')) v(x, y)$$), 'bulle ajoutée');
select ok(pg_temp.date_par($$update public.hotspots set body = 'Texte' where id = '00000000-0000-0000-0000-0000000021e1'$$), 'bulle changée');
select ok(pg_temp.date_par($$delete from public.hotspots where id = '00000000-0000-0000-0000-0000000021e1'$$), 'bulle retirée');
-- Chapitre
select ok(pg_temp.date_par($$insert into public.chapters (id, demo_id, workspace_id, title, position)
  select '00000000-0000-0000-0000-0000000021c1', '00000000-0000-0000-0000-0000000021d1', ws, 'Chapitre', 0 from ctx$$), 'chapitre ajouté');
select ok(pg_temp.date_par($$update public.chapters set title = 'Chapitre 1' where id = '00000000-0000-0000-0000-0000000021c1'$$), 'chapitre changé');
select ok(pg_temp.date_par($$delete from public.chapters where id = '00000000-0000-0000-0000-0000000021c1'$$), 'chapitre retiré');
-- Formulaire
select ok(pg_temp.date_par($$insert into public.forms (id, demo_id, workspace_id, title)
  select '00000000-0000-0000-0000-0000000021f1', '00000000-0000-0000-0000-0000000021d1', ws, 'Formulaire' from ctx$$), 'formulaire ajouté');
select ok(pg_temp.date_par($$update public.forms set title = 'Contact' where id = '00000000-0000-0000-0000-0000000021f1'$$), 'formulaire changé');
select ok(pg_temp.date_par($$delete from public.forms where id = '00000000-0000-0000-0000-0000000021f1'$$), 'formulaire retiré');
-- Quiz
select ok(pg_temp.date_par($$insert into public.quiz_questions (id, demo_id, workspace_id, position, prompt, answers, step_id)
  select x::uuid, '00000000-0000-0000-0000-0000000021d1', ws, p, 'Question ?',
  '[{"id":"a","label":"Oui","correct":true},{"id":"b","label":"Non","correct":false}]', y::uuid from ctx,
  (values ('00000000-0000-0000-0000-0000000021a8', 0, null), ('00000000-0000-0000-0000-0000000021a9', 1, '00000000-0000-0000-0000-0000000021b2')) v(x, p, y)$$), 'question ajoutée');
select ok(pg_temp.date_par($$update public.quiz_questions set prompt = 'Autre question ?' where id = '00000000-0000-0000-0000-0000000021a8'$$), 'question changée');
select ok(pg_temp.date_par($$delete from public.quiz_questions where id = '00000000-0000-0000-0000-0000000021a8'$$), 'question retirée');

-- Corbeille : mettre et reprendre changent la démo ; purger, non
select ok(pg_temp.date_par($$select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000021b2'::uuid, '00000000-0000-0000-0000-0000000021b3'::uuid])$$), 'étapes à la corbeille');
select ok(pg_temp.date_par($$select public.restore_step('00000000-0000-0000-0000-0000000021b3')$$), 'étape reprise');
reset role;
select ok(not pg_temp.date_par($$update public.steps set deleted_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-0000000021b2'$$), 'étape déjà à la corbeille : non');
select ok(not pg_temp.date_par($$select public.purge_deleted_steps()$$), 'purge de la corbeille, avec sa bulle et sa question liée : non');
select ok(not exists (select 1 from public.steps where id = '00000000-0000-0000-0000-0000000021b2')
      and not exists (select 1 from public.hotspots where id = '00000000-0000-0000-0000-0000000021e2'), 'la purge a bien eu lieu');
select ok(not pg_temp.date_par($$select public.purge_agent_trash()$$), 'purge des corbeilles de l''assistant : non');
select ok(not pg_temp.date_par($$select public.voice_orphans_scan()$$), 'repérage des voix inutilisées : non');

-- Assistant : son journal ne date pas ; ce qu'il change dans le contenu, si
select ok(not pg_temp.date_par($$insert into public.demo_agent_log (demo_id, workspace_id, user_id, run_id, tool, summary_key)
  select '00000000-0000-0000-0000-0000000021d1', ws, '00000000-0000-0000-0000-0000000021a1', gen_random_uuid(), 'get_demo', 'read' from ctx$$), 'journal de l''assistant : non');

-- Publier et retirer
select pg_temp.login('00000000-0000-0000-0000-0000000021a1');
select ok(not pg_temp.date_par($$select public.finalize_publication((public.publish_demo('00000000-0000-0000-0000-0000000021d1',
  '{"reviewed": true, "fictional": true}') ->> 'versionId')::uuid)$$), 'publier : non');
select is((select status::text from public.demos where id = '00000000-0000-0000-0000-0000000021d1'), 'published', 'et la démo est en ligne');
select ok(not pg_temp.date_par($$select public.unpublish_demo('00000000-0000-0000-0000-0000000021d1')$$), 'retirer : non');
select ok(pg_temp.date_par($$update public.demos set title = 'Nouveau titre' where id = '00000000-0000-0000-0000-0000000021d1'$$), 'titre de la démo : comme avant');
reset role;
select ok(not has_function_privilege('authenticated', 'private.content_dates_demo()', 'execute')
      and not has_function_privilege('authenticated', 'private.demo_updated_at()', 'execute'), 'aucun droit de trop');

select * from finish();
rollback;
