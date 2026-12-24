-- r108 §2 : vignette choisie. demos.cover_path désigne un fichier du bucket captures, copié au moment du choix
-- (« <espace>/<démo>/cover-<étape>-<aléa>.webp », masques déjà incrustés). À la publication, le manifeste reçoit
-- « cover » (« assets/cover-… ») et l'application copie le fichier dans le bucket published ; le catalogue
-- public (center_demos) montre alors cette vignette avant l'image de la première étape.
-- Le chemin n'est repris que s'il est dans l'espace de la démo (une démo dupliquée garde la vignette de
-- l'original, du même espace). Nouveau fichier ; idempotent ; aucune suppression.

create or replace function private.demo_versions_cover() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_path text;
begin
  select d.cover_path into v_path from public.demos d where d.id = new.demo_id;
  if v_path ~ ('^' || new.workspace_id::text || '/[0-9a-f-]{36}/cover-[A-Za-z0-9_-]{1,80}\.(webp|png|jpe?g)$') then
    new.manifest := new.manifest || jsonb_build_object('cover', 'assets/' || split_part(v_path, '/', 3));
  else
    new.manifest := new.manifest - 'cover';
  end if;
  return new;
end $$;
revoke all on function private.demo_versions_cover() from public, anon, authenticated;

drop trigger if exists demo_versions_cover on public.demo_versions;
create trigger demo_versions_cover before insert on public.demo_versions
  for each row execute function private.demo_versions_cover();

-- Redéfinie à l'identique de 20261224100000_catalogue_type_vignette.sql, plus la vignette choisie.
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
      -- r108 : vignette choisie publiée, sinon l'image de la première étape
      'cover', case when (v.manifest ->> 'cover') ~ '^assets/cover-[\w.-]+$' then v.manifest ->> 'cover'
                    when (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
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
