-- r125 (avec r108) : le Catalogue de démos public montre, pour une démo sans capture, l'illustration de son type
-- (Captures, HTML, Vidéo, Sandbox), comme Mes démos. center_demos donne donc le type de contenu, calculé sur le
-- manifeste publié avec la règle de packages/core (contentType) : Sandbox ; sinon vidéo ou HTML si plus de la
-- moitié des étapes en sont ; sinon captures.
-- Redéfinie à l'identique de 20261219190000_centre_demos_dossiers_restreints.sql, plus 'type'.
-- Nouveau fichier ; idempotent ; aucune suppression.
create or replace function public.center_demos(p_ws uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'demoId', d.id, 'title', d.title,
      'kind', d.kind,
      'type', case
        when d.kind::text = 'sandbox' then 'sandbox'
        when n.total > 0 and n.video * 2 > n.total then 'video'
        when n.total > 0 and n.html * 2 > n.total then 'html'
        else 'captures' end,
      'steps', n.total,
      'section', f.name,
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color) order by t.name), '[]'::jsonb)
               from public.demo_tags dt join public.tags t on t.id = dt.tag_id where dt.demo_id = d.id),
      'cover', case when (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
                    then v.manifest -> 'steps' -> 0 -> 'image' ->> 'url' end
    ) order by f.name nulls last, d.title), '[]'::jsonb)
  from public.demos d
  join public.demo_versions v on v.id = d.current_version_id
  -- Étapes du manifeste publié : total, vidéos, pages HTML
  cross join lateral (
    select count(*)::int as total,
           count(*) filter (where jsonb_typeof(s -> 'video') = 'object')::int as video,
           count(*) filter (where jsonb_typeof(s -> 'html') = 'object')::int as html
      from jsonb_array_elements(coalesce(v.manifest -> 'steps', '[]'::jsonb)) s
  ) n
  left join public.folders f on f.id = d.folder_id
  left join public.demo_access a on a.demo_id = d.id
  where d.workspace_id = p_ws and d.status = 'published' and d.deleted_at is null
    and (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
    -- Jamais une démo d'un dossier restreint, même par un parent (comme center_public_demo)
    and public.center_public_demo(p_ws, d.id);
$$;
revoke all on function public.center_demos(uuid) from public, anon, authenticated;
