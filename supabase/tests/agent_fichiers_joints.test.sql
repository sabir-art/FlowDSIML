-- Tests pgTAP : réglage d'espace « Fichiers joints à l'Assistant » (AGENT-01 §4.1 c, spec agent-01-fichier-joint §4.1).
begin;
set search_path = public, extensions;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000af101', 'olga-fichiers@acme.example'),
  ('00000000-0000-0000-0000-0000000af102', 'eddie-fichiers@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000af101');
create temp table ctx as select (public.create_workspace('Fichiers')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000af102', 'editor');

select ok('agentFiles' = any (public.ai_features()), 'fonction « agentFiles » dans la liste');
select ok('agent' = any (public.ai_features()) and 'voice' = any (public.ai_features()), 'les autres fonctions restent');

select pg_temp.login('00000000-0000-0000-0000-0000000af101');
select public.set_ai_settings((select ws from ctx), true);
select is((public.ai_status((select ws from ctx)) -> 'features' ->> 'agentFiles')::boolean, true,
  'activé par défaut');

-- Un éditeur ne peut pas le couper
select pg_temp.login('00000000-0000-0000-0000-0000000af102');
select throws_ok($$ select public.set_ai_settings((select ws from ctx), true, '{"agentFiles": false}'::jsonb) $$,
  '42501', 'FORBIDDEN', 'un éditeur ne peut pas couper les fichiers joints');
select is((public.ai_status((select ws from ctx)) -> 'features' ->> 'agentFiles')::boolean, true,
  'l’éditeur lit le réglage');

-- L'administrateur (propriétaire) le coupe ; l'assistant reste actif
select pg_temp.login('00000000-0000-0000-0000-0000000af101');
select public.set_ai_settings((select ws from ctx), true, '{"agentFiles": false}'::jsonb);
select is((public.ai_status((select ws from ctx)) -> 'features' ->> 'agentFiles')::boolean, false,
  'l’administrateur coupe les fichiers joints');
select is((public.ai_status((select ws from ctx)) -> 'features' ->> 'agent')::boolean, true,
  'la tâche agent reste active');

select * from finish();
rollback;
