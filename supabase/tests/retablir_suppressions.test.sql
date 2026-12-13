-- Tests pgTAP : AGENT-03, rétablir pendant 30 jours ce que l'assistant a supprimé (migration 20261213140000).
-- Corbeilles des questions et des voix off, rétablissement depuis l'Historique, refus explicites, droits, purge.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(45);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a03a1', 'editrice-retablir@example.com'),
  ('00000000-0000-0000-0000-0000000a03a2', 'lecteur-retablir@example.com'),
  ('00000000-0000-0000-0000-0000000a03a3', 'autre-espace-retablir@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- Espace A (éditrice, lecteur), espace B (une autre personne) ; démo A avec 3 étapes et 2 questions
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
create temp table ctx as select (public.create_workspace('Rétablir')).id as ws;
grant all on ctx to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000a03a3');
insert into ctx select (public.create_workspace('Ailleurs')).id;
reset role;
create temp table w as select
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000a03a1')) as a,
  (select ws from ctx where ws in (select workspace_id from public.members where user_id = '00000000-0000-0000-0000-0000000a03a3')) as b;
grant all on w to authenticated;
insert into public.members (workspace_id, user_id, role)
  values ((select a from w), '00000000-0000-0000-0000-0000000a03a2', 'viewer');
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000a03d1', (select a from w), 'Créer une fiche', '00000000-0000-0000-0000-0000000a03a1'),
  ('00000000-0000-0000-0000-0000000a03d2', (select b from w), 'Ailleurs', '00000000-0000-0000-0000-0000000a03a3');
delete from public.demo_access where demo_id in ('00000000-0000-0000-0000-0000000a03d1', '00000000-0000-0000-0000-0000000a03d2');
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-0000000a03b1', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 0, 'text', 'Un', ''),
  ('00000000-0000-0000-0000-0000000a03b2', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 1, 'text', 'Deux', ''),
  ('00000000-0000-0000-0000-0000000a03b3', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 2, 'text', 'Trois', '');
insert into public.quiz_questions (id, demo_id, workspace_id, position, type, prompt, answers, step_id) values
  ('00000000-0000-0000-0000-0000000a03c1', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 0, 'truefalse', 'Q1',
   '[{"id":"a","label":"Vrai","correct":true},{"id":"b","label":"Faux","correct":false}]', null),
  ('00000000-0000-0000-0000-0000000a03c2', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 1, 'truefalse', 'Q2',
   '[{"id":"a","label":"Vrai","correct":true},{"id":"b","label":"Faux","correct":false}]', '00000000-0000-0000-0000-0000000a03b3'),
  ('00000000-0000-0000-0000-0000000a03c9', '00000000-0000-0000-0000-0000000a03d2', (select b from w), 0, 'truefalse', 'Autre',
   '[{"id":"a","label":"Vrai","correct":true},{"id":"b","label":"Faux","correct":false}]', null);
-- Voix off de l'étape 1 (fichier présent), et deux autres fichiers pour les remplacements
create temp table v as select
  (select a from w)::text || '/00000000-0000-0000-0000-0000000a03d1/00000000-0000-0000-0000-0000000a03f1.mp3' as old,
  (select a from w)::text || '/00000000-0000-0000-0000-0000000a03d1/00000000-0000-0000-0000-0000000a03f2.mp3' as new,
  (select a from w)::text || '/00000000-0000-0000-0000-0000000a03d1/00000000-0000-0000-0000-0000000a03f3.mp3' as gone;
grant all on v to authenticated;
insert into storage.objects (bucket_id, name, metadata) values
  ('voices', (select old from v), '{"size": 1000}'), ('voices', (select new from v), '{"size": 1000}'),
  ('voices', (select gone from v), '{"size": 1000}');
update public.steps set voice_path = (select old from v), voice_duration_ms = 4000, voice_transcript = 'Bonjour',
       options = '{"aiVoice": true, "aiVoiceName": "Léa"}'
 where id = '00000000-0000-0000-0000-0000000a03b1';
-- Ligne d'historique comme l'écrit l'app (restore_ref à l'insertion)
create function pg_temp.log(p_ref jsonb) returns bigint language sql as $$
  insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, restore_ref)
  values ('00000000-0000-0000-0000-0000000a03d1', (select a from w), '00000000-0000-0000-0000-0000000a03a1', 'delete_questions',
          'history.summary.deleted', p_ref)
  returning id;
