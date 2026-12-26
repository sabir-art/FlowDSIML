-- Tests pgTAP : le manifeste publié ne garde que ce que la démo montre (migration 20261226190000). Données fictives.
begin;
set search_path = public, extensions;
select plan(26);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000d5a1', 'editrice-reduit@acme.example'),
  ('00000000-0000-0000-0000-00000000d5a2', 'ailleurs-reduit@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-00000000d5a1');
create temp table ctx as select (public.create_workspace('Réduit')).id as ws;
grant all on ctx to authenticated, anon;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);

-- ===== Clés utilisées =====
select is(private.manifest_variable_keys('{"title": "Bonjour {{ prenom }}", "variables": [{"key": "secret"}],
    "cta": {"url": "https://acme.example/?s={{structure|votre structure}}"},
    "steps": [{"body": "ligne\n{{\nville}}", "options": {"rules": [{"when": {"cond": {"source": "var", "key": "metier", "op": "is"}}},
                                                                   {"when": {"cond": {"source": "answer", "key": "autre"}}}]}}],
    "dataset": {"bindings": [{"kind": "variable", "key": "dossier", "column": "a"}]}}'),
  array['dossier', 'metier', 'prenom', 'structure', 'ville'], 'textes, adresses, conditions et jeu de données');

-- ===== Une vraie publication =====
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000d5d1', (select ws from ctx), 'Réduite'),
  ('00000000-0000-0000-0000-00000000d5d2', (select ws from ctx), 'Ancienne'),
  ('00000000-0000-0000-0000-00000000d5d3', (select ws from ctx), 'À jour');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-00000000d5d_';
insert into public.variables (workspace_id, key, label, default_value) values
  ((select ws from ctx), 'utile', 'Utile', 'Valeur utile'),
  ((select ws from ctx), 'autre_client', 'Autre client', 'Société Fictive');
insert into storage.buckets (id, name) values ('videos', 'videos'), ('published', 'published') on conflict do nothing;
insert into storage.objects (bucket_id, name, metadata) select 'videos', (select ws from ctx)::text ||
    '/00000000-0000-0000-0000-00000000d5d1/00000000-0000-0000-0000-00000000d5f' || n || '.webm', '{"size": 1000}' from generate_series(1, 2) n;
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-00000000d5b1', '00000000-0000-0000-0000-00000000d5d1', (select ws from ctx), 0, 'video', 'Vidéo', ''),
  ('00000000-0000-0000-0000-00000000d5b2', '00000000-0000-0000-0000-00000000d5d1', (select ws from ctx), 1, 'text', 'Fin', 'Merci {{utile}}');
