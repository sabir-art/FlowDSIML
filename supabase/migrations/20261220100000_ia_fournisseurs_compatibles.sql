-- r103 (retours du 19/12) : fournisseurs d'IA « compatibles OpenAI », ajoutés depuis la Console › Modèles IA.
--  * ai_custom_providers : nom affiché, adresse de l'API (https), 4 derniers caractères de la clé, état du dernier
--    test. Jamais la clé : elle va dans le coffre (Vault), secret « ai_key_custom_<id> », comme les autres clés.
--  * ai_custom_models : modèles du fournisseur, sous un identifiant à nous (« cx_ » + 10 caractères hexadécimaux),
--    qui respecte la forme des tables de choix (ai_function_models, ai_assistant_models) ; « upstream » est le nom
--    du modèle chez le fournisseur. Aucun modèle n'est activé à l'ajout.
--  * RLS fermée ; tout passe par l'Edge Function `ai` (rôle de service), qui vérifie l'adresse (SSRF) et teste la
--    clé avant d'enregistrer. Les fonctions vérifient que l'auteur est admin de la Console.
-- Idempotente : rejouée deux fois en CI.

create table if not exists public.ai_custom_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  base_url text not null check (char_length(base_url) <= 300 and base_url ~ '^https://[^/?#@[:space:]]+(/[^?#[:space:]]*)?$'),
  key_last4 text check (key_last4 is null or char_length(key_last4) = 4),
  added_at timestamptz not null default now(),
  added_by uuid references auth.users (id) on delete set null,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_error text check (last_test_error is null or last_test_error ~ '^[A-Z_]{1,30}$'),
  last_test_ms integer check (last_test_ms is null or last_test_ms between 0 and 600000)
);
alter table public.ai_custom_providers enable row level security;
revoke all on table public.ai_custom_providers from public, anon, authenticated;

create table if not exists public.ai_custom_models (
  id text primary key check (id ~ '^cx_[a-f0-9]{10}$'),
  provider_id uuid not null references public.ai_custom_providers (id) on delete cascade,
  upstream text not null check (char_length(upstream) between 1 and 200 and upstream !~ '[[:space:]]'),
  unique (provider_id, upstream)
);
alter table public.ai_custom_models enable row level security;
revoke all on table public.ai_custom_models from public, anon, authenticated;

grant select on table public.ai_custom_providers to service_role;
grant select on table public.ai_custom_models to service_role;

-- Auteur : un admin de la Console, sinon refus (même code que les clés des fournisseurs du catalogue)
create or replace function private.ai_custom_admin(p_actor uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.platform_admins where user_id = p_actor and role = 'admin') then
    raise exception 'NOT_FOUND' using errcode = '42501';
  end if;
end $$;
revoke all on function private.ai_custom_admin(uuid) from public, anon, authenticated;

