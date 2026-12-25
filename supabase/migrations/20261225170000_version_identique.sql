-- VE-02, recette UX du 25/12 : reconnaître un brouillon identique à une version publiée.
--  * demo_versions_same : les versions dont le contenu est celui du brouillon (« Revenir à cette version » y est inactif) ;
--  * revenir à la version en ligne, ou à un brouillon qui lui est identique, remet la date de sa publication : la démo est
--    « Publiée », pas « Modifiée », dans l'éditeur comme dans la liste.
-- Aucune donnée modifiée ; rejouable.

-- Contenu comparable d'une copie : sans dates, sans rang écrit (l'ordre des lignes suffit), sans détection « ignorée »
create or replace function private.draft_core(p_draft jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'demo', (select jsonb_object_agg(k, p_draft -> 'demo' -> k)
               from unnest(array['title', 'settings', 'sandbox', 'device', 'viewport', 'cover_path', 'theme_id', 'presenter_notes']) k),
    'steps', (select jsonb_agg((e.s - array['created_at', 'updated_at', 'deleted_at', 'deleted_by', 'position'])
                || case when jsonb_typeof(e.s #> '{element_meta,pii}') = 'array' then
                     jsonb_build_object('element_meta', (e.s -> 'element_meta') || jsonb_build_object('pii',
                       (select jsonb_agg(case when jsonb_typeof(x.v) = 'object' then x.v - 'ignored' else x.v end order by x.o)
                          from jsonb_array_elements(e.s #> '{element_meta,pii}') with ordinality as x(v, o))))
                   else '{}'::jsonb end order by e.n)
                from jsonb_array_elements(p_draft -> 'steps') with ordinality as e(s, n)),
    'chapters', (select jsonb_agg(e.r - array['created_at', 'updated_at', 'position'] order by e.n)
                   from jsonb_array_elements(p_draft -> 'chapters') with ordinality as e(r, n)),
    'questions', (select jsonb_agg(e.r - array['created_at', 'updated_at', 'position'] order by e.n)
                    from jsonb_array_elements(p_draft -> 'questions') with ordinality as e(r, n)),
    'forms', (select jsonb_agg(r - array['created_at', 'updated_at'] order by r ->> 'id') from jsonb_array_elements(p_draft -> 'forms') r),
    'hotspots', (select jsonb_agg(r - array['created_at', 'updated_at'] order by r ->> 'id')
                   from jsonb_array_elements(p_draft -> 'hotspots') r)))
$$;
revoke all on function private.draft_core(jsonb) from public, anon, authenticated;

create or replace function public.demo_versions_same(p_demo uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  with now_ as materialized (
    select private.draft_core(private.draft_of(d.id)) as core from public.demos d
     where d.id = p_demo and d.deleted_at is null
       and public.has_role(d.workspace_id, 'viewer') and public.folder_visible(d.workspace_id, d.folder_id))
  select k.version_id from private.demo_drafts k, now_ n
   where k.demo_id = p_demo and k.version_id is not null and private.draft_core(k.draft) = n.core
$$;
revoke all on function public.demo_versions_same(uuid) from public, anon;
grant execute on function public.demo_versions_same(uuid) to authenticated;

-- Même déclencheur ; private.swap_draft seul peut garder une date, le temps de son instruction
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := coalesce(nullif(current_setting('tutoclick.updated_at', true), '')::timestamptz, now());
  return new;
end $$;

-- Garde le brouillon actuel, puis pose l'autre ; rend de quoi y revenir
create or replace function private.swap_draft(p_demo uuid, p_draft jsonb, p_recheck boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kept uuid;
  v_voices int;
  v_online timestamptz;
begin
  if not exists (select 1 from public.demos d where d.id = p_demo and d.deleted_at is null
      and public.has_role(d.workspace_id, 'editor') and public.folder_visible(d.workspace_id, d.folder_id)) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into private.demo_drafts (demo_id, draft, created_by)
    values (p_demo, private.draft_of(p_demo), (select auth.uid())) returning id into v_kept;
  v_voices := private.apply_draft(p_demo, p_draft, p_recheck);
  select v.published_at into v_online
    from public.demos d
    join public.demo_versions v on v.id = d.current_version_id
    join private.demo_drafts k on k.version_id = v.id
   where d.id = p_demo and d.status::text = 'published'
     and private.draft_core(k.draft) = private.draft_core(private.draft_of(p_demo));
  if v_online is not null then
    perform set_config('tutoclick.updated_at', v_online::text, true);
    update public.demos set updated_at = v_online where id = p_demo;
    perform set_config('tutoclick.updated_at', '', true);
  end if;
  return jsonb_build_object('kept', v_kept, 'voices', v_voices);
end $$;
revoke all on function private.swap_draft(uuid, jsonb, boolean) from public, anon, authenticated;
