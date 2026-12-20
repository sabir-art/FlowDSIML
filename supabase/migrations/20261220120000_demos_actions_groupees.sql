-- r107 (spec mes-demos-selection-vignettes §3 à §5) : actions groupées de Mes démos.
-- Chaque démo est traitée seule : une démo refusée (droits, démo introuvable) est nommée dans le résultat et
-- n'arrête pas les autres. 200 démos au plus par appel.
--  * archive   : statut « archived » ; une démo publiée n'est plus servie (demo_gate exige « published ») ;
--  * unarchive : statut « draft » (la publication n'est pas remise : il faut republier) ;
--  * delete    : suppression douce (deleted_at) ; les liens cessent de marcher (demo_gate refuse une démo supprimée) ;
--  * restore   : annule une suppression douce : la démo et sa publication reviennent telles quelles ;
--  * move      : dossier (p_folder, ou null pour « Sans dossier »), du même espace et visible pour la personne.
-- Le résultat : { done: [{ id, was }], refused: [{ id, reason }] }, « was » étant le statut d'avant (annulation).
create or replace function public.demos_bulk(p_ids uuid[], p_action text, p_folder uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  d public.demos;
  v_done jsonb := '[]'::jsonb;
  v_refused jsonb := '[]'::jsonb;
  v_folder_ws uuid;
begin
  if p_action is null or p_action not in ('archive', 'unarchive', 'delete', 'restore', 'move') then
    raise exception 'BAD_ACTION';
  end if;
  if coalesce(cardinality(p_ids), 0) > 200 then raise exception 'TOO_MANY'; end if;
  if p_action = 'move' and p_folder is not null then
    select workspace_id into v_folder_ws from public.folders where id = p_folder;
    if v_folder_ws is null then raise exception 'BAD_FOLDER'; end if;
  end if;
  foreach v_id in array coalesce(p_ids, '{}'::uuid[]) loop
    select * into d from public.demos where id = v_id;
    if d.id is null
       or (p_action = 'restore') <> (d.deleted_at is not null) then
      v_refused := v_refused || jsonb_build_object('id', v_id, 'reason', 'not_found');
      continue;
    end if;
    if not public.has_role(d.workspace_id, 'editor')
       or not public.folder_visible(d.workspace_id, d.folder_id) then
      v_refused := v_refused || jsonb_build_object('id', v_id, 'reason', 'forbidden');
      continue;
    end if;
    if p_action = 'move' and p_folder is not null
       and (v_folder_ws <> d.workspace_id or not public.folder_visible(d.workspace_id, p_folder)) then
      v_refused := v_refused || jsonb_build_object('id', v_id, 'reason', 'forbidden');
      continue;
    end if;
    if p_action = 'archive' then
      update public.demos set status = 'archived' where id = v_id;
    elsif p_action = 'unarchive' then
      update public.demos set status = 'draft' where id = v_id and status = 'archived';
    elsif p_action = 'delete' then
      update public.demos set deleted_at = now() where id = v_id;
    elsif p_action = 'restore' then
      update public.demos set deleted_at = null where id = v_id;
    else
      update public.demos set folder_id = p_folder where id = v_id;
    end if;
    v_done := v_done || jsonb_build_object('id', v_id, 'was', d.status, 'folder', d.folder_id);
  end loop;
  return jsonb_build_object('done', v_done, 'refused', v_refused);
end $$;
revoke all on function public.demos_bulk(uuid[], text, uuid) from public, anon;
grant execute on function public.demos_bulk(uuid[], text, uuid) to authenticated;

-- Annulation d'un archivage ou d'un désarchivage : chaque démo reprend son statut d'avant. « published » n'est
-- remis que si la démo a une version publiée ; sinon elle redevient brouillon.
create or replace function public.demos_status_restore(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  d public.demos;
  v_status public.demo_status;
  v_done jsonb := '[]'::jsonb;
  v_refused jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'BAD_ITEMS';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into d from public.demos
     where id = (case when (v_item ->> 'id') ~ '^[0-9a-f-]{36}$' then (v_item ->> 'id')::uuid end)
       and deleted_at is null;
    if d.id is null or coalesce(v_item ->> 'status', '') not in ('draft', 'published', 'archived') then
      v_refused := v_refused || jsonb_build_object('id', v_item ->> 'id', 'reason', 'not_found');
      continue;
    end if;
    if not public.has_role(d.workspace_id, 'editor')
       or not public.folder_visible(d.workspace_id, d.folder_id) then
      v_refused := v_refused || jsonb_build_object('id', d.id, 'reason', 'forbidden');
      continue;
    end if;
    v_status := (v_item ->> 'status')::public.demo_status;
    if v_status = 'published' and d.current_version_id is null then v_status := 'draft'; end if;
    update public.demos set status = v_status where id = d.id;
    v_done := v_done || jsonb_build_object('id', d.id, 'was', d.status);
  end loop;
  return jsonb_build_object('done', v_done, 'refused', v_refused);
end $$;
revoke all on function public.demos_status_restore(jsonb) from public, anon;
grant execute on function public.demos_status_restore(jsonb) to authenticated;
