-- Purge des fichiers d'un compte supprimé : le bucket « html_live » (pages capturées, 20261201350000) rejoint la liste de
-- la purge, comme « html ». Même fonction que 20261129180000_purge_orphans_branding.sql, un bucket de plus. Idempotent.
create or replace function public.storage_orphans_claim(p_limit int default 500)
returns table (id bigint, bucket text, path text) language sql stable security definer set search_path = '' as $$
  select o.id, o.bucket, o.path from public.storage_orphans o
   where o.bucket in ('captures', 'videos', 'voices', 'html', 'html_live', 'media', 'published', 'avatars', 'branding')
   order by o.id
   limit least(greatest(coalesce(p_limit, 500), 1), 1000);
$$;
revoke all on function public.storage_orphans_claim(int) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.storage_orphans_claim(int) to service_role';
  end if;
end $$;
