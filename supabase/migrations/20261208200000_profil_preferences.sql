-- AGENT-01 §6.4 et §4.3 : préférences d'affichage gardées par personne, pour toutes les démos, dans le profil (comme la
-- langue), pas seulement dans le navigateur :
--  * assistantWidth : largeur du panneau de l'assistant, de 320 à 560 px (§6.1) ;
--  * assistantChoice : modèle et niveau d'effort choisis dans l'assistant (§4.3).
-- La personne écrit sa propre ligne (politique profiles_update existante). Valeurs bornées ; clé inconnue refusée.
-- Idempotente : rejouée deux fois en CI.

alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;

create or replace function public.profile_prefs_ok(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'object'
    and pg_catalog.octet_length(v::text) <= 2048
    and not exists (select 1 from jsonb_object_keys(v) k where k not in ('assistantWidth', 'assistantChoice'))
    and (v -> 'assistantWidth' is null or (jsonb_typeof(v -> 'assistantWidth') = 'number'
         and (v ->> 'assistantWidth')::numeric = trunc((v ->> 'assistantWidth')::numeric)
         and (v ->> 'assistantWidth')::numeric between 320 and 560))
    and (v -> 'assistantChoice' is null or (jsonb_typeof(v -> 'assistantChoice') = 'object'
         and not exists (select 1 from jsonb_object_keys(v -> 'assistantChoice') ck where ck not in ('model', 'effort'))
         and jsonb_typeof(v -> 'assistantChoice' -> 'model') = 'string'
         and v -> 'assistantChoice' ->> 'model' ~ '^(auto|[a-z]+(-[a-z0-9.]+)+)$'
         and pg_catalog.char_length(v -> 'assistantChoice' ->> 'model') <= 64
         and v -> 'assistantChoice' ->> 'effort' in ('fast', 'balanced', 'deep')));
$$;

alter table public.profiles drop constraint if exists profiles_prefs_ok;
alter table public.profiles add constraint profiles_prefs_ok check (public.profile_prefs_ok(prefs));
