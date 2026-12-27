-- Tests pgTAP : P2-3 « Masquer l'étape » (migration 20261227110000). Une étape masquée n'est pas publiée, ce qui y menait
-- mène à l'étape visible suivante ou à la fin de la démo. Données fictives.
begin;
set search_path = public, extensions;
select plan(37);

-- ===== Destinations =====
select ok(private.step_hidden('{"hidden": true}'), 'étape masquée');
select ok(not private.step_hidden('{"hidden": "true"}'), 'valeur illisible : étape visible');
select ok(not private.step_hidden('{}'), 'sans réglage : étape visible');
select is(private.skip_action('{"type": "goto", "stepId": "b"}', '{"b": "c"}'), '{"type": "goto", "stepId": "c"}'::jsonb, 'lien : étape visible suivante');
select is(private.skip_action('{"type": "goto", "stepId": "b"}', '{"b": null}'), '{"type": "end"}'::jsonb, 'lien : fin de la démo');
select is(private.skip_action('{"type": "goto", "stepId": "a"}', '{"b": "c"}'), '{"type": "goto", "stepId": "a"}'::jsonb, 'autre étape : inchangé');
select is(private.skip_action('{"type": "next"}', '{"b": "c"}'), '{"type": "next"}'::jsonb, 'suivant : inchangé');
select is(private.skip_action('{"type": "chapter", "chapterId": "k"}', '{"k": "c"}'), '{"type": "goto", "stepId": "c"}'::jsonb, 'chapitre masqué en entier : étape visible suivante');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000a5001', 'editrice-masque@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.id(k int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000a50' || lpad(k::text, 2, '0'))::uuid
$$;
select pg_temp.login(pg_temp.id(1));
create temp table ctx as select (public.create_workspace('Étapes masquées')).id as ws;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title) values (pg_temp.id(10), (select ws from ctx), 'Masquée');
insert into public.chapters (id, demo_id, workspace_id, title, position) values
  (pg_temp.id(21), pg_temp.id(10), (select ws from ctx), 'Bases', 0),
  (pg_temp.id(22), pg_temp.id(10), (select ws from ctx), 'Interne', 1);
insert into public.forms (id, demo_id, workspace_id, title, fields) values
  (pg_temp.id(31), pg_temp.id(10), (select ws from ctx), 'Contact', '[{"key": "email", "label": "E-mail", "type": "email", "required": true}]');
-- Étapes 11 à 15 ; 12 est seule dans le chapitre « Interne »
insert into public.steps (id, demo_id, workspace_id, position, kind, title, image_path, chapter_id, gate_form_id, options) values
  (pg_temp.id(11), pg_temp.id(10), (select ws from ctx), 0, 'image', 'Un', 'x/1.webp', pg_temp.id(21), null, '{}'),
  (pg_temp.id(12), pg_temp.id(10), (select ws from ctx), 1, 'image', 'Secret', 'x/2.webp', pg_temp.id(22), pg_temp.id(31), '{}'),
  (pg_temp.id(13), pg_temp.id(10), (select ws from ctx), 2, 'text', 'Choix', null, pg_temp.id(21), null, jsonb_build_object(
     'choices', jsonb_build_array(
       jsonb_build_object('label', 'A', 'action', jsonb_build_object('type', 'goto', 'stepId', pg_temp.id(12))),
       jsonb_build_object('label', 'B', 'action', jsonb_build_object('type', 'chapter', 'chapterId', pg_temp.id(22)))),
     'branch', jsonb_build_object('rules', '[0]'::jsonb, 'else', jsonb_build_object('type', 'goto', 'stepId', pg_temp.id(15))))),
  (pg_temp.id(14), pg_temp.id(10), (select ws from ctx), 3, 'image', 'Quatre', 'x/4.webp', pg_temp.id(21), null, jsonb_build_object(
     'rules', jsonb_build_array(jsonb_build_object(
       'when', jsonb_build_object('cond', jsonb_build_object('source', 'answer', 'stepId', pg_temp.id(12), 'op', 'isNot', 'value', 'Réponse interne')),
       'goto', jsonb_build_object('type', 'goto', 'stepId', pg_temp.id(11)))),
     'rulesElse', jsonb_build_object('type', 'goto', 'stepId', pg_temp.id(15)))),
  (pg_temp.id(15), pg_temp.id(10), (select ws from ctx), 4, 'text', 'Fin', null, pg_temp.id(21), null, '{}');
insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title, action) values
  (pg_temp.id(41), pg_temp.id(11), pg_temp.id(10), (select ws from ctx), 0.1, 0.1, 0.1, 0.1, 'Aller',
   jsonb_build_object('type', 'goto', 'stepId', pg_temp.id(12)));

create temp table pub (n int, r jsonb);
grant all on pub to authenticated;
create function pg_temp.publie(k int) returns void language sql as $$
  insert into pub select k, public.publish_demo('00000000-0000-0000-0000-0000000a5010', '{"reviewed": true, "fictional": true}');
$$;
create temp view v as select n, r -> 'copies' as copies, m.manifest as m, m.public_ack as ack
  from pub join public.demo_versions m on m.id = (r ->> 'versionId')::uuid;
create function pg_temp.masque(k int, oui boolean) returns void language sql as $$
  update public.steps set options = case when oui then options || '{"hidden": true}' else options - 'hidden' end where id = pg_temp.id(k);
$$;

-- ===== Rien de masqué =====
select pg_temp.login(pg_temp.id(1));
select pg_temp.publie(1);
reset role;
select is((select jsonb_array_length(m -> 'steps') from v where n = 1), 5, 'rien de masqué : cinq étapes');
select is((select m #>> '{steps,0,hotspots,0,action,stepId}' from v where n = 1), pg_temp.id(12)::text, 'rien de masqué : lien inchangé');
select is((select jsonb_array_length(m -> 'forms') from v where n = 1), 1, 'rien de masqué : le formulaire est publié');

-- ===== Étape 2 masquée =====
select pg_temp.masque(12, true);
select is(private.hidden_next(pg_temp.id(10)), jsonb_build_object(pg_temp.id(12), pg_temp.id(13), pg_temp.id(22), pg_temp.id(13)),
  'étape et chapitre masqués : suivis par l''étape 3');
select pg_temp.login(pg_temp.id(1));
select pg_temp.publie(2);
reset role;
select is((select jsonb_agg(s ->> 'title') from v, jsonb_array_elements(m -> 'steps') s where n = 2), '["Un", "Choix", "Quatre", "Fin"]'::jsonb, 'l''étape masquée n''est pas publiée');
select ok((select m::text not like '%Secret%' and m::text not like '%' || pg_temp.id(12) || '-%' from v where n = 2), 'ni son titre ni son image dans le manifeste');
select ok((select m::text not like '%Réponse interne%' from v where n = 2), 'ni la réponse attendue par une règle qui en dépend');
select is((select count(*)::int from v, jsonb_array_elements(copies) c where n = 2 and c ->> 'from' = 'x/2.webp'), 0, 'son image n''est pas copiée');
select is((select m #>> '{steps,0,hotspots,0,action,stepId}' from v where n = 2), pg_temp.id(13)::text, 'bulle : mène à l''étape 3');
select is((select m #>> '{steps,1,options,choices,0,action,stepId}' from v where n = 2), pg_temp.id(13)::text, 'choix : mène à l''étape 3');
select is((select m #>> '{steps,1,options,choices,1,action,type}' from v where n = 2), 'goto', 'choix vers le chapitre masqué : mène à une étape');
select is((select m #>> '{steps,1,options,choices,0,label}' from v where n = 2), 'A', 'le libellé du choix reste');
select is((select m #> '{steps,2,options,rules,0,when}' from v where n = 2),
  jsonb_build_object('choice', jsonb_build_object('stepId', pg_temp.id(12), 'index', 0)), 'règle liée à l''étape masquée : jamais vraie');
select is((select m #>> '{steps,2,options,rulesElse,stepId}' from v where n = 2), pg_temp.id(15)::text, '« Sinon » reste');
select is((select jsonb_agg(c ->> 'title') from v, jsonb_array_elements(m -> 'chapters') c where n = 2), '["Bases"]'::jsonb, 'le chapitre vide disparaît');
select is((select m -> 'forms' from v where n = 2), '[]'::jsonb, 'le formulaire de l''étape masquée n''est pas publié');
select ok((select not (s -> 'options' ? 'hidden') from v, jsonb_array_elements(m -> 'steps') s where n = 2 limit 1), 'le réglage n''est pas publié');

-- ===== Plus d'étape visible après =====
select pg_temp.masque(15, true);
select pg_temp.login(pg_temp.id(1));
select pg_temp.publie(3);
reset role;
select is((select m #> '{steps,2,options,rulesElse}' from v where n = 3), '{"type": "end"}'::jsonb, 'dernière étape masquée : fin de la démo');
select is((select m #> '{steps,1,options,branch,else}' from v where n = 3), '{"type": "end"}'::jsonb, 'même chose pour un menu de choix');

-- ===== Contrôles : une étape masquée incomplète ne bloque pas =====
select pg_temp.masque(15, false);
insert into storage.buckets (id, name) values ('voices', 'voices') on conflict do nothing;
insert into storage.objects (bucket_id, name) values ('voices', (select ws from ctx) || '/' || pg_temp.id(10) || '/' || pg_temp.id(12) || '.mp3');
update public.steps set to_capture = true, image_path = null, voice_path = (select ws from ctx) || '/' || pg_temp.id(10) || '/' || pg_temp.id(12) || '.mp3', voice_duration_ms = 1000,
  element_meta = '{"pii": [{"type": "email"}]}', kind = 'video' where id = pg_temp.id(12);
select pg_temp.login(pg_temp.id(1));
select lives_ok($$ select pg_temp.publie(4) $$, 'étape masquée sans vidéo, à capturer, voix sans transcription : publication possible');
reset role;
select is((select ack -> 'pendingSteps' from v where n = 4), '[]'::jsonb, 'ses données repérées ne sont pas comptées');
select ok((select m::text not like '%.mp3%' from v where n = 4), 'sa voix n''est pas publiée');
select pg_temp.masque(12, false);
select pg_temp.login(pg_temp.id(1));
select throws_like($$ select pg_temp.publie(5) $$, 'VIDEO_MISSING:2', 'affichée : de nouveau contrôlée, sous son numéro');
reset role;
select pg_temp.masque(12, true);
update public.steps set kind = 'video' where id = pg_temp.id(14);
select pg_temp.login(pg_temp.id(1));
select throws_like($$ select pg_temp.publie(5) $$, 'VIDEO_MISSING:4', 'les numéros comptent les étapes masquées');
reset role;
update public.steps set kind = 'image' where id = pg_temp.id(14);

-- ===== Vignette choisie =====
update public.demos set cover_path = (select ws from ctx) || '/' || pg_temp.id(10) || '/cover-' || pg_temp.id(11) || '-m3abcdef.webp' where id = pg_temp.id(10);
select pg_temp.login(pg_temp.id(1));
select pg_temp.publie(6);
reset role;
select ok((select m ? 'cover' from v where n = 6), 'vignette d''une étape visible : gardée');
update public.demos set cover_path = (select ws from ctx) || '/' || pg_temp.id(10) || '/cover-' || pg_temp.id(12) || '-m3abcdef.webp' where id = pg_temp.id(10);
select pg_temp.login(pg_temp.id(1));
select pg_temp.publie(7);
reset role;
select ok((select not (m ? 'cover') from v where n = 7), 'vignette d''une étape masquée : pas publiée');

-- ===== Copie et démo sans étape visible =====
select pg_temp.login(pg_temp.id(1));
create temp table copie as select public.duplicate_demo(pg_temp.id(10)) as id;
reset role;
select is((select count(*)::int from public.steps where demo_id = (select id from copie) and private.step_hidden(options)), 1, 'démo dupliquée : l''étape reste masquée');
update public.steps set options = options || '{"hidden": true}' where demo_id = pg_temp.id(10);
select pg_temp.login(pg_temp.id(1));
select throws_like($$ select pg_temp.publie(8) $$, 'DEMO_EMPTY', 'aucune étape visible : rien à publier');
reset role;
select is(has_function_privilege('authenticated', 'private.hidden_next(uuid)', 'execute'), false, 'fonction interne : pas appelable');

select * from finish();
rollback;
