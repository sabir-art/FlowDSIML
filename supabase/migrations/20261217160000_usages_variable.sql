-- AGENT-01 §1 quater (décision UX du 17/12) : une variable appartient à l'espace ; l'agent doit savoir où elle sert
-- avant de la modifier ou de la supprimer (M si elle ne sert que dans la démo ouverte ou nulle part, C sinon).
-- Cette fonction, en lecture seule, compte les usages de {{clé}} dans les titres et textes des étapes et des bulles
-- des démos actives de l'espace (même champ que Paramètres › Variables).
--  * Une ligne par démo qui l'utilise. Démos que le membre lit (dossiers restreints respectés) : identifiant et titre.
--    Démos qu'il ne voit pas : une seule ligne sans identifiant ni titre, avec leur nombre (`hidden`) et leurs usages.
--  * Membre de l'espace seulement (rôle Lecteur au moins) ; clé au format des variables, sinon aucune ligne.
-- Idempotente : create or replace.
create or replace function public.variable_usage(p_ws uuid, p_key text)
returns table (demo_id uuid, title text, uses int, hidden int)
language sql stable security definer set search_path = '' as $$
  with pat as (
    select '\{\{\s*' || p_key || '\s*(\|[^}]*)?\}\}' as re
     where p_key ~ '^[a-z][a-z0-9_]{0,39}$'
  ),
  texts as (
    select s.demo_id, coalesce(s.title, '') || ' ' || coalesce(s.body, '') as t
      from public.live_steps() s where s.workspace_id = p_ws
    union all
    select h.demo_id, coalesce(h.title, '') || ' ' || coalesce(h.body, '')
      from public.hotspots h where h.workspace_id = p_ws
  ),
  per as (
    select d.id, d.title, public.folder_visible(d.workspace_id, d.folder_id) as seen,
           sum(regexp_count(x.t, pat.re))::int as n
      from texts x
      cross join pat
      join public.demos d on d.id = x.demo_id and d.workspace_id = p_ws and d.deleted_at is null
     group by d.id, d.title, d.workspace_id, d.folder_id
    having sum(regexp_count(x.t, pat.re)) > 0
  )
  select id, title, n, 0 from per where public.has_role(p_ws, 'viewer') and seen
  union all
  select null, null, sum(n)::int, count(*)::int from per
   where public.has_role(p_ws, 'viewer') and not seen
  having count(*) > 0
  order by 2 nulls last, 1;
$$;
revoke all on function public.variable_usage(uuid, text) from public, anon;
grant execute on function public.variable_usage(uuid, text) to authenticated;
