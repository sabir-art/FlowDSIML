-- Tests pgTAP : r103, fournisseurs d'IA « compatibles OpenAI » (migration 20261220100000).
-- Conditions : tables illisibles par tout client (RLS fermée, droits retirés) ; fonctions réservées au rôle de
-- service ; auteur admin de la Console obligatoire ; clé dans le coffre seulement (jamais dans la table ni le
-- journal, seuls ses 4 derniers caractères sont gardés) ; adresse en https ; modèles à identifiant stable, aucun
-- activé à l'ajout. Données fictives ; coffre simulé dans la transaction.
begin;
set search_path = public, extensions;
select plan(27);

create schema if not exists vault;
create table if not exists vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create or replace view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create or replace function vault.create_secret(p_secret text, p_name text) returns uuid language sql as
  $$ insert into vault.secrets (name, secret) values (p_name, p_secret) returning id $$;
create or replace function vault.update_secret(p_id uuid, p_secret text) returns void language sql as
  $$ update vault.secrets set secret = p_secret where id = p_id $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000103a01', 'admin-compat@example.com'),
  ('00000000-0000-0000-0000-000000103a02', 'lecture-compat@example.com'),
  ('00000000-0000-0000-0000-000000103a03', 'client-compat@example.com');
insert into public.platform_admins (user_id, role) values
  ('00000000-0000-0000-0000-000000103a01', 'admin'),
  ('00000000-0000-0000-0000-000000103a02', 'read_only');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- ===== Droits =====
select ok((select relrowsecurity from pg_class where oid = 'public.ai_custom_providers'::regclass), 'RLS active sur ai_custom_providers');
select ok((select relrowsecurity from pg_class where oid = 'public.ai_custom_models'::regclass), 'RLS active sur ai_custom_models');
select ok(not has_table_privilege('authenticated', 'public.ai_custom_providers', 'select'), 'client : fournisseurs illisibles');
select ok(not has_table_privilege('anon', 'public.ai_custom_models', 'select'), 'anonyme : modèles illisibles');
select ok(not has_function_privilege('authenticated', 'public.ai_custom_key_read(uuid)', 'execute'), 'client : lecture de clé refusée');
select ok(not has_function_privilege('authenticated', 'public.ai_custom_save(uuid, text, text, text, text[], uuid, integer)', 'execute'),
  'client : enregistrement refusé');
select ok(not has_function_privilege('anon', 'public.ai_custom_tested(uuid, boolean, text, integer, uuid)', 'execute'),
  'anonyme : test refusé');
select ok(has_function_privilege('service_role', 'public.ai_custom_save(uuid, text, text, text, text[], uuid, integer)', 'execute'),
  'rôle de service : enregistrement permis');

-- Même un admin de la plateforme ne lit ni la table ni la clé depuis le navigateur
select pg_temp.login('00000000-0000-0000-0000-000000103a01');
select throws_ok($$ select count(*) from public.ai_custom_providers $$, '42501', null, 'admin (navigateur) : table refusée');
select throws_ok($$ select public.ai_custom_key_read(gen_random_uuid()) $$, '42501', null, 'admin (navigateur) : clé refusée');
reset role;

-- ===== Ajout par l'Edge Function, au nom d'un admin =====
create temp table r as select public.ai_custom_save(null, 'Mistral (essai)', 'https://api.example.com/v1',
  'sk-fictive-compat-0001', array['mistral-small', 'mistral-large', 'mistral-small'],
  '00000000-0000-0000-0000-000000103a01', 420) as j;
select is((select count(*)::int from public.ai_custom_providers), 1, 'fournisseur ajouté');
select is((select key_last4 from public.ai_custom_providers), '0001', 'seuls les 4 derniers caractères de la clé sont gardés');
select is(public.ai_custom_key_read((select (j->>'id')::uuid from r)), 'sk-fictive-compat-0001', 'clé dans le coffre');
select ok(not exists (select 1 from public.ai_custom_providers p where row_to_json(p)::text ~ 'sk-fictive')
  and not exists (select 1 from public.console_audit a where row_to_json(a)::text ~ 'sk-fictive'),
  'la clé n''apparaît ni dans la table ni dans le journal');
select is((select count(*)::int from public.ai_custom_models), 2, 'modèles en double ignorés');
select ok((select bool_and(id ~ '^cx_[a-f0-9]{10}$') from public.ai_custom_models), 'identifiants de modèle à notre forme');
select ok(not exists (select 1 from public.ai_assistant_models where model like 'cx_%')
  and not exists (select 1 from public.ai_function_models where model like 'cx_%'), 'aucun modèle activé à l''ajout');

-- Mise à jour sans clé : clé gardée ; liste des modèles réduite ; identifiant stable
create temp table m0 as select id from public.ai_custom_models where upstream = 'mistral-small';
select public.ai_custom_save((select (j->>'id')::uuid from r), 'Mistral', 'https://api.example.com/v2', null,
  array['mistral-small'], '00000000-0000-0000-0000-000000103a01', 300);
select is(public.ai_custom_key_read((select (j->>'id')::uuid from r)), 'sk-fictive-compat-0001', 'sans nouvelle clé : clé gardée');
select is((select id from public.ai_custom_models where upstream = 'mistral-small'), (select id from m0), 'identifiant de modèle stable');
select is((select count(*)::int from public.ai_custom_models), 1, 'modèle retiré de la liste : supprimé');
select is((select array_agg(action order by id)::text from public.console_audit where object_type = 'ai'),
  '{ai.custom_added,ai.custom_updated}', 'journal : ajout puis mise à jour');

-- ===== Refus =====
select throws_ok($$ select public.ai_custom_save(null, 'X', 'https://api.example.com', 'sk-fictive-compat-0002', array['m'],
  '00000000-0000-0000-0000-000000103a02', 1) $$, '42501', null, 'Lecture seule : ajout refusé');
select throws_ok($$ select public.ai_custom_tested((select (j->>'id')::uuid from r), true, null, 1,
  '00000000-0000-0000-0000-000000103a03') $$, '42501', null, 'client : test refusé');
select throws_ok($$ select public.ai_custom_save(null, 'X', 'http://api.example.com/v1', 'sk-fictive-compat-0002', array['m'],
  '00000000-0000-0000-0000-000000103a01', 1) $$, 'P0001', 'BAD_URL', 'adresse sans https refusée');
select throws_ok($$ select public.ai_custom_save(null, 'X', 'https://api.example.com/v1', null, array['m'],
  '00000000-0000-0000-0000-000000103a01', 1) $$, 'P0001', 'BAD_KEY', 'ajout sans clé refusé');
select throws_ok($$ select public.ai_custom_save(null, 'X', 'https://api.example.com/v1', 'sk-fictive-compat-0002', array[]::text[],
  '00000000-0000-0000-0000-000000103a01', 1) $$, 'P0001', 'BAD_MODELS', 'au moins un modèle');

-- Test en échec : cause nommée seulement
select public.ai_custom_tested((select (j->>'id')::uuid from r), false, 'KEY_REFUSED', 120, '00000000-0000-0000-0000-000000103a01');
select is((select last_test_error from public.ai_custom_providers), 'KEY_REFUSED', 'échec du test : cause nommée gardée');

select * from finish();
rollback;
