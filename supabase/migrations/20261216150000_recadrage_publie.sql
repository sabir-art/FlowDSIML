-- Dette 1 : recadrage réel à la publication.
-- L'app découpe la capture recadrée au cadre gardé et la publie sous un nom à part (« …-r.webp »).
-- À la mise en ligne, le manifeste enregistré de la version suit : pour chaque étape dont la copie
-- découpée existe dans le bucket « published », l'image pointe vers elle, prend la taille du cadre, et
-- le recadrage (options.crop) ainsi que la page entière (options.fullPage, déjà ignorée par le lecteur
-- sur une étape recadrée) sont retirés. Les exports (SCORM, version accessible) lisent ce manifeste :
-- ils ne recadrent donc pas une seconde fois.
-- * Sans copie découpée (version publiée par une ancienne app), l'étape garde son recadrage : l'image
--   entière et le recadrage restent cohérents.
-- * Rejouer la mise en ligne ne change plus rien : le recadrage n'est plus là.
-- * Les versions déjà en ligne ne sont pas réécrites ; elles suivent à leur prochaine publication.

-- ===== 1. Manifeste d'une version, recadrages appliqués =====
create or replace function private.manifest_bake_crops(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(
        case when c.cut then
          e.st
            || jsonb_build_object('image', (e.st -> 'image') || jsonb_build_object(
                 'url', c.url,
                 'width', greatest(1, round((e.st #>> '{image,width}')::numeric * c.w))::int,
                 'height', greatest(1, round((e.st #>> '{image,height}')::numeric * c.h))::int))
            || jsonb_build_object('options', (e.st -> 'options') - 'crop' - 'fullPage')
        else e.st end
        order by e.o)
      from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
      cross join lateral (
        -- Même zone que le lecteur (asCrop) : bornée à l'image
        select least(1 - x, (e.st #>> '{options,crop,w}')::numeric) as w,
               least(1 - y, (e.st #>> '{options,crop,h}')::numeric) as h,
               regexp_replace(e.st #>> '{image,url}', '\.webp$', '-r.webp') as url,
               x, y
        from (select case when jsonb_typeof(e.st #> '{options,crop}') = 'object'
                           and jsonb_typeof(e.st #> '{options,crop,x}') = 'number'
                           and jsonb_typeof(e.st #> '{options,crop,y}') = 'number'
                           and jsonb_typeof(e.st #> '{options,crop,w}') = 'number'
                           and jsonb_typeof(e.st #> '{options,crop,h}') = 'number'
                      then least(1, greatest(0, (e.st #>> '{options,crop,x}')::numeric)) end as x,
                     case when jsonb_typeof(e.st #> '{options,crop,y}') = 'number'
                      then least(1, greatest(0, (e.st #>> '{options,crop,y}')::numeric)) end as y) b
      ) z
      cross join lateral (
        select z.w, z.h, z.url,
               z.x is not null and z.y is not null
               and e.st #>> '{image,url}' like '%.webp'
               and jsonb_typeof(e.st #> '{image,width}') = 'number'
               and jsonb_typeof(e.st #> '{image,height}') = 'number'
               and exists (select 1 from storage.objects ob
                           where ob.bucket_id = 'published' and ob.name = p_demo::text || '/' || z.url) as cut
      ) c), '[]'::jsonb))
  end
$$;
revoke all on function private.manifest_bake_crops(uuid, jsonb) from public, anon, authenticated;

-- ===== 2. Mise en ligne d'une version (contrôles inchangés, puis recadrages appliqués) =====
create or replace function public.finalize_publication(p_version uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.demo_versions;
  d public.demos;
  n_published bigint;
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
  -- Dette 1 : le manifeste enregistré suit les captures découpées
  update public.demo_versions set manifest = private.manifest_bake_crops(v.demo_id, v.manifest)
   where id = v.id and manifest is distinct from private.manifest_bake_crops(v.demo_id, v.manifest);
  update public.demos set status = 'published', current_version_id = v.id where id = v.demo_id;
end $$;
revoke all on function public.finalize_publication(uuid) from public, anon;
grant execute on function public.finalize_publication(uuid) to authenticated;
