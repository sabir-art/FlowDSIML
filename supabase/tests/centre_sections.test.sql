-- Tests pgTAP : lot 2a (F4 §3), sections du centre : Parcours, Collection, Automatique.
-- Exigences du chef : une Collection ou une Automatique ne fait sortir que des démos publiées, non supprimées,
-- hors dossier restreint, de l'espace du centre (ni étiquette ni date ne fait fuiter une démo privée) ;
-- center_draft_valid refuse un identifiant de démo d'un autre espace.
begin;
set search_path = public, extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000005a1', 'admin-sections@example.com'),
  ('00000000-0000-0000-0000-0000000005a2', 'autre-sections@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000005a1');
create temp table ctx as select (public.create_workspace('Espace Sections')).id as ws;
grant all on ctx to authenticated, anon, service_role;
select pg_temp.login('00000000-0000-0000-0000-0000000005a2');
create temp table ctx2 as select (public.create_workspace('Autre Espace')).id as ws;
grant all on ctx2 to authenticated, anon, service_role;
reset role;
update public.workspaces set public_links_enabled = true where id in ((select ws from ctx), (select ws from ctx2));

-- Dossiers : R restreint, E enfant de R (restreint par son parent), L libre
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-0000000005f1', (select ws from ctx), 'Dossier RH', true),
  ('00000000-0000-0000-0000-0000000005f3', (select ws from ctx), 'Dossier libre', false);
insert into public.folders (id, workspace_id, parent_id, name) values
  ('00000000-0000-0000-0000-0000000005f2', (select ws from ctx), '00000000-0000-0000-0000-0000000005f1', 'Sous-dossier RH');

-- Démos de l'espace : D1 publiée (dossier libre), D2 brouillon, D3 supprimée, D4 dans un dossier restreint par
-- son parent, D5 publiée récente, D6 publiée il y a 90 jours. Toutes étiquetées « Logiciel » sauf D5.
-- X1 : démo publiée d'un autre espace.
insert into public.demos (id, workspace_id, title, created_by, status, deleted_at, folder_id) values
  ('00000000-0000-0000-0000-0000000005d1', (select ws from ctx), 'Module ouvert', '00000000-0000-0000-0000-0000000005a1', 'published', null, '00000000-0000-0000-0000-0000000005f3'),
  ('00000000-0000-0000-0000-0000000005d2', (select ws from ctx), 'Brouillon caché', '00000000-0000-0000-0000-0000000005a1', 'draft', null, null),
  ('00000000-0000-0000-0000-0000000005d3', (select ws from ctx), 'Module supprimé', '00000000-0000-0000-0000-0000000005a1', 'published', now(), null),
  ('00000000-0000-0000-0000-0000000005d4', (select ws from ctx), 'Paie confidentielle', '00000000-0000-0000-0000-0000000005a1', 'published', null, '00000000-0000-0000-0000-0000000005f2'),
  ('00000000-0000-0000-0000-0000000005d5', (select ws from ctx), 'Nouveauté', '00000000-0000-0000-0000-0000000005a1', 'published', null, null),
  ('00000000-0000-0000-0000-0000000005d6', (select ws from ctx), 'Module ancien', '00000000-0000-0000-0000-0000000005a1', 'published', null, null),
  ('00000000-0000-0000-0000-0000000005e1', (select ws from ctx2), 'Démo étrangère', '00000000-0000-0000-0000-0000000005a2', 'published', null, null);
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000000005%';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest, published_at)
select ('00000000-0000-0000-0000-00000000057' || n)::uuid, ('00000000-0000-0000-0000-0000000005d' || n)::uuid,
       (select ws from ctx), 1, '{"steps":[{"image":{"url":"assets/s1-abc.webp"}},{}]}'::jsonb,
       case when n = 6 then now() - interval '90 days' else now() - interval '2 days' end
from generate_series(1, 6) n;
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
values ('00000000-0000-0000-0000-000000000581', '00000000-0000-0000-0000-0000000005e1', (select ws from ctx2), 1, '{"steps":[{}]}');
update public.demos set current_version_id = ('00000000-0000-0000-0000-00000000057' || right(id::text, 1))::uuid
 where workspace_id = (select ws from ctx);
