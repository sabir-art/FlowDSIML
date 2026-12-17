-- Tests pgTAP : AGENT-01 §1 quater, usages d'une variable de l'espace (variable_usage). Démos lisibles nommées,
-- démos d'un dossier restreint comptées sans titre, membres seulement.
begin;
set search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000419a1', 'admin-var@acme.example'),
  ('00000000-0000-0000-0000-0000000419a2', 'editrice-var@acme.example'),
  ('00000000-0000-0000-0000-0000000419a3', 'inconnu-var@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000419a1');
create temp table ctx as select (public.create_workspace('Acme variables')).id as ws;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000419a2', 'editor');
insert into public.folders (id, workspace_id, name) values
  ('00000000-0000-0000-0000-0000000419f1', (select ws from ctx), 'RH');
-- d1 « Démo CRM » : 3 usages (dont un avec valeur par défaut) ; d2 « Accueil » : 1 ; d3 dans le dossier RH : 2 ;
-- d4 supprimée : ignorée ; d5 : une autre variable seulement
insert into public.demos (id, workspace_id, folder_id, title, deleted_at) values
  ('00000000-0000-0000-0000-0000000419d1', (select ws from ctx), null, 'Démo CRM', null),
  ('00000000-0000-0000-0000-0000000419d2', (select ws from ctx), null, 'Accueil', null),
  ('00000000-0000-0000-0000-0000000419d3', (select ws from ctx), '00000000-0000-0000-0000-0000000419f1', 'Paie', null),
  ('00000000-0000-0000-0000-0000000419d4', (select ws from ctx), null, 'Ancienne', now()),
  ('00000000-0000-0000-0000-0000000419d5', (select ws from ctx), null, 'Autre', null);
insert into public.steps (id, demo_id, workspace_id, position, title, body) values
  ('00000000-0000-0000-0000-0000000419b1', '00000000-0000-0000-0000-0000000419d1', (select ws from ctx), 0,
   'Bienvenue chez {{company}}', '{{ company }} et {{company|votre équipe}}'),
  ('00000000-0000-0000-0000-0000000419b2', '00000000-0000-0000-0000-0000000419d2', (select ws from ctx), 0,
   'Accueil', 'Bonjour {{first_name}}'),
  ('00000000-0000-0000-0000-0000000419b3', '00000000-0000-0000-0000-0000000419d3', (select ws from ctx), 0,
   '{{company}}', '{{company}}'),
  ('00000000-0000-0000-0000-0000000419b4', '00000000-0000-0000-0000-0000000419d4', (select ws from ctx), 0,
   '{{company}}', ''),
  ('00000000-0000-0000-0000-0000000419b5', '00000000-0000-0000-0000-0000000419d5', (select ws from ctx), 0,
   '{{companyx}} {{company_size}}', '');
insert into public.hotspots (demo_id, workspace_id, step_id, x, y, w, h, title, body) values
  ('00000000-0000-0000-0000-0000000419d2', (select ws from ctx), '00000000-0000-0000-0000-0000000419b2',
   0.1, 0.1, 0.1, 0.1, 'Chez {{company}}', '');
select pg_temp.login('00000000-0000-0000-0000-0000000419a1');
select public.set_folder_access('00000000-0000-0000-0000-0000000419f1', true, '{}');

-- Administratrice : voit tout, titres compris
select results_eq(
  $$ select title, uses, hidden from public.variable_usage((select ws from ctx), 'company') $$,
  $$ values ('Accueil'::text, 1, 0), ('Démo CRM', 3, 0), ('Paie', 2, 0) $$,
  'administratrice : 3 démos nommées, usages par démo (démo supprimée ignorée, autres clés non comptées)');

-- Éditrice hors du dossier restreint : la démo « Paie » est comptée sans titre
select pg_temp.login('00000000-0000-0000-0000-0000000419a2');
select results_eq(
  $$ select demo_id is null, title, uses, hidden from public.variable_usage((select ws from ctx), 'company') $$,
  $$ values (false, 'Accueil'::text, 1, 0), (false, 'Démo CRM', 3, 0), (true, null, 2, 1) $$,
  'éditrice : démo du dossier restreint comptée sans identifiant ni titre');
select is((select count(*)::int from public.variable_usage((select ws from ctx), 'first_name')), 1,
  'autre variable : une démo');
select is((select count(*)::int from public.variable_usage((select ws from ctx), 'job_title')), 0,
  'variable inutilisée : aucune ligne');
select is((select count(*)::int from public.variable_usage((select ws from ctx), 'Company')), 0,
  'clé hors format : aucune ligne');
select is((select count(*)::int from public.variable_usage((select ws from ctx), 'a.*')), 0,
  'clé hors format (motif) : aucune ligne');

-- Non-membre : rien
select pg_temp.login('00000000-0000-0000-0000-0000000419a3');
select is((select count(*)::int from public.variable_usage((select ws from ctx), 'company')), 0,
  'non-membre : aucune ligne');

-- Anonyme : pas de droit d'exécution
reset role;
select ok(not has_function_privilege('anon', 'public.variable_usage(uuid, text)', 'execute'),
  'anonyme : pas d''exécution');

select * from finish();
rollback;
