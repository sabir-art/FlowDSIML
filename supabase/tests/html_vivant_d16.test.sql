-- Tests pgTAP : D16 (08/12), toute capture HTML est vivante (20261208100000_html_vivant_d16.sql).
-- Démo guidée publiée vivante ; aucun réglage de démo ni d'espace ne l'empêche ; plus de liste « gardés ».
begin;
set search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000016a1', 'd16@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000016a1');
create temp table ctx as select (public.create_workspace('D16')).id as ws;
grant all on ctx to authenticated;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
-- Ancien garde-fou d'espace fermé : il ne compte plus
select public.set_sandbox_live((select ws from ctx), false);
insert into public.demos (id, workspace_id, title, created_by, kind) values
  ('00000000-0000-0000-0000-0000000016d1', (select ws from ctx), 'Guide CRM', auth.uid(), 'guided');
reset role;
create temp table p as select (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000016d1/' as base;
grant all on p to authenticated;
insert into storage.objects (bucket_id, name) values
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000016f1.html'),
  ('html_live', (select base from p) || '00000000-0000-0000-0000-0000000016f1.json'),
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000016f2.html');

-- Un enregistrement vivant est accepté malgré l'ancien garde-fou fermé (déclencheur steps_sandbox_live_guard)
select lives_ok($$
  insert into public.steps (id, demo_id, workspace_id, position, kind, title, html_path, html_live_path, html_meta) values
    ('00000000-0000-0000-0000-0000000016e1', '00000000-0000-0000-0000-0000000016d1', (select ws from ctx), 0, 'html', 'Tableau',
     (select base from p) || '00000000-0000-0000-0000-0000000016f1.html', (select base from p) || '00000000-0000-0000-0000-0000000016f1.json',
     '{"url":"https://app.acme.example/tableau","live":{"scripts":[{"id":"s1","category":"third","keep":false}],"responses":0}}'),
    ('00000000-0000-0000-0000-0000000016e2', '00000000-0000-0000-0000-0000000016d1', (select ws from ctx), 1, 'html', 'Fiche',
     (select base from p) || '00000000-0000-0000-0000-0000000016f2.html', null, '{"url":"https://app.acme.example/fiche"}')
$$, 'garde-fou d''espace fermé : enregistrement vivant accepté');

select pg_temp.login('00000000-0000-0000-0000-0000000016a1');
create temp table pub as
  select public.publish_demo('00000000-0000-0000-0000-0000000016d1', '{"reviewed": true, "fictional": true}') as r;
select is((select r -> 'manifest' ->> 'kind' from pub), 'guided', 'démo guidée');
select ok((select r -> 'manifest' -> 'steps' -> 0 -> 'html' -> 'live' ->> 'url' like 'assets/%-l-%.json' from pub),
  'démo guidée : page vivante publiée');
select is((select r -> 'manifest' -> 'steps' -> 0 -> 'html' -> 'live' from pub) - 'url', '{}'::jsonb,
  'enregistrement publié : son adresse seulement (plus de liste « gardés »)');
select ok((select r -> 'manifest' -> 'steps' -> 1 -> 'html' -> 'live' = 'null'::jsonb from pub),
  'page sans enregistrement : copie fixe');
select is((select count(*)::int from pub, jsonb_array_elements(r -> 'copies') c where c ->> 'bucket' = 'html_live'), 1,
  'enregistrement copié depuis html_live');
select ok((select r::text not like '%app.acme.example%' from pub), 'aucune adresse du site d''origine dans la publication');
reset role;
select ok(not has_function_privilege('anon', 'public.steps_sandbox_live_guard()', 'execute'),
  'déclencheur : aucun droit pour anon');

select * from finish();
rollback;
