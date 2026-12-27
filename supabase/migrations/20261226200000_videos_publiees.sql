-- Vidéos publiées : une coupe d'une vidéo enregistrée n'est plus dans le fichier. Nouveau fichier ; idempotent ; aucune
-- version déjà en ligne réécrite : une démo déjà publiée est mise à jour quand elle est republiée.
--  * private.manifest_cut_videos : fin réelle des coupes (`end`, notée par l'app avant la publication), et ni sous-titre, ni
--    pause, ni image de pause situés dans une coupe. Appliquée à l'enregistrement d'une version, avec manifest_reduced.
--  * private.manifest_bake_videos : vidéo et webcam sous leur nom à jour, appelée par finalize_publication.
--  * private.manifest_data_outdated : vidéos publiées avant, avec des coupes ou importées.

create or replace function private.video_without_cuts(p_video jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with c as (
    select coalesce(jsonb_agg(jsonb_build_object('from', x.v -> 'from', 'to', coalesce(x.v -> 'end', x.v -> 'to')) order by x.o), '[]'::jsonb) as cuts
      from jsonb_array_elements(p_video -> 'cuts') with ordinality x(v, o)
  ), p as (
    select coalesce(jsonb_agg(x.v order by x.o) filter (where not exists (
             select 1 from c, jsonb_array_elements(c.cuts) k
              where (x.v ->> 't')::numeric >= (k ->> 'from')::numeric and (x.v ->> 't')::numeric < (k ->> 'to')::numeric)), '[]'::jsonb) as pauses
      from jsonb_array_elements(case when jsonb_typeof(p_video -> 'pauses') = 'array' then p_video -> 'pauses' else '[]'::jsonb end) with ordinality x(v, o)
  ), s as (
    select coalesce(jsonb_agg(x.v order by x.o) filter (where not exists (
             select 1 from c, jsonb_array_elements(c.cuts) k
              where (x.v ->> 'from')::numeric >= (k ->> 'from')::numeric and (x.v ->> 'to')::numeric <= (k ->> 'to')::numeric)), '[]'::jsonb) as captions
      from jsonb_array_elements(case when jsonb_typeof(p_video -> 'captions') = 'array' then p_video -> 'captions' else '[]'::jsonb end) with ordinality x(v, o)
  ), f as (
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) as frames
      from p, jsonb_each(case when jsonb_typeof(p_video -> 'frames') = 'object' then p_video -> 'frames' else '{}'::jsonb end) e
     where exists (select 1 from jsonb_array_elements(p.pauses) x where x ->> 'id' = e.key)
  )
  select p_video || jsonb_build_object('cuts', c.cuts, 'pauses', p.pauses, 'captions', s.captions, 'frames', f.frames) from c, p, s, f
$$;
revoke all on function private.video_without_cuts(jsonb) from public, anon, authenticated;

create or replace function private.manifest_cut_videos(p_manifest jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(case when jsonb_typeof(e.st #> '{video,cuts}') = 'array' and e.st #> '{video,cuts}' <> '[]'::jsonb
                            then jsonb_set(e.st, '{video}', private.video_without_cuts(e.st -> 'video')) else e.st end order by e.o)
        from jsonb_array_elements(p_manifest -> 'steps') with ordinality e(st, o)), '[]'::jsonb)) end
$$;
revoke all on function private.manifest_cut_videos(jsonb) from public, anon, authenticated;

create or replace function public.demo_versions_reduced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.manifest := private.manifest_cut_videos(private.manifest_reduced(new.manifest));
  return new;
end $$;
revoke all on function public.demo_versions_reduced() from public, anon, authenticated;

-- ===== Fichiers sous leur nom à jour =====
/** « -c1 », suivi d'une empreinte des coupes s'il y en a : même règle que l'app (videoName, publishVideos.ts). */
create or replace function private.video_clean_name(p_url text, p_cuts jsonb)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(p_url, '\.(webm|mp4)$', '-c1' || coalesce('-' || left(encode(sha256(convert_to((
           select string_agg((k.v ->> 'from') || '-' || (k.v ->> 'to'), ',' order by k.o)
             from jsonb_array_elements(p_cuts) with ordinality k(v, o)), 'UTF8')), 'hex'), 12), '') || '.\1')
$$;
revoke all on function private.video_clean_name(text, jsonb) from public, anon, authenticated;

