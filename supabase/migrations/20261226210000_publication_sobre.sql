-- Le manifeste publié ne garde pas ce que le visiteur ne voit pas. Nouveau fichier ; idempotent ; aucune version déjà en
-- ligne réécrite : une démo déjà publiée est mise à jour quand elle est republiée.
--  * private.manifest_quiet : onglet d'origine d'une capture et titres d'onglets jamais montrés ; titre d'origine d'une page
--    HTML ; sites autorisés à intégrer la démo, sous forme d'empreintes. Appliquée à l'enregistrement d'une version.
--  * private.manifest_bake_pages : page HTML sous son nom à jour, appelée par finalize_publication.
--  * demos_data_to_update : signale aussi les démos en ligne dont le manifeste porte l'un de ces champs.

-- ===== Sites autorisés =====
/** Empreinte d'un site pour une démo : même règle que le lecteur (embedAllowed, logic.ts). Un nom illisible, ou déjà une
    empreinte, reste tel quel. */
create or replace function private.embed_site_key(p_demo text, p_site text)
returns text language sql immutable set search_path = '' as $$
  select case when p_site not like 'sha256:%' and h.host ~ '^(\*\.)?[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'
              then 'sha256:' || encode(sha256(convert_to(p_demo || '|' || h.host, 'UTF8')), 'hex')
              else p_site end
    from (select lower(regexp_replace(regexp_replace(btrim(p_site), '^[a-zA-Z][a-zA-Z0-9+.-]*://', ''), '[:/?#].*$', '')) as host) h
$$;
revoke all on function private.embed_site_key(text, text) from public, anon, authenticated;

-- ===== Étapes =====
create or replace function private.manifest_quiet(p_manifest jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with s as (
    select e.st, e.o,
           -- Un titre d'onglet se voit à cette étape, ou à une étape suivante qui montre ses onglets
           bool_or(e.st ->> 'kind' = 'image' and jsonb_typeof(e.st #> '{options,tab}') = 'object'
                   and coalesce(e.st #> '{options,showTabs}', 'true'::jsonb) <> 'false'::jsonb)
             over (order by e.o rows between current row and unbounded following) as tabs
      from jsonb_array_elements(case when jsonb_typeof(p_manifest -> 'steps') = 'array' then p_manifest -> 'steps' else '[]'::jsonb end)
           with ordinality e(st, o)
  )
  select p_manifest
    || case when jsonb_typeof(p_manifest -> 'steps') = 'array' then jsonb_build_object('steps', coalesce((
         select jsonb_agg(s.st
             || case when jsonb_typeof(s.st -> 'options') = 'object' then jsonb_build_object('options', (s.st -> 'options') - 'tabCaptured'
                  || case when jsonb_typeof(s.st #> '{options,tab}') = 'object' and not coalesce(s.tabs, false)
                          then jsonb_build_object('tab', (s.st #> '{options,tab}') || '{"title": ""}'::jsonb) else '{}'::jsonb end)
                else '{}'::jsonb end
             || case when jsonb_typeof(s.st -> 'html') = 'object' and s.st -> 'html' ? 'title' then jsonb_build_object('html', (s.st -> 'html') || '{"title": ""}'::jsonb)
                else '{}'::jsonb end
             order by s.o) from s), '[]'::jsonb)) else '{}'::jsonb end
    || case when jsonb_typeof(p_manifest -> 'allowedEmbedOrigins') = 'array' then jsonb_build_object('allowedEmbedOrigins', coalesce((
         select jsonb_agg(private.embed_site_key(p_manifest ->> 'demoId', x.v) order by x.o)
           from jsonb_array_elements_text(p_manifest -> 'allowedEmbedOrigins') with ordinality x(v, o)), '[]'::jsonb)) else '{}'::jsonb end
$$;
revoke all on function private.manifest_quiet(jsonb) from public, anon, authenticated;

create or replace function public.demo_versions_reduced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.manifest := private.manifest_quiet(private.manifest_cut_videos(private.manifest_reduced(new.manifest)));
  return new;
end $$;
revoke all on function public.demo_versions_reduced() from public, anon, authenticated;

-- ===== Page HTML sous son nom à jour =====
create or replace function private.manifest_bake_pages(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(case when private.published_has(p_demo, u.page) then jsonb_set(e.st, '{html,url}', to_jsonb(u.page)) else e.st end order by e.o)
        from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
        cross join lateral (select regexp_replace(e.st #>> '{html,url}', '\.html$', '-c1.html') as page) u), '[]'::jsonb)) end
$$;
revoke all on function private.manifest_bake_pages(uuid, jsonb) from public, anon, authenticated;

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
  v_manifest := private.manifest_bake_pages(v.demo_id, private.manifest_bake_videos(v.demo_id, private.manifest_bake_logo(v.demo_id, private.manifest_bake_plain(v.demo_id,
    private.manifest_bake_masks(v.demo_id, private.manifest_bake_crops(v.demo_id, v.manifest))))));
  update public.demo_versions set manifest = v_manifest where id = v.id and manifest is distinct from v_manifest;
  update public.demos set status = 'published', current_version_id = v.id where id = v.demo_id;
end $$;
revoke all on function public.finalize_publication(uuid) from public, anon;
grant execute on function public.finalize_publication(uuid) to authenticated;

-- ===== Démos en ligne publiées avant =====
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
     and (private.manifest_data_outdated(v.manifest) or private.manifest_videos_outdated(v.manifest)
          -- Onglet, titre de page ou site autorisé que le manifeste porte encore
          or private.manifest_quiet(v.manifest) is distinct from v.manifest)
   order by d.title, d.id;
$$;
revoke all on function public.demos_data_to_update(uuid, uuid) from public, anon;
grant execute on function public.demos_data_to_update(uuid, uuid) to authenticated;