$$;

-- ===== 1. Droits : lecteur et autre espace =====
select pg_temp.login('00000000-0000-0000-0000-0000000a03a2');
select throws_ok($$ select public.trash_questions('00000000-0000-0000-0000-0000000a03d1', array['00000000-0000-0000-0000-0000000a03c1'::uuid]) $$,
  '42501', null, 'lecteur : trash_questions refusé');
select throws_ok($$ select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'deleted') $$,
  '42501', null, 'lecteur : trash_voice refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000a03a3');
select throws_ok($$ select public.trash_questions('00000000-0000-0000-0000-0000000a03d1', array['00000000-0000-0000-0000-0000000a03c1'::uuid]) $$,
  '42501', null, 'autre espace : trash_questions refusé');
select throws_ok($$ select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'deleted') $$,
  '42501', null, 'autre espace : trash_voice refusé');
-- Les ids ne font pas foi : une question d'une autre démo est refusée, rien n'est supprimé
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
select throws_ok($$ select public.trash_questions('00000000-0000-0000-0000-0000000a03d1',
                     array['00000000-0000-0000-0000-0000000a03c1'::uuid, '00000000-0000-0000-0000-0000000a03c9'::uuid]) $$,
  '22023', 'INVALID', 'question d’une autre démo glissée dans la liste : refusé');
reset role;
select is((select count(*) from public.quiz_questions where id in ('00000000-0000-0000-0000-0000000a03c1', '00000000-0000-0000-0000-0000000a03c9'))::int,
  2, 'refus : aucune question supprimée');
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
select throws_ok($$ select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'autre') $$,
  '22023', 'INVALID', 'trash_voice : motif inconnu refusé');
select throws_ok($$ insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, restored_at)
                    values ('00000000-0000-0000-0000-0000000a03d1', (select a from w), auth.uid(), 'x', 'x', now()) $$,
  '42501', 'FORBIDDEN', 'l’app ne peut pas écrire restored_at');

-- ===== 2. Questions : à la corbeille puis rétablies à leur place =====
create temp table t1 as select public.trash_questions('00000000-0000-0000-0000-0000000a03d1',
  array['00000000-0000-0000-0000-0000000a03c1'::uuid, '00000000-0000-0000-0000-0000000a03c2'::uuid]) as id;
select is((select count(*) from public.quiz_questions where demo_id = '00000000-0000-0000-0000-0000000a03d1')::int, 0,
  'questions retirées du quiz');
select is((select jsonb_array_length(items) from public.quiz_trash where id = (select id from t1)), 2,
  'corbeille : les 2 questions gardées');
create temp table l1 as select pg_temp.log(jsonb_build_object('kind', 'quiz', 'trash', (select id from t1))) as id;
select pg_temp.login('00000000-0000-0000-0000-0000000a03a2');
select is((select count(*) from public.quiz_trash)::int, 1, 'lecteur : lit la corbeille de son espace');
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, '42501', null, 'lecteur : rétablir refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000a03a3');
select is((select count(*) from public.quiz_trash)::int, 0, 'autre espace : ne voit pas la corbeille');
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, '42501', null, 'autre espace : rétablir refusé');
-- Question liée à une étape à la corbeille : rétablir l'étape d'abord
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a03b3'::uuid]);
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, 'P0001', 'STEP_DELETED',
  'question liée à une étape supprimée : refusé, avec la raison');
select public.restore_step('00000000-0000-0000-0000-0000000a03b3');
select is(public.restore_agent_action((select id from l1)) ->> 'count', '2', 'rétablies : 2 questions');
select is((select array_agg(id::text order by position) from public.quiz_questions where demo_id = '00000000-0000-0000-0000-0000000a03d1'),
  array['00000000-0000-0000-0000-0000000a03c1', '00000000-0000-0000-0000-0000000a03c2'], 'mêmes questions, à leur place');
select ok((select restored_at is not null and restored_by = auth.uid() from public.demo_agent_log where id = (select id from l1)),
  'ligne d’historique : rétablie, par qui');
select throws_ok($$ select public.restore_agent_action((select id from l1)) $$, 'P0001', 'ALREADY_RESTORED',
  'deuxième rétablissement : refusé');

