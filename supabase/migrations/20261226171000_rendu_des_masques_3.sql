-- Images masquées : version 3 du rendu (« …-m3.webp »). Même fonction que 20261226170000, avec le nom à jour. L'adresse
-- d'une image déjà publiée en version 2 suit à la prochaine mise en ligne. finalize_publication ne change pas.
-- Nouveau fichier ; idempotent ; aucune suppression, aucune version déjà en ligne réécrite.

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
                    then regexp_replace(e.st #>> '{image,url}', '(-m[0-9]+)?\.webp$', '') end as base,
               case when jsonb_typeof(e.st #> '{beforeAfter,beforeBlurs}') = 'array'
                     and e.st #> '{beforeAfter,beforeBlurs}' <> '[]'::jsonb
                    then regexp_replace(e.st #>> '{beforeAfter,before,url}', '(-m[0-9]+)?\.webp$', '') end as before_base
      ) b
      cross join lateral (
        select case when private.published_has(p_demo, b.base || '-m3.webp') then b.base || '-m3.webp' end as image,
               case when e.st #>> '{options,fullPage,url}' is not null
                     and private.published_has(p_demo, b.base || '-m3p.webp') then b.base || '-m3p.webp' end as full_page,
               case when private.published_has(p_demo, b.before_base || '-m3.webp')
                    then b.before_base || '-m3.webp' end as before
      ) u), '[]'::jsonb))
    || case when p_manifest ->> 'cover' like '%.webp' and private.published_has(p_demo,
                 regexp_replace(p_manifest ->> 'cover', '(-m[0-9]+)?\.webp$', '-m3.webp'))
         then jsonb_build_object('cover', regexp_replace(p_manifest ->> 'cover', '(-m[0-9]+)?\.webp$', '-m3.webp'))
         else '{}'::jsonb end
  end
$$;
revoke all on function private.manifest_bake_masks(uuid, jsonb) from public, anon, authenticated;
