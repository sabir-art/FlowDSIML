-- Tests pgTAP : vignette choisie d'une démo (r108 §2), portée par le manifeste publié et montrée par le Catalogue
-- de démos public (20261224110000_vignette_choisie.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000002241a1', 'olga-vc@acme.example'),
  ('00000000-0000-0000-0000-0000002241a2', 'yann-vc@globex.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002241a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated, anon, service_role;
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000002241a2');
insert into ctx select (public.create_workspace('Globex')).id;
reset role;
create temp table w as select (select ws from ctx limit 1) as acme, (select ws from ctx offset 1 limit 1) as globex;
update public.workspaces set public_links_enabled = true where id = (select acme from w);

insert into public.demos (id, workspace_id, title, created_by, status, kind) values
  ('00000000-0000-0000-0000-0000002241d1', (select acme from w), 'Choisie', '00000000-0000-0000-0000-0000002241a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002241d2', (select acme from w), 'Par defaut', '00000000-0000-0000-0000-0000002241a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002241d3', (select acme from w), 'Etrangere', '00000000-0000-0000-0000-0000002241a1', 'published', 'guided');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000002241d%';
update public.demos set cover_path = (select acme from w)::text || '/00000000-0000-0000-0000-0000002241d1/cover-s1-ab12.webp'
 where id = '00000000-0000-0000-0000-0000002241d1';
-- Chemin d'un autre espace : jamais repris dans la publication
update public.demos set cover_path = (select globex from w)::text || '/00000000-0000-0000-0000-0000002241d3/cover-s1-zz.webp'
 where id = '00000000-0000-0000-0000-0000002241d3';

insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
select ('00000000-0000-0000-0000-0000002241e' || right(d.id::text, 1))::uuid, d.id, d.workspace_id, 1,
       '{"steps":[{"image":{"url":"assets/s1.webp"}}],"cover":"assets/cover-pirate.webp"}'::jsonb
  from public.demos d where d.id::text like '00000000-0000-0000-0000-0000002241d%';
update public.demos set current_version_id = ('00000000-0000-0000-0000-0000002241e' || right(id::text, 1))::uuid
 where id::text like '00000000-0000-0000-0000-0000002241d%';

create function pg_temp.manifest_cover(p_demo text) returns text language sql as $$
  select v.manifest ->> 'cover' from public.demo_versions v where v.demo_id = p_demo::uuid;
$$;
create function pg_temp.center_cover(p_title text) returns text language sql as $$
  select d ->> 'cover' from jsonb_array_elements(public.center_demos((select acme from w))) d where d ->> 'title' = p_title;
$$;

select is(pg_temp.manifest_cover('00000000-0000-0000-0000-0000002241d1'), 'assets/cover-s1-ab12.webp',
          'publication : le manifeste reçoit la vignette choisie (« assets/cover-… »)');
select is(pg_temp.manifest_cover('00000000-0000-0000-0000-0000002241d2'), null,
          'sans vignette choisie : aucune « cover », même si le manifeste en apportait une');
select is(pg_temp.manifest_cover('00000000-0000-0000-0000-0000002241d3'), null,
          'chemin d''un autre espace : refusé');
select is(pg_temp.center_cover('Choisie'), 'assets/cover-s1-ab12.webp', 'catalogue : la vignette choisie d''abord');
select is(pg_temp.center_cover('Par defaut'), 'assets/s1.webp', 'catalogue : sinon l''image de la première étape');
select ok(exists (select 1 from jsonb_array_elements(public.center_demos((select acme from w))) d
                   where d ->> 'title' = 'Choisie' and d ->> 'type' = 'captures'),
          'le type de contenu reste donné');

-- Revenir à la vignette par défaut puis republier : plus de « cover »
update public.demos set cover_path = null where id = '00000000-0000-0000-0000-0000002241d1';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000002241f1', '00000000-0000-0000-0000-0000002241d1', (select acme from w), 2,
   '{"steps":[{"image":{"url":"assets/s1.webp"}}]}');
select is((select manifest ->> 'cover' from public.demo_versions where id = '00000000-0000-0000-0000-0000002241f1'), null,
          'retour à la vignette par défaut : la version suivante n''en porte plus');

select * from finish();
rollback;