-- ===== 3. Quiz entier supprimé, nouveau quiz créé : ajouté à la fin, rien remplacé =====
create temp table t2 as select public.trash_questions('00000000-0000-0000-0000-0000000a03d1',
  array['00000000-0000-0000-0000-0000000a03c1'::uuid, '00000000-0000-0000-0000-0000000a03c2'::uuid], true) as id;
select is((select kind from public.quiz_trash where id = (select id from t2)), 'quiz', 'quiz entier : noté comme tel');
insert into public.quiz_questions (id, demo_id, workspace_id, position, type, prompt, answers) values
  ('00000000-0000-0000-0000-0000000a03c5', '00000000-0000-0000-0000-0000000a03d1', (select a from w), 0, 'truefalse', 'Nouvelle',
   '[{"id":"a","label":"Vrai","correct":true},{"id":"b","label":"Faux","correct":false}]');
create temp table l2 as select pg_temp.log(jsonb_build_object('kind', 'quiz', 'trash', (select id from t2))) as id;
select is(public.restore_agent_action((select id from l2)) ->> 'kind', 'quiz', 'quiz rétabli');
select is((select array_agg(prompt order by position) from public.quiz_questions where demo_id = '00000000-0000-0000-0000-0000000a03d1'),
  array['Nouvelle', 'Q1', 'Q2'], 'nouveau quiz gardé, anciennes questions ajoutées à la fin');

-- ===== 3 bis. Une question retirée du milieu du quiz : elle reprend sa place =====
create temp table t2b as select public.trash_questions('00000000-0000-0000-0000-0000000a03d1',
  array['00000000-0000-0000-0000-0000000a03c1'::uuid]) as id;
create temp table l2b as select pg_temp.log(jsonb_build_object('kind', 'quiz', 'trash', (select id from t2b))) as id;
select is(public.restore_agent_action((select id from l2b)) ->> 'kind', 'questions', 'questions rétablies (pas le quiz)');
select is((select array_agg(prompt order by position) from public.quiz_questions where demo_id = '00000000-0000-0000-0000-0000000a03d1'),
  array['Nouvelle', 'Q1', 'Q2'], 'question du milieu : revenue à sa place, les suivantes décalées');

-- ===== 4. Étapes =====
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a03b2'::uuid, '00000000-0000-0000-0000-0000000a03b3'::uuid]);
create temp table l3 as select pg_temp.log(jsonb_build_object('kind', 'steps', 'ids',
  jsonb_build_array('00000000-0000-0000-0000-0000000a03b2', '00000000-0000-0000-0000-0000000a03b3'))) as id;
create temp table r3 as select public.restore_agent_action((select id from l3)) as r;
select is((select r ->> 'count' from r3), '2', 'étapes : 2 rétablies');
select is((select r ->> 'step' from r3), '2', 'étapes : « Aller à l’étape 2 »');
select is((select count(*) from public.steps where demo_id = '00000000-0000-0000-0000-0000000a03d1' and deleted_at is null)::int, 3,
  'étapes revenues');

-- ===== 5. Voix off supprimée puis rétablie =====
create temp table t4 as select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'deleted') as id;
update public.steps set voice_path = null, voice_duration_ms = null, options = '{}' where id = '00000000-0000-0000-0000-0000000a03b1';
create temp table l4 as select pg_temp.log(jsonb_build_object('kind', 'voice', 'trash', (select id from t4))) as id;
select is(public.restore_agent_action((select id from l4)) ->> 'step', '1', 'voix off rétablie (étape 1)');
select ok((select voice_path = (select old from v) and voice_duration_ms = 4000 and voice_transcript = 'Bonjour'
                  and options ->> 'aiVoiceName' = 'Léa' from public.steps where id = '00000000-0000-0000-0000-0000000a03b1'),
  'voix, durée, texte et réglages revenus');

-- ===== 6. Voix remplacée : l'ancienne rétablie seulement avec confirmation =====
create temp table t5 as select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'replaced') as id;
update public.steps set voice_path = (select new from v), voice_transcript = 'Nouvelle' where id = '00000000-0000-0000-0000-0000000a03b1';
create temp table l5 as select pg_temp.log(jsonb_build_object('kind', 'voice', 'trash', (select id from t5))) as id;
select throws_ok($$ select public.restore_agent_action((select id from l5)) $$, 'P0001', 'VOICE_EXISTS',
  'nouvelle voix en place : confirmation demandée');
