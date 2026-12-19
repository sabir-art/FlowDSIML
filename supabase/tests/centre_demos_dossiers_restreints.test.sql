-- Tests pgTAP : le Catalogue de démos public ne montre jamais une démo d'un dossier restreint
-- (20261219190000_centre_demos_dossiers_restreints.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(4);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000002190a1', 'olga-cdr@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002190a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated, anon, service_role;
reset role;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);

-- Dossier restreint « Interne » et son sous-dossier « RH » (non restreint lui-même)
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-0000002190f1', (select ws from ctx), 'Interne', true);
insert into public.folders (id, workspace_id, name, restricted, parent_id) values
  ('00000000-0000-0000-0000-0000002190f2', (select ws from ctx), 'RH', false, '00000000-0000-0000-0000-0000002190f1');
insert into public.demos (id, workspace_id, title, created_by, status, folder_id) values
  ('00000000-0000-0000-0000-0000002190d1', (select ws from ctx), 'Démo ouverte', '00000000-0000-0000-0000-0000002190a1', 'published', null),
  ('00000000-0000-0000-0000-0000002190d2', (select ws from ctx), 'Procédure interne', '00000000-0000-0000-0000-0000002190a1', 'published',
   '00000000-0000-0000-0000-0000002190f1'),
  ('00000000-0000-0000-0000-0000002190d3', (select ws from ctx), 'Paie', '00000000-0000-0000-0000-0000002190a1', 'published',
   '00000000-0000-0000-0000-0000002190f2');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000002190d%';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
select ('00000000-0000-0000-0000-0000002190e' || n)::uuid, ('00000000-0000-0000-0000-0000002190d' || n)::uuid,
       (select ws from ctx), 1, '{"steps":[{}]}'::jsonb
from unnest(array[1, 2, 3]) n;
update public.demos set current_version_id = ('00000000-0000-0000-0000-0000002190e' || right(id::text, 1))::uuid
 where id::text like '00000000-0000-0000-0000-0000002190d%';
insert into public.training_centers (workspace_id, slug, draft, published, published_at)
  values ((select ws from ctx), 'acme-cdr', '{"kind":"demo"}'::jsonb, '{"kind":"demo"}'::jsonb, now());
create function pg_temp.titles(p jsonb) returns text language sql as $$
  select string_agg(d ->> 'title', ' | ' order by d ->> 'title') from jsonb_array_elements(p) d;
$$;
create function pg_temp.open(p_slug text) returns jsonb language sql security definer as $$
  select public.center_open(p_slug);
$$;

select is(pg_temp.titles(public.center_demos((select ws from ctx))), 'Démo ouverte',
  'center_demos : ni la démo du dossier restreint, ni celle de son sous-dossier');
select is(pg_temp.titles(pg_temp.open('acme-cdr') -> 'demos'), 'Démo ouverte',
  'Catalogue public (/c/<espace>) : seule la démo hors dossier restreint');
-- Le dossier n'est plus restreint : ses démos reviennent
update public.folders set restricted = false where id = '00000000-0000-0000-0000-0000002190f1';
select is(pg_temp.titles(public.center_demos((select ws from ctx))), 'Démo ouverte | Paie | Procédure interne',
  'dossier rendu ouvert : ses démos (et celles du sous-dossier) reviennent');
-- Un sous-dossier restreint suffit
update public.folders set restricted = true where id = '00000000-0000-0000-0000-0000002190f2';
select is(pg_temp.titles(public.center_demos((select ws from ctx))), 'Démo ouverte | Procédure interne',
  'sous-dossier restreint : sa démo seule disparaît');

select * from finish();
rollback;
