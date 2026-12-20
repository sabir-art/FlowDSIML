-- Correctif de sécurité (trouvé pendant r119) : center_demos, la liste du Catalogue de démos public, montrait aussi
-- les démos rangées dans un dossier restreint (ou sous un parent restreint). Elle suit désormais la même règle que
-- center_public_demo. Nouveau fichier ; idempotent ; aucune suppression.
-- Redéfinie à l'identique de 20261119160100_html_sandbox.sql, plus le filtre des dossiers restreints.
create or replace function public.center_demos(p_ws uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'demoId', d.id, 'title', d.title,
      'kind', d.kind,
      'steps', coalesce(jsonb_array_length(v.manifest -> 'steps'), 0),
      'section', f.name,
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color) order by t.name), '[]'::jsonb)
               from public.demo_tags dt join public.tags t on t.id = dt.tag_id where dt.demo_id = d.id),
      'cover', case when (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
                    then v.manifest -> 'steps' -> 0 -> 'image' ->> 'url' end
    ) order by f.name nulls last, d.title), '[]'::jsonb)
  from public.demos d
  join public.demo_versions v on v.id = d.current_version_id
  left join public.folders f on f.id = d.folder_id
  left join public.demo_access a on a.demo_id = d.id
  where d.workspace_id = p_ws and d.status = 'published' and d.deleted_at is null
    and (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
    -- Jamais une démo d'un dossier restreint, même par un parent (comme center_public_demo)
    and public.center_public_demo(p_ws, d.id);
$$;
revoke all on function public.center_demos(uuid) from public, anon, authenticated;
