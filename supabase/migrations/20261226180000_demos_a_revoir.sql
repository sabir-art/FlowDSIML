-- Démos à revoir (spec bandeau-republier-recadrage §5 et §7) : ce que la page Démos et l'éditeur signalent à l'équipe.
--  * crops, masks : version en ligne dont une étape garde un recadrage, ou une image masquée sous un nom d'avant la version
--    actuelle du rendu (20261226171000). Republier la démo suffit.
--  * videos : étapes vidéo envoyées par une ancienne version de l'extension, pas encore vérifiées par l'équipe
--    (element_meta.verifiedAt, 20261226130000). Une vidéo importée depuis un fichier n'est pas concernée.
-- Lecture seule, pour tout membre de l'espace ; dossiers restreints respectés. demos_crop_to_republish reste pour les
-- onglets ouverts avant la mise à jour. Idempotente : create or replace.

/**
 * Vidéo envoyée par l'extension à vérifier : sans la version de l'extension (element_meta.capture.ext, notée à partir de la
 * 0.4.15), ou avec une version d'avant la 0.4.21 (seul endroit où cette version est écrite). Une version illisible compte comme absente.
 */
create or replace function private.video_to_check(p_meta jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_meta ->> 'imported', '') <> 'true'
     and p_meta -> 'verifiedAt' is null
     and case when p_meta #>> '{capture,ext}' ~ '^\d{1,3}(\.\d{1,3}){1,2}$'
              then string_to_array(p_meta #>> '{capture,ext}', '.')::int[] < array[0, 4, 21]
              else true end
$$;
revoke all on function private.video_to_check(jsonb) from public, anon, authenticated;

/** Image masquée publiée sous un nom d'avant la version actuelle du rendu. */
create or replace function private.mask_outdated(p_blurs jsonb, p_url text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_blurs) = 'array' and p_blurs <> '[]'::jsonb and p_url not like '%-m3.webp', false)
$$;
revoke all on function private.mask_outdated(jsonb, text) from public, anon, authenticated;

create or replace function public.demos_to_review(p_ws uuid, p_demo uuid default null)
returns table (demo_id uuid, title text, online boolean, crops int, masks boolean, videos uuid[])
language sql stable security definer set search_path = '' as $$
  select r.id, r.title, r.online, r.crops, r.masks, r.videos
    from (
      select d.id, d.title, v.id is not null as online,
             coalesce(m.crops, 0)::int as crops, coalesce(m.masks, false) as masks,
             coalesce((select array_agg(s.id order by s.position, s.created_at)
                         from public.live_steps() s
                        where s.demo_id = d.id and s.kind::text = 'video' and s.video_path is not null
                          and private.video_to_check(s.element_meta)), '{}'::uuid[]) as videos
        from public.demos d
        left join public.demo_versions v on v.id = d.current_version_id and d.status = 'published'
        left join lateral (
          select count(*) filter (where jsonb_typeof(st #> '{options,crop}') = 'object') as crops,
                 bool_or(private.mask_outdated(st -> 'blurs', st #>> '{image,url}')
                      or private.mask_outdated(st #> '{beforeAfter,beforeBlurs}', st #>> '{beforeAfter,before,url}')) as masks
            from jsonb_array_elements(case when jsonb_typeof(v.manifest -> 'steps') = 'array'
                                           then v.manifest -> 'steps' else '[]'::jsonb end) st
        ) m on true
       where public.has_role(p_ws, 'viewer')
         and d.workspace_id = p_ws
         and (p_demo is null or d.id = p_demo)
         and d.deleted_at is null
         and public.folder_visible(d.workspace_id, d.folder_id)
    ) r
   where r.crops > 0 or r.masks or cardinality(r.videos) > 0
   order by r.title, r.id;
$$;
revoke all on function public.demos_to_review(uuid, uuid) from public, anon;
grant execute on function public.demos_to_review(uuid, uuid) to authenticated;
