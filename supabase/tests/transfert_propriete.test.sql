-- Tests pgTAP : transfert de la propriété d'un espace (AD-09).
begin;
set search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000002609a1', 'alice-tp@acme.example'),
  ('00000000-0000-0000-0000-0000002609a2', 'chloe-tp@acme.example'),
  ('00000000-0000-0000-0000-0000002609a3', 'bruno-tp@acme.example'),
  ('00000000-0000-0000-0000-0000002609a4', 'lea-tp@acme.example'),
  ('00000000-0000-0000-0000-0000002609a5', 'autre-tp@autre.example'),
  ('00000000-0000-0000-0000-0000002609a6', 'adam-tp@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002609a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000002609a5');
create temp table ctx2 as select (public.create_workspace('Autre')).id as ws;
grant all on ctx2 to authenticated;
reset role;
-- Offre et abonnement distinctifs, pour vérifier qu'ils ne bougent pas
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
update public.subscriptions set plan_code = 'enterprise', status = 'past_due', provider = 'essai',
  provider_ref = 'ref-fictive', current_period_end = '2027-01-15T00:00:00Z' where workspace_id = (select ws from ctx);
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000002609a2', 'admin'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000002609a3', 'editor'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000002609a4', 'viewer'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000002609a6', 'admin');
create temp table avant as
  select to_jsonb(s) as abonnement, w.plan_code from public.subscriptions s
  join public.workspaces w on w.id = s.workspace_id where w.id = (select ws from ctx);
create function pg_temp.roles() returns text language sql as $$
  select string_agg(split_part(u.email, '-', 1) || '=' || m.role, ' ' order by u.email)
  from public.members m join auth.users u on u.id = m.user_id where m.workspace_id = (select ws from ctx);
$$;

-- ===== Droits de la fonction =====
select ok(not has_function_privilege('anon', 'public.transfer_ownership(uuid, uuid)', 'execute'),
  'pas pour un visiteur');
select ok(has_function_privilege('authenticated', 'public.transfer_ownership(uuid, uuid)', 'execute'),
  'appelable par un membre connecté');
select ok((select prosecdef and 'search_path=""' = any(proconfig) from pg_proc
  where oid = 'public.transfer_ownership(uuid, uuid)'::regprocedure), 'security definer, search_path fixé');

-- ===== Appelants refusés =====
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, '42501', null, 'sans session : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000002609a2');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, '42501', null, 'administrateur, pour lui-même : refusé');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a6') $$, '42501', null, 'administrateur, pour un autre administrateur : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000002609a3');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, '42501', null, 'éditeur : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000002609a4');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, '42501', null, 'lecteur : refusé');
select pg_temp.login('00000000-0000-0000-0000-0000002609a5');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, '42501', null, 'non-membre, propriétaire d’un autre espace : refusé');
select throws_ok($$ select public.transfer_ownership('00000000-0000-0000-0000-0000002609ff', '00000000-0000-0000-0000-0000002609a2') $$, '42501', null,
  'espace inconnu : même refus');

-- ===== Cibles refusées =====
select pg_temp.login('00000000-0000-0000-0000-0000002609a1');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a3') $$, 'P0001', 'TRANSFER_TARGET_NOT_ADMIN', 'cible éditrice : refusée');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a4') $$, 'P0001', 'TRANSFER_TARGET_NOT_ADMIN', 'cible lectrice : refusée');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a5') $$, 'P0001', 'TRANSFER_TARGET_NOT_ADMIN', 'cible hors de l’espace : refusée');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a1') $$, 'P0001', 'TRANSFER_TARGET_NOT_ADMIN', 'soi-même : refusé');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), null) $$,
  'P0001', 'TRANSFER_TARGET_NOT_ADMIN', 'sans cible : refusé');
reset role;
select is(pg_temp.roles(), 'adam=admin alice=owner bruno=editor chloe=admin lea=viewer', 'après les refus : aucun rôle changé');

-- ===== Transfert =====
select pg_temp.login('00000000-0000-0000-0000-0000002609a1');
select lives_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a2') $$, 'propriétaire vers une administratrice');
reset role;
select is(pg_temp.roles(), 'adam=admin alice=admin bruno=editor chloe=owner lea=viewer',
  'les deux rôles changent ensemble, les autres restent');
select is((select plan_code from public.workspaces where id = (select ws from ctx)), (select plan_code from avant),
  'l’offre de l’espace est la même');
select is((select to_jsonb(s) from public.subscriptions s where workspace_id = (select ws from ctx)),
  (select abonnement from avant), 'l’abonnement est identique, champ par champ');

-- ===== Après =====
select pg_temp.login('00000000-0000-0000-0000-0000002609a1');
select throws_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a6') $$, '42501', null, 'ancienne propriétaire : ne transfère plus');
delete from public.workspaces where id = (select ws from ctx);
reset role;
select is((select count(*)::int from public.workspaces where id = (select ws from ctx)), 1,
  'ancienne propriétaire : ne supprime plus l’espace');
select pg_temp.login('00000000-0000-0000-0000-0000002609a2');
select lives_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002609a1') $$, 'nouvelle propriétaire : peut transférer à son tour');
reset role;
select is(pg_temp.roles(), 'adam=admin alice=owner bruno=editor chloe=admin lea=viewer', 'retour à la situation de départ');

select * from finish();
rollback;
