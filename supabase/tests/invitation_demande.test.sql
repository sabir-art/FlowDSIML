-- Tests pgTAP : INVITE-01 §3, « Demander une nouvelle invitation » (lien expiré ou retiré).
begin;
set search_path = public, extensions;
select plan(18);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000331a1', 'olga-dm@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000331a2', 'paul-dm@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000331a3', 'eve-dm@acme.example', now(), now());
insert into public.profiles (id, full_name) values
  ('00000000-0000-0000-0000-0000000331a1', 'Olga Marie Exemple')
  on conflict (id) do update set full_name = excluded.full_name;
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.anon(ip text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.headers', json_build_object('x-forwarded-for', '10.0.0.1, ' || ip)::text, true);
  execute 'set local role anon';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000331a1', 'olga-dm@acme.example');
create temp table ctx as select (public.create_workspace('Acme Demandes')).id as ws;
grant all on ctx to authenticated, anon;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000331a2', 'admin'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000000331a3', 'editor');
-- offre enterprise : ce test ne porte pas sur les places (PLAN-01 §1.3)
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.invitations (id, workspace_id, email, role, invited_by, token, expires_at, accepted_at) values
  -- expirée, invitée par Olga (propriétaire)
  ('00000000-0000-0000-0000-0000000331b1', (select ws from ctx), 'camille-dm@acme.example', 'editor',
   '00000000-0000-0000-0000-0000000331a1', '00000000-0000-4000-8000-0000000331c1', now() - interval '1 day', null),
  -- en cours : pas de demande possible
  ('00000000-0000-0000-0000-0000000331b2', (select ws from ctx), 'jean-dm@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000331a1', '00000000-0000-4000-8000-0000000331c2', now() + interval '10 days', null),
  -- expirée, invitée par Eve (éditrice, donc ni propriétaire ni admin)
  ('00000000-0000-0000-0000-0000000331b3', (select ws from ctx), 'nina-dm@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000331a3', '00000000-0000-4000-8000-0000000331c3', now() - interval '2 days', null),
  -- retirée ensuite par un admin (cas b)
  ('00000000-0000-0000-0000-0000000331b4', (select ws from ctx), 'remi-dm@acme.example', 'viewer',
   '00000000-0000-0000-0000-0000000331a1', '00000000-0000-4000-8000-0000000331c4', now() + interval '10 days', null);
delete from public.invitations where id = '00000000-0000-0000-0000-0000000331b4';

-- Demande sur un lien expiré : la personne qui avait invité est prévenue, elle seule
select pg_temp.anon('203.0.113.7');
select is((public.request_invitation('00000000-0000-4000-8000-0000000331c1') ->> 'already')::boolean, false,
          'lien expiré : demande envoyée');
select is(public.request_invitation('00000000-0000-4000-8000-0000000331c1') ->> 'inviter', 'Olga E.',
          'seconde demande : « Prénom I. » de la personne qui a invité');
select is((public.request_invitation('00000000-0000-4000-8000-0000000331c1') ->> 'already')::boolean, true,
          'moins de 24 h : déjà demandée, rien de neuf');
reset role;
select is((select count(*)::int from public.notifications where kind = 'invite_request'
            and user_id = '00000000-0000-0000-0000-0000000331a1'), 1, 'une seule notification pour Olga');
select is((select count(*)::int from public.notifications where kind = 'invite_request'
            and user_id <> '00000000-0000-0000-0000-0000000331a1'), 0, 'personne d''autre n''est prévenu');
select is((select data ->> 'email' from public.notifications where kind = 'invite_request' limit 1),
          'c••••@acme.example', 'la notification porte l''adresse masquée');
select ok((select data::text from public.notifications where kind = 'invite_request' limit 1) !~ 'camille-dm@',
          'aucune adresse complète dans la notification');
select is((select ip from public.invitation_requests where token = '00000000-0000-4000-8000-0000000331c1'),
          '203.0.113.7', 'journal : dernière valeur de x-forwarded-for');

-- invitation_status : la page s'ouvre sur la confirmation
select pg_temp.anon('203.0.113.7');
select ok(public.invitation_status('00000000-0000-4000-8000-0000000331c1') ? 'requested_at',
          'statut : requested_at après une demande');
select ok(not (public.invitation_status('00000000-0000-4000-8000-0000000331c3') ? 'requested_at'),
          'statut : pas de requested_at sans demande');

-- Invitant ni propriétaire ni admin : tous les propriétaires et admins sont prévenus
select is((public.request_invitation('00000000-0000-4000-8000-0000000331c3') ->> 'already')::boolean, false,
          'invitée par une éditrice : demande envoyée');
reset role;
select is((select array_agg(user_id order by user_id)::text from public.notifications
            where kind = 'invite_request' and data ->> 'token' = '00000000-0000-4000-8000-0000000331c3'),
          '{00000000-0000-0000-0000-0000000331a1,00000000-0000-0000-0000-0000000331a2}',
          'propriétaire et admin prévenus, pas l''éditrice');

-- Lien retiré (cas b) : demande possible
select pg_temp.anon('203.0.113.7');
select is((public.request_invitation('00000000-0000-4000-8000-0000000331c4') ->> 'already')::boolean, false,
          'lien retiré : demande envoyée');

-- Invitation en cours, jeton inconnu ou mal formé : refusé, sans détail
select throws_ok($$ select public.request_invitation('00000000-0000-4000-8000-0000000331c2') $$,
                 'P0001', 'INVITE_NOT_REQUESTABLE', 'invitation en cours : pas de demande');
select throws_ok($$ select public.request_invitation('00000000-0000-4000-8000-0000000331ff') $$,
                 'P0001', 'INVITE_NOT_REQUESTABLE', 'jeton inconnu : refusé');
select throws_ok($$ select public.request_invitation('pas-un-jeton') $$,
                 'P0001', 'INVITE_NOT_REQUESTABLE', 'jeton mal formé : même refus');

-- Au plus 5 demandes par IP et par heure : 3 faites, 2 de plus passent, la 6e est refusée
reset role;
insert into public.invitation_requests (token, workspace_id, email, ip)
select gen_random_uuid(), (select ws from ctx), 'x@acme.example', '203.0.113.7' from generate_series(1, 2);
update public.invitations set expires_at = now() - interval '1 day' where id = '00000000-0000-0000-0000-0000000331b2';
select pg_temp.anon('203.0.113.7');
select throws_ok($$ select public.request_invitation('00000000-0000-4000-8000-0000000331c2') $$,
                 'P0001', 'INVITE_REQUEST_RATE_LIMIT', '6e demande depuis la même IP : refusée');

-- Le journal n'est lisible par personne côté client
select pg_temp.login('00000000-0000-0000-0000-0000000331a1', 'olga-dm@acme.example');
select throws_ok($$ select count(*) from public.invitation_requests $$, '42501', null,
                 'journal : aucun accès direct, même pour un propriétaire');

select * from finish();
rollback;
