-- L27 (a) : ticket et journal des exports (décision du propriétaire du 15/12, « on fait tout le plan »).
-- Chaque fichier d'export produit par l'app (PDF, HTML accessible, GIF, MP4, paquet SCORM, version hors ligne) demande
-- d'abord un ticket au serveur : export_begin vérifie le membre, l'accès au dossier, la règle « Téléchargement des
-- exports » (share_rules.exports_allowed) et la version publiée, puis écrit une ligne au journal.
-- Limite (dite au propriétaire) : pour les fichiers fabriqués dans le navigateur, c'est de la traçabilité, pas une
-- garantie ; un membre qui contourne l'app produit un fichier sans ticket. La partie (b) fabrique PDF, HTML et SCORM
-- côté serveur.
-- Journal lisible par les administrateurs et le propriétaire de l'espace, gardé 12 mois (purge chaque nuit).

-- ===== Table =====

create table if not exists public.export_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  demo_id uuid references public.demos (id) on delete set null,
  version_id uuid references public.demo_versions (id) on delete set null,
  format text not null check (format in ('pdf', 'html', 'gif', 'mp4', 'scorm', 'offline')),
  -- client : fichier fabriqué dans le navigateur avec un ticket ; server : fabriqué par le serveur (partie b)
  origin text not null default 'client' check (origin in ('client', 'server')),
  actor_id uuid references auth.users (id) on delete set null,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now()
);
create index if not exists export_log_ws_created on public.export_log (workspace_id, created_at desc);
create index if not exists export_log_actor_created on public.export_log (actor_id, created_at desc);

alter table public.export_log enable row level security;
drop policy if exists export_log_select on public.export_log;
create policy export_log_select on public.export_log
  for select to authenticated
  using (public.has_role(workspace_id, 'admin'));
-- Aucune écriture directe : seulement par export_begin (et, en partie b, par la fonction Edge)
revoke insert, update, delete on public.export_log from anon, authenticated;

-- ===== Ticket =====

/**
 * Ticket d'export : refuse si le membre n'a pas accès à la démo (FORBIDDEN), si la règle de l'espace interdit les
 * exports (RULE_EXPORTS), si la démo n'est pas publiée (NOT_PUBLISHED) ou après 60 exports en une heure par personne
 * (RATE_LIMIT). Sinon écrit une ligne au journal (version publiée en cours) et rend son identifiant.
 */
create or replace function public.export_begin(p_demo uuid, p_format text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_status public.demo_status;
  v_version uuid;
  v_id uuid;
begin
  if p_format is null or p_format not in ('pdf', 'html', 'gif', 'mp4', 'scorm', 'offline') then
    raise exception 'BAD_FORMAT' using errcode = '22023';
  end if;
  select workspace_id, status, current_version_id into v_ws, v_status, v_version
    from public.demos where id = p_demo and deleted_at is null;
  if v_ws is null or auth.uid() is null or not public.has_role(v_ws, 'viewer') or not public.demo_visible(p_demo) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if not (public.share_rules_of(v_ws)).exports_allowed then
    raise exception 'RULE_EXPORTS' using errcode = 'P0001';
  end if;
  if v_status <> 'published' or v_version is null then
    raise exception 'NOT_PUBLISHED' using errcode = 'P0001';
  end if;
  if (select count(*) from public.export_log
      where actor_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  insert into public.export_log (workspace_id, demo_id, version_id, format, origin, actor_id)
    values (v_ws, p_demo, v_version, p_format, 'client', auth.uid())
    returning id into v_id;
  return v_id;
end $$;
revoke all on function public.export_begin(uuid, text) from public, anon;
grant execute on function public.export_begin(uuid, text) to authenticated;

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
