-- Images masquées : nom qui porte la version du rendu des masques (« …-m2.webp »).
-- L'app publie l'image masquée sous ce nom, en plus du nom d'avant. À la mise en ligne, le manifeste enregistré de la
-- version suit, comme pour les recadrages (20261216150000) : pour chaque image dont la copie « …-m2.webp » existe dans le
-- bucket « published », l'adresse pointe vers elle. Même règle pour la page entière d'une étape masquée
-- (« <image>-m2p.webp »), la capture « Avant » et la vignette choisie.
-- * Page entière d'une étape qui ne la montre pas (sans animation de défilement) : retirée du manifeste, l'app ne la
--   publie pas.
-- * Sans cette copie (version publiée par une ancienne app), l'adresse reste celle d'avant.
-- * Rejouer la mise en ligne ne change plus rien. Aucune version déjà en ligne n'est réécrite.
-- Nouveau fichier ; idempotent ; aucune suppression.

-- ===== 1. Une copie publiée existe-t-elle ? =====
create or replace function private.published_has(p_demo uuid, p_url text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o
                  where o.bucket_id = 'published' and o.name = p_demo::text || '/' || p_url)
$$;
revoke all on function private.published_has(uuid, text) from public, anon, authenticated;

-- ===== 2. Manifeste d'une version, noms des images masquées à jour (après les recadrages) =====
create or replace function private.manifest_bake_masks(p_demo uuid, p_manifest jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_manifest -> 'steps') <> 'array' then p_manifest
    else jsonb_set(p_manifest, '{steps}', coalesce((
      select jsonb_agg(
        e.st
          || case when u.image is not null then
               jsonb_build_object('image', (e.st -> 'image') || jsonb_build_object('url', u.image)) else '{}'::jsonb end
          || case when jsonb_typeof(e.st -> 'options') = 'object' and e.st #>> '{options,animation,type}' is distinct from 'scroll'
               then jsonb_build_object('options', (e.st -> 'options') - 'fullPage')
             when u.full_page is not null then
               jsonb_build_object('options', jsonb_set(e.st -> 'options', '{fullPage,url}', to_jsonb(u.full_page)))
             else '{}'::jsonb end
          || case when u.before is not null then
               jsonb_build_object('beforeAfter', jsonb_set(e.st -> 'beforeAfter', '{before,url}', to_jsonb(u.before)))
             else '{}'::jsonb end
        order by e.o)
      from jsonb_array_elements(p_manifest -> 'steps') with ordinality as e(st, o)
      cross join lateral (
        select case when jsonb_typeof(e.st -> 'blurs') = 'array' and e.st -> 'blurs' <> '[]'::jsonb
                    then regexp_replace(e.st #>> '{image,url}', '(-m2)?\.webp$', '') end as base,
               case when jsonb_typeof(e.st #> '{beforeAfter,beforeBlurs}') = 'array'
                     and e.st #> '{beforeAfter,beforeBlurs}' <> '[]'::jsonb
                    then regexp_replace(e.st #>> '{beforeAfter,before,url}', '(-m2)?\.webp$', '') end as before_base
      ) b
      cross join lateral (
        select case when private.published_has(p_demo, b.base || '-m2.webp') then b.base || '-m2.webp' end as image,
               case when e.st #>> '{options,fullPage,url}' is not null
                     and private.published_has(p_demo, b.base || '-m2p.webp') then b.base || '-m2p.webp' end as full_page,
               case when private.published_has(p_demo, b.before_base || '-m2.webp')
                    then b.before_base || '-m2.webp' end as before
      ) u), '[]'::jsonb))
    || case when p_manifest ->> 'cover' like '%.webp' and private.published_has(p_demo,
                 regexp_replace(p_manifest ->> 'cover', '(-m2)?\.webp$', '-m2.webp'))
         then jsonb_build_object('cover', regexp_replace(p_manifest ->> 'cover', '(-m2)?\.webp$', '-m2.webp'))
         else '{}'::jsonb end
  end
$$;
revoke all on function private.manifest_bake_masks(uuid, jsonb) from public, anon, authenticated;

-- ===== 3. Mise en ligne d'une version : contrôles inchangés, recadrages puis masques appliqués =====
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
  v_manifest := private.manifest_bake_masks(v.demo_id, private.manifest_bake_crops(v.demo_id, v.manifest));
  update public.demo_versions set manifest = v_manifest where id = v.id and manifest is distinct from v_manifest;
  update public.demos set status = 'published', current_version_id = v.id where id = v.demo_id;
end $$;
revoke all on function public.finalize_publication(uuid) from public, anon;
grant execute on function public.finalize_publication(uuid) to authenticated;