update public.steps set video_duration_ms = 4000, video = '{"webcam": {"show": false, "pos": "br", "size": "m"}}',
    video_path = (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000d5d1/00000000-0000-0000-0000-00000000d5f1.webm',
    webcam_path = (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000d5d1/00000000-0000-0000-0000-00000000d5f2.webm'
  where id = '00000000-0000-0000-0000-00000000d5b1';
select pg_temp.login('00000000-0000-0000-0000-00000000d5a1');
create temp table pub as select public.publish_demo('00000000-0000-0000-0000-00000000d5d1', '{"reviewed": true, "fictional": true}') as r;
reset role;
create temp view m as select v.manifest from public.demo_versions v where v.id = (select (r ->> 'versionId')::uuid from pub);
select is((select jsonb_agg(v ->> 'key') from m, jsonb_array_elements(manifest -> 'variables') v), '["utile"]'::jsonb,
  'variable non utilisée : absente');
select ok((select manifest::text not like '%Société Fictive%' from m), 'sa valeur n''est nulle part dans le manifeste');
select is((select manifest #> '{steps,0,video,webcam}' from m), 'null'::jsonb, 'webcam non affichée : absente');
select isnt((select manifest #>> '{steps,0,video,url}' from m), null, 'la vidéo reste');
update public.steps set video = '{"webcam": {"show": true, "pos": "br", "size": "m"}}' where id = '00000000-0000-0000-0000-00000000d5b1';
select pg_temp.login('00000000-0000-0000-0000-00000000d5a1');
create temp table pub2 as select public.publish_demo('00000000-0000-0000-0000-00000000d5d1', '{"reviewed": true, "fictional": true}') as r;
reset role;
select is((select v.manifest #>> '{steps,0,video,webcam,show}' from public.demo_versions v where v.id = (select (r ->> 'versionId')::uuid from pub2)),
  'true', 'webcam affichée : gardée');

-- ===== Images sous leur nom à jour =====
insert into storage.objects (bucket_id, name) select 'published', '00000000-0000-0000-0000-00000000d5d1/assets/' || f
  from unnest(array['a.webp', 'a-c1.webp', 'b.webp', 'c.webp', 'c-c1.webp', 'd-c1.webp']) f;
create temp table b as select private.manifest_bake_plain('00000000-0000-0000-0000-00000000d5d1', '{"steps": [
  {"id": "1", "image": {"url": "assets/a.webp", "width": 10}, "blurs": []},
  {"id": "2", "image": {"url": "assets/b.webp"}},
  {"id": "3", "image": {"url": "assets/c.webp"}, "blurs": [{"x": 0}], "beforeAfter": {"before": {"url": "assets/d.webp"}, "beforeBlurs": []}},
  {"id": "4", "image": null, "title": "texte"}]}') -> 'steps' as s;
insert into storage.objects (bucket_id, name) values ('published', '00000000-0000-0000-0000-00000000d5d1/assets/logo-l1-c1.webp');
create temp table lg as select u, private.manifest_bake_logo('00000000-0000-0000-0000-00000000d5d1',
    jsonb_build_object('theme', jsonb_build_object('logoUrl', u, 'primary', '#000'))) -> 'theme' as t
  from unnest(array['https://x.example/storage/v1/object/public/branding/ws/l1.jpg', 'https://x.example/storage/v1/object/public/branding/ws/l2.jpg']) u;
select is((select t from lg where u like '%l1.jpg'),
  '{"primary": "#000", "logoUrl": "https://x.example/storage/v1/object/public/published/00000000-0000-0000-0000-00000000d5d1/assets/logo-l1-c1.webp"}'::jsonb,
  'logo : sa copie réduite');
select is((select t ->> 'logoUrl' from lg where u like '%l2.jpg'), (select u from lg where u like '%l2.jpg'), 'logo sans copie : inchangé');
select is(private.manifest_bake_logo('00000000-0000-0000-0000-00000000d5d1', '{"theme": {"logoUrl": null}}'), '{"theme": {"logoUrl": null}}'::jsonb, 'pas de logo : manifeste inchangé');
select is((select s #> '{0,image}' from b), '{"url": "assets/a-c1.webp", "width": 10}'::jsonb, 'copie à jour présente : son nom');
select is((select s #>> '{1,image,url}' from b), 'assets/b.webp', 'copie absente (ancienne app) : inchangée');
select is((select s #>> '{2,image,url}' from b), 'assets/c.webp', 'image masquée : réglée par l''autre fonction');
select is((select s #>> '{2,beforeAfter,before,url}' from b), 'assets/d-c1.webp', 'capture « Avant » : son nom');
select is((select s -> 3 from b), '{"id": "4", "image": null, "title": "texte"}'::jsonb, 'étape sans image : inchangée');

-- ===== Démos en ligne concernées =====
insert into public.steps (id, demo_id, workspace_id, position, title, image_path, element_meta) values
  ('00000000-0000-0000-0000-00000000d5b3', '00000000-0000-0000-0000-00000000d5d2', (select ws from ctx), 0, 'Importée', 'x/1.png', '{"imported": true}');
select ok(private.manifest_data_outdated(('{"steps": [{"id": "00000000-0000-0000-0000-00000000d5b3", "image": {"url": "assets/a.webp"}}]}')::jsonb),
  'image importée, nom d''avant : à mettre à jour');
select ok(not private.manifest_data_outdated('{"steps": [{"id": "00000000-0000-0000-0000-00000000d5b3", "image": {"url": "assets/a-c1.webp"}}]}'),
  'image importée, nom à jour');
select ok(not private.manifest_data_outdated('{"steps": [{"id": "00000000-0000-0000-0000-00000000d5b3", "image": {"url": "assets/a-m3.webp"}, "blurs": [{"x": 0}]}]}'),
  'image importée et masquée : déjà redessinée');
select ok(not private.manifest_data_outdated('{"steps": [{"id": "x", "image": {"url": "assets/a.webp"}}], "variables": [{"key": "vide", "default": ""}]}'),
  'capture de l''extension, variable sans valeur : pas concernée');
-- Version d'avant : écrite telle quelle, comme une version déjà en ligne
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-00000000d5e2', '00000000-0000-0000-0000-00000000d5d2', (select ws from ctx), 1, '{"steps": []}'),
  ('00000000-0000-0000-0000-00000000d5e3', '00000000-0000-0000-0000-00000000d5d3', (select ws from ctx), 1, '{"steps": []}');
update public.demo_versions set manifest = '{"steps": [], "variables": [{"key": "autre_client", "default": "Société Fictive"}]}'
  where id = '00000000-0000-0000-0000-00000000d5e2';
update public.demos d set status = 'published', current_version_id = v.id from public.demo_versions v
  where v.demo_id = d.id and v.id in ('00000000-0000-0000-0000-00000000d5e2', '00000000-0000-0000-0000-00000000d5e3');
select pg_temp.login('00000000-0000-0000-0000-00000000d5a1');
select results_eq($$ select title from public.demos_data_to_update((select ws from ctx)) $$, array['Ancienne'], 'seule la démo concernée est rendue');
select is((select count(*)::int from public.demos_data_to_update((select ws from ctx), '00000000-0000-0000-0000-00000000d5d3')), 0, 'par démo');
select pg_temp.login('00000000-0000-0000-0000-00000000d5a2');
select is((select count(*)::int from public.demos_data_to_update((select ws from ctx))), 0, 'hors de l''espace : rien');
reset role;

-- ===== Page publique d'une démo à accès protégé =====
update public.demo_versions set manifest = '{"steps": [{"title": "Titre de fin", "body": "Texte de fin"}]}' where id = '00000000-0000-0000-0000-00000000d5e3';
insert into public.demo_pages (demo_id, workspace_id, enabled) values ('00000000-0000-0000-0000-00000000d5d3', (select ws from ctx), true);
select is(public.public_page('00000000-0000-0000-0000-00000000d5d3') ->> 'endTitle', 'Titre de fin', 'démo ouverte : texte de fin');
insert into public.demo_access (demo_id, workspace_id, mode, password_hash)
  values ('00000000-0000-0000-0000-00000000d5d3', (select ws from ctx), 'password', 'x');
select ok(public.public_page('00000000-0000-0000-0000-00000000d5d3')::text !~ 'de fin', 'démo protégée : aucun texte de la démo');
select is(public.public_page('00000000-0000-0000-0000-00000000d5d3') -> 'protected', 'true'::jsonb, 'démo protégée : la page le sait');
select is(public.public_page('00000000-0000-0000-0000-00000000d5d3') ->> 'title', 'À jour', 'sa page garde son titre');
select ok(not has_function_privilege('anon', 'public.demos_data_to_update(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.manifest_reduced(jsonb)', 'execute'), 'droits');
select * from finish();
rollback;
