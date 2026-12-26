-- Tests pgTAP : exactement un propriétaire par espace, donné par transfer_ownership seulement (AD-09, suite).
begin;
set search_path = public, extensions;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000002611a1', 'alice-up@acme.example'),
  ('00000000-0000-0000-0000-0000002611a2', 'chloe-up@acme.example'),
  ('00000000-0000-0000-0000-0000002611a3', 'bruno-up@acme.example'),
  ('00000000-0000-0000-0000-0000002611a4', 'nina-up@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email',
    (select split_part(e, '|', 2) from unnest(array[
      '00000000-0000-0000-0000-0000002611a4|nina-up@acme.example']) e where split_part(e, '|', 1) = uid::text))::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002611a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated;
reset role;
select pass('créer un espace : la première personne en est propriétaire');
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000002611a2', 'admin'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000002611a3', 'editor');
create function pg_temp.owners() returns text language sql security definer as $$
  select string_agg(split_part(u.email, '-', 1), ' ' order by u.email)
  from public.members m join auth.users u on u.id = m.user_id
  where m.workspace_id = (select ws from ctx) and m.role = 'owner';
$$;

-- ===== Appel direct : refusé, même au propriétaire =====
select pg_temp.login('00000000-0000-0000-0000-0000002611a1');
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a2' $$, 'P0001', 'OWNER_ONLY_BY_TRANSFER',
  'propriétaire, appel direct vers un administrateur : refusé');
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a3' $$, 'P0001', 'OWNER_ONLY_BY_TRANSFER',
  'propriétaire, appel direct vers un éditeur : refusé');
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx) $$,
  'P0001', 'OWNER_ONLY_BY_TRANSFER', 'propriétaire, toute l’équipe d’un coup : refusé');
select throws_ok($$ update public.members set role = 'admin' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a1' $$, 'P0001', 'Le workspace doit garder au moins un owner',
  'propriétaire : ne se retire pas le rôle sans successeur');
select throws_ok($$ delete from public.members where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a1' $$, 'P0001', 'Le workspace doit garder au moins un owner',
  'propriétaire : ne quitte pas l’espace');
select pg_temp.login('00000000-0000-0000-0000-0000002611a2');
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a2' $$, 'P0001', null, 'administrateur, pour lui-même : refusé');
reset role;
select is(pg_temp.owners(), 'alice', 'après les refus : un propriétaire, le même');

-- ===== La règle vaut aussi sans session (fonctions internes, serveur) =====
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a2' $$, 'P0001', 'OWNER_ONLY_BY_TRANSFER', 'serveur : pas deux propriétaires');
select throws_ok($$ insert into public.members (workspace_id, user_id, role)
  values ((select ws from ctx), '00000000-0000-0000-0000-0000002611a4', 'owner') $$, 'P0001', 'OWNER_ONLY_BY_TRANSFER',
  'serveur : pas de second propriétaire ajouté');
select throws_ok($$ update public.members set role = 'viewer' where workspace_id = (select ws from ctx) $$,
  'P0001', 'Le workspace doit garder au moins un owner', 'serveur : pas zéro propriétaire');
select throws_ok($$ delete from public.members where workspace_id = (select ws from ctx) $$,
  'P0001', 'Le workspace doit garder au moins un owner', 'serveur : le propriétaire ne disparaît pas');

-- ===== Invitations =====
select pg_temp.login('00000000-0000-0000-0000-0000002611a1');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, invited_by) values ((select ws from ctx),
  'nina-up@acme.example', 'owner', '00000000-0000-0000-0000-0000002611a1') $$, '42501', null,
  'inviter comme propriétaire : refusé, même au propriétaire');
select lives_ok($$ insert into public.invitations (workspace_id, email, role, invited_by) values ((select ws from ctx),
  'paul-up@acme.example', 'admin', '00000000-0000-0000-0000-0000002611a1') $$, 'inviter comme administrateur : toujours possible');
reset role;
-- Ancienne invitation Propriétaire encore en attente
insert into public.invitations (id, token, workspace_id, email, role, invited_by) values
  ('00000000-0000-0000-0000-0000002611b1', '00000000-0000-0000-0000-0000002611c1', (select ws from ctx),
   'nina-up@acme.example', 'owner', '00000000-0000-0000-0000-0000002611a1');
select pg_temp.login('00000000-0000-0000-0000-0000002611a4');
select throws_ok($$ select public.accept_invitation('00000000-0000-0000-0000-0000002611c1') $$, 'P0001',
  'Seul un owner peut attribuer le rôle owner', 'ancienne invitation Propriétaire : ne crée pas un second propriétaire');
select pg_temp.login('00000000-0000-0000-0000-0000002611a1');
select lives_ok($$ select public.set_invitation_role('00000000-0000-0000-0000-0000002611b1', 'editor') $$,
  'le propriétaire change le rôle de cette invitation');
select pg_temp.login('00000000-0000-0000-0000-0000002611a4');
select lives_ok($$ select public.accept_invitation('00000000-0000-0000-0000-0000002611c1') $$, 'elle est alors acceptée');

-- ===== Transfert et vie courante =====
select pg_temp.login('00000000-0000-0000-0000-0000002611a1');
select lives_ok($$ select public.transfer_ownership((select ws from ctx), '00000000-0000-0000-0000-0000002611a2') $$,
  'transfert : toujours possible');
select is(pg_temp.owners(), 'chloe', 'après le transfert : un propriétaire, le nouveau');
select pg_temp.login('00000000-0000-0000-0000-0000002611a2');
select throws_ok($$ update public.members set role = 'owner' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a1' $$, 'P0001', 'OWNER_ONLY_BY_TRANSFER',
  'après un transfert, dans la même transaction : l’appel direct reste refusé');
select lives_ok($$ update public.members set role = 'viewer' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000002611a3' $$, 'les autres rôles se changent comme avant');
select lives_ok($$ delete from public.workspaces where id = (select ws from ctx) $$, 'supprimer l’espace : toujours possible');
reset role;
select is((select count(*)::int from public.members where workspace_id = (select ws from ctx)), 0,
  'ses membres partent avec lui');

select * from finish();
rollback;
