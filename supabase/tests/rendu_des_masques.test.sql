-- Tests pgTAP : images masquées sous leur nom à jour (migrations 20261226170000 et 20261226171000). finalize_publication fait suivre le
-- manifeste enregistré aux copies « …-m3.webp » publiées par l'app. Données fictives.
begin;
set search_path = public, extensions;
select plan(15);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c5a1', 'editrice-masques@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-00000000c5a1');
create temp table ctx as select (public.create_workspace('Masques')).id as ws;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000c5d1', (select ws from ctx), 'Masquée');
insert into public.steps (id, demo_id, workspace_id, position, image_path) values
  ('00000000-0000-0000-0000-00000000c5b1', '00000000-0000-0000-0000-00000000c5d1', (select ws from ctx), 0, 'x/1.png');
-- s1 masquée avec page entière ; s2 masquée et recadrée ; s3 sans masque ; s4 masquée, sans copie à jour (ancienne app) ;
-- s5 Avant / Après, seule la capture « Avant » est masquée
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-00000000c5e1', '00000000-0000-0000-0000-00000000c5d1', (select ws from ctx), 1, '{"title": "Masquée", "steps": [
     {"id": "s1", "image": {"url": "assets/s1-a.webp", "width": 1280, "height": 720}, "blurs": [{"x": 0, "y": 0, "w": 0.1, "h": 0.1}],
      "options": {"tabs": [], "animation": {"type": "scroll"}, "fullPage": {"url": "assets/s1-p.webp", "height": 3000}}},
     {"id": "s2", "image": {"url": "assets/s2-a.webp", "width": 1000, "height": 500}, "blurs": [{"x": 0, "y": 0, "w": 0.1, "h": 0.1}],
      "options": {"crop": {"x": 0.5, "y": 0, "w": 0.5, "h": 1}}},
     {"id": "s3", "image": {"url": "assets/s3-a.webp", "width": 800, "height": 600}, "blurs": [], "options": {"tabs": [], "fullPage": {"url": "assets/s3-p.webp"}}},
     {"id": "s4", "image": {"url": "assets/s4-a.webp", "width": 800, "height": 600}, "blurs": [{"x": 0, "y": 0, "w": 0.1, "h": 0.1}], "options": {}},
     {"id": "s5", "image": {"url": "assets/s5-a.webp", "width": 800, "height": 600}, "blurs": [], "options": {},
      "beforeAfter": {"before": {"url": "assets/s5-b.webp", "width": 800}, "beforeBlurs": [{"x": 0, "y": 0, "w": 0.1, "h": 0.1}]}},
     {"id": "s6", "image": null, "options": {}}]}');
update public.demo_versions set manifest = manifest || '{"cover": "assets/cover-s1-abc123.webp"}'
  where id = '00000000-0000-0000-0000-00000000c5e1';
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;
insert into storage.objects (bucket_id, name)
  select 'published', '00000000-0000-0000-0000-00000000c5d1/assets/' || f from unnest(array[
    's1-a.webp', 's1-a-m3.webp', 's1-p.webp', 's1-a-m3p.webp', 's2-a-r.webp', 's2-a-r-m3.webp', 's3-a.webp', 's3-a-m3.webp',
    's4-a.webp', 's5-a.webp', 's5-b.webp', 's5-b-m3.webp', 'cover-s1-abc123.webp', 'cover-s1-abc123-m3.webp']) f;
create temp view st as
  select e.st ->> 'id' as id, e.st
    from public.demo_versions v, jsonb_array_elements(v.manifest -> 'steps') e(st)
   where v.id = '00000000-0000-0000-0000-00000000c5e1';

select pg_temp.login('00000000-0000-0000-0000-00000000c5a1');
select lives_ok($$ select public.finalize_publication('00000000-0000-0000-0000-00000000c5e1') $$, 'mise en ligne');
reset role;
select is((select st -> 'image' from st where id = 's1'),
  '{"url": "assets/s1-a-m3.webp", "width": 1280, "height": 720}'::jsonb, 'étape masquée : nom à jour, taille gardée');
select is((select st -> 'options' from st where id = 's1'),
  '{"tabs": [], "animation": {"type": "scroll"}, "fullPage": {"url": "assets/s1-a-m3p.webp", "height": 3000}}'::jsonb,
  'étape masquée : page entière sous son nom à jour, autres réglages gardés');
select is((select st -> 'image' from st where id = 's2'),
  '{"url": "assets/s2-a-r-m3.webp", "width": 500, "height": 500}'::jsonb, 'étape masquée et recadrée : les deux règles');
select is((select st #>> '{image,url}' from st where id = 's3'), 'assets/s3-a.webp', 'étape sans masque : inchangée');
select is((select st -> 'options' from st where id = 's3'), '{"tabs": []}'::jsonb,
  'sans défilement : la page entière n''est plus citée');
select is((select st #>> '{image,url}' from st where id = 's4'), 'assets/s4-a.webp',
  'sans copie à jour : l''adresse d''avant est gardée');
select is((select st #>> '{image,url}' from st where id = 's5'), 'assets/s5-a.webp', 'Avant / Après : « Après » sans masque, inchangée');
select is((select st #> '{beforeAfter,before}' from st where id = 's5'), '{"url": "assets/s5-b-m3.webp", "width": 800}'::jsonb,
  'Avant / Après : « Avant » masquée, nom à jour');
select is((select st from st where id = 's6'), '{"id": "s6", "image": null, "options": {}}'::jsonb, 'étape sans image : inchangée');
select is((select manifest ->> 'cover' from public.demo_versions where id = '00000000-0000-0000-0000-00000000c5e1'),
  'assets/cover-s1-abc123-m3.webp', 'vignette refaite : nom à jour');
create temp table avant as select manifest from public.demo_versions where id = '00000000-0000-0000-0000-00000000c5e1';
select pg_temp.login('00000000-0000-0000-0000-00000000c5a1');
select lives_ok($$ select public.finalize_publication('00000000-0000-0000-0000-00000000c5e1') $$, 'mise en ligne rejouée');
reset role;
select is((select manifest from public.demo_versions where id = '00000000-0000-0000-0000-00000000c5e1'),
  (select manifest from avant), 'rejouée : rien ne change');
select ok(not has_function_privilege('authenticated', 'private.manifest_bake_masks(uuid, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.published_has(uuid, text)', 'execute'),
  'fonctions internes : fermées aux membres');
select ok(not has_function_privilege('anon', 'public.finalize_publication(uuid)', 'execute'), 'mise en ligne : fermée à anon');
select * from finish();
rollback;