create or replace function private.manifest_bake_videos(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(case when jsonb_typeof(e.st -> 'video') <> 'object' or e.st -> 'video' is null then e.st else
          jsonb_set(e.st, '{video}', (e.st -> 'video')
            || case when private.published_has(p_demo, u.video) then jsonb_build_object('url', u.video) else '{}'::jsonb end
            || case when private.published_has(p_demo, u.cam) then
                 jsonb_build_object('webcam', (e.st #> '{video,webcam}') || jsonb_build_object('url', u.cam)) else '{}'::jsonb end) end
        order by e.o)
      from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
      cross join lateral (
        select private.video_clean_name(e.st #>> '{video,url}', coalesce(e.st #> '{video,cuts}', '[]'::jsonb)) as video,
               private.video_clean_name(e.st #>> '{video,webcam,url}', coalesce(e.st #> '{video,cuts}', '[]'::jsonb)) as cam) u), '[]'::jsonb)) end
$$;
revoke all on function private.manifest_bake_videos(uuid, jsonb) from public, anon, authenticated;

create or replace function public.finalize_publication(p_version uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.demo_versions;
  d public.demos;
  n_published bigint;
  v_manifest jsonb;
begin
  select * into v from public.demo_versions where id = p_version;
  if v.id is null then raise exception 'VERSION_NOT_FOUND'; end if;
  if not public.has_role(v.workspace_id, 'editor') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into d from public.demos
   where id = v.demo_id and deleted_at is null and public.folder_visible(workspace_id, folder_id);
  if d.id is null then raise exception 'DEMO_NOT_FOUND'; end if;
  -- Règle de l'espace « qui peut publier » (RULE_PUBLISH)
  perform public.publish_rules_check(d.workspace_id);
  -- Seule la dernière version créée par publish_demo peut être mise en ligne
  if v.number <> (select max(x.number) from public.demo_versions x where x.demo_id = v.demo_id) then
    raise exception 'VERSION_OUTDATED' using errcode = 'P0001';
  end if;
  if d.status <> 'published' then
    select count(*) into n_published from public.demos
      where workspace_id = d.workspace_id and status = 'published' and deleted_at is null;
    if public.limit_reached(d.workspace_id, 'published_demos', n_published) then
      raise exception 'PLAN_LIMIT:published_demos' using errcode = 'P0001';
    end if;
  end if;
  -- Le manifeste enregistré suit les fichiers publiés
  v_manifest := private.manifest_bake_videos(v.demo_id, private.manifest_bake_logo(v.demo_id, private.manifest_bake_plain(v.demo_id,
    private.manifest_bake_masks(v.demo_id, private.manifest_bake_crops(v.demo_id, v.manifest)))));
  update public.demo_versions set manifest = v_manifest where id = v.id and manifest is distinct from v_manifest;
  update public.demos set status = 'published', current_version_id = v.id where id = v.demo_id;
end $$;
revoke all on function public.finalize_publication(uuid) from public, anon;
grant execute on function public.finalize_publication(uuid) to authenticated;

-- ===== Démos en ligne publiées avant =====
create or replace function private.manifest_videos_outdated(p_manifest jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_manifest -> 'steps') = 'array' then p_manifest -> 'steps' else '[]'::jsonb end) st
      left join public.steps s on s.id::text = st ->> 'id'
     where st #>> '{video,url}' !~ '-c1(-[0-9a-f]{12})?\.(webm|mp4)$'
       and (coalesce(st #> '{video,cuts}', '[]'::jsonb) not in ('[]'::jsonb, 'null'::jsonb) or s.element_meta -> 'imported' = 'true'::jsonb))
$$;
revoke all on function private.manifest_videos_outdated(jsonb) from public, anon, authenticated;

create or replace function public.demos_data_to_update(p_ws uuid, p_demo uuid default null)
returns table (demo_id uuid, title text) language sql stable security definer set search_path = '' as $$
  select d.id, d.title
    from public.demos d
    join public.demo_versions v on v.id = d.current_version_id
   where public.has_role(p_ws, 'viewer')
     and d.workspace_id = p_ws and d.status = 'published'
     and (p_demo is null or d.id = p_demo)
     and d.deleted_at is null
     and public.folder_visible(d.workspace_id, d.folder_id)
     and (private.manifest_data_outdated(v.manifest) or private.manifest_videos_outdated(v.manifest))
   order by d.title, d.id;
$$;
revoke all on function public.demos_data_to_update(uuid, uuid) from public, anon;
grant execute on function public.demos_data_to_update(uuid, uuid) to authenticated;
