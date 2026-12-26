-- Supprimer un espace échouait s'il restait une invitation en attente : sa trace (invitation_tombstones) était écrite pour un
-- espace déjà supprimé. Idempotent.

/** Trace d'une invitation retirée ou remplacée (statut du lien, INVITE-01). Rien quand l'espace lui-même disparaît. */
create or replace function private.invitation_trace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.accepted_at is null and exists (select 1 from public.workspaces where id = old.workspace_id) then
      insert into public.invitation_tombstones (token, workspace_id, email, invited_by, reason, role)
      values (old.token, old.workspace_id, old.email, old.invited_by, 'revoked', old.role)
      on conflict (token) do nothing;
    end if;
    return old;
  end if;
  if new.token is distinct from old.token then
    insert into public.invitation_tombstones (token, workspace_id, email, invited_by, reason, role)
    values (old.token, old.workspace_id, old.email, old.invited_by, 'replaced', old.role)
    on conflict (token) do nothing;
  end if;
  return new;
end $$;
revoke all on function private.invitation_trace() from public;
