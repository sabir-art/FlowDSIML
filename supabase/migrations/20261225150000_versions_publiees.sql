-- VE-01 : « Versions publiées » de l'éditeur (docs/ux/audit/passage-auteur-regulier-2026-12-25).
--  * demo_versions.access_mode : accès choisi à la publication. Versions d'avant : null, l'app ne l'affiche pas ;
--  * demo_versions_list : une ligne par version mise en ligne, de la plus récente à la plus ancienne. Une publication
--    interrompue (fichier de la version jamais déposé) n'y est pas.
-- Aucune donnée modifiée ; rejouable.

alter table public.demo_versions add column if not exists access_mode text;

create or replace function public.demo_versions_access()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.access_mode := coalesce((select a.mode from public.demo_access a where a.demo_id = new.demo_id), 'link');
  return new;
end $$;
revoke all on function public.demo_versions_access() from public, anon, authenticated;
drop trigger if exists demo_versions_access on public.demo_versions;
create trigger demo_versions_access before insert on public.demo_versions
  for each row execute function public.demo_versions_access();

create or replace function public.demo_versions_list(p_demo uuid)
returns table (id uuid, number int, published_at timestamptz, published_by uuid, steps int, access_mode text, online boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.number, v.published_at, v.published_by,
         case when jsonb_typeof(v.manifest -> 'steps') = 'array' then jsonb_array_length(v.manifest -> 'steps') else 0 end,
         v.access_mode, d.status::text = 'published' and d.current_version_id = v.id
    from public.demos d
    join public.demo_versions v on v.demo_id = d.id
   where d.id = p_demo and d.deleted_at is null
     and public.has_role(d.workspace_id, 'viewer') and public.folder_visible(d.workspace_id, d.folder_id)
     and (v.id = d.current_version_id or exists (
       select 1 from storage.objects o
        where o.bucket_id = 'published' and o.name = d.id::text || '/v' || v.number || '.json'))
   order by v.number desc
$$;
revoke all on function public.demo_versions_list(uuid) from public, anon;
grant execute on function public.demo_versions_list(uuid) to authenticated;
