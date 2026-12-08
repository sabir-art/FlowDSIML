-- Tests pgTAP : L19, filtre « Source » des onglets Sondages et Segments, filtre « Démo » des Segments
-- (migration 20261207200000_analytics_filtre_source.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(37);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'editrice@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'lecteur@example.com'),
  ('00000000-0000-0000-0000-0000000000f3', 'autre@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
create temp table ctx as select (public.create_workspace('Sources')).id as ws;
grant all on ctx to authenticated;
insert into public.demos (id, workspace_id, title, created_by, settings) values
  ('00000000-0000-0000-0000-00000000fd01', (select ws from ctx), 'Accueil', auth.uid(), '{"quiz": {"mode": "survey"}}'),
  ('00000000-0000-0000-0000-00000000fd02', (select ws from ctx), 'Facturation', auth.uid(), '{}');
insert into public.steps (id, demo_id, workspace_id, position, kind, title) values
  ('00000000-0000-0000-0000-00000000f501', '00000000-0000-0000-0000-00000000fd01', (select ws from ctx), 0, 'text', 'Bienvenue');
insert into public.quiz_questions (id, demo_id, position, type, prompt, answers) values
  ('00000000-0000-0000-0000-00000000f9a1', '00000000-0000-0000-0000-00000000fd01', 0, 'single', 'Utile ?',
   '[{"id":"a","label":"Oui"},{"id":"b","label":"Non"}]');
reset role;
insert into public.members (workspace_id, user_id, role) values ((select ws from ctx), '00000000-0000-0000-0000-0000000000f2', 'viewer');
-- Un autre espace, pour les refus
select pg_temp.login('00000000-0000-0000-0000-0000000000f3');
create temp table other as select (public.create_workspace('Ailleurs')).id as ws;
grant all on other to authenticated;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000fd09', (select ws from other), 'Autre', auth.uid());
reset role;

update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.share_links (id, demo_id, workspace_id, name) values
  ('00000000-0000-0000-0000-00000000f1a1', '00000000-0000-0000-0000-00000000fd01', (select ws from ctx), 'Intranet');
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-00000000f0e1', '00000000-0000-0000-0000-00000000fd01', (select ws from ctx), 1, '{}');

-- Visiteurs de la démo Accueil : direct, intégration, lien personnalisé (puis direct : la première source compte),
-- et un visiteur sans événement dans la période
insert into public.events (workspace_id, demo_id, visitor_id, session_id, type, link_id, embed_origin, step_id, props, occurred_at) values
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-direct', 's-direct', 'demo_view', null, null, null, '{}', now() - interval '3 hours'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-direct', 's-direct', 'hotspot_click', null, null,
   '00000000-0000-0000-0000-00000000f501', '{"choice":"Oui"}', now() - interval '3 hours' + interval '10 seconds'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-direct', 's-direct', 'demo_complete', null, null, null, '{}', now() - interval '3 hours' + interval '1 minute'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-integre', 's-integre', 'demo_view', null, 'site.example', null, '{}', now() - interval '2 hours'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-integre', 's-integre', 'hotspot_click', null, 'site.example',
   '00000000-0000-0000-0000-00000000f501', '{"choice":"Non"}', now() - interval '2 hours' + interval '10 seconds'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-lien-perso', 's-lien-perso', 'demo_view', '00000000-0000-0000-0000-00000000f1a1', null, null, '{}', now() - interval '90 minutes'),
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-lien-perso', 's-lien-perso2', 'demo_view', null, null, null, '{}', now() - interval '30 minutes'),
  -- Démo Facturation : un visiteur direct de plus
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd02', 'v-facturation', 's-facturation', 'demo_view', null, null, null, '{}', now() - interval '1 hour');
-- Lecteur affiché dans la page publique (canal « page »), même par un lien personnalisé : la page l'emporte
insert into public.events (workspace_id, demo_id, visitor_id, session_id, type, link_id, channel, occurred_at) values
  ((select ws from ctx), '00000000-0000-0000-0000-00000000fd01', 'v-page-publique', 's-page-publique', 'demo_view',
   '00000000-0000-0000-0000-00000000f1a1', 'page', now() - interval '45 minutes');
insert into public.quiz_attempts (workspace_id, demo_id, version_id, visitor_id, session_id, answers, correct, total, score, passed)
select (select ws from ctx), '00000000-0000-0000-0000-00000000fd01', '00000000-0000-0000-0000-00000000f0e1', v, 's-' || v,
       jsonb_build_array(jsonb_build_object('questionId', '00000000-0000-0000-0000-00000000f9a1', 'answerIds', jsonb_build_array(a))),
       0, 1, 0, false
from (values ('v-direct', 'a'), ('v-integre', 'b'), ('v-lien-perso', 'a'), ('v-sans-evenement', 'b'), ('v-page-publique', 'b')) x(v, a);

-- ===== Signatures : les anciennes restent, les nouvelles s'ajoutent =====
select has_function('public', 'survey_results', array['uuid', 'timestamp with time zone', 'timestamp with time zone'], 'survey_results : ancienne signature gardée');
select has_function('public', 'survey_results', array['uuid', 'text', 'timestamp with time zone', 'timestamp with time zone'], 'survey_results : signature avec p_source');
select has_function('public', 'choice_results', array['uuid', 'text', 'timestamp with time zone', 'timestamp with time zone'], 'choice_results : signature avec p_source');
select has_function('public', 'segment_count', array['uuid', 'jsonb', 'timestamp with time zone', 'timestamp with time zone'], 'segment_count : ancienne signature gardée');
select has_function('public', 'segment_count', array['uuid', 'jsonb', 'uuid', 'text', 'timestamp with time zone', 'timestamp with time zone'], 'segment_count : signature avec p_demo et p_source');
select ok(not has_function_privilege('anon', 'public.survey_results(uuid, text, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.choice_results(uuid, text, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.segment_count(uuid, jsonb, uuid, text, timestamptz, timestamptz)', 'execute'),
  'nouvelles signatures : pas d''exécution anonyme');
select ok((select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname, p.proname) in (('public', 'survey_results'), ('public', 'choice_results'), ('public', 'segment_count'), ('private', 'segment_visitors'))),
  'security definer et search_path fixé partout');

-- ===== Appels nommés, comme PostgREST : chaque forme atteint une seule fonction =====
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select lives_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_from => now() - interval '1 day', p_to => now()) $$,
  'survey_results sans p_source : ancienne fonction, sans ambiguïté');
