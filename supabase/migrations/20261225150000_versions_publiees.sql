-- VE-01 : « Versions publiées » de l'éditeur (docs/ux/audit/passage-auteur-regulier-2026-12-25).
--  * demo_versions.access_mode : accès choisi à la publication. Versions d'avant : null, l'app ne l'affiche pas ;
--  * demo_versions_list : une ligne par version mise en ligne, de la plus récente à la plus ancienne. Une publication
--    interrompue (fichier de la version jamais déposé) n'y est pas ;
--  * private.demo_drafts : copie du brouillon au moment de chaque publication, pour y revenir (VE-02, 20261225160000).
--    Aucun accès direct. Une version d'avant n'en a pas : `restorable` est faux.
-- Aucune donnée modifiée ; rejouable.

alter table public.demo_versions add column if not exists access_mode text;

create table if not exists private.demo_drafts (
  id uuid primary key default gen_random_uuid(),
  demo_id uuid not null references public.demos (id) on delete cascade,
  -- Copie d'une version publiée ; null : brouillon remplacé, gardé pour l'annulation
  version_id uuid unique references public.demo_versions (id) on delete cascade,
  draft jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);
create index if not exists demo_drafts_demo_idx on private.demo_drafts (demo_id);
alter table private.demo_drafts enable row level security;
revoke all on private.demo_drafts from public, anon, authenticated;

-- Tout ce qui fait le brouillon (mêmes lignes que editor_load, sans les variables de l'espace)
create or replace function private.draft_of(p_demo uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'demo', to_jsonb(d),
    'chapters', coalesce((select jsonb_agg(to_jsonb(c) order by c.position) from public.chapters c where c.demo_id = d.id), '[]'::jsonb),
    'forms', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at) from public.forms f where f.demo_id = d.id), '[]'::jsonb),
    'steps', coalesce((select jsonb_agg(to_jsonb(s) order by s.position, s.created_at)
                         from public.live_steps() s where s.demo_id = d.id), '[]'::jsonb),
    'hotspots', coalesce((select jsonb_agg(to_jsonb(hs) order by hs.position, hs.created_at) from public.hotspots hs
                           where hs.demo_id = d.id and hs.step_id in (select s.id from public.live_steps() s where s.demo_id = d.id)), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(to_jsonb(q) order by q.position, q.created_at)
                             from public.quiz_questions q where q.demo_id = d.id), '[]'::jsonb))
  from public.demos d where d.id = p_demo
$$;
revoke all on function private.draft_of(uuid) from public, anon, authenticated;

create or replace function public.demo_versions_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.demo_drafts (demo_id, version_id, draft, created_by)
  values (new.demo_id, new.id, private.draft_of(new.demo_id), new.published_by)
  on conflict (version_id) do nothing;
  return null;
end $$;
revoke all on function public.demo_versions_draft() from public, anon, authenticated;
drop trigger if exists demo_versions_draft on public.demo_versions;
create trigger demo_versions_draft after insert on public.demo_versions
  for each row execute function public.demo_versions_draft();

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
returns table (id uuid, number int, published_at timestamptz, published_by uuid, steps int, access_mode text, online boolean, restorable boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.number, v.published_at, v.published_by,
         case when jsonb_typeof(v.manifest -> 'steps') = 'array' then jsonb_array_length(v.manifest -> 'steps') else 0 end,
         v.access_mode, d.status::text = 'published' and d.current_version_id = v.id,
         exists (select 1 from private.demo_drafts k where k.version_id = v.id)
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
