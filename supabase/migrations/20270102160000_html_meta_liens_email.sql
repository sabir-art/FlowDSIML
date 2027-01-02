-- Page capturée : la base accepte un lien e-mail relevé sur la page (steps.html_meta.links), que le plan du Sandbox compte parmi
-- les liens ignorés. Sans cela, l'étape était refusée (contrainte steps_html_ok). Seulement « mailto: » sans adresse, comme
-- l'extension l'écrit : une adresse e-mail (donnée personnelle) n'entre pas dans la base.
-- Dernière version de html_meta_ok (20261228090000_html_meta_defilement.sql) ; le reste du contrôle ne change pas.
-- Idempotent ; aucune ligne modifiée.
create or replace function public.html_meta_ok(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'object'
    and not exists (select 1 from jsonb_object_keys(v) k
                    where k not in ('title', 'url', 'bytes', 'viewport', 'links', 'blurred', 'canvases', 'security', 'live', 'liveSkip', 'scroll'))
    and (v -> 'title' is null or (jsonb_typeof(v -> 'title') = 'string' and char_length(v ->> 'title') <= 200))
    and (v -> 'url' is null or (jsonb_typeof(v -> 'url') = 'string' and char_length(v ->> 'url') <= 2000))
    and (v -> 'bytes' is null or (jsonb_typeof(v -> 'bytes') = 'number' and (v ->> 'bytes')::numeric between 0 and 10485760))
    and (v -> 'blurred' is null or jsonb_typeof(v -> 'blurred') = 'number')
    and (v -> 'canvases' is null or jsonb_typeof(v -> 'canvases') = 'number')
    and (v -> 'viewport' is null or (jsonb_typeof(v -> 'viewport') = 'object'
         and jsonb_typeof(v -> 'viewport' -> 'w') = 'number' and jsonb_typeof(v -> 'viewport' -> 'h') = 'number'
         and (v -> 'viewport') - 'w' - 'h' = '{}'::jsonb))
    and (v -> 'links' is null or (jsonb_typeof(v -> 'links') = 'array' and jsonb_array_length(v -> 'links') <= 300
         and not exists (select 1 from jsonb_array_elements(v -> 'links') l
                         where jsonb_typeof(l) <> 'object'
                            or exists (select 1 from jsonb_object_keys(l) k where k not in ('sel', 'href', 'label'))
                            or jsonb_typeof(l -> 'sel') <> 'string' or char_length(l ->> 'sel') not between 1 and 500
                            or coalesce(l ->> 'href', '') !~ '^(https?://|mailto:$)' or char_length(l ->> 'href') > 2000
                            or (l -> 'label' is not null and (jsonb_typeof(l -> 'label') <> 'string' or char_length(l ->> 'label') > 120)))))
    and (v -> 'security' is null or public.html_security_ok(v -> 'security'))
    and (v -> 'live' is null or public.html_live_meta_ok(v -> 'live'))
    and (v -> 'liveSkip' is null or v -> 'liveSkip' = '"masked"'::jsonb)
    -- Défilement de la page à la capture, en pixels
    and case when v -> 'scroll' is null then true
             when jsonb_typeof(v -> 'scroll') <> 'object' or (v -> 'scroll') - 'x' - 'y' <> '{}'::jsonb then false
             when jsonb_typeof(v -> 'scroll' -> 'x') is distinct from 'number'
               or jsonb_typeof(v -> 'scroll' -> 'y') is distinct from 'number' then false
             else (v -> 'scroll' ->> 'x')::numeric between 0 and 9999999
              and (v -> 'scroll' ->> 'y')::numeric between 0 and 9999999 end;
$$;
