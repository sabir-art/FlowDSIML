-- Tests pgTAP : plafond des codes de connexion de l'extension (« Se connecter avec TutoClick », voie B).
begin;
set search_path = public, extensions;
select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000ec001', 'olga-ext@acme.example'),
  ('00000000-0000-0000-0000-0000000ec002', 'hugo-ext@acme.example');

select ok((select relrowsecurity from pg_class where oid = 'public.extension_connects'::regclass), 'RLS active');
select ok(not has_table_privilege('authenticated', 'public.extension_connects', 'select'),
  'aucune lecture pour authenticated');
select ok(not has_table_privilege('authenticated', 'public.extension_connects', 'delete'),
  'personne ne peut remettre son compteur à zéro');
select ok(not has_function_privilege('authenticated', 'public.extension_connect_reserve(uuid,integer)', 'execute')
  and not has_function_privilege('anon', 'public.extension_connect_reserve(uuid,integer)', 'execute'),
  'réservation réservée au serveur');
select ok(not has_function_privilege('authenticated', 'private.auth_link_pending(uuid,integer)', 'execute')
  and not has_function_privilege('anon', 'private.auth_link_pending(uuid,integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.extension_connect_issued(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.extension_connect_issued(uuid,text)', 'execute'),
  'lecture des liens d’Auth et empreinte : réservées au serveur');
-- Colonnes lues par private.auth_link_pending (ici l'imitation de la table ; la vraie : tests/local/liens_auth.sh)
select ok((select count(*) = 3 from information_schema.columns
            where table_schema = 'auth' and table_name = 'one_time_tokens'
              and (column_name, data_type) in (('user_id', 'uuid'), ('token_hash', 'text'),
                                               ('created_at', 'timestamp without time zone'))),
  'table d’Auth : les trois colonnes lues existent, avec leur type');
select ok(has_function_privilege('service_role', 'public.extension_connect_reserve(uuid,integer)', 'execute'),
  'le rôle de service peut réserver');
select columns_are('public', 'extension_connects', array['id', 'user_id', 'created_at', 'code_digest'],
  'ni code, ni jeton, ni adresse gardés (empreinte seule)');

select is((select count(*)::int from generate_series(1, 5)
            where public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001', 3600) = 'ok'), 5, '5 codes par heure');
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001', 3600), 'limit', 'le sixième est refusé');
select is((select count(*)::int from public.extension_connects), 5, 'un refus n’ajoute rien');
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002', 3600), 'ok',
  'le plafond est par personne');
select throws_ok($$ select public.extension_connect_reserve(null, 3600) $$, 'BAD_USER', 'sans personne : refus');

update public.extension_connects set created_at = now() - interval '61 minutes'
 where id = (select min(id) from public.extension_connects);
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001', 3600), 'ok',
  'une place se libère après une heure');

-- ===== Lien d'Auth en attente : refus, sans prendre de place =====
insert into auth.one_time_tokens (user_id, token_type, token_hash)
  values ('00000000-0000-0000-0000-0000000ec002', 'recovery_token', 'lien-fictif-recu');
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002', 3600), 'pending',
  'un lien en attente : refus');
select is((select count(*)::int from public.extension_connects
            where user_id = '00000000-0000-0000-0000-0000000ec002'), 1, 'ce refus ne prend pas de place');
select ok(not private.auth_link_pending('00000000-0000-0000-0000-0000000ec001', 3600),
  'le lien d’une autre personne ne compte pas');
select ok(public.extension_connect_issued('00000000-0000-0000-0000-0000000ec002',
  encode(sha256('notre-code-fictif'), 'hex')), 'empreinte posée sur la place prise');
select ok(not public.extension_connect_issued('00000000-0000-0000-0000-0000000ec002',
  encode(sha256('autre-code-fictif'), 'hex')), 'pas de place libre : pas d’empreinte');
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002', 3600), 'pending',
  'l’empreinte d’un autre code ne cache pas le lien reçu');
update auth.one_time_tokens set token_hash = 'notre-code-fictif'
 where user_id = '00000000-0000-0000-0000-0000000ec002';
select is(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002', 3600), 'ok',
  'notre code jamais utilisé n’est pas un lien reçu');
update auth.one_time_tokens set token_hash = 'lien-fictif-perime',
       created_at = (now() at time zone 'utc') - interval '61 minutes'
 where user_id = '00000000-0000-0000-0000-0000000ec002';
select ok(not private.auth_link_pending('00000000-0000-0000-0000-0000000ec002', 3600), 'un lien périmé ne bloque plus');
select ok(private.auth_link_pending('00000000-0000-0000-0000-0000000ec002', 7200),
  'la durée vient de l’appelant : le même lien est en attente si les liens durent deux heures');
select throws_ok($$ select private.auth_link_pending('00000000-0000-0000-0000-0000000ec002', null) $$, 'BAD_TTL',
  'durée absente : échec');
select throws_ok($$ select private.auth_link_pending('00000000-0000-0000-0000-0000000ec002', 0) $$, 'BAD_TTL',
  'durée hors bornes : échec');
-- Lecture impossible (version d'Auth différente) : une erreur, donc jamais de code
alter table auth.one_time_tokens rename column token_hash to token_hash_v2;
select throws_ok($$ select public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002', 3600) $$, '42703', null,
  'colonne d’Auth disparue : échec, jamais « ok »');
alter table auth.one_time_tokens rename column token_hash_v2 to token_hash;
alter table auth.one_time_tokens force row level security;
create role ec_sans_exemption;
grant usage on schema auth to ec_sans_exemption;
grant select on auth.one_time_tokens to ec_sans_exemption;
grant usage, create on schema private to ec_sans_exemption;
alter function private.auth_link_pending(uuid,integer) owner to ec_sans_exemption;
select throws_ok($$ select private.auth_link_pending('00000000-0000-0000-0000-0000000ec002', 3600) $$, 'AUTH_UNREADABLE',
  'rôle soumis à la RLS d’Auth : échec, jamais « aucun lien » en silence');

delete from auth.users where id = '00000000-0000-0000-0000-0000000ec001';
select is((select count(*)::int from public.extension_connects
            where user_id = '00000000-0000-0000-0000-0000000ec001'), 0, 'compte supprimé : ses lignes aussi');

select * from finish();
rollback;