update public.demos set current_version_id = '00000000-0000-0000-0000-000000000581' where workspace_id = (select ws from ctx2);

insert into public.tags (id, workspace_id, name, color) values
  ('00000000-0000-0000-0000-0000000005b1', (select ws from ctx), 'Logiciel', 'blue'),
  ('00000000-0000-0000-0000-0000000005b2', (select ws from ctx), 'Brouillons', 'green'),
  ('00000000-0000-0000-0000-0000000005b9', (select ws from ctx2), 'Étrangère', 'orange');
insert into public.demo_tags (demo_id, tag_id, workspace_id)
select ('00000000-0000-0000-0000-0000000005d' || n)::uuid, '00000000-0000-0000-0000-0000000005b1', (select ws from ctx)
from unnest(array[1, 2, 3, 4, 6]) n;
insert into public.demo_tags (demo_id, tag_id, workspace_id) values
  ('00000000-0000-0000-0000-0000000005d2', '00000000-0000-0000-0000-0000000005b2', (select ws from ctx)),
  ('00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005b9', (select ws from ctx2));
insert into public.paths (id, workspace_id, title, description, ordered) values
  ('00000000-0000-0000-0000-0000000005c1', (select ws from ctx), 'Parcours métier', '', true),
  ('00000000-0000-0000-0000-0000000005c9', (select ws from ctx2), 'Parcours étranger', '', false);
insert into public.path_modules (path_id, demo_id, position) values
  ('00000000-0000-0000-0000-0000000005c1', '00000000-0000-0000-0000-0000000005d1', 0);

-- Sections : Parcours, Collection (toutes les démos de l'espace, dans le désordre), Automatique par étiquette,
-- Automatique récente (30 jours), Automatique vide (étiquette des brouillons), Collection masquée
create temp table conf as select jsonb_build_object('title', 'Centre', 'sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'path', 'visible', true,
                     'pathId', '00000000-0000-0000-0000-0000000005c1'),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000502', 'type', 'collection', 'visible', true, 'title', 'Sélection',
                     'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005d6', '00000000-0000-0000-0000-0000000005d2',
                       '00000000-0000-0000-0000-0000000005d3', '00000000-0000-0000-0000-0000000005d4', '00000000-0000-0000-0000-0000000005d1')),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000503', 'type', 'auto', 'visible', true, 'title', 'Logiciel',
                     'rule', jsonb_build_object('by', 'tag', 'tagIds', jsonb_build_array('00000000-0000-0000-0000-0000000005b1'))),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000504', 'type', 'auto', 'visible', true, 'title', 'Nouveautés',
                     'rule', jsonb_build_object('by', 'recent', 'days', 30), 'limit', 6),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000505', 'type', 'auto', 'visible', true, 'title', 'Vide',
                     'rule', jsonb_build_object('by', 'tag', 'tagIds', jsonb_build_array('00000000-0000-0000-0000-0000000005b2'))),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000506', 'type', 'collection', 'visible', false, 'title', 'Masquée',
                     'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005d1')))) as d;
grant all on conf to authenticated, anon;

-- ===== Forme (center_draft_valid) =====
select ok(public.center_draft_valid((select d from conf)), 'forme : les trois types de section sont acceptés');
select ok(not public.center_draft_valid('{"sections":[{"id":"00000000-0000-0000-0000-000000000501","type":"grille","visible":true}]}'),
  'forme : type inconnu refusé');
select ok(not public.center_draft_valid(jsonb_build_object('sections', jsonb_build_array(jsonb_build_object(
  'id', '00000000-0000-0000-0000-000000000501', 'type', 'collection', 'visible', true, 'title', 'Doublon',
  'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005d1', '00000000-0000-0000-0000-0000000005d1'))))),
  'forme : démo en double dans une Collection refusée');
select ok(not public.center_draft_valid(jsonb_build_object('sections', jsonb_build_array(jsonb_build_object(
  'id', '00000000-0000-0000-0000-000000000501', 'type', 'auto', 'visible', true, 'title', 'Trop',
  'rule', jsonb_build_object('by', 'recent', 'days', 30), 'limit', 99)))),
  'forme : limite d''une Automatique bornée à 24');
