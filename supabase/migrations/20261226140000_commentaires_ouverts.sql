-- RE-02 (passage « responsable d'équipe », 26/12) : la page Démos montre les commentaires ouverts de chaque démo.
--  * open_comments : par démo de l'espace, le nombre de commentaires non résolus et le premier d'entre eux (première
--    étape, puis le plus ancien), pour ouvrir l'éditeur dessus. Aucun texte ni auteur : l'éditeur les lit sous sa RLS.
--  * Mêmes règles que la liste : membre de l'espace, dossiers restreints respectés, ni démo ni étape en corbeille.
-- Lecture seule ; rejouable.
create or replace function public.open_comments(p_ws uuid)
returns table (demo_id uuid, open int, step_id uuid, comment_id uuid)
language sql stable security definer set search_path = '' as $$
  select c.demo_id,
         count(*)::int,
         (array_agg(c.step_id order by s.position, c.created_at, c.id))[1],
         (array_agg(c.id order by s.position, c.created_at, c.id))[1]
    from public.step_comments c
    join public.steps s on s.id = c.step_id and s.deleted_at is null
    join public.demos d on d.id = c.demo_id and d.deleted_at is null
   where public.has_role(p_ws, 'viewer')
     and d.workspace_id = p_ws
     and c.resolved_at is null
     and public.folder_visible(d.workspace_id, d.folder_id)
   group by c.demo_id
   order by c.demo_id;
$$;
revoke all on function public.open_comments(uuid) from public, anon;
grant execute on function public.open_comments(uuid) to authenticated;
