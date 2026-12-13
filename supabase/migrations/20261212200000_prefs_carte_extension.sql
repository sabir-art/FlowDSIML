-- EXT-CARD-01 §5 : la carte « Installez l'extension » fermée par la personne ne revient pas, dans aucun navigateur
-- ni aucun espace. Le choix est gardé dans profiles.prefs.extensionCardDismissedAt (date ISO 8601 en UTC ou avec
-- décalage, écrite par l'app). On ajoute la clé à la liste permise ; le reste des règles est inchangé.
-- Idempotente : rejouée deux fois en CI (create or replace ; la contrainte profiles_prefs_ok appelle la fonction).
-- Pas de security definer : les droits restent ceux de la version du 08/12 (la contrainte s'évalue pour qui écrit).

create or replace function public.profile_prefs_ok(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'object'
    and pg_catalog.octet_length(v::text) <= 2048
    and not exists (select 1 from jsonb_object_keys(v) k
                    where k not in ('assistantWidth', 'assistantChoice', 'extensionCardDismissedAt'))
    and (v -> 'assistantWidth' is null or (jsonb_typeof(v -> 'assistantWidth') = 'number'
         and (v ->> 'assistantWidth')::numeric = trunc((v ->> 'assistantWidth')::numeric)
         and (v ->> 'assistantWidth')::numeric between 320 and 560))
    and (v -> 'assistantChoice' is null or (jsonb_typeof(v -> 'assistantChoice') = 'object'
         and not exists (select 1 from jsonb_object_keys(v -> 'assistantChoice') ck where ck not in ('model', 'effort'))
         and jsonb_typeof(v -> 'assistantChoice' -> 'model') = 'string'
         and v -> 'assistantChoice' ->> 'model' ~ '^(auto|[a-z]+(-[a-z0-9.]+)+)$'
         and pg_catalog.char_length(v -> 'assistantChoice' ->> 'model') <= 64
         and v -> 'assistantChoice' ->> 'effort' in ('fast', 'balanced', 'deep')))
    and (v -> 'extensionCardDismissedAt' is null or (jsonb_typeof(v -> 'extensionCardDismissedAt') = 'string'
         and v ->> 'extensionCardDismissedAt'
           ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'));
$$;
