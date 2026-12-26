-- Tests pgTAP : sondages et tests par démo (SG-01, migration 20261226160000_sondages_par_demo.sql).
begin;
set search_path = public, extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000d6a01', 'olga-sondages@acme.example'),
  ('00000000-0000-0000-0000-0000000d6a02', 'vera-sondages@acme.example'),
  ('00000000-0000-0000-0000-0000000d6a03', 'hors-sondages@autre.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000d6a01');
create temp table ctx as select (public.create_workspace('Sondages par démo')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d6a02', 'viewer');
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-0000000d6f01', (select ws from ctx), 'Direction', true);

-- d1 : 2 questions et 1 menu de choix ; d2 : 1 test A/B ; d3 : rien ; d4 : à la corbeille ; d5 : dossier restreint
insert into public.demos (id, workspace_id, title, deleted_at, folder_id, settings) values
  ('00000000-0000-0000-0000-0000000d6ad1', (select ws from ctx), 'Accueil', null, null, '{"quiz": {"mode": "survey"}}'),
  ('00000000-0000-0000-0000-0000000d6ad2', (select ws from ctx), 'Test A/B', null, null, '{}'),
  ('00000000-0000-0000-0000-0000000d6ad3', (select ws from ctx), 'Sans rien', null, null, '{}'),
  ('00000000-0000-0000-0000-0000000d6ad4', (select ws from ctx), 'Corbeille', now(), null, '{"quiz": {"mode": "survey"}}'),
  ('00000000-0000-0000-0000-0000000d6ad5', (select ws from ctx), 'Réservée', null, '00000000-0000-0000-0000-0000000d6f01', '{"quiz": {"mode": "survey"}}');
insert into public.steps (id, demo_id, workspace_id, position, kind, title) values
  ('00000000-0000-0000-0000-0000000d6b11', '00000000-0000-0000-0000-0000000d6ad1', (select ws from ctx), 0, 'text', 'Menu'),
  ('00000000-0000-0000-0000-0000000d6b21', '00000000-0000-0000-0000-0000000d6ad2', (select ws from ctx), 0, 'text', 'Testée');
insert into public.quiz_questions (id, demo_id, position, type, prompt, answers) values
  ('00000000-0000-0000-0000-0000000d6911', '00000000-0000-0000-0000-0000000d6ad1', 0, 'single', 'Utile ?',
   '[{"id":"a","label":"Oui"},{"id":"b","label":"Non"}]'),
  ('00000000-0000-0000-0000-0000000d6912', '00000000-0000-0000-0000-0000000d6ad1', 1, 'text', 'Un mot ?', '[]'),
  ('00000000-0000-0000-0000-0000000d6941', '00000000-0000-0000-0000-0000000d6ad4', 0, 'text', 'Corbeille ?', '[]'),
  ('00000000-0000-0000-0000-0000000d6951', '00000000-0000-0000-0000-0000000d6ad5', 0, 'text', 'Réservée ?', '[]');
insert into public.ab_tests (workspace_id, demo_id, step_id, status, started_at, ended_at) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d6ad2', '00000000-0000-0000-0000-0000000d6b21', 'running', now() - interval '3 days', null),
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d6ad2', '00000000-0000-0000-0000-0000000d6b21', 'ended', now() - interval '90 days', now() - interval '60 days');
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000000d6e01', '00000000-0000-0000-0000-0000000d6ad1', (select ws from ctx), 1, '{}');

-- v1 répond deux fois à la première question (la dernière compte), et laisse la réponse écrite vide ; v2 répond aux deux
insert into public.quiz_attempts (workspace_id, demo_id, version_id, visitor_id, session_id, answers, correct, total, score, passed, created_at)
select (select ws from ctx), '00000000-0000-0000-0000-0000000d6ad1', '00000000-0000-0000-0000-0000000d6e01', v.vis, 's-apercu-' || v.vis, v.a::jsonb,
       0, 2, 0, false, now() - v.ago
from (values
  ('visiteur-1', '[{"questionId":"00000000-0000-0000-0000-0000000d6911","answerIds":["a"]},{"questionId":"00000000-0000-0000-0000-0000000d6912","answered":false}]', interval '3 hours'),
  ('visiteur-1', '[{"questionId":"00000000-0000-0000-0000-0000000d6911","answerIds":["b"]},{"questionId":"00000000-0000-0000-0000-0000000d6912","answered":false}]', interval '2 hours'),
  ('visiteur-2', '[{"questionId":"00000000-0000-0000-0000-0000000d6911","answerIds":["a"]},{"questionId":"00000000-0000-0000-0000-0000000d6912","answered":true}]', interval '1 hour'),
  ('visiteur-3', '[{"questionId":"00000000-0000-0000-0000-0000000d6911","answerIds":["a"]}]', interval '45 days')
) v(vis, a, ago);
-- Menu de choix : v1 clique deux fois, v2 une fois
insert into public.events (workspace_id, demo_id, visitor_id, session_id, type, step_id, props, occurred_at)
select (select ws from ctx), '00000000-0000-0000-0000-0000000d6ad1', v.vis, 's-apercu-' || v.vis, 'hotspot_click',
       '00000000-0000-0000-0000-0000000d6b11', '{"choice":"Oui"}', now() - v.ago
from (values ('visiteur-1', interval '3 hours'), ('visiteur-1', interval '2 hours'), ('visiteur-2', interval '1 hour')) v(vis, ago);

-- ===== Droits =====
select ok(not has_function_privilege('anon', 'public.survey_overview(uuid, timestamptz, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.survey_overview(uuid, timestamptz, timestamptz)', 'execute'),
  'pas d''exécution anonyme, ouverte aux membres connectés');
select ok((select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'survey_overview'), 'security definer, search_path fixé');
select pg_temp.login('00000000-0000-0000-0000-0000000d6a03');
select throws_ok($$ select * from public.survey_overview((select ws from ctx)) $$, '42501', null, 'hors de l''espace : refusé');
reset role;

-- ===== Contenu =====
select pg_temp.login('00000000-0000-0000-0000-0000000d6a02');
create temp table r as select * from public.survey_overview((select ws from ctx));
grant all on r to authenticated;
select is((select count(*)::int from r), 2, 'seules les démos qui ont un sondage ou un test, visibles et hors corbeille');
select is((select items from r where demo_id = '00000000-0000-0000-0000-0000000d6ad1'), 3, 'deux questions et un menu de choix');
select is((select responses from r where demo_id = '00000000-0000-0000-0000-0000000d6ad1'), 5,
  'réponses : 2 au choix, 1 écrite (la vide ne compte pas), 2 visiteurs au menu');
select is((select items from r where demo_id = '00000000-0000-0000-0000-0000000d6ad2'), 1,
  'test A/B en cours compté, celui fini avant la période non');
select is((select responses from r where demo_id = '00000000-0000-0000-0000-0000000d6ad2'), 0, 'un test A/B n''a pas de réponse');
select is((select demo_id from public.survey_overview((select ws from ctx)) limit 1), '00000000-0000-0000-0000-0000000d6ad1'::uuid,
  'la démo qui a le plus de réponses vient en premier');
select ok(not exists (select 1 from r where demo_id = '00000000-0000-0000-0000-0000000d6ad5'), 'dossier restreint : absent pour le lecteur');
select is((select sum((x ->> 'responses')::int)::int
             from jsonb_array_elements(public.survey_results(p_demo => '00000000-0000-0000-0000-0000000d6ad1')) x), 3,
  'même nombre de réponses que survey_results (3, sans le menu)');
select is((select responses from public.survey_overview((select ws from ctx), now() - interval '60 days')
            where demo_id = '00000000-0000-0000-0000-0000000d6ad1'), 6, 'période plus longue : la réponse de v3 compte');
select is((select items from public.survey_overview((select ws from ctx), now() - interval '70 days')
            where demo_id = '00000000-0000-0000-0000-0000000d6ad2'), 2, 'période plus longue : le test A/B fini compte');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000d6a01');
select ok(exists (select 1 from public.survey_overview((select ws from ctx)) where demo_id = '00000000-0000-0000-0000-0000000d6ad5'),
  'dossier restreint : présent pour la propriétaire');
reset role;
select * from finish();
rollback;