select lives_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01') $$,
  'survey_results avec p_demo seul : ancienne fonction, sans ambiguïté');
select lives_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => null, p_from => now() - interval '1 day', p_to => now()) $$,
  'survey_results avec p_source null : nouvelle fonction, sans ambiguïté');
select lives_ok($$ select public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_from => now() - interval '1 day', p_to => now()) $$,
  'choice_results sans p_source : sans ambiguïté');
select lives_ok($$ select public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'embed', p_from => now() - interval '1 day', p_to => now()) $$,
  'choice_results avec p_source : sans ambiguïté');
select lives_ok($$ select public.segment_count(p_workspace => (select ws from ctx), p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}', p_from => now() - interval '1 day', p_to => now()) $$,
  'segment_count sans p_demo ni p_source : sans ambiguïté');
select lives_ok($$ select public.segment_count(p_workspace => (select ws from ctx), p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}', p_demo => null, p_source => null, p_from => now() - interval '1 day', p_to => now()) $$,
  'segment_count avec p_demo et p_source null : sans ambiguïté');

-- ===== Sondages =====
create function pg_temp.responses(p_source text) returns int language sql as $$
  select (public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => p_source,
                                p_from => now() - interval '1 day', p_to => now()) -> 0 ->> 'responses')::int
$$;
select is(public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => null, p_from => now() - interval '1 day', p_to => now()),
          public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_from => now() - interval '1 day', p_to => now()),
  'sondage, toutes les sources : même résultat que l''ancienne fonction');