-- Lecture de la clé : Edge Function seulement. Sans coffre (base de test, local), null.
create or replace function public.ai_custom_key_read(p_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
    into v using 'ai_key_custom_' || p_id::text;
  return v;
end $$;

-- Ajout ou mise à jour d'un fournisseur testé : nom, adresse, modèles ; clé facultative (gardée si absente)
create or replace function public.ai_custom_save(
  p_id uuid, p_name text, p_url text, p_key text, p_models text[], p_actor uuid, p_ms integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_new boolean := p_id is null;
  v_secret uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_models text[];
begin
  perform private.ai_custom_admin(p_actor);
  if char_length(v_name) not between 1 and 40 then raise exception 'BAD_NAME'; end if;
  if p_url is null or char_length(p_url) > 300 or p_url !~ '^https://[^/?#@[:space:]]+(/[^?#[:space:]]*)?$' then
    raise exception 'BAD_URL';
  end if;
  if (v_new or p_key is not null)
     and (p_key is null or char_length(p_key) not between 10 and 500 or p_key ~ '[[:space:]]') then
    raise exception 'BAD_KEY';
  end if;
  select array_agg(distinct m) into v_models from unnest(coalesce(p_models, '{}')) m;
  if coalesce(array_length(v_models, 1), 0) not between 1 and 50
     or exists (select 1 from unnest(v_models) m where char_length(m) not between 1 and 200 or m ~ '[[:space:]]') then
    raise exception 'BAD_MODELS';
  end if;
  if (v_new or p_key is not null) and to_regclass('vault.secrets') is null then raise exception 'NO_VAULT'; end if;
  if v_new then
    insert into public.ai_custom_providers (name, base_url, key_last4, added_by, last_test_at, last_test_ok, last_test_ms)
    values (v_name, p_url, right(p_key, 4), p_actor, now(), true, greatest(0, least(p_ms, 600000)))
    returning id into v_id;
  else
    update public.ai_custom_providers set
      name = v_name, base_url = p_url,
      key_last4 = coalesce(right(p_key, 4), key_last4),
      last_test_at = now(), last_test_ok = true, last_test_error = null,
      last_test_ms = greatest(0, least(p_ms, 600000))
    where id = v_id;
    if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  if p_key is not null then
    execute 'select id from vault.secrets where name = $1 limit 1' into v_secret using 'ai_key_custom_' || v_id::text;
    if v_secret is null then
      execute 'select vault.create_secret($1, $2)' using p_key, 'ai_key_custom_' || v_id::text;
    else
      execute 'select vault.update_secret($1, $2)' using v_secret, p_key;
    end if;
  end if;
  -- Modèles : identifiants stables (même fournisseur, même nom : même identifiant) ; ceux qui ne sont plus listés
  -- sont retirés de ce fournisseur seulement
  insert into public.ai_custom_models (id, provider_id, upstream)
  select 'cx_' || left(md5(v_id::text || '/' || m), 10), v_id, m from unnest(v_models) m
  on conflict (provider_id, upstream) do nothing;
  delete from public.ai_custom_models where provider_id = v_id and upstream <> all (v_models);
  insert into public.console_audit (actor_id, action, object_type, object_id, object_label, old_value, new_value)
  values (p_actor, case when v_new then 'ai.custom_added' else 'ai.custom_updated' end, 'ai', v_id::text, v_name,
          case when v_new then 'Aucun fournisseur' else 'Fournisseur compatible' end,
          case when p_key is null then 'Test réussi' else 'Clé enregistrée, test réussi' end);
  return jsonb_build_object(
    'id', v_id,
    'models', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'upstream', upstream) order by upstream), '[]')
               from public.ai_custom_models where provider_id = v_id)
  );
end $$;

-- Résultat d'un test de la clé enregistrée : état et journal, cause nommée seulement
create or replace function public.ai_custom_tested(
  p_id uuid, p_ok boolean, p_cause text, p_ms integer, p_actor uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare v_old text; v_name text;
begin
  perform private.ai_custom_admin(p_actor);
  if p_cause is not null and p_cause !~ '^[A-Z_]{1,30}$' then raise exception 'BAD_CAUSE'; end if;
  select private.ai_test_state(last_test_at, last_test_ok, last_test_error), name into v_old, v_name
    from public.ai_custom_providers where id = p_id;
  if v_name is null then raise exception 'NOT_FOUND'; end if;
  update public.ai_custom_providers set
    last_test_at = now(), last_test_ok = p_ok, last_test_error = case when p_ok then null else p_cause end,
    last_test_ms = greatest(0, least(p_ms, 600000))
  where id = p_id;
  insert into public.console_audit (actor_id, action, object_type, object_id, object_label, old_value, new_value)
  values (p_actor, 'ai.key_tested', 'ai', p_id::text, v_name, coalesce(v_old, 'Jamais testée'),
          private.ai_test_state(now(), p_ok, p_cause));
end $$;

revoke all on function public.ai_custom_key_read(uuid) from public, anon, authenticated;
revoke all on function public.ai_custom_save(uuid, text, text, text, text[], uuid, integer) from public, anon, authenticated;
revoke all on function public.ai_custom_tested(uuid, boolean, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.ai_custom_key_read(uuid) to service_role;
grant execute on function public.ai_custom_save(uuid, text, text, text, text[], uuid, integer) to service_role;
grant execute on function public.ai_custom_tested(uuid, boolean, text, integer, uuid) to service_role;
