-- Tests pgTAP : DEF-01, zones masquées sur la page entière d'une étape avec défilement (migration 20261227100000). Le nom publié
-- suit les zones, la version enregistrée cite la copie masquée ou rien. Données fictives.
begin;
set search_path = public, extensions;
select plan(20);

-- ===== Zones prises en compte =====
select is(private.page_masks('{"animation": {"type": "scroll"}, "fullPage": {"masks": [{"x": 0}]}}'), '[{"x": 0}]'::jsonb, 'défilement : les zones comptent');
select is(private.page_masks('{"animation": {"type": "typing"}, "fullPage": {"masks": [{"x": 0}]}}'), null, 'sans défilement : la page n''est pas montrée');
select is(private.page_masks('{"animation": {"type": "scroll"}, "crop": {"x": 0}, "fullPage": {"masks": [{"x": 0}]}}'), null, 'capture recadrée : non plus');
select is(private.page_masks('{"animation": {"type": "scroll"}, "crop": null, "fullPage": {"masks": []}}'), null, 'liste vide : aucune zone');
select is(private.page_masks('{"animation": {"type": "scroll"}, "fullPage": {"masks": "x"}}'), null, 'valeur illisible : aucune zone');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000def01', 'editrice-page@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
create temp table ctx as select ws, ws || '/00000000-0000-0000-0000-0000000def0d/00000000-0000-0000-0000-0000000def0a-page.webp' as page
  from (select (public.create_workspace('Page entière')).id as ws) x;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title) values ('00000000-0000-0000-0000-0000000def0d', (select ws from ctx), 'Page');
insert into public.steps (id, demo_id, workspace_id, position, image_path, image_width, image_height, options) values
  ('00000000-0000-0000-0000-0000000def0a', '00000000-0000-0000-0000-0000000def0d', (select ws from ctx), 0, 'x/1.webp', 1280, 720,
   jsonb_build_object('animation', '{"type": "scroll"}'::jsonb, 'fullPage', jsonb_build_object('path', (select page from ctx),
     'width', 1280, 'height', 4000, 'top', 0, 'viewportHeight', 720)));
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;

-- ===== Écriture =====
prepare zones(jsonb) as update public.steps set options = jsonb_set(options, '{fullPage,masks}', $1)
  where id = '00000000-0000-0000-0000-0000000def0a';
select throws_ok($$ execute zones('[{"x": 0, "y": 2, "w": 0.5, "h": 0.1}]') $$, '23514', null, 'zone hors de la page : refusée');
select throws_ok($$ execute zones('[{"x": 0}]') $$, '23514', null, 'zone sans place : refusée');
select throws_ok($$ execute zones('"x"') $$, '23514', null, 'valeur qui n''est pas une liste : refusée');
select lives_ok($$ execute zones('[]') $$, 'liste vide : admise');

create temp table pub (n int, r jsonb);
grant all on pub to authenticated;
create function pg_temp.publie(k int) returns void language sql as $$
  insert into pub select k, public.publish_demo('00000000-0000-0000-0000-0000000def0d', '{"reviewed": true, "fictional": true}');
$$;
create temp view page as
  select n, r #> '{manifest,steps,0,options,fullPage}' as fp, (r ->> 'versionId')::uuid as version,
         (select c ->> 'to' from jsonb_array_elements(r -> 'copies') c where c ->> 'from' = (select page from ctx)) as copie
    from pub;
grant select on page to authenticated;

-- ===== Publication =====
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
select pg_temp.publie(1);
reset role;
select is((select fp ->> 'url' from page where n = 1),
  'assets/00000000-0000-0000-0000-0000000def0a-p-' || md5((select page from ctx)) || '.webp', 'sans zone : nom inchangé');
select ok(not (select fp ? 'masks' from page where n = 1), 'sans zone : rien de plus dans le manifeste');
update public.steps set options = jsonb_set(options, '{fullPage,masks}', '[{"x": 0, "y": 0.9, "w": 0.5, "h": 0.01}, {"x": 0, "y": 0.8, "w": 0.5, "h": 0.01}]')
 where id = '00000000-0000-0000-0000-0000000def0a';
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
select pg_temp.publie(2);
reset role;
select isnt((select fp ->> 'url' from page where n = 2), (select fp ->> 'url' from page where n = 1), 'zones ajoutées : nouveau nom');
select is((select jsonb_array_length(fp -> 'masks') from page where n = 2), 2, 'zones données à l''app, qui les incruste');
select is((select copie from page where n = 2), (select '00000000-0000-0000-0000-0000000def0d/' || (fp ->> 'url') from page where n = 2),
  'copie et manifeste : même nom');
select is((select (public_ack ->> 'blurred')::int from public.demo_versions v join page p on p.version = v.id where p.n = 2), 2,
  'bilan gardé : les zones de la page sont comptées');

-- ===== Mise en ligne =====
-- Copie masquée absente (app pas à jour) : la page n'est pas citée
insert into storage.objects (bucket_id, name) select 'published', copie from page where n = 2;
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
select lives_ok($$ select public.finalize_publication((select version from page where n = 2)) $$, 'mise en ligne sans la copie masquée');
reset role;
select ok(not (select manifest #> '{steps,0,options}' ? 'fullPage' from public.demo_versions v join page p on p.version = v.id where p.n = 2),
  'sans copie masquée : la page entière n''est pas citée');
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
select pg_temp.publie(3);
reset role;
insert into storage.objects (bucket_id, name) select 'published', regexp_replace(copie, '\.webp$', '-m3p.webp') from page where n = 3;
select pg_temp.login('00000000-0000-0000-0000-0000000def01');
select public.finalize_publication((select version from page where n = 3));
select public.finalize_publication((select version from page where n = 3));
reset role;
select is((select manifest #>> '{steps,0,options,fullPage,url}' from public.demo_versions v join page p on p.version = v.id where p.n = 3),
  (select regexp_replace(fp ->> 'url', '\.webp$', '-m3p.webp') from page where n = 3), 'copie masquée citée, même rejouée');
select ok(not has_function_privilege('authenticated', 'private.page_masks(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.masks_ok(jsonb)', 'execute'), 'fonctions internes : fermées');
select ok(has_function_privilege('authenticated', 'public.publish_demo(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.publish_demo(uuid, jsonb)', 'execute'), 'publication : droits inchangés');
select * from finish();
rollback;
