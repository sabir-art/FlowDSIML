-- Le manifeste publié ne garde que ce que la démo montre. Nouveau fichier ; idempotent ; aucune version déjà en ligne
-- réécrite : une démo déjà publiée est mise à jour quand elle est republiée.
--  * private.manifest_reduced : variables utilisées par la démo seulement ; bulle webcam seulement si elle est affichée.
--    Appliquée à l'enregistrement d'une version, après les autres déclencheurs (voix, textes alternatifs, vignette…).
--  * private.manifest_bake_plain : images sous leur nom à jour (« …-c1.webp »), appelée par finalize_publication.
--  * private.manifest_bake_logo : même chose pour le logo de la démo.
--  * public.public_page : démo à accès protégé, sans les textes de sa dernière étape.
--  * public.demos_data_to_update : démos en ligne publiées avant, et concernées.

-- ===== Variables utilisées =====
/** Clés citées dans un texte ({{clé}}, {{clé|repli}}), dans une condition ou par le jeu de données. */
create or replace function private.manifest_variable_keys(p_manifest jsonb)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct k), '{}') from (
    select r[1] as k
      from regexp_matches(regexp_replace((p_manifest - 'variables')::text, '\\[ntr]', ' ', 'g'),
                          '\{\{[^a-zA-Z0-9_{}|]*([a-z][a-z0-9_]{0,39})', 'g') r
    union all
    select c ->> 'key' from jsonb_path_query(p_manifest -> 'steps', '$.** ? (@.source == "var")') c
    union all
    select b ->> 'key' from jsonb_array_elements(
      case when jsonb_typeof(p_manifest #> '{dataset,bindings}') = 'array' then p_manifest #> '{dataset,bindings}' else '[]'::jsonb end) b
  ) x where k is not null
$$;
revoke all on function private.manifest_variable_keys(jsonb) from public, anon, authenticated;

create or replace function private.manifest_reduced(p_manifest jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select p_manifest
    || case when jsonb_typeof(p_manifest -> 'variables') = 'array' then jsonb_build_object('variables', coalesce((
         select jsonb_agg(e.v order by e.o)
           from jsonb_array_elements(p_manifest -> 'variables') with ordinality e(v, o)
          where e.v ->> 'key' = any (private.manifest_variable_keys(p_manifest))), '[]'::jsonb)) else '{}'::jsonb end
    || case when jsonb_typeof(p_manifest -> 'steps') = 'array' then jsonb_build_object('steps', coalesce((
         select jsonb_agg(case when e.st #>> '{video,webcam,show}' = 'false'
                               then jsonb_set(e.st, '{video,webcam}', 'null'::jsonb) else e.st end order by e.o)
           from jsonb_array_elements(p_manifest -> 'steps') with ordinality e(st, o)), '[]'::jsonb)) else '{}'::jsonb end
$$;
revoke all on function private.manifest_reduced(jsonb) from public, anon, authenticated;

create or replace function public.demo_versions_reduced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.manifest := private.manifest_reduced(new.manifest);
  return new;
end $$;
revoke all on function public.demo_versions_reduced() from public, anon, authenticated;
-- « zz » : les déclencheurs passent dans l'ordre de leur nom, celui-ci lit le manifeste complet
drop trigger if exists demo_versions_zz_reduced on public.demo_versions;
create trigger demo_versions_zz_reduced before insert on public.demo_versions
  for each row execute function public.demo_versions_reduced();

-- ===== Images sous leur nom à jour =====
create or replace function private.manifest_bake_plain(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(
        e.st
          || case when private.published_has(p_demo, u.image) then
               jsonb_build_object('image', (e.st -> 'image') || jsonb_build_object('url', u.image)) else '{}'::jsonb end
          || case when private.published_has(p_demo, u.before) then
               jsonb_build_object('beforeAfter', jsonb_set(e.st -> 'beforeAfter', '{before,url}', to_jsonb(u.before)))
             else '{}'::jsonb end
        order by e.o)
      from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
      cross join lateral (
        select case when coalesce(e.st -> 'blurs', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb)
                    then regexp_replace(e.st #>> '{image,url}', '(-c[0-9]+)?\.webp$', '-c1.webp') end as image,
               case when coalesce(e.st #> '{beforeAfter,beforeBlurs}', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb)
                    then regexp_replace(e.st #>> '{beforeAfter,before,url}', '(-c[0-9]+)?\.webp$', '-c1.webp') end as before
      ) u), '[]'::jsonb)) end
$$;
revoke all on function private.manifest_bake_plain(uuid, jsonb) from public, anon, authenticated;

/** Logo : copie réduite à ses pixels, si l'app l'a déposée avec les images de la démo (plainLogo, publishMasks.ts). */
create or replace function private.manifest_bake_logo(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when u.name is not null and private.published_has(p_demo, u.name)
    then jsonb_set(p_manifest, '{theme,logoUrl}', to_jsonb(u.base || 'published/' || p_demo::text || '/' || u.name))
    else p_manifest end
  from (select m[1] as base, 'assets/logo-' || m[2] || '-c1.webp' as name
          from (select regexp_match(p_manifest #>> '{theme,logoUrl}',
            '^(https?://[^/]+/storage/v1/object/public/)(?!published/)(?:[^?#]+/)([^/?#]+)\.(?:png|jpe?g|webp)$', 'i') as m) x) u
$$;
revoke all on function private.manifest_bake_logo(uuid, jsonb) from public, anon, authenticated;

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
  v_manifest := private.manifest_bake_logo(v.demo_id, private.manifest_bake_plain(v.demo_id,
    private.manifest_bake_masks(v.demo_id, private.manifest_bake_crops(v.demo_id, v.manifest))));
  update public.demo_versions set manifest = v_manifest where id = v.id and manifest is distinct from v_manifest;
  update public.demos set status = 'published', current_version_id = v.id where id = v.demo_id;
end $$;
revoke all on function public.finalize_publication(uuid) from public, anon;
grant execute on function public.finalize_publication(uuid) to authenticated;

-- ===== Page publique =====
create or replace function public.public_page(p_demo uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_mode text;
  v_last jsonb;
  v_center jsonb;
begin
  select d.id, d.title as demo_title, d.workspace_id, pg.title, pg.description, pg.cta_label, pg.cta_url, pg.style,
         pg.related, pg.indexable, w.name as ws_name, w.logo_path, w.settings as ws_settings, v.manifest, v.published_at
    into r
    from public.demo_pages pg
    join public.demos d on d.id = pg.demo_id
    join public.workspaces w on w.id = d.workspace_id
    join public.demo_versions v on v.id = d.current_version_id
   where pg.demo_id = p_demo and pg.enabled and d.status = 'published' and d.deleted_at is null
     and w.public_links_enabled;
  -- Page désactivée, démo retirée, liens publics coupés : même réponse, sans aucune information
  if not found then return null; end if;
  select mode into v_mode from public.demo_access where demo_id = p_demo;
  -- Accès protégé (mot de passe, invitation, domaine) : rien du contenu de la démo
  if coalesce(v_mode, 'link') = 'link' then
    v_last := r.manifest -> 'steps' -> (jsonb_array_length(coalesce(r.manifest -> 'steps', '[]'::jsonb)) - 1);
  end if;
  select published into v_center from public.training_centers where workspace_id = r.workspace_id;
  return jsonb_build_object(
    'demoId', r.id,
    'title', coalesce(nullif(btrim(r.title), ''), r.demo_title),
    'description', r.description,
    'cta', case when r.cta_url is not null then jsonb_build_object('label', r.cta_label, 'url', r.cta_url) end,
    -- La page n'a pas de rubrique de fin quand l'accès est protégé
    'protected', coalesce(v_mode, 'link') <> 'link',
    'endTitle', left(coalesce(v_last ->> 'title', ''), 200),
    'endBody', left(coalesce(v_last ->> 'body', ''), 1000),
    'style', r.style,
    -- Démo protégée (mot de passe, invitation, domaine) : jamais indexée
    'indexable', r.indexable and coalesce(v_mode, 'link') = 'link',
    'steps', jsonb_array_length(coalesce(r.manifest -> 'steps', '[]'::jsonb)),
    'updatedAt', r.published_at,
    'workspace', r.ws_name,
    -- Chemin public du logo (bucket branding) : autorisé par le chef même s'il contient l'id du workspace
    'logoPath', case when public.path_uuid(r.logo_path, 1) = r.workspace_id then r.logo_path end,
    'privacyUrl', case when (r.ws_settings ->> 'privacyUrl') ~ '^https://\S+$' then r.ws_settings ->> 'privacyUrl' end,
    'a11y', coalesce(v_center ->> 'a11y', 'non_evalue'),
    'a11yUrl', case when (v_center ->> 'a11yUrl') ~ '^https://\S+$' then v_center ->> 'a11yUrl' end,
    'related', case when r.related then coalesce((
      select jsonb_agg(jsonb_build_object('demoId', x.id, 'title', x.title, 'description', x.description) order by x.at desc)
      from (select d2.id, coalesce(nullif(btrim(p2.title), ''), d2.title) as title, p2.description, p2.updated_at as at
              from public.demo_pages p2 join public.demos d2 on d2.id = p2.demo_id
             where p2.workspace_id = r.workspace_id and p2.enabled and p2.demo_id <> r.id
               and d2.status = 'published' and d2.deleted_at is null and d2.current_version_id is not null
             order by p2.updated_at desc limit 3) x), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;
revoke all on function public.public_page(uuid) from public;
grant execute on function public.public_page(uuid) to anon, authenticated;

-- ===== Démos en ligne publiées avant cette mise à jour, et concernées =====
/** Variable remplie mais pas utilisée, bulle webcam publiée sans être affichée, ou image importée sous un nom d'avant. */
create or replace function private.manifest_data_outdated(p_manifest jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p_manifest -> 'variables') = 'array' then p_manifest -> 'variables' else '[]'::jsonb end) v
       where coalesce(v ->> 'default', '') <> '' and not (v ->> 'key' = any (private.manifest_variable_keys(p_manifest))))
    or exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p_manifest -> 'steps') = 'array' then p_manifest -> 'steps' else '[]'::jsonb end) st
        left join public.steps s on s.id::text = st ->> 'id'
       where st #>> '{video,webcam,show}' = 'false'
          -- Image masquée, recadrée ou avec une image ajoutée : déjà redessinée à la publication
          or ((s.element_meta -> 'imported' = 'true'::jsonb or s.options #>> '{beforeAfter,sources,after,kind}' = 'upload')
              and st #>> '{image,url}' !~ '-(c1|r|m[0-9]+)\.webp$'
              and coalesce(st -> 'blurs', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb)
              and private.step_images(s.options) is null)
          or (s.options #>> '{beforeAfter,sources,before,kind}' = 'upload'
              and st #>> '{beforeAfter,before,url}' !~ '-(c1|m[0-9]+)\.webp$'
              and coalesce(st #> '{beforeAfter,beforeBlurs}', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb)))
$$;
revoke all on function private.manifest_data_outdated(jsonb) from public, anon, authenticated;

/** Démos en ligne de l'espace à republier pour cette raison (lecture seule, comme demos_to_review : tout membre, dossiers respectés). */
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
     and private.manifest_data_outdated(v.manifest)
   order by d.title, d.id;
$$;
revoke all on function public.demos_data_to_update(uuid, uuid) from public, anon;
grant execute on function public.demos_data_to_update(uuid, uuid) to authenticated;