select is(pg_temp.responses(null), 5, 'sondage, toutes les sources : 5 réponses');
select is(pg_temp.responses('direct'), 1, 'sondage, lien public : 1 réponse');
select is(pg_temp.responses('embed'), 1, 'sondage, intégration : 1 réponse');
select is(pg_temp.responses('link'), 1, 'sondage, lien personnalisé : la source du premier événement compte');
select is(pg_temp.responses('page'), 1, 'sondage, page publique : le canal « page » l''emporte sur le lien');
select is((public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'embed',
           p_from => now() - interval '1 day', p_to => now()) -> 0 -> 'choices' -> 1 ->> 'n')::int, 1,
  'sondage, intégration : le choix « Non » vient du visiteur intégré');
select throws_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'courriel', p_from => now() - interval '1 day', p_to => now()) $$,
  '22023', 'Source inconnue', 'sondage : source inconnue refusée');

-- ===== Menus de choix =====
select is(public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => null, p_from => now() - interval '1 day', p_to => now()),
          public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_from => now() - interval '1 day', p_to => now()),
  'choix, toutes les sources : même résultat que l''ancienne fonction');
select is(public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'direct', p_from => now() - interval '1 day', p_to => now()) -> 0 -> 'choices',
  '[{"label": "Oui", "visitors": 1, "completed": 1}]'::jsonb, 'choix, lien public : « Oui », terminé');
select is(public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'embed', p_from => now() - interval '1 day', p_to => now()) -> 0 -> 'choices',
  '[{"label": "Non", "visitors": 1, "completed": 0}]'::jsonb, 'choix, intégration : « Non », pas terminé');
select is(public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'link', p_from => now() - interval '1 day', p_to => now()),
  '[]'::jsonb, 'choix, lien personnalisé : aucun choix');

-- ===== Segments =====
create function pg_temp.seg(p_demo uuid, p_source text) returns jsonb language sql as $$
  select public.segment_count(p_workspace => (select ws from ctx), p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}',
                              p_demo => p_demo, p_source => p_source, p_from => now() - interval '1 day', p_to => now())
$$;
select is(pg_temp.seg(null, null),
          public.segment_count(p_workspace => (select ws from ctx), p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}',
                               p_from => now() - interval '1 day', p_to => now()),
  'segment, sans filtre : même résultat que l''ancienne fonction');
select is(pg_temp.seg(null, null), '{"visitors": 5, "total": 5}'::jsonb, 'segment, sans filtre : 5 visiteurs sur 5');
select is(pg_temp.seg('00000000-0000-0000-0000-00000000fd01', null), '{"visitors": 4, "total": 4}'::jsonb, 'segment, démo Accueil : 4 visiteurs');
select is(pg_temp.seg(null, 'page'), '{"visitors": 1, "total": 1}'::jsonb, 'segment, page publique : 1 visiteur');
select is(pg_temp.seg('00000000-0000-0000-0000-00000000fd02', null), '{"visitors": 1, "total": 1}'::jsonb, 'segment, démo Facturation : 1 visiteur');
select is(pg_temp.seg(null, 'direct'), '{"visitors": 3, "total": 3}'::jsonb, 'segment, lien public : 3 visiteurs (dont le retour direct du lien)');
select is(pg_temp.seg('00000000-0000-0000-0000-00000000fd01', 'embed'), '{"visitors": 1, "total": 1}'::jsonb, 'segment, Accueil et intégration : 1 visiteur');
select throws_ok($$ select pg_temp.seg(null, 'courriel') $$, '22023', 'Source inconnue', 'segment : source inconnue refusée');
select throws_ok($$ select pg_temp.seg('00000000-0000-0000-0000-00000000fd09', null) $$, '42501', 'Accès refusé', 'segment : démo d''un autre espace refusée');

-- ===== Refus hors de l'espace =====
select pg_temp.login('00000000-0000-0000-0000-0000000000f3');
select throws_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'direct', p_from => now() - interval '1 day', p_to => now()) $$,
  '42501', 'Accès refusé', 'sondage : non-membre refusé');
select throws_ok($$ select public.segment_count(p_workspace => (select ws from ctx), p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}', p_demo => null, p_source => null, p_from => now() - interval '1 day', p_to => now()) $$,
  '42501', 'Accès refusé', 'segment : non-membre refusé');

select * from finish();
rollback;
