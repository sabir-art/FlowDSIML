-- Vidéos publiées : le nom du fichier suit aussi la règle de coupe. Quand elle change (app, CUT_RULE), republier une vidéo aux
-- mêmes coupes refait son fichier. Nouveau fichier ; idempotent ; aucune version déjà en ligne réécrite.

/** Nom du fichier publié d'une vidéo : règle en cours, sinon celle d'avant (onglet resté sur l'ancienne app), sinon null. */
create or replace function private.video_published_name(p_demo uuid, p_url text, p_cuts jsonb)
returns text language sql stable security definer set search_path = '' as $$
  with c as (
    select string_agg((k.v ->> 'from') || '-' || (k.v ->> 'to'), ',' order by k.o) as list
      from jsonb_array_elements(p_cuts) with ordinality k(v, o)
  ), n as (
    select 1 as o, regexp_replace(p_url, '\.(webm|mp4)$', '-c1-' || left(encode(sha256(convert_to('r2:' || c.list, 'UTF8')), 'hex'), 12) || '.\1') as name
      from c where c.list is not null
    union all
    select 2, private.video_clean_name(p_url, p_cuts)
  )
  select n.name from n where private.published_has(p_demo, n.name) order by n.o limit 1
$$;
revoke all on function private.video_published_name(uuid, text, jsonb) from public, anon, authenticated;

create or replace function private.manifest_bake_videos(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(case when jsonb_typeof(e.st -> 'video') <> 'object' or e.st -> 'video' is null then e.st else
          jsonb_set(e.st, '{video}', (e.st -> 'video')
            || case when u.video is not null then jsonb_build_object('url', u.video) else '{}'::jsonb end
            || case when u.cam is not null then
                 jsonb_build_object('webcam', (e.st #> '{video,webcam}') || jsonb_build_object('url', u.cam)) else '{}'::jsonb end) end
        order by e.o)
      from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
      cross join lateral (
        select private.video_published_name(p_demo, e.st #>> '{video,url}', coalesce(e.st #> '{video,cuts}', '[]'::jsonb)) as video,
               private.video_published_name(p_demo, e.st #>> '{video,webcam,url}', coalesce(e.st #> '{video,cuts}', '[]'::jsonb)) as cam) u), '[]'::jsonb)) end
$$;
revoke all on function private.manifest_bake_videos(uuid, jsonb) from public, anon, authenticated;
