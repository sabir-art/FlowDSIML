-- RE-04 (passage « responsable d'équipe », 26/12) : rechercher un e-mail dans l'onglet Leads de l'espace.
--  * workspace_leads_search : la lecture de workspace_leads, avec une partie d'adresse en plus. Le texte cherché est pris
--    tel quel (« % » et « _ » ne sont pas des jokers), sans tenir compte des majuscules.
--  * workspace_leads garde sa signature et son résultat : elle appelle la première sans recherche. Une seule règle d'accès.
-- Lecture seule ; rejouable.
create or replace function public.workspace_leads_search(
  p_workspace uuid, p_search text, p_from timestamptz, p_to timestamptz default now(), p_demo uuid default null,
  p_limit integer default 50, p_offset integer default 0, p_segment jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = ''
AS $function$
declare
  v_vis text[];
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  if not public.has_role(p_workspace, 'editor') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if p_segment is not null then
    v_vis := private.segment_visitors(p_workspace, private.segment_def(p_workspace, p_segment), p_from, p_to);
    if cardinality(v_vis) < 5 then
      return jsonb_build_object('total', 0, 'rows', '[]'::jsonb, 'tooSmall', true);
    end if;
  end if;
  return (
    with l as (
      select l.* from public.leads l
      left join public.demos d on d.id = l.demo_id
      where l.workspace_id = p_workspace and l.created_at >= p_from and l.created_at <= p_to
        and (d.id is null or (d.deleted_at is null and not (d.folder_id is not null and d.folder_id = any ((select public.my_hidden_folders())::uuid[]))))
        and (p_demo is null or l.demo_id = p_demo)
        and (v_vis is null or l.visitor_id = any (v_vis))
        and (v_q = '' or strpos(lower(l.email), v_q) > 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from l),
      'rows', coalesce((select jsonb_agg(r order by r.created_at desc) from (
        select l.id, l.email, l.fields, l.consent, l.created_at, l.demo_id,
          p.max_step, coalesce(p.completed, false) as completed,
          (select count(*) from public.steps st where st.demo_id = l.demo_id) as steps_total
        from l
        left join lateral (
          select max(e.step_index) as max_step, bool_or(e.type = 'demo_complete') as completed
          from public.events e
          where e.workspace_id = p_workspace and e.demo_id = l.demo_id and e.visitor_id = l.visitor_id
        ) p on true
        order by l.created_at desc
        limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset)
      ) r), '[]'::jsonb)
    )
  );
end $function$;
revoke all on function public.workspace_leads_search(uuid, text, timestamptz, timestamptz, uuid, integer, integer, jsonb)
  from public, anon;
grant execute on function public.workspace_leads_search(uuid, text, timestamptz, timestamptz, uuid, integer, integer, jsonb)
  to authenticated;

create or replace function public.workspace_leads(p_workspace uuid, p_from timestamptz, p_to timestamptz default now(),
  p_demo uuid default null, p_limit integer default 50, p_offset integer default 0, p_segment jsonb default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.workspace_leads_search(p_workspace, null, p_from, p_to, p_demo, p_limit, p_offset, p_segment);
$$;
revoke all on function public.workspace_leads(uuid, timestamptz, timestamptz, uuid, integer, integer, jsonb) from public, anon;
grant execute on function public.workspace_leads(uuid, timestamptz, timestamptz, uuid, integer, integer, jsonb) to authenticated;
