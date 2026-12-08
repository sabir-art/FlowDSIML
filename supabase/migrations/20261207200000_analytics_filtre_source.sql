-- L19 (dette du 02/12) : le filtre « Source » d'Analytics s'applique aussi aux onglets Sondages et Segments,
-- et le filtre « Démo » à l'onglet Segments (spec l19-analytics-avance.md : les filtres du haut s'appliquent à
-- tous les onglets, sauf Temps réel et Alertes).
--
-- Nouvelles surcharges, sans drop : les anciennes signatures restent pour les clients déjà chargés.
-- Le nouveau paramètre est obligatoire (sans valeur par défaut) et placé avant ceux qui en ont : un appel sans
-- p_source n'atteint que l'ancienne fonction, un appel avec p_source (null = toutes les sources) que la nouvelle.
-- Aucune ambiguïté en appels nommés (PostgREST). Limite : un appel positionnel avec un littéral non typé en
-- deuxième position pourrait hésiter entre text et timestamptz (personne n'appelle ainsi).
--
-- Source d'un événement : « page » (lecteur de la page publique), « link » (lien personnalisé), « embed »
-- (intégration), sinon « direct » (lien public), comme workspace_analytics (20261125150000). Pour un sondage (quiz_attempts n'a pas de source), la source est celle de la session
-- du visiteur, c'est-à-dire celle de son premier événement sur la démo dans la période (règle du chef, 02/12).

-- ===== Sondages : réponses filtrées par la source du visiteur =====
create or replace function public.survey_results(p_demo uuid, p_source text,
                                                 p_from timestamptz default now() - interval '30 days',
                                                 p_to timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.demos where id = p_demo and public.folder_visible(workspace_id, folder_id);
  if v_ws is null or not public.has_role(v_ws, 'viewer') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if p_source is not null and p_source not in ('direct', 'embed', 'link', 'page') then
    raise exception 'Source inconnue' using errcode = '22023';
  end if;
  return coalesce((
    with qs as (
      select q.id, q.type, q.prompt, q.answers, q.position from public.quiz_questions q where q.demo_id = p_demo
    ), first_src as (
      select distinct on (e.visitor_id) e.visitor_id,
        case when e.channel = 'page' then 'page' when e.link_id is not null then 'link' when e.embed_origin is not null then 'embed' else 'direct' end as source
      from public.events e
      where p_source is not null and e.demo_id = p_demo and e.occurred_at between p_from and p_to
      order by e.visitor_id, e.occurred_at
    ), last as (
      select distinct on (a.visitor_id, d ->> 'questionId') a.visitor_id, d
      from public.quiz_attempts a, jsonb_array_elements(a.answers) d
      where a.demo_id = p_demo and a.created_at between p_from and p_to
        and (p_source is null
             or exists (select 1 from first_src f where f.visitor_id = a.visitor_id and f.source = p_source))
      order by a.visitor_id, d ->> 'questionId', a.created_at desc
    )
    select jsonb_agg(jsonb_build_object('id', qs.id, 'type', qs.type, 'prompt', qs.prompt,
      'responses', (select count(*) from last where last.d ->> 'questionId' = qs.id::text
                      and (qs.type <> 'nps' or last.d ->> 'value' is not null)
                      and (qs.type <> 'text' or coalesce((last.d ->> 'answered')::boolean, false))),
      'nps', case when qs.type = 'nps' then (
        select jsonb_build_object('histogram', (select jsonb_agg(coalesce(c.n, 0) order by g.v) from generate_series(0, 10) g(v)
                 left join (select (last.d ->> 'value')::int as v, count(*) n from last
                            where last.d ->> 'questionId' = qs.id::text and last.d ->> 'value' is not null group by 1) c on c.v = g.v),
          'score', case when count(*) >= 20 then round(100.0 * (count(*) filter (where (last.d ->> 'value')::int >= 9)
                                                 - count(*) filter (where (last.d ->> 'value')::int <= 6)) / count(*))::int end)
        from last where last.d ->> 'questionId' = qs.id::text and last.d ->> 'value' is not null) end,
      'choices', case when qs.type in ('single', 'multiple', 'truefalse') then (
        select jsonb_agg(jsonb_build_object('id', ans ->> 'id', 'label', ans ->> 'label',
                 'n', (select count(*) from last where last.d ->> 'questionId' = qs.id::text
                        and coalesce(last.d -> 'answerIds', '[]'::jsonb) ? (ans ->> 'id'))))
        from jsonb_array_elements(qs.answers) ans) end)
      order by qs.position)
    from qs), '[]'::jsonb);
end $$;

-- ===== Menus de choix : clics et complétions filtrés par la source de l'événement =====
create or replace function public.choice_results(p_demo uuid, p_source text,
                                                 p_from timestamptz default now() - interval '30 days',
                                                 p_to timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.demos where id = p_demo and public.folder_visible(workspace_id, folder_id);
  if v_ws is null or not public.has_role(v_ws, 'viewer') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if p_source is not null and p_source not in ('direct', 'embed', 'link', 'page') then
    raise exception 'Source inconnue' using errcode = '22023';
  end if;
  return coalesce((
    with ev as (
      select e.step_id, e.type, e.props, e.visitor_id
      from public.events e
      where e.demo_id = p_demo and e.occurred_at between p_from and p_to
        and (p_source is null or p_source =
             case when e.channel = 'page' then 'page' when e.link_id is not null then 'link' when e.embed_origin is not null then 'embed' else 'direct' end)
    ), c as (
      select ev.step_id, ev.props ->> 'choice' as label, ev.visitor_id
      from ev where ev.type = 'hotspot_click' and ev.props ? 'choice'
    ), done as (
      select distinct visitor_id from ev where type = 'demo_complete'
    )
    select jsonb_agg(jsonb_build_object('stepId', step_id, 'choices', choices))
    from (select step_id, jsonb_agg(jsonb_build_object('label', label, 'visitors', n, 'completed', k) order by n desc) as choices
          from (select c.step_id, c.label, count(distinct c.visitor_id) as n,
                       count(distinct c.visitor_id) filter (where c.visitor_id in (select visitor_id from done)) as k
                from c group by 1, 2) x
          group by step_id) y), '[]'::jsonb);
end $$;

-- ===== Segments : visiteurs d'une démo et d'une source =====
-- Même calcul que private.segment_visitors (20261120090000), sur les seuls événements de la démo et de la source
create or replace function private.segment_visitors(p_ws uuid, p_def jsonb, p_from timestamptz, p_to timestamptz,
                                                    p_demo uuid, p_source text)
returns text[] language sql stable security definer set search_path = '' as $$
  with ev as (
    select e.* from public.events e
    join public.demos d on d.id = e.demo_id and d.deleted_at is null
    where e.workspace_id = p_ws and e.occurred_at >= p_from and e.occurred_at <= p_to
      and (p_demo is null or e.demo_id = p_demo)
      and (p_source is null or p_source =
           case when e.channel = 'page' then 'page' when e.link_id is not null then 'link' when e.embed_origin is not null then 'embed' else 'direct' end)
  ), keys as (
    select distinct ev.visitor_id, ev.session_id, private.visitor_key(p_ws, ev.visitor_id) as vkey
    from ev where ev.visitor_id not like 's:%'
  ), retk as (
    select distinct k.vkey
    from keys k
    join private.visit_sessions(p_ws, (select array_agg(distinct vkey) from keys)) vs
      on vs.session_id = k.session_id and vs.visitor_key = k.vkey
    where vs.visit_no >= 2
      and coalesce((select w.visit_measure from public.workspaces w where w.id = p_ws), false)
  ), ret as (
    select distinct k.visitor_id from keys k join retk r on r.vkey = k.vkey
  ), a as (
    select e.visitor_id, jsonb_build_object(
      'device', (array_agg(e.device order by e.occurred_at desc) filter (where e.device is not null))[1],
      'browser', (array_agg(e.browser order by e.occurred_at desc) filter (where e.browser is not null))[1],
      'os', (array_agg(e.os order by e.occurred_at desc) filter (where e.os is not null))[1],
      'lang', (array_agg(e.lang order by e.occurred_at desc) filter (where e.lang is not null))[1],
      'country', (array_agg(e.country order by e.occurred_at desc) filter (where e.country is not null))[1],
      'source', (array_agg(case when e.channel = 'page' then 'page' when e.link_id is not null then 'link' when e.embed_origin is not null then 'embed'
                                else 'direct' end order by e.occurred_at))[1],
      'referrer', (array_agg(e.referrer_host order by e.occurred_at) filter (where e.referrer_host is not null))[1],
      'demos', to_jsonb(array_agg(distinct e.demo_id::text)),
      'completed', bool_or(e.type = 'demo_complete'),
      'cta', bool_or(e.type = 'cta_click'),
      'steps', coalesce(max(e.step_index) + 1, 0),
      'lead', exists (select 1 from public.leads l where l.workspace_id = p_ws and l.visitor_id = e.visitor_id),
      'returning', exists (select 1 from ret where ret.visitor_id = e.visitor_id)
    ) as attrs
    from ev e
    group by e.visitor_id
  )
  select coalesce(array_agg(a.visitor_id), '{}') from a
  where case when p_def ->> 'match' = 'any'
    then (select bool_or(private.segment_match(a.attrs, c)) from jsonb_array_elements(p_def -> 'conditions') c)
    else (select bool_and(private.segment_match(a.attrs, c)) from jsonb_array_elements(p_def -> 'conditions') c) end;
$$;

create or replace function public.segment_count(p_workspace uuid, p_segment jsonb, p_demo uuid, p_source text,
                                                p_from timestamptz, p_to timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(p_workspace, 'viewer') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  -- La démo filtrée doit être de l'espace et visible (dossier restreint compris)
  if p_demo is not null and not exists (
    select 1 from public.demos d where d.id = p_demo and d.workspace_id = p_workspace and d.deleted_at is null
      and public.folder_visible(d.workspace_id, d.folder_id)) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_source is not null and p_source not in ('direct', 'embed', 'link', 'page') then
    raise exception 'Source inconnue' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'visitors', cardinality(private.segment_visitors(p_workspace, private.segment_def(p_workspace, p_segment),
                                                     p_from, p_to, p_demo, p_source)),
    'total', (select count(distinct visitor_id) from public.events e
              join public.demos d on d.id = e.demo_id and d.deleted_at is null
                and not (d.folder_id is not null and d.folder_id = any ((select public.my_hidden_folders())::uuid[]))
              where e.workspace_id = p_workspace and e.occurred_at >= p_from and e.occurred_at <= p_to
                and (p_demo is null or e.demo_id = p_demo)
                and (p_source is null or p_source =
                     case when e.channel = 'page' then 'page' when e.link_id is not null then 'link' when e.embed_origin is not null then 'embed'
                          else 'direct' end)));
end $$;

revoke all on function private.segment_visitors(uuid, jsonb, timestamptz, timestamptz, uuid, text) from public;
revoke all on function public.survey_results(uuid, text, timestamptz, timestamptz) from public, anon;
revoke all on function public.choice_results(uuid, text, timestamptz, timestamptz) from public, anon;
revoke all on function public.segment_count(uuid, jsonb, uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.survey_results(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.choice_results(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.segment_count(uuid, jsonb, uuid, text, timestamptz, timestamptz) to authenticated;
