-- L27 (a) : ticket et journal des exports (décision du propriétaire du 15/12, « on fait tout le plan » ; colonnes et
-- résultats de la spec UX l27-journal-telechargements.md §6, 8c2c5c49).
-- Chaque fichier d'export produit par l'app (PDF, HTML accessible, GIF, MP4, paquet SCORM, version hors ligne) demande
-- d'abord un ticket au serveur : export_begin vérifie le membre, l'accès au dossier, la règle « Téléchargement des
-- exports » (share_rules.exports_allowed) et la version publiée, et écrit une ligne au journal, acceptée ou refusée.
-- Limite (dite au propriétaire) : pour les fichiers fabriqués dans le navigateur, c'est de la traçabilité, pas une
-- garantie ; un membre qui contourne l'app produit un fichier sans ticket. La partie (b) fabrique PDF, HTML et SCORM
-- côté serveur.
-- Journal lisible par les administrateurs et le propriétaire de l'espace, en lecture seule, gardé 12 mois.

-- ===== Table =====

create table if not exists public.export_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Démo : identifiant (null une fois la démo effacée), nom et numéro de version au moment de l'export
  demo_id uuid references public.demos (id) on delete set null,
  demo_title text,
  version_id uuid references public.demo_versions (id) on delete set null,
  version_number int,
  -- csv : export du journal lui-même (spec §6) ; d'autres exports de données pourront s'ajouter (v2)
  format text not null check (format in ('pdf', 'html', 'gif', 'mp4', 'scorm', 'offline', 'csv')),
  -- client : fichier fabriqué dans le navigateur avec un ticket ; server : fabriqué par le serveur (partie b)
  origin text not null default 'client' check (origin in ('client', 'server')),
  -- Membre, ou clé d'accès de l'API (partie b)
  actor_id uuid references auth.users (id) on delete set null,
  api_key_id uuid references public.api_keys (id) on delete set null,
  result text not null default 'ok' check (result in ('ok', 'refused', 'failed')),
  -- Raison d'un refus ou d'un échec : rule (règle de l'espace), access (rôle ou dossier), rate (plafond horaire),
  -- unknown (refus sans cause précise), failed (fabrication)
  reason text check (reason in ('rule', 'access', 'rate', 'unknown', 'failed')),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now(),
  constraint export_log_reason_ck check ((result = 'ok') = (reason is null))
);
create index if not exists export_log_ws_created on public.export_log (workspace_id, created_at desc);
create index if not exists export_log_actor_created on public.export_log (actor_id, created_at desc);

alter table public.export_log enable row level security;
drop policy if exists export_log_select on public.export_log;
create policy export_log_select on public.export_log
  for select to authenticated
  using (public.has_role(workspace_id, 'admin'));
-- Lecture seule pour tous : les lignes s'écrivent par les fonctions serveur seulement
revoke insert, update, delete on public.export_log from anon, authenticated;

-- ===== Ticket =====

/**
 * Ticket d'export. Rend {"ok": true, "id": …} et écrit une ligne « ok » ; ou {"ok": false, "code": …} :
 *  - RULE_EXPORTS (règle de l'espace) et FORBIDDEN pour un membre sans accès au dossier : ligne « refused » écrite ;
 *  - RATE_LIMIT (60 demandes en une heure par personne, sans compter les refus du plafond) : « minutes » avant la
 *    prochaine place ; une ligne « refused / rate » au plus par heure et par personne ;
 *  - FORBIDDEN pour une personne hors de l'espace (aucune ligne : on n'écrit pas dans le journal d'un autre espace)
 *    et NOT_PUBLISHED : aucune ligne.
 * BAD_FORMAT est une erreur (appel mal formé).
 */
create or replace function public.export_begin(p_demo uuid, p_format text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_title text;
  v_status public.demo_status;
  v_version uuid;
  v_number int;
  v_id uuid;
  v_result text := 'ok';
  v_reason text;
  v_oldest timestamptz;
begin
  if p_format is null or p_format not in ('pdf', 'html', 'gif', 'mp4', 'scorm', 'offline') then
    raise exception 'BAD_FORMAT' using errcode = '22023';
  end if;
  select d.workspace_id, d.title, d.status, d.current_version_id, v.number
    into v_ws, v_title, v_status, v_version, v_number
    from public.demos d left join public.demo_versions v on v.id = d.current_version_id
    where d.id = p_demo and d.deleted_at is null;
  if v_ws is null or auth.uid() is null or not public.has_role(v_ws, 'viewer') then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  -- Plafond : la 60e demande de l'heure glissante (hors refus du plafond) libère sa place une heure après
  select created_at into v_oldest from public.export_log
    where actor_id = auth.uid() and created_at > now() - interval '1 hour' and reason is distinct from 'rate'
    order by created_at desc offset 59 limit 1;
  if v_oldest is not null then
    if not exists (select 1 from public.export_log where actor_id = auth.uid() and reason = 'rate'
                   and created_at > now() - interval '1 hour') then
      insert into public.export_log
        (workspace_id, demo_id, demo_title, version_id, version_number, format, origin, actor_id, result, reason)
        values (v_ws, p_demo, v_title, v_version, v_number, p_format, 'client', auth.uid(), 'refused', 'rate');
    end if;
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMIT',
      'minutes', greatest(1, ceil(extract(epoch from (v_oldest + interval '1 hour' - now())) / 60)::int));
  end if;
  if not public.demo_visible(p_demo) then
    v_result := 'refused';
    v_reason := 'access';
  elsif not (public.share_rules_of(v_ws)).exports_allowed then
    v_result := 'refused';
    v_reason := 'rule';
  elsif v_status <> 'published' or v_version is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_PUBLISHED');
  end if;
  insert into public.export_log
    (workspace_id, demo_id, demo_title, version_id, version_number, format, origin, actor_id, result, reason)
    values (v_ws, p_demo, v_title, v_version, v_number, p_format, 'client', auth.uid(), v_result, v_reason)
    returning id into v_id;
  if v_result = 'refused' then
    return jsonb_build_object('ok', false, 'code', case v_reason when 'rule' then 'RULE_EXPORTS' else 'FORBIDDEN' end);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.export_begin(uuid, text) from public, anon;
grant execute on function public.export_begin(uuid, text) to authenticated;

/**
 * Le navigateur n'a pas pu fabriquer le fichier de son ticket : la ligne passe en « failed » (raison « failed »).
 * Seulement par l'auteur du ticket, sur une ligne « ok » fabriquée dans le navigateur, dans l'heure. Rend vrai si la
 * ligne a changé.
 */
create or replace function public.export_failed(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  update public.export_log set result = 'failed', reason = 'failed'
    where id = p_id and actor_id = auth.uid() and origin = 'client' and result = 'ok'
      and created_at > now() - interval '1 hour';
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function public.export_failed(uuid) from public, anon;
grant execute on function public.export_failed(uuid) to authenticated;

-- ===== Purge à 12 mois =====

create schema if not exists private;

/** Supprime les lignes du journal des exports de plus de 12 mois ; renvoie le nombre supprimé. Idempotent. */
create or replace function private.purge_export_log()
returns int language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  with gone as (
    delete from public.export_log where created_at < now() - interval '12 months' returning 1
  )
  select count(*)::int into n from gone;
  return n;
end $$;
revoke all on function private.purge_export_log() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('fd_purge_export_log', '23 4 * * *', 'select private.purge_export_log()');
  else
    raise notice 'pg_cron indisponible : purge du journal des exports non planifiée';
  end if;
end $$;
