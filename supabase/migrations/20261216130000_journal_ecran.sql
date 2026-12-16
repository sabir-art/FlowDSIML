-- L27 (c) : écran « Paramètres › Téléchargements » (spec docs/ux/specs/l27-journal-telechargements.md, 47f2afbd).
-- Lecture du journal par les administrateurs (filtres, période, recherche, pagination, totaux), liste des membres et
-- clés pour le filtre « Membre », et ticket de l'export CSV du journal (tracé lui-même, format « csv »).
-- Idempotente : fonctions remplacées.

-- ===== Lecture paginée =====

/**
 * Page du journal d'un espace, de la plus récente à la plus ancienne, pour un propriétaire ou un administrateur.
 *  - p_days : 7, 30, 90 ou 365 (« 12 mois ») ;
 *  - p_format, p_result : valeur exacte ou null (tous) ;
 *  - p_actor : 'u:<uuid>' (membre) ou 'k:<uuid>' (clé d'accès), ou null ;
 *  - p_search : texte cherché dans le nom de la démo, le nom ou l'adresse du membre, le nom de la clé ;
 *  - p_limit (1 à 5 000, l'export CSV lit tout d'un coup) et p_offset.
 * Rend { total, refused, rows: [...] } ; chaque ligne dit si le membre fait encore partie de l'espace et si la démo
 * existe encore (ni effacée, ni à la corbeille).
 */
create or replace function public.export_log_page(
  p_ws uuid,
  p_days int,
  p_format text default null,
  p_result text default null,
  p_actor text default null,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_out jsonb;
begin
  if not public.has_role(p_ws, 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (7, 30, 90, 365) then
    raise exception 'BAD_PERIOD' using errcode = '22023';
  end if;
  with base as (
    select l.id, l.created_at, l.format, l.origin, l.result, l.reason, l.size_bytes, l.demo_id, l.demo_title,
           l.version_number, l.actor_id, l.api_key_id,
           coalesce(p.full_name, '') as actor_name, coalesce(u.email, '') as actor_email, k.name as key_name,
           (m.user_id is not null) as actor_member,
           (d.id is not null and d.deleted_at is null) as demo_live
      from public.export_log l
      left join public.profiles p on p.id = l.actor_id
      left join auth.users u on u.id = l.actor_id
      left join public.api_keys k on k.id = l.api_key_id
      left join public.members m on m.workspace_id = l.workspace_id and m.user_id = l.actor_id
      left join public.demos d on d.id = l.demo_id
     where l.workspace_id = p_ws
       and l.created_at > now() - make_interval(days => p_days)
       and (p_format is null or l.format = p_format)
       and (p_result is null or l.result = p_result)
       and (p_actor is null
            or p_actor = 'u:' || l.actor_id::text
            or (l.api_key_id is not null and p_actor = 'k:' || l.api_key_id::text))
       and (v_q is null
            or position(v_q in lower(coalesce(l.demo_title, ''))) > 0
            or position(v_q in lower(coalesce(p.full_name, ''))) > 0
            or position(v_q in lower(coalesce(u.email, ''))) > 0
            or position(v_q in lower(coalesce(k.name, ''))) > 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'refused', (select count(*) from base where result = 'refused'),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id desc)
        from (select * from base
               order by created_at desc, id desc
               limit greatest(1, least(coalesce(p_limit, 50), 5000))
              offset greatest(0, coalesce(p_offset, 0))) r
    ), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.export_log_page(uuid, int, text, text, text, text, int, int) from public, anon;
grant execute on function public.export_log_page(uuid, int, text, text, text, text, int, int) to authenticated;

-- ===== Membres et clés présents dans le journal (filtre « Membre ») =====

/** Membres (u:…) et clés d'accès (k:…) qui ont au moins une ligne sur 12 mois, par nom. Administrateurs seulement. */
create or replace function public.export_log_actors(p_ws uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(p_ws, 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(a order by a ->> 'name', a ->> 'id')
      from (
        select distinct jsonb_build_object(
                 'id', 'u:' || l.actor_id::text,
                 'name', coalesce(nullif(p.full_name, ''), u.email, ''),
                 'key', false) as a
          from public.export_log l
          left join public.profiles p on p.id = l.actor_id
          left join auth.users u on u.id = l.actor_id
         where l.workspace_id = p_ws and l.actor_id is not null and l.api_key_id is null
           and l.created_at > now() - interval '12 months'
        union
        select distinct jsonb_build_object('id', 'k:' || l.api_key_id::text, 'name', coalesce(k.name, ''), 'key', true)
          from public.export_log l
          join public.api_keys k on k.id = l.api_key_id
         where l.workspace_id = p_ws and l.created_at > now() - interval '12 months'
      ) s
  ), '[]'::jsonb);
end $$;
revoke all on function public.export_log_actors(uuid) from public, anon;
grant execute on function public.export_log_actors(uuid) to authenticated;

-- ===== Ticket de l'export CSV du journal =====

/** Écrit la ligne « csv » de l'export du journal (spec §2 : cet export est tracé). Administrateurs seulement. */
create or replace function public.export_log_csv(p_ws uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.has_role(p_ws, 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into public.export_log (workspace_id, format, origin, actor_id, result)
    values (p_ws, 'csv', 'client', auth.uid(), 'ok')
    returning id into v_id;
  return v_id;
end $$;
revoke all on function public.export_log_csv(uuid) from public, anon;
grant execute on function public.export_log_csv(uuid) to authenticated;
