-- Tests pgTAP : revenir à une version publiée, et l'annuler (20261225160000_revenir_version.sql).
begin;
set search_path = public, extensions;
select plan(33);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000020a1', 'auteur@acme.example'),
  ('00000000-0000-0000-0000-0000000020a2', 'lecteur@acme.example'),
  ('00000000-0000-0000-0000-0000000020a3', 'ailleurs@globex.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');
create temp table ctx as select (public.create_workspace('Retour')).id as ws;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
reset role;
insert into public.members (workspace_id, user_id, role) values ((select ws from ctx), '00000000-0000-0000-0000-0000000020a2', 'viewer');
insert into storage.objects (bucket_id, name)
  select 'captures', ws::text || '/00000000-0000-0000-0000-0000000020d1/' || f from ctx, unnest(array['un.webp', 'deux.webp']) f;
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');

-- Version 1 : trois étapes, un chapitre, un formulaire, une question, un flou et une détection ignorée
insert into public.demos (id, workspace_id, title, settings, created_by) values
  ('00000000-0000-0000-0000-0000000020d1', (select ws from ctx), 'Titre 1', '{"locale":"fr"}', auth.uid());
insert into public.chapters (id, demo_id, workspace_id, title, position)
  select '00000000-0000-0000-0000-0000000020c1', '00000000-0000-0000-0000-0000000020d1', ws, 'Chapitre 1', 0 from ctx;
insert into public.forms (id, demo_id, workspace_id, title)
  select '00000000-0000-0000-0000-0000000020f1', '00000000-0000-0000-0000-0000000020d1', ws, 'Formulaire 1' from ctx;
insert into public.steps (id, demo_id, workspace_id, position, kind, title, image_path, blurs, chapter_id, gate_form_id, element_meta)
select v.id::uuid, '00000000-0000-0000-0000-0000000020d1', ws, v.pos, v.kind::public.step_kind, v.title,
       case when v.img is not null then ws::text || '/00000000-0000-0000-0000-0000000020d1/' || v.img end,
       v.blurs::jsonb, v.ch::uuid, v.form::uuid, v.meta::jsonb
from ctx, (values
  ('00000000-0000-0000-0000-0000000020b1', 0, 'image', 'Une', 'un.webp', '[{"x":0.1,"y":0.1,"w":0.2,"h":0.1}]',
     '00000000-0000-0000-0000-0000000020c1', null,
     '{"pii":[{"type":"email","rect":{"x":0.5,"y":0.1,"w":0.2,"h":0.04},"blurred":false,"ignored":true}]}'),
  ('00000000-0000-0000-0000-0000000020b2', 1, 'text', 'Deux', null, '[]', null, '00000000-0000-0000-0000-0000000020f1', '{}'),
  ('00000000-0000-0000-0000-0000000020b3', 2, 'text', 'Trois', null, '[]', null, null, '{}')) v(id, pos, kind, title, img, blurs, ch, form, meta);
insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title, body)
  select '00000000-0000-0000-0000-0000000020e1', '00000000-0000-0000-0000-0000000020b1', '00000000-0000-0000-0000-0000000020d1', ws,
         0.2, 0.2, 0.1, 0.1, 'Bulle 1', 'Texte 1' from ctx;
insert into public.quiz_questions (id, demo_id, workspace_id, position, prompt, answers, step_id)
  select '00000000-0000-0000-0000-0000000020f9', '00000000-0000-0000-0000-0000000020d1', ws, 0, 'Question 1 ?',
         '[{"id":"a","label":"Oui","correct":true},{"id":"b","label":"Non","correct":false}]', '00000000-0000-0000-0000-0000000020b3' from ctx;
create temp table v as select (public.publish_demo('00000000-0000-0000-0000-0000000020d1', '{"reviewed": true, "fictional": true}') ->> 'versionId')::uuid as id;
select public.finalize_publication((select id from v));

-- Le brouillon change partout
update public.demos set title = 'Titre 2', settings = '{"locale":"fr","mode":"spotlight"}' where id = '00000000-0000-0000-0000-0000000020d1';
select public.soft_delete_steps(array['00000000-0000-0000-0000-0000000020b2'::uuid]);
update public.steps set title = 'Une bis', blurs = '[]', chapter_id = null,
  image_path = replace(image_path, 'un.webp', 'deux.webp') where id = '00000000-0000-0000-0000-0000000020b1';
