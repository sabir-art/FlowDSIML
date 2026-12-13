-- Tests pgTAP : INVITE-01 §7 (lot C), renvoi d'une invitation par un admin et « Pas envoyée ».
begin;
set search_path = public, extensions;
select plan(20);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000332a2', 'eve-rv@acme.example', now(), now());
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
  perform set_config('request.headers', '{"x-forwarded-for": "198.51.100.4"}', true);
  execute 'set local role anon';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
create temp table ctx as select (public.create_workspace('Acme Renvois')).id as ws;
grant all on ctx to authenticated, anon;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000332a2', 'editor');
-- offre enterprise : ce test ne porte pas sur les places (PLAN-01 §1.3)
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
insert into public.invitations (id, workspace_id, email, role, invited_by, token, expires_at, sent_at) values
  ('00000000-0000-0000-0000-0000000332b1', (select ws from ctx), 'camille-rv@acme.example', 'editor',
   '00000000-0000-0000-0000-0000000332a1', '00000000-0000-4000-8000-0000000332c1', now() - interval '1 day',
   now() - interval '15 days'),
  ('00000000-0000-0000-0000-0000000332b2', (select ws from ctx), 'remi-rv@acme.example', 'admin',
   '00000000-0000-0000-0000-0000000332a1', '00000000-0000-4000-8000-0000000332c2', now() + interval '5 days',
   now());
-- Rémi : invitation retirée par un admin (cas b), rôle Admin gardé dans la trace
delete from public.invitations where id = '00000000-0000-0000-0000-0000000332b2';

-- Camille demande une nouvelle invitation (lien expiré)
select pg_temp.anon();
select is((public.request_invitation('00000000-0000-4000-8000-0000000332c1') ->> 'already')::boolean, false,
          'demande envoyée');
reset role;
select is((select data ->> 'workspace' from public.notifications where kind = 'invite_request'
            and data ->> 'token' = '00000000-0000-4000-8000-0000000332c1'), 'Acme Renvois',
          'la notification porte le nom de l''espace');

-- L'admin voit la demande en attente (« Demande reçue »)
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
select is((select count(*)::int from public.invitation_requests_pending((select ws from ctx))
            where email = 'camille-rv@acme.example'), 1, 'demande en attente visible de l''admin');

-- Un éditeur ne renvoie pas et ne voit pas les demandes
select pg_temp.login('00000000-0000-0000-0000-0000000332a2', 'eve-rv@acme.example');
select throws_ok($$ select public.resend_invitation('00000000-0000-4000-8000-0000000332c1') $$,
                 'P0001', 'FORBIDDEN', 'éditeur : renvoi refusé');
select is((select count(*)::int from public.invitation_requests_pending((select ws from ctx))), 0,
          'éditeur : aucune demande visible');

-- Renvoi par l'admin : nouveau lien, 14 jours, rôle conservé, demande close
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
select is(public.resend_invitation('00000000-0000-4000-8000-0000000332c1') ->> 'role', 'editor',
          'renvoi : rôle conservé');
reset role;
select ok((select token from public.invitations where id = '00000000-0000-0000-0000-0000000332b1')
          <> '00000000-0000-4000-8000-0000000332c1', 'renvoi : nouveau lien');
select ok((select expires_at from public.invitations where id = '00000000-0000-0000-0000-0000000332b1')
          between now() + interval '13 days 23 hours' and now() + interval '14 days 1 minute',
          'renvoi : expiration à 14 jours');
select is((select sent_at from public.invitations where id = '00000000-0000-0000-0000-0000000332b1'), null,
          'renvoi : prêt pour l''envoi de l''e-mail (invite-email)');
select is((select count(*)::int from public.invitation_requests where email = 'camille-rv@acme.example'
            and handled_at is null), 0, 'renvoi : demande close');
select is((select count(*)::int from public.notifications where kind = 'invite_request'
            and data ->> 'token' = '00000000-0000-4000-8000-0000000332c1' and read_at is null), 0,
          'renvoi : notification de la demande lue');
select pg_temp.anon();
select is(public.invitation_status('00000000-0000-4000-8000-0000000332c1') ->> 'state', 'replaced',
          'l''ancien lien mène au cas e′');

-- Un renvoi par heure
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
select throws_ok($$ select public.resend_invitation((select token from public.invitations
                    where id = '00000000-0000-0000-0000-0000000332b1')) $$,
                 'P0001', 'INVITE_RESEND_LIMIT', 'second renvoi dans l''heure : refusé');

-- Lien retiré (cas b) : l'invitation est recréée au rôle d'origine
select is(public.resend_invitation('00000000-0000-4000-8000-0000000332c2') ->> 'role', 'admin',
          'lien retiré : invitation recréée au même rôle');
reset role;
select is((select count(*)::int from public.invitations where email = 'remi-rv@acme.example'
            and accepted_at is null), 1, 'lien retiré : une seule invitation en attente');

-- Jeton inconnu
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
select throws_ok($$ select public.resend_invitation('00000000-0000-4000-8000-0000000332ff') $$,
                 'P0001', 'INVITE_NOT_FOUND', 'jeton inconnu : refusé');

-- « Pas envoyée » : la raison est gardée, puis effacée au prochain envoi réussi
reset role;
update public.invitations set sent_at = now() where id = '00000000-0000-0000-0000-0000000332b1';
select public.invite_send_failed('00000000-0000-0000-0000-0000000332b1', 'unavailable');
select is((select send_error from public.invitations where id = '00000000-0000-0000-0000-0000000332b1'),
          'unavailable', 'échec d''envoi : raison gardée');
update public.invitations set sent_at = now() where id = '00000000-0000-0000-0000-0000000332b1';
select is((select send_error from public.invitations where id = '00000000-0000-0000-0000-0000000332b1'), null,
          'envoi réussi : raison effacée');
select pg_temp.login('00000000-0000-0000-0000-0000000332a1', 'olga-rv@acme.example');
select throws_ok($$ select public.invite_send_failed('00000000-0000-0000-0000-0000000332b1', 'unavailable') $$,
                 '42501', null, 'invite_send_failed : réservée à l''Edge Function');

-- Résumé par e-mail
reset role;
select ok(private.digest_kind('invite_request'), 'la demande entre dans le résumé par e-mail');

select * from finish();
rollback;
