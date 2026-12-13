-- PLAN-01 §1 (docs/ux/specs/plan-01-limites.md) : une place = un membre ou une invitation en attente.
-- - private.seats_used(ws) : membres + invitations ni acceptées ni expirées (une invitation retirée est supprimée).
-- - Trigger sur invitations : à l'envoi (insert) et au renvoi d'une invitation expirée (expires_at repoussé), refus
--   PLAN_LIMIT:members si l'espace est complet. La ligne de l'espace est verrouillée : deux administrateurs qui
--   invitent en même temps passent l'un après l'autre. Un envoi de plusieurs adresses est une seule instruction :
--   refusé en entier. Renvoyer une invitation encore en attente ne prend pas de place en plus.
-- - accept_invitation est inchangée : l'invitation acceptée occupe la place qu'elle réservait.
-- - workspace_usage ajoute « invitations » (en attente) : la jauge Membres compte les places.
-- - workspace_delete_summary(p_workspace) : compteurs de « Supprimer l'espace » (§4, P2-2), propriétaires seulement.
-- Idempotent.

-- ===== Places occupées =====
create or replace function private.seats_used(p_workspace uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.members where workspace_id = p_workspace)
       + (select count(*) from public.invitations
           where workspace_id = p_workspace and accepted_at is null and expires_at > now());
$$;
revoke all on function private.seats_used(uuid) from public, anon, authenticated;

-- ===== Contrôle à l'envoi et au renvoi =====
create or replace function private.invitation_seat_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Renvoi : seule une invitation expirée (sans place) qui repart pour 14 jours reprend une place
  if tg_op = 'UPDATE' then
    if new.accepted_at is not null or old.expires_at > now() or new.expires_at <= now() then return new; end if;
  end if;
  -- Une invitation à la fois par espace : la place comptée ne peut pas être prise entre-temps
  perform 1 from public.workspaces where id = new.workspace_id for update;
  if public.limit_reached(new.workspace_id, 'members', private.seats_used(new.workspace_id)) then
    raise exception 'PLAN_LIMIT:members' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.invitation_seat_check() from public, anon, authenticated;

drop trigger if exists invitations_seat_check on public.invitations;
create trigger invitations_seat_check before insert or update of expires_at on public.invitations
  for each row execute function private.invitation_seat_check();

-- ===== Utilisation : invitations en attente =====
-- Redéfinie à l'identique de 20261125140000_utilisation.sql, avec en plus « invitations ».
create or replace function public.workspace_usage(p_workspace uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(p_workspace, 'viewer') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  return jsonb_build_object(
    'plan', (select w.plan_code from public.workspaces w where w.id = p_workspace),
    'limits', (select p.limits from public.workspaces w join public.plans p on p.code = w.plan_code where w.id = p_workspace),
    'published_demos', (select count(*) from public.demos where workspace_id = p_workspace and status = 'published' and deleted_at is null),
    'demos', (select count(*) from public.demos where workspace_id = p_workspace and deleted_at is null),
    'members', (select count(*) from public.members where workspace_id = p_workspace),
    'invitations', (select count(*) from public.invitations
                     where workspace_id = p_workspace and accepted_at is null and expires_at > now()),
    'storage', (
      select jsonb_build_object(
        'media', coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'media'), 0),
        'videos', coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'videos'), 0),
        'voices', coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'voices'), 0),
        'limit', 524288000)
      from storage.objects o
      where o.bucket_id in ('media', 'videos', 'voices') and o.name like p_workspace::text || '/%')
  );
end $$;

-- ===== « Supprimer l'espace » : ce qui sera perdu =====
create or replace function public.workspace_delete_summary(p_workspace uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role(p_workspace, 'owner') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  return jsonb_build_object(
    'demos', (select count(*) from public.demos where workspace_id = p_workspace and deleted_at is null),
    'leads', (select count(*) from public.leads where workspace_id = p_workspace),
    'members', (select count(*) from public.members where workspace_id = p_workspace),
    'learners', (select count(*) from public.learners where workspace_id = p_workspace),
    'media', (select count(*) from public.media_files where workspace_id = p_workspace)
  );
end $$;
revoke all on function public.workspace_delete_summary(uuid) from public, anon;
grant execute on function public.workspace_delete_summary(uuid) to authenticated;
