-- Tests pgTAP : les modules du Centre de formation prennent la vignette choisie (r108, réponse UX 5ec43699),
-- dans un Parcours comme dans une Collection, et portent leur type pour l'illustration de repli
-- (20261224120000_centre_modules_vignette.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000002242a1', 'nina-cm@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002242a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated, anon, service_role;
reset role;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);

-- D1 : vignette choisie. D2 : sans vignette choisie, étapes vidéo. D3 : vignette choisie mais protégée par mot de passe.
insert into public.demos (id, workspace_id, title, created_by, status, kind) values
  ('00000000-0000-0000-0000-0000002242d1', (select ws from ctx), 'Choisie', '00000000-0000-0000-0000-0000002242a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002242d2', (select ws from ctx), 'Video', '00000000-0000-0000-0000-0000002242a1', 'published', 'guided'),
  ('00000000-0000-0000-0000-0000002242d3', (select ws from ctx), 'Protegee', '00000000-0000-0000-0000-0000002242a1', 'published', 'guided');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000002242d%';
insert into public.demo_access (demo_id, workspace_id, mode, password_hash) values
  ('00000000-0000-0000-0000-0000002242d3', (select ws from ctx), 'password', 'x');
update public.demos set cover_path = (select ws from ctx)::text || '/' || id::text || '/cover-s1-ab12.webp'
 where id in ('00000000-0000-0000-0000-0000002242d1', '00000000-0000-0000-0000-0000002242d3');
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
select ('00000000-0000-0000-0000-0000002242e' || right(d.id::text, 1))::uuid, d.id, d.workspace_id, 1,
       case when d.title = 'Video' then '{"steps":[{"video":{"url":"assets/v.mp4"}}]}'::jsonb
            else '{"steps":[{"image":{"url":"assets/s1.webp"}}]}'::jsonb end
  from public.demos d where d.id::text like '00000000-0000-0000-0000-0000002242d%';
update public.demos set current_version_id = ('00000000-0000-0000-0000-0000002242e' || right(id::text, 1))::uuid
 where id::text like '00000000-0000-0000-0000-0000002242d%';

insert into public.paths (id, workspace_id, title, description, ordered) values
  ('00000000-0000-0000-0000-0000002242c1', (select ws from ctx), 'Parcours', '', false);
insert into public.path_modules (path_id, demo_id, position) values
  ('00000000-0000-0000-0000-0000002242c1', '00000000-0000-0000-0000-0000002242d1', 0),
  ('00000000-0000-0000-0000-0000002242c1', '00000000-0000-0000-0000-0000002242d2', 1);

select pg_temp.login('00000000-0000-0000-0000-0000002242a1');
select public.save_center_draft((select ws from ctx), 'centre-vignettes', jsonb_build_object('title', 'Centre',
  'sections', jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-000000224201', 'type', 'path', 'visible', true,
                       'pathId', '00000000-0000-0000-0000-0000002242c1'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000224202', 'type', 'collection', 'visible', true, 'title', 'Sélection',
                       'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000002242d1', '00000000-0000-0000-0000-0000002242d2',
                                                    '00000000-0000-0000-0000-0000002242d3')))));
select public.publish_center((select ws from ctx));
reset role;

create temp table r as select public.center_open('centre-vignettes') as j;
create temp table pm as select m from r, jsonb_array_elements(r.j -> 'paths' -> 0 -> 'modules') m;
create temp table cm as select m from r, jsonb_array_elements(r.j -> 'sections') s, jsonb_array_elements(s -> 'modules') m
  where s ->> 'type' = 'collection';

select is((select m ->> 'cover' from pm where m ->> 'title' = 'Choisie'), 'assets/cover-s1-ab12.webp',
          'parcours : la vignette choisie d''abord');
select is((select m ->> 'cover' from pm where m ->> 'title' = 'Video'), null,
          'parcours : sans vignette ni image d''étape, aucune couverture');
select is((select m ->> 'type' from pm where m ->> 'title' = 'Video'), 'video',
          'parcours : le type sert à l''illustration de repli');
select is((select m ->> 'cover' from cm where m ->> 'title' = 'Choisie'), 'assets/cover-s1-ab12.webp',
          'collection : la vignette choisie d''abord');
select is((select m ->> 'type' from cm where m ->> 'title' = 'Choisie'), 'captures', 'collection : type Captures');
select is((select m ->> 'cover' from cm where m ->> 'title' = 'Protegee'), null,
          'module protégé par mot de passe : jamais de couverture, même choisie');

-- Sans vignette choisie, l'image de la première étape, comme avant
update public.demos set cover_path = null where id = '00000000-0000-0000-0000-0000002242d1';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000002242f1', '00000000-0000-0000-0000-0000002242d1', (select ws from ctx), 2,
   '{"steps":[{"image":{"url":"assets/s1.webp"}}]}');
update public.demos set current_version_id = '00000000-0000-0000-0000-0000002242f1' where id = '00000000-0000-0000-0000-0000002242d1';
select is((select m ->> 'cover' from jsonb_array_elements(public.center_open('centre-vignettes') -> 'paths' -> 0 -> 'modules') m
            where m ->> 'title' = 'Choisie'), 'assets/s1.webp', 'retour à la vignette par défaut : l''image de l''étape 1');

-- Les fonctions d'aide restent internes
set local role authenticated;
select throws_ok($$ select private.demo_card_cover('{}') $$, '42501', null, 'demo_card_cover n''est pas appelable');
reset role;

select * from finish();
rollback;
