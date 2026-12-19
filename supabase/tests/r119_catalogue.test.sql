-- Tests pgTAP : r119, la page publique fusionnée dans le Catalogue du Centre
-- (20261219200000_r119_catalogue_page_publique.sql). Trois cas de migration, chaque champ repris, aucune perte.
-- Données fictives.
begin;
set search_path = public, extensions;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000001190a1', 'olga-r119@acme.example'),
  ('00000000-0000-0000-0000-0000001190a2', 'bruno-r119@bravo.example'),
  ('00000000-0000-0000-0000-0000001190a3', 'chloe-r119@charlie.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
-- A : page active, pas de centre de formation ; B : page active et centre de formation publié ; C : jamais activée
select pg_temp.login('00000000-0000-0000-0000-0000001190a1');
create temp table wa as select (public.create_workspace('Acme')).id as ws;
grant all on wa to authenticated, anon, service_role;
select pg_temp.login('00000000-0000-0000-0000-0000001190a2');
create temp table wb as select (public.create_workspace('Bravo')).id as ws;
grant all on wb to authenticated, anon, service_role;
select pg_temp.login('00000000-0000-0000-0000-0000001190a3');
create temp table wc as select (public.create_workspace('Charlie')).id as ws;
grant all on wc to authenticated, anon, service_role;
reset role;
update public.workspaces set public_links_enabled = true
 where id in ((select ws from wa), (select ws from wb), (select ws from wc));

-- Démos d'Acme : A1, A2 publiées ouvertes ; A3 publiée dans un dossier restreint. B1 : démo de Bravo.
insert into public.folders (id, workspace_id, name, restricted)
  values ('00000000-0000-0000-0000-0000001190f0', (select ws from wa), 'Interne', true);
insert into public.demos (id, workspace_id, title, created_by, status, folder_id) values
  ('00000000-0000-0000-0000-0000001190d1', (select ws from wa), 'Créer un rendez-vous', '00000000-0000-0000-0000-0000001190a1', 'published', null),
  ('00000000-0000-0000-0000-0000001190d2', (select ws from wa), 'Facturer', '00000000-0000-0000-0000-0000001190a1', 'published', null),
  ('00000000-0000-0000-0000-0000001190d3', (select ws from wa), 'Procédure interne', '00000000-0000-0000-0000-0000001190a1', 'published',
   '00000000-0000-0000-0000-0000001190f0'),
  ('00000000-0000-0000-0000-0000001190d4', (select ws from wb), 'Saisir une fiche', '00000000-0000-0000-0000-0000001190a2', 'published', null);
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-0000001190d%';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
select ('00000000-0000-0000-0000-0000001190e' || n)::uuid, ('00000000-0000-0000-0000-0000001190d' || n)::uuid,
       (select workspace_id from public.demos where id = ('00000000-0000-0000-0000-0000001190d' || n)::uuid), 1, '{"steps":[{},{}]}'::jsonb
from unnest(array[1, 2, 3, 4]) n;
update public.demos set current_version_id = ('00000000-0000-0000-0000-0000001190e' || right(id::text, 1))::uuid
 where id::text like '00000000-0000-0000-0000-0000001190d%';
insert into storage.objects (bucket_id, name, metadata) values
  ('media', (select ws from wa)::text || '/00000000-0000-0000-0000-0000001190c1.png', '{"size": 1000}');
insert into public.media_files (id, workspace_id, kind, name, path, mime) values
  ('00000000-0000-0000-0000-0000001190c1', (select ws from wa), 'logo', 'Logo Acme',
   (select ws from wa)::text || '/00000000-0000-0000-0000-0000001190c1.png', 'image/png');

-- État d'avant r119, écrit directement (la page publique ne s'écrit plus depuis l'app)
insert into public.training_centers (workspace_id, slug, draft, public_page, public_page_enabled) values
  ((select ws from wa), 'acme-r119', '{}'::jsonb, jsonb_build_object(
     'title', 'Les démos d''Acme', 'tagline', 'À votre rythme.',
     'logo', (select ws from wa)::text || '/00000000-0000-0000-0000-0000001190c1.png',
     'demos', jsonb_build_array('00000000-0000-0000-0000-0000001190d2', '00000000-0000-0000-0000-0000001190d1'),
     'contact', 'https://acme.example/contact', 'madeWith', false), true),
  ((select ws from wb), 'bravo-r119', '{"title":"Centre Bravo","intro":"Formations"}'::jsonb, jsonb_build_object(
     'title', 'Les démos de Bravo', 'tagline', 'Pour nos clients.', 'demos', 'all', 'contact', 'contact@bravo.example'), true),
  ((select ws from wc), 'charlie-r119', '{"title":"Centre Charlie"}'::jsonb, '{"title":"Brouillon jamais activé"}'::jsonb, false);
update public.training_centers set published = '{"title":"Centre Bravo","intro":"Formations"}'::jsonb, published_at = now()
 where workspace_id = (select ws from wb);
create temp table before as select workspace_id, draft, published, public_page from public.training_centers;
create function pg_temp.open(p_slug text) returns jsonb language sql security definer as $$
  select public.center_open(p_slug);
$$;
create function pg_temp.titles(p jsonb) returns text language sql as $$
  select string_agg(d ->> 'title', ' | ' order by n) from jsonb_array_elements(p -> 'demos') with ordinality as x(d, n);
$$;
create function pg_temp.tc(p_ws uuid) returns public.training_centers language sql as $$
  select * from public.training_centers where workspace_id = p_ws;
$$;

-- ===== Migration =====
select is(public.r119_migrate_public_page((select ws from wa)), 'catalog', 'A : la page devient le Catalogue');
select is(public.r119_migrate_public_page((select ws from wb)), 'reserve', 'B : le centre de formation reste en ligne');
select is(public.r119_migrate_public_page((select ws from wc)), 'unchanged', 'C : page jamais activée, rien ne change');

-- ===== A : chaque champ de la page se retrouve dans le Catalogue =====
select ok((select (t).draft ->> 'kind' = 'demo' and (t).published = (t).draft and not (t).public_page_enabled
                  and (t).access_mode = 'link'
           from (select pg_temp.tc((select ws from wa)) t) x), 'A : Catalogue publié, page publique coupée, accès par lien');
select is((select (pg_temp.tc((select ws from wa))).published ->> 'heroTitle'), 'Les démos d''Acme', 'A : titre → titre de la page');
select is((select (pg_temp.tc((select ws from wa))).published ->> 'heroSubtitle'), 'À votre rythme.', 'A : phrase d''accueil → accroche');
select is((select (pg_temp.tc((select ws from wa))).published -> 'demos'),
  '["00000000-0000-0000-0000-0000001190d2", "00000000-0000-0000-0000-0000001190d1"]'::jsonb, 'A : démos choisies, dans le même ordre');
select is((select (pg_temp.tc((select ws from wa))).published -> 'cta'),
  '{"url": "https://acme.example/contact", "label": "Nous contacter"}'::jsonb, 'A : lien de contact → bouton « Nous contacter »');
select is((select (pg_temp.tc((select ws from wa))).published ->> 'logoMedia'),
  (select ws from wa)::text || '/00000000-0000-0000-0000-0000001190c1.png', 'A : logo de la médiathèque repris (centre sans logo)');
select is((select (pg_temp.tc((select ws from wa))).published -> 'madeWith'), 'false'::jsonb, 'A : « Créé avec TutoClick » masqué, comme avant');
select is((select (pg_temp.tc((select ws from wa))).public_page), (select public_page from before where workspace_id = (select ws from wa)),
  'A : la page publique reste intacte (réserve)');

-- Le visiteur voit la même page, à la même adresse
select is(pg_temp.titles(pg_temp.open('acme-r119')), 'Facturer | Créer un rendez-vous', 'A : /c/acme-r119 montre les mêmes démos, dans l''ordre');
select ok((select o ->> 'status' = 'ok' and o -> 'center' ->> 'kind' = 'demo'
                  and o -> 'center' ->> 'heroTitle' = 'Les démos d''Acme'
                  and o -> 'center' ->> 'logoMedia' like '%1190c1.png'
                  and not (o -> 'center' ->> 'madeWith')::boolean
           from (select pg_temp.open('acme-r119') o) x), 'A : même titre, même logo, même mention');

-- ===== B : le centre de formation n'est pas touché, l'encart est demandé =====
select ok((select (t).published = (b).published and (t).draft = (b).draft and (t).catalog_notice and not (t).public_page_enabled
                  and (t).public_page = (b).public_page
           from (select pg_temp.tc((select ws from wb)) t) x, before b where b.workspace_id = (select ws from wb)),
  'B : brouillon, version en ligne et réserve intacts ; encart « Compris » demandé');
select is(pg_temp.open('bravo-r119') -> 'center' ->> 'kind', 'training', 'B : l''adresse affiche le centre de formation');

-- ===== C : rien ne change =====
select ok((select (t).draft = (b).draft and (t).published is not distinct from (b).published and not (t).catalog_notice
                  and (t).public_page = (b).public_page
           from (select pg_temp.tc((select ws from wc)) t) x, before b where b.workspace_id = (select ws from wc)),
  'C : aucune donnée changée');

-- ===== Relancer la migration ne change plus rien =====
select is(public.r119_migrate_public_page((select ws from wa)), 'unchanged', 'migration rejouée : sans effet');

-- ===== Sécurité =====
-- Un dossier restreint ne sort jamais, même avec « toutes les démos »
update public.training_centers set published = jsonb_set(published, '{demos}', '"all"')
 where workspace_id = (select ws from wa);
select is(pg_temp.titles(pg_temp.open('acme-r119')), 'Créer un rendez-vous | Facturer',
  'démo d''un dossier restreint absente du Catalogue');
select ok(not public.center_draft_valid('{"demos":["pas-un-uuid"]}') and not public.center_draft_valid('{"madeWith":"oui"}')
          and not public.center_draft_valid('{"logoMedia":"https://ailleurs.example/logo.png"}'),
  'brouillon : démos, mention et logo de la médiathèque validés');
select ok(not public.center_draft_valid((select ws from wa),
            jsonb_build_object('logoMedia', (select ws from wb)::text || '/00000000-0000-0000-0000-0000001190c1.png')),
  'logo de la médiathèque d''un autre espace refusé');
-- Encart : seuls les administrateurs le ferment
select pg_temp.login('00000000-0000-0000-0000-0000001190a1');
select throws_ok($$ select public.dismiss_catalog_notice((select ws from wb)) $$, '42501', null, 'encart d''un autre espace : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000001190a2');
select public.dismiss_catalog_notice((select ws from wb));
reset role;
select ok(not (pg_temp.tc((select ws from wb))).catalog_notice, 'B : « Compris » ferme l''encart pour de bon');

select * from finish();
rollback;