delete from public.steps where id = '00000000-0000-0000-0000-0000000020b3';
insert into public.steps (id, demo_id, workspace_id, position, kind, title)
  select '00000000-0000-0000-0000-0000000020b4', '00000000-0000-0000-0000-0000000020d1', ws, 0, 'text', 'Nouvelle' from ctx;
delete from public.chapters where id = '00000000-0000-0000-0000-0000000020c1';
delete from public.forms where id = '00000000-0000-0000-0000-0000000020f1';
delete from public.quiz_questions where id = '00000000-0000-0000-0000-0000000020f9';
update public.hotspots set title = 'Bulle 2' where id = '00000000-0000-0000-0000-0000000020e1';
insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title)
  select '00000000-0000-0000-0000-0000000020e2', '00000000-0000-0000-0000-0000000020b1', '00000000-0000-0000-0000-0000000020d1', ws,
         0.5, 0.5, 0.1, 0.1, 'En trop' from ctx;
create temp table avant as select public.editor_load('00000000-0000-0000-0000-0000000020d1') as e;
create temp table enligne as select manifest, (select current_version_id from public.demos where id = '00000000-0000-0000-0000-0000000020d1') as cur
  from public.demo_versions where id = (select id from v);

-- Droits
select pg_temp.login('00000000-0000-0000-0000-0000000020a2');
select throws_ok($$select public.restore_version((select id from v))$$, '42501', null, 'lecteur : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000000020a3');
select throws_ok($$select public.restore_version((select id from v))$$, '42501', null, 'autre espace : refusé');
select throws_ok($$select public.restore_version('00000000-0000-0000-0000-00000000ffff')$$, 'P0001', 'VERSION_UNAVAILABLE', 'version inconnue');

-- Le brouillon a changé : aucune version ne lui est identique
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');
select is((select count(*)::int from public.demo_versions_same('00000000-0000-0000-0000-0000000020d1')), 0, 'brouillon changé : aucune version identique');

-- Revenir
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');
create temp table r as select public.restore_version((select id from v)) as j;
create temp table apres as select public.editor_load('00000000-0000-0000-0000-0000000020d1') as e;
select is((select jsonb_agg(s ->> 'title') from apres, jsonb_array_elements(e -> 'steps') s), '["Une", "Deux", "Trois"]'::jsonb,
  'étapes de la version, dans l''ordre : reprise, sortie de la corbeille, recréée');
