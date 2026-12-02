-- Tests pgTAP : L11 (INVITE-01 lot E), message de l'invitant et données de l'e-mail d'invitation à une démo.
begin;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000334a2', 'eve-l11@acme.example', now(), now());
insert into public.profiles (id, full_name, locale) values
  ('00000000-0000-0000-0000-0000000334a1', 'Camille Martin', 'en')
  on conflict (id) do update set full_name = excluded.full_name, locale = excluded.locale;
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example');
create temp table ctx as select (public.create_workspace('Acme L11')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000334a2', 'admin');
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000334d1', (select ws from ctx), 'Démo CRM', '00000000-0000-0000-0000-0000000334a1');

-- Message de 2 lignes, fins de ligne Windows normalisées
select pg_temp.login('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example');
select is(public.add_demo_invites('00000000-0000-0000-0000-0000000334d1',
            array['lea.durand@globex.example'], E'Bonjour Léa,\r\nvoici la démo.'),
          array['lea.durand@globex.example'], 'invitée ajoutée avec un message');
reset role;
select is((select message from public.demo_access_invites where email = 'lea.durand@globex.example'),
          E'Bonjour Léa,\nvoici la démo.', 'message gardé, fins de ligne normalisées');

-- Message vide : aucun
select pg_temp.login('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example');
select is(public.add_demo_invites('00000000-0000-0000-0000-0000000334d1', array['paul@globex.example'], '   '),
          array['paul@globex.example'], 'message vide accepté');
reset role;
select is((select message from public.demo_access_invites where email = 'paul@globex.example'), null,
          'message vide : aucun message');

-- Limites : 500 caractères, 10 lignes
select pg_temp.login('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example');
select throws_ok($$ select public.add_demo_invites('00000000-0000-0000-0000-0000000334d1',
                    array['x@globex.example'], repeat('a', 501)) $$,
                 'P0001', 'INVITE_MESSAGE_TOO_LONG', '501 caractères : refusé');
select throws_ok($$ select public.add_demo_invites('00000000-0000-0000-0000-0000000334d1',
                    array['x@globex.example'], repeat(E'a\n', 10) || 'b') $$,
                 'P0001', 'INVITE_MESSAGE_TOO_LONG', '11 lignes : refusé');
select lives_ok($$ select public.add_demo_invites('00000000-0000-0000-0000-0000000334d1',
                    array['y@globex.example'], repeat('a', 500)) $$, '500 caractères : accepté');

-- Droits : la version à 3 arguments applique ceux de la version à 2
select pg_temp.login('00000000-0000-0000-0000-0000000334a9', 'inconnu@acme.example');
select throws_ok($$ select public.add_demo_invites('00000000-0000-0000-0000-0000000334d1',
                    array['z@globex.example'], 'Bonjour') $$, '42501', null, 'non-membre : refusé');

-- Réservation d'une invitation : l'invitant d'origine, son message, sa langue
reset role;
select is(public.access_email_reserve('invite', '00000000-0000-0000-0000-0000000334d1', 'lea.durand@globex.example',
            '00000000-0000-0000-0000-0000000334a2') ->> 'inviter', 'Camille Martin',
          'renvoi par un autre admin : le message reste signé par son auteur');
select is(public.access_email_reserve('invite', '00000000-0000-0000-0000-0000000334d1', 'paul@globex.example',
            '00000000-0000-0000-0000-0000000334a1') ->> 'lang', 'en', 'langue de l''invitant');
delete from public.access_email_sends;
select is(public.access_email_reserve('invite', '00000000-0000-0000-0000-0000000334d1', 'lea.durand@globex.example',
            '00000000-0000-0000-0000-0000000334a1') ->> 'message', E'Bonjour Léa,\nvoici la démo.',
          'le message part avec l''invitation');
select ok(public.access_email_reserve('invite', '00000000-0000-0000-0000-0000000334d1', 'y@globex.example',
            '00000000-0000-0000-0000-0000000334a1')::text !~ 'camille-l11@', 'jamais l''adresse de l''invitant');

-- Réservée à l'Edge Function
select pg_temp.login('00000000-0000-0000-0000-0000000334a1', 'camille-l11@acme.example');
select throws_ok($$ select public.access_email_reserve('invite', '00000000-0000-0000-0000-0000000334d1',
                    'paul@globex.example', '00000000-0000-0000-0000-0000000334a1') $$,
                 '42501', null, 'access_email_reserve : pas d''accès client');

select * from finish();
rollback;