select ok(not public.center_draft_valid(jsonb_build_object('sections', jsonb_build_array(jsonb_build_object(
  'id', '00000000-0000-0000-0000-000000000501', 'type', 'auto', 'visible', true, 'title', 'SQL',
  'rule', jsonb_build_object('by', 'recent', 'days', '30 or 1=1'))))),
  'forme : nombre de jours refusé s''il n''est pas un entier');
select ok(not public.center_draft_valid(jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'path', 'visible', true, 'pathId', '00000000-0000-0000-0000-0000000005c1'),
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'path', 'visible', true, 'pathId', '00000000-0000-0000-0000-0000000005c1')))),
  'forme : identifiants de section uniques');

-- ===== Identifiants d'un autre espace (center_draft_valid(p_ws, d)) =====
select ok(public.center_draft_valid((select ws from ctx), (select d from conf)), 'espace : brouillon de l''espace accepté');
select ok(not public.center_draft_valid((select ws from ctx), jsonb_build_object('sections', jsonb_build_array(jsonb_build_object(
  'id', '00000000-0000-0000-0000-000000000501', 'type', 'collection', 'visible', true, 'title', 'Fuite',
  'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005e1'))))),
  'espace : démo d''un autre espace refusée');
select pg_temp.login('00000000-0000-0000-0000-0000000005a1');
select throws_ok($$ select public.save_center_draft((select ws from ctx), 'centre-sections', jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'collection', 'visible', true, 'title', 'Fuite',
    'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005d1', '00000000-0000-0000-0000-0000000005e1'))))) $$,
  'P0001', 'PATH_WORKSPACE', 'enregistrement : Collection avec une démo d''un autre espace refusée');
select throws_ok($$ select public.save_center_draft((select ws from ctx), 'centre-sections', jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'auto', 'visible', true, 'title', 'Fuite',
    'rule', jsonb_build_object('by', 'tag', 'tagIds', jsonb_build_array('00000000-0000-0000-0000-0000000005b9')))))) $$,
  'P0001', 'PATH_WORKSPACE', 'enregistrement : Automatique sur une étiquette d''un autre espace refusée');
select throws_ok($$ select public.save_center_draft((select ws from ctx), 'centre-sections', jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000501', 'type', 'path', 'visible', true,
    'pathId', '00000000-0000-0000-0000-0000000005c9')))) $$,
  'P0001', 'PATH_WORKSPACE', 'enregistrement : Parcours d''un autre espace refusé');

-- ===== Publication =====
select public.save_center_draft((select ws from ctx), 'centre-sections', jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000505', 'type', 'auto', 'visible', true, 'title', 'Vide',
    'rule', jsonb_build_object('by', 'tag', 'tagIds', jsonb_build_array('00000000-0000-0000-0000-0000000005b2'))))));
select throws_ok($$ select public.publish_center((select ws from ctx)) $$, 'P0001', 'NO_VISIBLE_PATH',
  'publication refusée si la seule section est une Automatique vide');
select public.save_center_draft((select ws from ctx), 'centre-sections', jsonb_build_object('sections', jsonb_build_array(
  jsonb_build_object('id', '00000000-0000-0000-0000-000000000502', 'type', 'collection', 'visible', true, 'title', 'Sélection',
    'demoIds', jsonb_build_array('00000000-0000-0000-0000-0000000005d1')))));
select lives_ok($$ select public.publish_center((select ws from ctx)) $$, 'publication : une Collection non vide suffit');
select public.save_center_draft((select ws from ctx), 'centre-sections', (select d from conf));
select lives_ok($$ select public.publish_center((select ws from ctx)) $$, 'publication du centre à six sections');
set local role anon;
select throws_ok($$ select public.center_section_modules((select ws from ctx), '{}', null) $$, '42501', null,
  'anon n''appelle pas center_section_modules');
select throws_ok($$ select public.center_public_demo((select ws from ctx), '00000000-0000-0000-0000-0000000005d1') $$, '42501', null,
  'anon n''appelle pas center_public_demo');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000005a1');
