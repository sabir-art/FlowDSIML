-- Tests pgTAP : r107, actions groupées de Mes démos (20261220120000_demos_actions_groupees.sql). Données fictives.
begin;
set search_path = public, extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000002200a1', 'olga-ag@acme.example'),
  ('00000000-0000-0000-0000-0000002200a2', 'eve-ag@acme.example'),
  ('00000000-0000-0000-0000-0000002200a3', 'victor-ag@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002200a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated, anon, service_role;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000002200a2', 'editor'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000002200a3', 'viewer');
-- Dossier « Formation » ouvert, dossier « Interne » restreint (Eve n'y a pas accès)
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-0000002200f1', (select ws from ctx), 'Formation', false),
  ('00000000-0000-0000-0000-0000002200f2', (select ws from ctx), 'Interne', true);
insert into public.demos (id, workspace_id, title, created_by, status, folder_id) values
  ('00000000-0000-0000-0000-0000002200d1', (select ws from ctx), 'CRM', '00000000-0000-0000-0000-0000002200a1', 'published', null),
  ('00000000-0000-0000-0000-0000002200d2', (select ws from ctx), 'Paie', '00000000-0000-0000-0000-0000002200a1', 'draft', null),
  ('00000000-0000-0000-0000-0000002200d3', (select ws from ctx), 'Procédure', '00000000-0000-0000-0000-0000002200a1', 'draft',
   '00000000-0000-0000-0000-0000002200f2');
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000002200e1', '00000000-0000-0000-0000-0000002200d1', (select ws from ctx), 1, '{"steps":[{}]}');
update public.demos set current_version_id = '00000000-0000-0000-0000-0000002200e1'
 where id = '00000000-0000-0000-0000-0000002200d1';
create temp table r (k text primary key, v jsonb);
grant all on r to authenticated;
create function pg_temp.st(p uuid) returns text language sql security definer as $$
  select status::text || case when deleted_at is null then '' else ' supprimée' end from public.demos where id = p;
$$;

-- ===== Éditrice sans accès au dossier restreint : la démo de ce dossier est refusée, les autres faites =====
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
insert into r values ('arch', public.demos_bulk(array[
  '00000000-0000-0000-0000-0000002200d1', '00000000-0000-0000-0000-0000002200d2', '00000000-0000-0000-0000-0000002200d3',
  '00000000-0000-0000-0000-0000002200d9']::uuid[], 'archive'));
select is((select jsonb_array_length(v -> 'done') from r where k = 'arch'), 2, 'archiver : 2 démos faites');
select is((select v -> 'refused' from r where k = 'arch'),
  '[{"id": "00000000-0000-0000-0000-0000002200d3", "reason": "forbidden"}, {"id": "00000000-0000-0000-0000-0000002200d9", "reason": "not_found"}]'::jsonb,
  'archiver : dossier restreint refusé (forbidden), démo inconnue (not_found), sans arrêter les autres');
select is((select v -> 'done' -> 0 ->> 'was' from r where k = 'arch'), 'published', 'le statut d''avant est rendu (annulation)');
reset role;
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d1'), 'archived', 'démo publiée archivée');
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d3'), 'draft', 'démo du dossier restreint inchangée');

-- Annuler l'archivage : la démo publiée redevient publiée (elle a une version), le brouillon reste brouillon
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
select is((public.demos_status_restore(
  '[{"id":"00000000-0000-0000-0000-0000002200d1","status":"published"},{"id":"00000000-0000-0000-0000-0000002200d2","status":"published"}]'::jsonb
) -> 'done')::text <> '[]', true, 'annuler l''archivage');
reset role;
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d1'), 'published', 'annulation : publiée de nouveau');
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d2'), 'draft', 'sans version publiée : brouillon, jamais publiée');

-- Désarchiver : brouillon
update public.demos set status = 'archived' where id = '00000000-0000-0000-0000-0000002200d2';
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
select lives_ok($$select public.demos_bulk(array['00000000-0000-0000-0000-0000002200d2']::uuid[], 'unarchive')$$, 'désarchiver');
reset role;
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d2'), 'draft', 'désarchivée : brouillon');

-- Supprimer (douce) puis annuler : la publication revient telle quelle
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
select lives_ok($$select public.demos_bulk(array['00000000-0000-0000-0000-0000002200d1']::uuid[], 'delete')$$, 'supprimer');
reset role;
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d1'), 'published supprimée', 'suppression douce');
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
select lives_ok($$select public.demos_bulk(array['00000000-0000-0000-0000-0000002200d1']::uuid[], 'restore')$$, 'annuler la suppression');
reset role;
select is(pg_temp.st('00000000-0000-0000-0000-0000002200d1'), 'published', 'annulée : publiée, comme avant');

-- Déplacer : vers « Formation » oui, vers le dossier restreint non
select pg_temp.login('00000000-0000-0000-0000-0000002200a2');
insert into r values ('mv', public.demos_bulk(array['00000000-0000-0000-0000-0000002200d1', '00000000-0000-0000-0000-0000002200d2']::uuid[],
  'move', '00000000-0000-0000-0000-0000002200f2'));
select is((select jsonb_array_length(v -> 'refused') from r where k = 'mv'), 2, 'déplacer vers un dossier restreint : refusé');
select is((public.demos_bulk(array['00000000-0000-0000-0000-0000002200d1']::uuid[], 'move', '00000000-0000-0000-0000-0000002200f1')
  -> 'done' -> 0 ->> 'folder'), null, 'déplacer vers « Formation » : dossier d''avant rendu (annulation)');

-- Lecteur : rien
select pg_temp.login('00000000-0000-0000-0000-0000002200a3');
select is((public.demos_bulk(array['00000000-0000-0000-0000-0000002200d2']::uuid[], 'archive') -> 'refused' -> 0 ->> 'reason'),
  'forbidden', 'lecteur : refusé');

select * from finish();
