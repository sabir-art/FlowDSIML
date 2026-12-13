-- Tests pgTAP : PLAN-01 §1, places de l'espace (membres + invitations en attente) contrôlées à l'envoi et au renvoi,
-- lot refusé en entier ; workspace_usage « invitations » ; workspace_delete_summary réservé aux propriétaires.
begin;
set search_path = public, extensions;
select plan(18);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000336a2', 'adam-plan@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000336a3', 'ines-plan@acme.example', now(), now());
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
-- Espace Free (2 places) : Olga propriétaire ; espace Free bis pour l'envoi groupé ; espace Enterprise (sans limite)
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
create temp table ctx as select (public.create_workspace('Acme Plan')).id as ws,
                                (public.create_workspace('Acme Plan bis')).id as ws2,
                                (public.create_workspace('Acme Plan illimité')).id as ws3;
grant all on ctx to authenticated;
reset role;
update public.workspaces set plan_code = 'enterprise' where id = (select ws3 from ctx);
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000336a2', 'admin');

-- ===== Envoi : 2 membres sur 2 places, l'espace est complet =====
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                    values ((select ws from ctx), 'ines-plan@acme.example', 'viewer', auth.uid()) $$,
  'P0001', 'PLAN_LIMIT:members', 'espace complet : invitation refusée à l''envoi');

-- Un membre retiré libère sa place ; l'invitation la réserve
reset role;
delete from public.members where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000000336a2';
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
select lives_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                   values ((select ws from ctx), 'ines-plan@acme.example', 'viewer', auth.uid()) $$,
  'une place libre : invitation envoyée');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                    values ((select ws from ctx), 'paul-plan@globex.example', 'viewer', auth.uid()) $$,
  'P0001', 'PLAN_LIMIT:members', 'invitation en attente : elle occupe la dernière place');
select is((public.workspace_usage((select ws from ctx)) ->> 'invitations')::int, 1,
  'workspace_usage : 1 invitation en attente');
select is((public.workspace_usage((select ws from ctx)) ->> 'members')::int, 1, 'workspace_usage : 1 membre');

-- Renvoyer une invitation en attente ne prend pas de place en plus (14 jours de plus)
reset role;
select lives_ok($$ update public.invitations set expires_at = now() + interval '14 days'
                   where workspace_id = (select ws from ctx) and email = 'ines-plan@acme.example' $$,
  'renvoi d''une invitation en attente : accepté, espace complet compris');

-- ===== Invitation expirée : place libérée, puis renvoi refusé si l'espace est complet =====
update public.invitations set expires_at = now() - interval '1 day'
  where workspace_id = (select ws from ctx) and email = 'ines-plan@acme.example';
select is((public.workspace_usage((select ws from ctx)) ->> 'invitations')::int, 0,
  'invitation expirée : plus comptée');
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
select lives_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                   values ((select ws from ctx), 'paul-plan@globex.example', 'viewer', auth.uid()) $$,
  'place libérée par l''expiration : nouvelle invitation envoyée');
reset role;
select throws_ok($$ update public.invitations set expires_at = now() + interval '14 days'
                    where workspace_id = (select ws from ctx) and email = 'ines-plan@acme.example' $$,
  'P0001', 'PLAN_LIMIT:members', 'renvoi d''une invitation expirée : refusé, l''espace est complet');

-- ===== Retirer une invitation libère sa place =====
delete from public.invitations where workspace_id = (select ws from ctx) and email = 'paul-plan@globex.example';
select lives_ok($$ update public.invitations set expires_at = now() + interval '14 days'
                   where workspace_id = (select ws from ctx) and email = 'ines-plan@acme.example' $$,
  'invitation retirée : le renvoi de l''invitation expirée reprend la place');

-- ===== Acceptation : l'invitation réservée a sa place =====
create temp table tok as select token from public.invitations
  where email = 'ines-plan@acme.example' and accepted_at is null;
grant all on tok to authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000336a3', 'ines-plan@acme.example');
select is(public.accept_invitation((select token from tok)),
  (select ws from ctx), 'invitation réservée : acceptée, la personne devient membre');
reset role;
select is((select count(*)::int from public.members where workspace_id = (select ws from ctx)), 2,
  '2 membres sur 2 places');

-- ===== Envoi groupé : refusé en entier =====
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
select throws_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                    values ((select ws2 from ctx), 'a-plan@globex.example', 'viewer', auth.uid()),
                           ((select ws2 from ctx), 'b-plan@globex.example', 'viewer', auth.uid()) $$,
  'P0001', 'PLAN_LIMIT:members', '2 adresses pour 1 place : envoi refusé');
reset role;
select is((select count(*)::int from public.invitations where workspace_id = (select ws2 from ctx)), 0,
  'envoi groupé refusé : aucune invitation créée');

-- ===== Sans limite =====
select pg_temp.login('00000000-0000-0000-0000-0000000336a1', 'olga-plan@acme.example');
select lives_ok($$ insert into public.invitations (workspace_id, email, role, invited_by)
                   select (select ws3 from ctx), 'n' || g || '-plan@globex.example', 'viewer', auth.uid()
                   from generate_series(1, 5) g $$,
  'offre sans limite de membres : 5 invitations envoyées');

-- ===== Résumé de « Supprimer l'espace » =====
select is(public.workspace_delete_summary((select ws from ctx)),
  '{"demos": 0, "leads": 0, "media": 0, "members": 2, "learners": 0}'::jsonb,
  'propriétaire : démos, leads, membres, apprenants, médiathèque');
reset role;
update public.members set role = 'admin' where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000000336a3';
select pg_temp.login('00000000-0000-0000-0000-0000000336a3', 'ines-plan@acme.example');
select throws_ok($$ select public.workspace_delete_summary((select ws from ctx)) $$,
  '42501', null, 'administrateur non propriétaire : résumé refusé');
reset role;
select ok(not has_function_privilege('anon', 'public.workspace_delete_summary(uuid)', 'execute'),
  'résumé de suppression : interdit aux visiteurs anonymes');

select * from finish();
rollback;