select throws_ok($$ select public.center_resolved_sections((select ws from ctx), '{}', null) $$, '42501', null,
  'un membre n''appelle pas center_resolved_sections');
reset role;

-- ===== Page publique (service_role, via center_open) =====
create temp table r as select public.center_open('centre-sections') as j;
create temp table s as select x.sec, x.o from r, jsonb_array_elements(r.j -> 'sections') with ordinality as x(sec, o);
select is((select jsonb_agg(sec ->> 'type' order by o) from s), '["path", "collection", "auto", "auto"]'::jsonb,
  'sections dans l''ordre ; Automatique vide et section masquée absentes');
select is((select sec ->> 'pathId' from s where o = 1), '00000000-0000-0000-0000-0000000005c1', 'Parcours : renvoie au parcours');
select is((select jsonb_agg(m ->> 'title') from s, jsonb_array_elements(sec -> 'modules') m where sec ->> 'title' = 'Sélection'),
  '["Module ancien", "Module ouvert"]'::jsonb,
  'Collection : ordre de l''admin, sans brouillon, démo supprimée ni démo de dossier restreint');
select is((select jsonb_agg(m ->> 'title') from s, jsonb_array_elements(sec -> 'modules') m where sec ->> 'title' = 'Logiciel'),
  '["Module ouvert", "Module ancien"]'::jsonb,
  'Automatique par étiquette : brouillon, supprimée et dossier restreint exclus malgré l''étiquette');
select is((select jsonb_agg(m ->> 'title' order by m ->> 'title') from s, jsonb_array_elements(sec -> 'modules') m where sec ->> 'title' = 'Nouveautés'),
  '["Module ouvert", "Nouveauté"]'::jsonb,
  'Automatique récente : publiées depuis moins de 30 jours, dossier restreint exclu malgré la date');
select ok((select j::text !~ '(Brouillon caché|Module supprimé|Paie confidentielle|Démo étrangère|Masquée)' from r),
  'aucun titre de démo privée, supprimée, d''un autre espace ni de section masquée');
select is((select sec -> 'modules' -> 0 ->> 'cover' from s where sec ->> 'title' = 'Logiciel'), 'assets/s1-abc.webp',
  'module ouvert : couverture renvoyée (signée ensuite par open-center)');

-- Défense en profondeur : une démo d'un autre espace écrite directement dans le centre publié ne sort pas
update public.training_centers set published = jsonb_set(published, '{sections,1,demoIds}',
  '["00000000-0000-0000-0000-0000000005e1", "00000000-0000-0000-0000-0000000005d1"]') where workspace_id = (select ws from ctx);
select is((select jsonb_agg(m ->> 'title') from jsonb_array_elements(public.center_open('centre-sections') -> 'sections') x(sec),
           jsonb_array_elements(sec -> 'modules') m where sec ->> 'title' = 'Sélection'),
  '["Module ouvert"]'::jsonb, 'démo d''un autre espace écrite à la main : jamais renvoyée');
select ok(not public.center_draft_valid((select ws from ctx),
  (select published from public.training_centers where workspace_id = (select ws from ctx))),
  'le centre publié modifié à la main ne passe plus center_draft_valid(p_ws, d)');

-- Centre d'avant le lot 2 (sans `sections`) : ses parcours visibles deviennent des sections Parcours
update public.training_centers set published = jsonb_build_object('title', 'Centre',
  'paths', jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-0000000005c1', 'visible', true)))
 where workspace_id = (select ws from ctx);
select is(public.center_open('centre-sections') -> 'sections',
  '[{"id": "00000000-0000-0000-0000-0000000005c1", "type": "path", "pathId": "00000000-0000-0000-0000-0000000005c1"}]'::jsonb,
  'centre sans sections : un Parcours implicite par formation visible');
select is(jsonb_array_length(public.center_open('centre-sections') -> 'paths'), 1, 'centre sans sections : `paths` inchangé');

-- Demo Center : aucune section
update public.training_centers set published = (select d from conf) || '{"kind":"demo"}' where workspace_id = (select ws from ctx);
select is(public.center_open('centre-sections') -> 'sections', '[]'::jsonb, 'Demo Center : pas de section');

select * from finish();
rollback;