select is((select e #> '{steps,0,blurs}' from apres), '[{"x":0.1,"y":0.1,"w":0.2,"h":0.1}]'::jsonb, 'flous de la version, tels quels');
select ok((select e #>> '{steps,0,image_path}' like '%/un.webp' from apres), 'capture de la version');
select is((select e #> '{steps,0,element_meta,pii,0,ignored}' from apres), null::jsonb, 'détection ignorée : de nouveau à vérifier');
select ok((select e #>> '{steps,0,chapter_id}' = '00000000-0000-0000-0000-0000000020c1'
             and e #>> '{chapters,0,title}' = 'Chapitre 1' from apres), 'chapitre recréé, étape rattachée');
select ok((select e #>> '{steps,1,gate_form_id}' = '00000000-0000-0000-0000-0000000020f1'
             and e #>> '{forms,0,title}' = 'Formulaire 1' from apres), 'formulaire recréé, étape rattachée');
select is((select jsonb_agg(h ->> 'title') from apres, jsonb_array_elements(e -> 'hotspots') h), '["Bulle 1"]'::jsonb,
  'hotspots de la version, celui en trop retiré');
select ok((select e #>> '{questions,0,prompt}' = 'Question 1 ?'
             and e #>> '{questions,0,step_id}' = '00000000-0000-0000-0000-0000000020b3' from apres), 'question recréée, liée à son étape');
select ok((select e #>> '{demo,title}' = 'Titre 1' and not (e #> '{demo,settings}') ? 'mode' from apres), 'titre et réglages de la version');
select ok((select (select manifest from public.demo_versions where id = (select id from v)) = o.manifest
             and (select current_version_id from public.demos where id = '00000000-0000-0000-0000-0000000020d1') = o.cur
             and (select count(*) from public.demo_versions where demo_id = '00000000-0000-0000-0000-0000000020d1') = 1 from enligne o),
  'version en ligne : intacte, rien n''est publié');
select is((select array_agg(x) from public.demo_versions_same('00000000-0000-0000-0000-0000000020d1') x), (select array_agg(id) from v),
  'la version reprise est identique au brouillon');
select ok((select d.updated_at = x.published_at from public.demos d join public.demo_versions x on x.id = d.current_version_id
            where d.id = '00000000-0000-0000-0000-0000000020d1'), 'retour à la version en ligne : la démo n''est plus « Modifiée »');
select pg_temp.login('00000000-0000-0000-0000-0000000020a3');
select is((select count(*)::int from public.demo_versions_same('00000000-0000-0000-0000-0000000020d1')), 0, 'autre espace : rien');
reset role;
select ok((select deleted_at is not null from public.steps where id = '00000000-0000-0000-0000-0000000020b4'),
  'étape ajoutée depuis : à la corbeille, pas effacée');
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');
select is((public.publish_demo('00000000-0000-0000-0000-0000000020d1', '{"reviewed": true, "fictional": true}') -> 'number')::int, 2,
  'publier ensuite : une nouvelle version');
select is((select public_ack -> 'pendingSteps' from public.demo_versions where demo_id = '00000000-0000-0000-0000-0000000020d1' and number = 2),
  '[1]'::jsonb, 'le bilan de Publier revoit la détection autrefois ignorée');

-- Annuler, puis refaire
create temp table r2 as select public.restore_draft((select (j ->> 'kept')::uuid from r)) as j;
select ok((select updated_at = now() from public.demos where id = '00000000-0000-0000-0000-0000000020d1'), 'annuler : de nouveau modifiée');
create temp table retour as select public.editor_load('00000000-0000-0000-0000-0000000020d1') as e;
select is((select jsonb_agg(s - 'updated_at') from retour, jsonb_array_elements(e -> 'steps') s),
          (select jsonb_agg(s - 'updated_at') from avant, jsonb_array_elements(e -> 'steps') s), 'annuler : mêmes étapes qu''avant');
select is((select jsonb_agg(h - 'updated_at' - 'created_at' order by h ->> 'id') from retour, jsonb_array_elements(e -> 'hotspots') h),
          (select jsonb_agg(h - 'updated_at' - 'created_at' order by h ->> 'id') from avant, jsonb_array_elements(e -> 'hotspots') h),
  'annuler : mêmes hotspots');
select ok((select r.e -> 'chapters' = a.e -> 'chapters' and r.e -> 'forms' = a.e -> 'forms' and r.e -> 'questions' = a.e -> 'questions'
             and r.e #> '{demo,settings}' = a.e #> '{demo,settings}' and r.e #>> '{demo,title}' = 'Titre 2' from retour r, avant a),
  'annuler : chapitres, formulaires, questions, titre et réglages');
select lives_ok($$select public.restore_draft((select (j ->> 'kept')::uuid from r2))$$, 'refaire');
select is((select jsonb_agg(s ->> 'title') from (select public.editor_load('00000000-0000-0000-0000-0000000020d1') e) x, jsonb_array_elements(e -> 'steps') s),
  '["Une", "Deux", "Trois"]'::jsonb, 'refaire : la version de nouveau');

-- Fichier disparu : refus, rien ne change
select public.restore_draft((select (j ->> 'kept')::uuid from r));
reset role;
delete from storage.objects where bucket_id = 'captures' and name like '%/un.webp';
select pg_temp.login('00000000-0000-0000-0000-0000000020a1');
select throws_ok($$select public.restore_version((select id from v))$$, 'P0001', 'VERSION_FILES:1', 'capture disparue : refusé, étape nommée');
select is((select public.editor_load('00000000-0000-0000-0000-0000000020d1') #>> '{demo,title}'), 'Titre 2', 'refusé : le brouillon n''a pas bougé');

-- Purge et droits
reset role;
select ok(public.purge_kept_drafts() = 0, 'purge : les copies récentes restent');
update private.demo_drafts set created_at = now() - interval '31 days' where demo_id = '00000000-0000-0000-0000-0000000020d1';
select public.purge_kept_drafts();
select is((select count(*)::int from private.demo_drafts where demo_id = '00000000-0000-0000-0000-0000000020d1' and version_id is null), 0,
  'purge : brouillons remplacés après 30 jours');
select is((select count(*)::int from private.demo_drafts where demo_id = '00000000-0000-0000-0000-0000000020d1'), 2, 'purge : les copies des versions restent');
select ok(not has_function_privilege('anon', 'public.demo_versions_same(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.draft_core(jsonb)', 'execute'), 'comparaison : droits');
select ok(not has_function_privilege('anon', 'public.restore_version(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.restore_draft(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'private.apply_draft(uuid, jsonb, boolean)', 'execute')
      and not has_function_privilege('authenticated', 'private.swap_draft(uuid, jsonb, boolean)', 'execute'), 'aucun droit de trop');

select * from finish();
rollback;
