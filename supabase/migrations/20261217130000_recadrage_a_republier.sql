-- Dette du 16/12 « Recadrage seulement visuel », reste à faire : depuis la migration 20261216150000, toute nouvelle
-- publication découpe la capture recadrée au cadre (options.crop retiré du manifeste de la version). Les démos mises
-- en ligne avant gardent l'image entière : la zone hors cadre reste lisible dans le fichier publié et l'export.
-- Décision du chef (17/12) : aucune réécriture ; cette fonction, en lecture seule, liste les démos de l'espace dont la
-- version en ligne a encore une étape recadrée, pour afficher « Republiez pour appliquer le recadrage ».
--  * Tout membre de l'espace (spec bandeau-republier-recadrage §3 : sans le droit de publier, le bandeau s'affiche sans
--    boutons) ; dossiers restreints respectés. Rien d'autre que ce que le membre lit déjà (démo, titre).
--  * p_demo : une seule démo (bandeau de l'éditeur) ; null : toutes celles de l'espace.
-- Idempotente : create or replace.
create or replace function public.demos_crop_to_republish(p_ws uuid, p_demo uuid default null)
returns table (demo_id uuid, title text, steps int)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, s.n::int
    from public.demos d
    join public.demo_versions v on v.id = d.current_version_id
    cross join lateral (
      select count(*) as n
        from jsonb_array_elements(case when jsonb_typeof(v.manifest -> 'steps') = 'array'
                                       then v.manifest -> 'steps' else '[]'::jsonb end) st
       where jsonb_typeof(st #> '{options,crop}') = 'object'
    ) s
   where public.has_role(p_ws, 'viewer')
     and d.workspace_id = p_ws
     and (p_demo is null or d.id = p_demo)
     and d.status = 'published'
     and d.deleted_at is null
     and public.folder_visible(d.workspace_id, d.folder_id)
     and s.n > 0
   order by d.title, d.id;
$$;
revoke all on function public.demos_crop_to_republish(uuid, uuid) from public, anon;
grant execute on function public.demos_crop_to_republish(uuid, uuid) to authenticated;
