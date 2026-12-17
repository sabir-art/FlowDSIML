-- Tests pgTAP : lot 3 (L19 §1), « Ajouter un filtre » appliqué aux sondages et aux menus de choix
-- (migration 20261217180000_sondages_filtres.sql). Même jeu de données fictif que analytics_filtre_source.
begin;
set search_path = public, extensions;
select plan(21);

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
create temp table ctx as select (public.create_workspace('Sondages filtrés')).id as ws;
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
create temp table other as select (public.create_workspace('Ailleurs filtres')).id as ws;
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


-- Segment enregistré de l'espace, et segment d'un autre espace
insert into public.segments (id, workspace_id, name, match, conditions) values
  ('00000000-0000-0000-0000-00000000f5e1', (select ws from ctx), 'Terminés', 'all', '[{"field":"completed","op":"is","value":true}]'),
  ('00000000-0000-0000-0000-00000000f5e9', (select ws from other), 'Ailleurs', 'all', '[{"field":"completed","op":"is","value":true}]');

-- ===== Signatures =====
select has_function('public', 'survey_results', array['uuid', 'text', 'jsonb', 'timestamp with time zone', 'timestamp with time zone'],
  'survey_results : signature avec p_segment');
select has_function('public', 'choice_results', array['uuid', 'text', 'jsonb', 'timestamp with time zone', 'timestamp with time zone'],
  'choice_results : signature avec p_segment');
select ok(not has_function_privilege('anon', 'public.survey_results(uuid, text, jsonb, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.choice_results(uuid, text, jsonb, timestamptz, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.survey_results(uuid, text, jsonb, timestamptz, timestamptz)', 'execute'),
  'nouvelles signatures : pas d''exécution anonyme, ouvertes aux membres connectés');
select ok((select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('survey_results', 'choice_results')),
  'security definer et search_path fixé sur toutes les signatures');

-- ===== Appels nommés (PostgREST) =====
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
create function pg_temp.sv(p_source text, p_segment jsonb) returns jsonb language sql as $$
  select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => p_source, p_segment => p_segment,
                               p_from => now() - interval '1 day', p_to => now())
$$;
create function pg_temp.ch(p_source text, p_segment jsonb) returns jsonb language sql as $$
  select public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => p_source, p_segment => p_segment,
                               p_from => now() - interval '1 day', p_to => now())
$$;
select is(pg_temp.sv(null, null),
          public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => null, p_from => now() - interval '1 day', p_to => now()),
  'sondage, sans segment : même résultat que la signature sans p_segment');
select is(pg_temp.ch('embed', null),
          public.choice_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_source => 'embed', p_from => now() - interval '1 day', p_to => now()),
  'choix, sans segment : même résultat que la signature sans p_segment');
select lives_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd01', p_from => now() - interval '1 day', p_to => now()) $$,
  'appel sans p_source ni p_segment : toujours sans ambiguïté');

-- ===== Le segment réduit les réponses =====
select is((pg_temp.sv(null, '{"conditions":[{"field":"steps","op":"gte","value":0}]}') -> 0 ->> 'responses')::int, 4,
  'segment « tous les visiteurs » : 4 réponses (la réponse sans aucun événement sort du segment)');
select is((pg_temp.sv(null, '{"conditions":[{"field":"source","op":"is","value":"embed"}]}') -> 0 ->> 'responses')::int, 1,
  'segment « source = intégration » : 1 réponse');
select is((pg_temp.sv(null, '{"conditions":[{"field":"completed","op":"is","value":true}]}') -> 0 ->> 'responses')::int, 1,
  'segment « a terminé » : 1 réponse');
select is((pg_temp.sv(null, '{"id":"00000000-0000-0000-0000-00000000f5e1"}') -> 0 ->> 'responses')::int, 1,
  'segment enregistré « Terminés » : 1 réponse');
select is((pg_temp.sv('embed', '{"conditions":[{"field":"completed","op":"is","value":true}]}') -> 0 ->> 'responses')::int, 0,
  'source et segment combinés (intégration et terminé) : 0 réponse');
select is(pg_temp.ch(null, '{"conditions":[{"field":"completed","op":"is","value":true}]}') -> 0 -> 'choices',
  '[{"label": "Oui", "visitors": 1, "completed": 1}]'::jsonb, 'choix, segment « a terminé » : « Oui » seulement');
select is(pg_temp.ch(null, '{"conditions":[{"field":"source","op":"is","value":"link"}]}'), '[]'::jsonb,
  'choix, segment « lien personnalisé » : aucun choix');

-- ===== Refus =====
select throws_ok($$ select pg_temp.sv(null, '{"id":"00000000-0000-0000-0000-00000000f5e9"}') $$, '22023', 'SEGMENT_NOT_FOUND',
  'segment d''un autre espace refusé');
select throws_ok($$ select pg_temp.sv(null, '{"conditions":[{"field":"motdepasse","op":"is","value":"x"}]}') $$, '22023', 'SEGMENT_INVALID',
  'condition inconnue refusée');
select throws_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd09', p_source => null,
  p_segment => '{"conditions":[{"field":"steps","op":"gte","value":0}]}', p_from => now() - interval '1 day', p_to => now()) $$,
  '42501', 'Accès refusé', 'démo d''un autre espace refusée');
-- Dossier restreint : ni la nouvelle signature ni l'ancienne (qui lui délègue) ne contournent le filtre de dossier
reset role;
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-00000000f0f1', (select ws from ctx), 'RH', true);
update public.demos set folder_id = '00000000-0000-0000-0000-00000000f0f1' where id = '00000000-0000-0000-0000-00000000fd02';
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select throws_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd02', p_source => null, p_segment => null,
  p_from => now() - interval '1 day', p_to => now()) $$, '42501', 'Accès refusé',
  'dossier restreint : nouvelle signature refusée à un membre hors du dossier');
select throws_ok($$ select public.survey_results(p_demo => '00000000-0000-0000-0000-00000000fd02', p_from => now() - interval '1 day', p_to => now()) $$,
  '42501', 'Accès refusé', 'dossier restreint : ancienne signature refusée aussi (même contrôle)');
select pg_temp.login('00000000-0000-0000-0000-0000000000f3');
select throws_ok($$ select pg_temp.sv(null, '{"conditions":[{"field":"steps","op":"gte","value":0}]}') $$, '42501', 'Accès refusé',
  'sondage avec segment : non-membre refusé');
select throws_ok($$ select pg_temp.ch(null, '{"conditions":[{"field":"steps","op":"gte","value":0}]}') $$, '42501', 'Accès refusé',
  'choix avec segment : non-membre refusé');

select * from finish();
rollback;
