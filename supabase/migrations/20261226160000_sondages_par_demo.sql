-- SG-01 (passage « Segments et Sondages », 26/12) : l'onglet Sondages et tests s'ouvre sur une démo qui en a.
--  * survey_overview : par démo de l'espace, le nombre de sondages, tests et menus de choix (items) et de réponses sur
--    la période (responses). Seules les démos qui en ont au moins un sont rendues.
--  * items compte ce que l'onglet affiche pour la démo : les questions, les tests A/B en cours ou finis dans la
--    période (6 au plus, comme l'écran) et les menus de choix cliqués dans la période.
--  * responses : la dernière réponse de chaque visiteur à chaque question (comme survey_results), plus un choix par
--    visiteur et par menu. Un test A/B n'a pas de réponse.
--  * Mêmes règles que survey_results : rôle viewer, dossiers restreints respectés, démos en corbeille écartées.
-- Lecture seule ; rejouable.
create or replace function public.survey_overview(p_workspace uuid,
                                                  p_from timestamptz default now() - interval '30 days',
                                                  p_to timestamptz default now())
returns table (demo_id uuid, items int, responses int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(p_workspace, 'viewer') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  return query
  with d as (
    select dm.id from public.demos dm
     where dm.workspace_id = p_workspace and dm.deleted_at is null
       and public.folder_visible(dm.workspace_id, dm.folder_id)
  ), q as (
    select qq.demo_id as did, qq.id, qq.type from public.quiz_questions qq join d on d.id = qq.demo_id
  ), last as (
    -- La dernière tentative de chaque visiteur compte, question par question
    select distinct on (q.id, a.visitor_id) q.did, q.type, x.v
      from public.quiz_attempts a
      cross join lateral jsonb_array_elements(a.answers) x(v)
      join q on q.did = a.demo_id and q.id::text = x.v ->> 'questionId'
     where a.created_at between p_from and p_to
     order by q.id, a.visitor_id, a.created_at desc
  ), answers as (
    select l.did, count(*) as n from last l
     where (l.type <> 'nps' or l.v ->> 'value' is not null)
       and (l.type <> 'text' or coalesce((l.v ->> 'answered')::boolean, false))
     group by l.did
  ), ab as (
    select t.demo_id as did, least(count(*), 6) as n from public.ab_tests t join d on d.id = t.demo_id
     where t.status = 'running' or t.ended_at >= p_from
     group by t.demo_id
  ), clicks as (
    select distinct e.demo_id as did, e.step_id, e.visitor_id from public.events e join d on d.id = e.demo_id
     where e.workspace_id = p_workspace and e.occurred_at between p_from and p_to
       and e.type = 'hotspot_click' and e.props ? 'choice'
  ), menus as (
    select c.did, count(distinct c.step_id) as n, count(*) as people from clicks c group by c.did
  ), questions as (
    select q.did, count(*) as n from q group by q.did
  )
  select d.id,
         (coalesce(questions.n, 0) + coalesce(ab.n, 0) + coalesce(menus.n, 0))::int,
         (coalesce(answers.n, 0) + coalesce(menus.people, 0))::int
    from d
    left join questions on questions.did = d.id
    left join answers on answers.did = d.id
    left join ab on ab.did = d.id
    left join menus on menus.did = d.id
   where coalesce(questions.n, 0) + coalesce(ab.n, 0) + coalesce(menus.n, 0) > 0
   order by 3 desc, 2 desc, 1;
end $$;
revoke all on function public.survey_overview(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.survey_overview(uuid, timestamptz, timestamptz) to authenticated;
