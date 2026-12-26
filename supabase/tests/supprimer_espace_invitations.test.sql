-- Tests pgTAP : supprimer un espace qui a des invitations en attente.
begin;
set search_path = public, extensions;
select plan(5);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000002612a1', 'alice-si@acme.example');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000002612a1', true),
  set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000002612a1"}', true);
create temp table ctx as select (public.create_workspace('Acme')).id as ws;
grant all on ctx to authenticated;
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.invitations (token, workspace_id, email, role, invited_by) values
  ('00000000-0000-0000-0000-0000002612c1', (select ws from ctx), 'nina-si@acme.example', 'editor', '00000000-0000-0000-0000-0000002612a1'),
  ('00000000-0000-0000-0000-0000002612c2', (select ws from ctx), 'paul-si@acme.example', 'viewer', '00000000-0000-0000-0000-0000002612a1');
set local role authenticated;
delete from public.invitations where email = 'nina-si@acme.example';
reset role;
select is((select reason from public.invitation_tombstones where token = '00000000-0000-0000-0000-0000002612c1'), 'revoked',
  'retirer une invitation : trace gardée, comme avant');
set local role authenticated;
select lives_ok($$ delete from public.workspaces where id = (select ws from ctx) $$, 'supprimer l’espace avec une invitation en attente');
reset role;
select is((select count(*)::int from public.workspaces where id = (select ws from ctx)), 0, 'l’espace est supprimé');
select is((select count(*)::int from public.invitations where workspace_id = (select ws from ctx)), 0, 'ses invitations aussi');
select is((select count(*)::int from public.invitation_tombstones where workspace_id = (select ws from ctx)), 0, 'aucune trace restante');

select * from finish();
rollback;
