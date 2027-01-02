-- Sandbox : la base accepte la liste des pages du site non ajoutées (demos.sandbox.skipped), écrite par l'extension et lue par le
-- plan de l'éditeur. Sans cela, la création de la démo était refusée (contrainte demos_sandbox_check).
-- Dernière version de sandbox_ok (20261201350000_sandbox_v2_capture.sql) plus « skipped » ; le reste du contrôle ne change pas.
-- Idempotent ; aucune ligne modifiée.
create or replace function public.sandbox_ok(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select v is null or (jsonb_typeof(v) = 'object'
    and not exists (select 1 from jsonb_object_keys(v) k
                    where k not in ('start', 'autoLink', 'unlinked', 'guide', 'keyPages', 'ignoredLinks', 'guideSteps', 'live', 'skipped'))
    and (v -> 'start' is null or jsonb_typeof(v -> 'start') = 'null'
         or (v ->> 'start') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    and (v -> 'autoLink' is null or jsonb_typeof(v -> 'autoLink') = 'boolean')
    and (v -> 'guide' is null or jsonb_typeof(v -> 'guide') = 'boolean')
    and (v -> 'live' is null or jsonb_typeof(v -> 'live') = 'boolean')
    and (v -> 'unlinked' is null or (v ->> 'unlinked') in ('toast', 'none', 'highlight'))
    and (v -> 'keyPages' is null or (jsonb_typeof(v -> 'keyPages') = 'array' and jsonb_array_length(v -> 'keyPages') <= 200
         and not exists (select 1 from jsonb_array_elements(v -> 'keyPages') k
                         where coalesce(k #>> '{}', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')))
    and (v -> 'ignoredLinks' is null or (jsonb_typeof(v -> 'ignoredLinks') = 'array'
         and jsonb_array_length(v -> 'ignoredLinks') <= 500
         and not exists (select 1 from jsonb_array_elements(v -> 'ignoredLinks') x
                         where jsonb_typeof(x) <> 'object'
                            or exists (select 1 from jsonb_object_keys(x) k where k not in ('url', 'from'))
                            or coalesce(x ->> 'url', '') !~ '^https?://\S+$'
                            or length(x ->> 'url') > 2048
                            or coalesce(x ->> 'from', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')))
    and (v -> 'guideSteps' is null or (jsonb_typeof(v -> 'guideSteps') = 'array'
         and jsonb_array_length(v -> 'guideSteps') <= 30
         and not exists (select 1 from jsonb_array_elements(v -> 'guideSteps') g
                         where jsonb_typeof(g) <> 'object'
                            or exists (select 1 from jsonb_object_keys(g) k where k not in ('page', 'hotspot', 'advance'))
                            or coalesce(g ->> 'page', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                            or coalesce(g ->> 'hotspot', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                            or (g -> 'advance' is not null and (g ->> 'advance') not in ('click', 'next')))))
    -- Pages du site non ajoutées : { url, title, reason }, 200 au plus (mêmes longueurs que html_meta_ok)
    and case when v -> 'skipped' is null then true
             when jsonb_typeof(v -> 'skipped') <> 'array' then false
             when jsonb_array_length(v -> 'skipped') > 200 then false
             else not exists (select 1 from jsonb_array_elements(v -> 'skipped') p
                              where case when jsonb_typeof(p) <> 'object' then true
                                         else p - 'url' - 'title' - 'reason' <> '{}'::jsonb
                                           or jsonb_typeof(p -> 'url') is distinct from 'string'
                                           or (p ->> 'url') !~ '^https?://\S+$'
                                           or char_length(p ->> 'url') > 2000
                                           or jsonb_typeof(p -> 'title') is distinct from 'string'
                                           or char_length(p ->> 'title') > 200
                                           or jsonb_typeof(p -> 'reason') is distinct from 'string'
                                           or (p ->> 'reason') not in ('unchecked', '404', 'timeout') end) end);
$$;