select lives_ok($$ select public.restore_agent_action((select id from l5), true) $$, 'confirmé : l’ancienne voix revient');
select is((select voice_path from public.steps where id = '00000000-0000-0000-0000-0000000a03b1'), (select old from v),
  'ancienne voix en place');
select ok((select count(*) = 1 from public.voice_trash where voice_path = (select new from v) and reason = 'replaced' and restored_at is null),
  'la voix remplacée entre à son tour dans la corbeille');
select ok((select count(*) = 1 from public.demo_agent_log where tool = 'restore_voice' and restore_ref ->> 'kind' = 'voice' and restored_at is null),
  '… et dans l’Historique, rétablissable');

-- ===== 7. Fichier disparu, étape supprimée =====
create temp table t6 as select public.trash_voice('00000000-0000-0000-0000-0000000a03b1', 'deleted') as id;
reset role;
update public.voice_trash set voice_path = (select gone from v) where id = (select id from t6);
delete from storage.objects where bucket_id = 'voices' and name = (select gone from v);
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
update public.steps set voice_path = null where id = '00000000-0000-0000-0000-0000000a03b1';
create temp table l6 as select pg_temp.log(jsonb_build_object('kind', 'voice', 'trash', (select id from t6))) as id;
select throws_ok($$ select public.restore_agent_action((select id from l6)) $$, 'P0001', 'VOICE_FILE_MISSING',
  'fichier audio disparu : erreur claire');
select is((select voice_path from public.steps where id = '00000000-0000-0000-0000-0000000a03b1'), null,
  'aucune voix vide posée');
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a03b1'::uuid]);
create temp table t7 as select id from public.voice_trash where reason = 'replaced' and restored_at is null;
create temp table l7 as select pg_temp.log(jsonb_build_object('kind', 'voice', 'trash', (select id from t7))) as id;
select throws_ok($$ select public.restore_agent_action((select id from l7)) $$, 'P0001', 'STEP_DELETED',
  'voix d’une étape supprimée : refusé, avec la raison');
select public.restore_step('00000000-0000-0000-0000-0000000a03b1');

-- ===== 8. Plus de 30 jours (date simulée) =====
reset role;
update public.voice_trash set deleted_at = now() - interval '31 days' where id = (select id from t7);
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
select throws_ok($$ select public.restore_agent_action((select id from l7)) $$, 'P0001', 'EXPIRED',
  'voix supprimée il y a 31 jours : plus rétablissable');
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000a03b3'::uuid]);
reset role;
update public.steps set deleted_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-0000000a03b3';
select pg_temp.login('00000000-0000-0000-0000-0000000a03a1');
create temp table l8 as select pg_temp.log(jsonb_build_object('kind', 'steps', 'ids', jsonb_build_array('00000000-0000-0000-0000-0000000a03b3'))) as id;
select throws_ok($$ select public.restore_agent_action((select id from l8)) $$, 'P0001', 'EXPIRED',
  'étape supprimée il y a 31 jours : plus rétablissable');
create temp table l9 as select pg_temp.log(null) as id;
select throws_ok($$ select public.restore_agent_action((select id from l9)) $$, 'P0001', 'NOT_RESTORABLE',
  'ligne sans rien à rétablir : refusé');

-- ===== 9. Purge : entrées non rétablies de plus de 30 jours ; jamais une entrée rétablie =====
reset role;
update public.quiz_trash set deleted_at = now() - interval '40 days';
update public.voice_trash set deleted_at = now() - interval '40 days';
create temp table before_purge as select
  (select count(*) from public.quiz_trash where restored_at is not null) as q_restored,
  (select count(*) from public.voice_trash where restored_at is not null) as v_restored,
  (select count(*) from public.voice_trash where restored_at is null) as v_open;
select ok((select v_open from before_purge) > 0 and (select q_restored from before_purge) = 3, 'avant la purge : entrées ouvertes et rétablies');
select ok(public.purge_agent_trash() = (select v_open from before_purge)::int, 'purge : seules les entrées non rétablies');
select is((select count(*) from public.quiz_trash where restored_at is not null)::int, (select q_restored from before_purge)::int,
  'purge : questions rétablies gardées');
select is((select count(*) from public.voice_trash where restored_at is not null)::int, (select v_restored from before_purge)::int,
  'purge : voix rétablies gardées');
select is((select count(*) from public.voice_trash where restored_at is null)::int, 0, 'purge : voix non rétablies retirées');

select * from finish();
rollback;
