-- Tests pgTAP : INVITE-01 lot A, état d'un lien d'invitation et adresse masquée.
begin;
set search_path = public, extensions;
select plan(22);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000330a1', 'olga-st@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000330a2', 'camille-st@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000330a3', 'autre-st@ailleurs.example', now(), now());
insert into public.profiles (id, full_name) values
  ('00000000-0000-0000-0000-0000000330a1', 'Olga Marie Exemple')
  on conflict (id) do update set full_name = excluded.full_name;
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  execute 'set local role anon';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000330a1', 'olga-st@acme.example');
create temp table ctx as select (public.create_workspace('Acme Formation')).id as ws;
grant all on ctx to authenticated, anon;
reset role;
-- offre enterprise : ce test ne porte pas sur les places (PLAN-01 §1.3)
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.invitations (id, workspace_id, email, role, invited_by, token, expires_at, accepted_at) values
  ('00000000-0000-0000-0000-0000000330b1', (select ws from ctx), 'camille-st@acme.example', 'editor',
   '00000000-0000-0000-0000-0000000330a1', '00000000-0000-4000-8000-0000000330c1', now() + interval '10 days', null),
  ('00000000-0000-0000-0000-0000000330b2', (select ws from ctx), 'jean-st@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000330a1', '00000000-0000-4000-8000-0000000330c2', now() - interval '1 day', null),
  ('00000000-0000-0000-0000-0000000330b3', (select ws from ctx), 'nina-st@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000330a1', '00000000-0000-4000-8000-0000000330c3', now() + interval '10 days', now()),
  ('00000000-0000-0000-0000-0000000330b4', (select ws from ctx), 'remi-st@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000330a1', '00000000-0000-4000-8000-0000000330c4', now() + interval '10 days', null),
  ('00000000-0000-0000-0000-0000000330b5', (select ws from ctx), 'lea-st@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000330a1', '00000000-0000-4000-8000-0000000330c5', now() + interval '10 days', null);

-- Masquage et nom court
select is(private.mask_email('camille.martin@acme.example'), 'c••••@acme.example', 'adresse masquée : 1re lettre et domaine');
select is(private.short_name('Olga Marie Exemple'), 'Olga E.', 'nom court : prénom et initiale du dernier mot');
select is(private.short_name('  '), null, 'nom vide : rien');

-- Jeton mal formé et inconnu : même réponse, sans détail
select pg_temp.anon();
select is(public.invitation_status('pas-un-jeton'), '{"state": "invalid"}'::jsonb, 'jeton mal formé : invalid seul');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330ff'), '{"state": "invalid"}'::jsonb,
          'jeton inconnu : même réponse que mal formé');

-- En attente, visiteur non connecté : espace, « Olga E. », adresse masquée
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'state', 'pending', 'en attente');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'inviter', 'Olga E.', 'invitant : Olga E.');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'email', 'c••••@acme.example',
          'adresse invitée masquée');
select ok(public.invitation_status('00000000-0000-4000-8000-0000000330c1')::text !~ 'camille-st@',
          'aucune adresse complète dans la réponse');

-- Expirée
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c2') ->> 'state', 'expired', 'expirée');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c2') ->> 'workspace', 'Acme Formation',
          'expirée : nom de l’espace');

-- Acceptée
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c3') ->> 'state', 'accepted', 'déjà acceptée');

-- Mauvais compte connecté : les deux adresses masquées
select pg_temp.login('00000000-0000-0000-0000-0000000330a3', 'autre-st@ailleurs.example');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'state', 'wrong_account',
          'autre compte connecté : wrong_account');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'me', 'a••••@ailleurs.example',
          'adresse du compte connecté masquée');
-- Bon compte connecté : en attente
select pg_temp.login('00000000-0000-0000-0000-0000000330a2', 'camille-st@acme.example');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c1') ->> 'state', 'pending',
          'bon compte connecté : en attente');

-- Retirée par un admin (suppression) : cas b
reset role;
delete from public.invitations where id = '00000000-0000-0000-0000-0000000330b4';
select pg_temp.anon();
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c4') ->> 'state', 'revoked', 'retirée : revoked');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c4') ->> 'inviter', 'Olga E.',
          'retirée : nom court de l’invitant');

-- Renvoyée avec un nouveau jeton : l'ancien lien est « remplacé » (cas e′), le nouveau est en attente
reset role;
update public.invitations set token = '00000000-0000-4000-8000-0000000330d5', sent_at = now()
 where id = '00000000-0000-0000-0000-0000000330b5';
select pg_temp.anon();
select is(public.invitation_status('00000000-0000-4000-8000-0000000330c5') ->> 'state', 'replaced', 'ancien lien : replaced');
select is(public.invitation_status('00000000-0000-4000-8000-0000000330d5') ->> 'state', 'pending', 'nouveau lien : pending');

-- La table des traces n'est lisible par personne côté client
select pg_temp.login('00000000-0000-0000-0000-0000000330a1', 'olga-st@acme.example');
select throws_ok($$ select count(*) from public.invitation_tombstones $$, '42501', null,
                 'traces : aucun accès direct, même pour un propriétaire');

-- get_invitation : plus d'adresse complète
select pg_temp.anon();
select is((select email from public.get_invitation('00000000-0000-4000-8000-0000000330c1')), 'c••••@acme.example',
          'get_invitation : adresse masquée');

-- Une invitation acceptée puis retirée de la table ne laisse pas de trace « retirée »
reset role;
delete from public.invitations where id = '00000000-0000-0000-0000-0000000330b3';
select is((select count(*)::int from public.invitation_tombstones where token = '00000000-0000-4000-8000-0000000330c3'), 0,
          'acceptée puis supprimée : aucune trace « retirée »');

select * from finish();
rollback;
