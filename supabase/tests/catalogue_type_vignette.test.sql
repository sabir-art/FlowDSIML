-- Tests pgTAP : le Catalogue de démos public donne le type de contenu de chaque démo (r125, avec r108)
-- (20261224100000_catalogue_type_vignette.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000002240a1', 'olga-ctv@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002240a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated, anon, service_role;
reset role;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);

-- Cinq démos publiées : captures, HTML, vidéo, Sandbox, et un mélange où la vidéo n'est pas majoritaire
insert into public.demos (id, workspace_id, title, created_by, status, kind) values
  ('00000000-0000-0000-0000-0000002240d1', (select ws from ctx), 'A captures', '00000000-0000-0000-0000-0000002240a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002240d2', (select ws from ctx), 'B html', '00000000-0000-0000-0000-0000002240a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002240d3', (select ws from ctx), 'C video', '00000000-0000-0000-0000-0000002240a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002240d4', (select ws from ctx), 'D sandbox', '00000000-0000-0000-0000-0000002240a1', 'published', 'sandbox'),
  ('00000000-0000-0000-0000-0000002240d5', (select ws from ctx), 'E melange', '00000000-0000-0000-0000-0000002240a1', 'published', 'guided');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000002240d%';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000002240e1', '00000000-0000-0000-0000-0000002240d1', (select ws from ctx), 1,
   '{"steps":[{"image":{"url":"assets/a.png"}},{"image":{"url":"assets/b.png"}}]}'),
  ('00000000-0000-0000-0000-0000002240e2', '00000000-0000-0000-0000-0000002240d2', (select ws from ctx), 1,
   '{"steps":[{"html":{"url":"assets/p1.html"}},{"html":{"url":"assets/p2.html"}},{"image":{"url":"assets/c.png"}}]}'),
  ('00000000-0000-0000-0000-0000002240e3', '00000000-0000-0000-0000-0000002240d3', (select ws from ctx), 1,
   '{"steps":[{"video":{"url":"assets/v.webm"}}]}'),
  ('00000000-0000-0000-0000-0000002240e4', '00000000-0000-0000-0000-0000002240d4', (select ws from ctx), 1,
   '{"steps":[{"html":{"url":"assets/s1.html"}}]}'),
  ('00000000-0000-0000-0000-0000002240e5', '00000000-0000-0000-0000-0000002240d5', (select ws from ctx), 1,
   '{"steps":[{"video":{"url":"assets/v.webm"}},{"image":{"url":"assets/d.png"}},{"image":null,"html":null}]}');
update public.demos set current_version_id = ('00000000-0000-0000-0000-0000002240e' || right(id::text, 1))::uuid
 where id::text like '00000000-0000-0000-0000-0000002240d%';
create function pg_temp.type_of(p_title text) returns text language sql as $$
  select d ->> 'type' from jsonb_array_elements(public.center_demos((select ws from ctx))) d where d ->> 'title' = p_title;
$$;

select is(pg_temp.type_of('A captures'), 'captures', 'captures : étapes image');
select is(pg_temp.type_of('B html'), 'html', 'HTML : plus de la moitié des étapes sont des pages HTML');
select is(pg_temp.type_of('C video'), 'video', 'vidéo : plus de la moitié des étapes sont des vidéos');
select is(pg_temp.type_of('D sandbox'), 'sandbox', 'Sandbox : selon le genre de la démo');
select is(pg_temp.type_of('E melange'), 'captures', 'mélange sans majorité (null n''est pas une vidéo ni une page) : captures');
select is((select (d ->> 'steps')::int from jsonb_array_elements(public.center_demos((select ws from ctx))) d
            where d ->> 'title' = 'B html'), 3, 'le nombre d''étapes reste celui du manifeste');

select * from finish();
rollback;
