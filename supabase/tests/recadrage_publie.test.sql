-- Tests pgTAP : recadrage réel à la publication (migration 20261216150000, dette 1).
-- finalize_publication fait suivre le manifeste enregistré aux captures découpées par l'app :
-- image « …-r.webp » à la taille du cadre, sans recadrage ni page entière. Rejouer ne recadre pas
-- deux fois. Sans copie découpée (ancienne app), l'étape garde son recadrage. Données fictives.
begin;
set search_path = public, extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c1a1', 'editrice-recadrage@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-00000000c1a1');
create temp table ctx as select (public.create_workspace('Recadrage')).id as ws;
grant all on ctx to authenticated, service_role;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000c1d1', (select ws from ctx), 'Recadrée'),
  ('00000000-0000-0000-0000-00000000c1d2', (select ws from ctx), 'Ancienne app');
insert into public.steps (id, demo_id, workspace_id, position, image_path) values
  ('00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1d1', (select ws from ctx), 0, 'x/1.png'),
  ('00000000-0000-0000-0000-00000000c1b2', '00000000-0000-0000-0000-00000000c1d2', (select ws from ctx), 0, 'x/2.png');
-- d1 : s1 recadrée (copie découpée présente, page entière), s2 recadrée hors image (bornée),
-- s3 sans recadrage, s4 recadrée sans copie découpée. d2 : publiée par une ancienne app.
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-00000000c1e1', '00000000-0000-0000-0000-00000000c1d1', (select ws from ctx), 1, '{"steps": [
     {"id": "s1", "image": {"url": "assets/s1-a.webp", "width": 1100, "height": 750},
      "options": {"crop": {"x": 0.5, "y": 0.2, "w": 0.5, "h": 0.4}, "fullPage": {"url": "assets/s1-p.webp"}, "images": []}},
     {"id": "s2", "image": {"url": "assets/s2-a.webp", "width": 1000, "height": 500},
      "options": {"crop": {"x": 0.75, "y": 0, "w": 0.5, "h": 1}}},
     {"id": "s3", "image": {"url": "assets/s3-a.webp", "width": 800, "height": 600}, "options": {}},
     {"id": "s4", "image": {"url": "assets/s4-a.webp", "width": 800, "height": 600},
      "options": {"crop": {"x": 0, "y": 0, "w": 0.5, "h": 0.5}}},
     {"id": "s5", "image": null, "options": {}}]}'),
  ('00000000-0000-0000-0000-00000000c1e2', '00000000-0000-0000-0000-00000000c1d2', (select ws from ctx), 1, '{"steps": [
     {"id": "t1", "image": {"url": "assets/t1-a.webp", "width": 1100, "height": 750},
      "options": {"crop": {"x": 0.5, "y": 0, "w": 0.5, "h": 1}}}]}');
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;
insert into storage.objects (bucket_id, name) values
  ('published', '00000000-0000-0000-0000-00000000c1d1/assets/s1-a-r.webp'),
  ('published', '00000000-0000-0000-0000-00000000c1d1/assets/s2-a-r.webp'),
  ('published', '00000000-0000-0000-0000-00000000c1d1/assets/s4-a.webp'),
  ('published', '00000000-0000-0000-0000-00000000c1d2/assets/t1-a.webp');
create temp view st as
  select e.st ->> 'id' as id, e.st
  from public.demo_versions v, jsonb_array_elements(v.manifest -> 'steps') e(st)
  where v.id = '00000000-0000-0000-0000-00000000c1e1';
grant select on st to authenticated;

-- ===== 1. Mise en ligne : le manifeste suit les captures découpées =====
select pg_temp.login('00000000-0000-0000-0000-00000000c1a1');
select lives_ok($$ select public.finalize_publication('00000000-0000-0000-0000-00000000c1e1') $$,
  'mise en ligne de la version recadrée');
reset role;
select is((select st -> 'image' from st where id = 's1'),
  '{"url": "assets/s1-a-r.webp", "width": 550, "height": 300}'::jsonb,
  'étape recadrée : copie découpée, taille du cadre');
select ok((select not (st -> 'options' ? 'crop') and not (st -> 'options' ? 'fullPage') from st where id = 's1'),
  'étape recadrée : ni recadrage ni page entière dans le manifeste');
select is((select st -> 'options' from st where id = 's1'), '{"images": []}'::jsonb,
  'étape recadrée : les autres réglages sont gardés');
select is((select st -> 'image' from st where id = 's2'),
  '{"url": "assets/s2-a-r.webp", "width": 250, "height": 500}'::jsonb,
  'cadre qui dépasse l''image : borné comme dans le lecteur');
select is((select st from st where id = 's3'),
  '{"id": "s3", "image": {"url": "assets/s3-a.webp", "width": 800, "height": 600}, "options": {}}'::jsonb,
  'étape sans recadrage : inchangée');
select is((select st -> 'options' -> 'crop' from st where id = 's4'), '{"x": 0, "y": 0, "w": 0.5, "h": 0.5}'::jsonb,
  'sans copie découpée : le recadrage est gardé');
select is((select st -> 'image' ->> 'url' from st where id = 's4'), 'assets/s4-a.webp',
  'sans copie découpée : l''image entière est gardée');
select is((select st -> 'image' from st where id = 's5'), 'null'::jsonb, 'étape sans image : inchangée');
select is((select status::text || ':' || current_version_id from public.demos where id = '00000000-0000-0000-0000-00000000c1d1'),
  'published:00000000-0000-0000-0000-00000000c1e1', 'la démo est en ligne sur cette version');

-- ===== 2. Rejouer la mise en ligne : pas de second recadrage =====
create temp table avant as select manifest from public.demo_versions where id = '00000000-0000-0000-0000-00000000c1e1';
select pg_temp.login('00000000-0000-0000-0000-00000000c1a1');
select lives_ok($$ select public.finalize_publication('00000000-0000-0000-0000-00000000c1e1') $$,
  'seconde mise en ligne de la même version');
reset role;
select is((select manifest from public.demo_versions where id = '00000000-0000-0000-0000-00000000c1e1'),
  (select manifest from avant), 'seconde mise en ligne : manifeste identique (taille et nom inchangés)');

-- ===== 3. Version d'une ancienne app : rien n'est réécrit =====
select pg_temp.login('00000000-0000-0000-0000-00000000c1a1');
select public.finalize_publication('00000000-0000-0000-0000-00000000c1e2');
reset role;
select is((select manifest -> 'steps' -> 0 -> 'options' -> 'crop' from public.demo_versions
           where id = '00000000-0000-0000-0000-00000000c1e2'), '{"x": 0.5, "y": 0, "w": 0.5, "h": 1}'::jsonb,
  'ancienne app (image entière publiée) : recadrage gardé, rendu inchangé');

-- ===== 4. Droits =====
select ok(not has_function_privilege('authenticated', 'private.manifest_bake_crops(uuid, jsonb)', 'execute'),
  'la fonction interne n''est pas appelable par un membre');

select * from finish();
rollback;
