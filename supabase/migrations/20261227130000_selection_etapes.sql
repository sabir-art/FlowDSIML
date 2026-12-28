-- SEL-M « Sélectionner plusieurs étapes » (docs/ux/specs/sel-m-selection-etapes.md) : suite de la corbeille (20261227120000).
--  * trash_steps : pour plusieurs étapes, la ligne d'historique garde aussi le numéro et le titre de chacune (`items`),
--    que « Voir » déplie. Une seule étape : ligne inchangée.
--  * restore_steps (« Annuler », Ctrl Z) : rend le groupe en une transaction, tout ou rien. Une par une, une coupure au milieu
--    laissait les autres à la corbeille sans leur ligne. restore_step reste, pour les onglets ouverts avant ce lot.
-- Idempotent.

create or replace function public.trash_steps(p_demo uuid, p_steps uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.demos;
  v_ids uuid[];
  v_step int;
  v_online uuid;
  v_items jsonb;
begin
  if p_steps is null or cardinality(p_steps) = 0 or cardinality(p_steps) > 500 then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  select * into d from public.demos
   where id = p_demo and deleted_at is null and public.folder_visible(workspace_id, folder_id);
  if d.id is null then raise exception 'DEMO_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(d.workspace_id, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Les ids envoyés ne font pas foi : seules les étapes de CETTE démo comptent, dans leur ordre
  select array_agg(x.id order by x.n), min(x.n),
         jsonb_agg(jsonb_build_object('step', x.n, 'title', left(btrim(coalesce(x.title, '')), 120)) order by x.n)
    into v_ids, v_step, v_items from (
    select s.id, s.title, row_number() over (order by s.position, s.created_at) as n
    from public.live_steps() s where s.demo_id = d.id) x
   where x.id = any (p_steps);
  if v_ids is null then return jsonb_build_object('count', 0, 'online', false); end if;
  update public.steps set deleted_at = now(), deleted_by = (select auth.uid()) where id = any (v_ids);
  v_online := private.log_trashed_steps(d.id, v_ids, (select auth.uid()), now(), v_step);
  if cardinality(v_ids) > 1 then
    update public.demo_agent_log set summary_params = summary_params || jsonb_build_object('items', v_items)
     where demo_id = d.id and tool = 'delete_steps' and restored_at is null
       and restore_ref -> 'ids' = to_jsonb(v_ids) and at = now();
  end if;
  return jsonb_build_object('count', cardinality(v_ids), 'online', v_online is not null);
end $$;
revoke all on function public.trash_steps(uuid, uuid[]) from public, anon;
grant execute on function public.trash_steps(uuid, uuid[]) to authenticated;

create or replace function public.restore_steps(p_demo uuid, p_steps uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; v_n int;
begin
  if p_steps is null or cardinality(p_steps) = 0 or cardinality(p_steps) > 500 then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  select workspace_id into v_ws from public.demos
   where id = p_demo and deleted_at is null and public.folder_visible(workspace_id, folder_id);
  if v_ws is null then raise exception 'DEMO_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(v_ws, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Tout ou rien : une étape purgée, ou d'une autre démo, et rien ne revient. Déjà revenue (Historique) : laissée telle quelle
  if exists (select 1 from unnest(p_steps) x
              where not exists (select 1 from public.steps s where s.id = x and s.demo_id = p_demo)) then
    raise exception 'STEP_GONE' using errcode = 'P0001';
  end if;
  update public.steps set deleted_at = null, deleted_by = null
   where demo_id = p_demo and id = any (p_steps) and deleted_at is not null;
  get diagnostics v_n = row_count;
  -- Suppression à la main annulée : pas de ligne dans l'Historique, sauf s'il lui reste une étape à la corbeille
  delete from public.demo_agent_log l
   where l.demo_id = p_demo and l.tool = 'delete_steps' and l.summary_params -> 'manual' = 'true'::jsonb
     and l.restored_at is null and l.restore_ref -> 'ids' ?| p_steps::text[]
     and not exists (select 1 from public.steps s where s.demo_id = p_demo and s.deleted_at is not null
                        and l.restore_ref -> 'ids' ? s.id::text);
  return v_n;
end $$;
revoke all on function public.restore_steps(uuid, uuid[]) from public, anon;
grant execute on function public.restore_steps(uuid, uuid[]) to authenticated;
