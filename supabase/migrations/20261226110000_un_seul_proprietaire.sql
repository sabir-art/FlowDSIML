-- AD-09, suite : un espace a exactement un propriétaire, et ce rôle ne se donne que par transfer_ownership. Idempotent.
-- La règle tient dans la base, quel que soit l'appelant. Aucune donnée existante n'est modifiée : un espace qui aurait déjà
-- deux propriétaires les garde, et l'un peut encore passer administrateur ; il ne peut pas en gagner un de plus.

/** Quand un propriétaire arrive ou part : jamais zéro, et jamais un de plus quand il y en a déjà un. */
create or replace function public.check_one_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid := coalesce(new.workspace_id, old.workspace_id);
  owners bigint;
begin
  -- Un changement à la fois par espace. Espace supprimé (membres supprimés avec lui) : rien à vérifier
  perform 1 from public.workspaces where id = v_ws for no key update;
  if not found then return null; end if;
  select count(*) into owners from public.members where workspace_id = v_ws and role = 'owner';
  if owners = 0 then raise exception 'Le workspace doit garder au moins un owner'; end if;
  if owners > 1 and tg_op <> 'DELETE' and new.role = 'owner' then
    raise exception 'OWNER_ONLY_BY_TRANSFER';
  end if;
  return null;
end $$;
revoke all on function public.check_one_owner() from public, anon, authenticated;

-- Vérifié à la fin de chaque instruction ; transfer_ownership seule repousse la vérification à la fin du transfert.
drop trigger if exists members_one_owner_insert on public.members;
create constraint trigger members_one_owner_insert after insert on public.members
  deferrable initially immediate for each row when (new.role = 'owner') execute function public.check_one_owner();
drop trigger if exists members_one_owner_update on public.members;
create constraint trigger members_one_owner_update after update on public.members
  deferrable initially immediate for each row
  when (old.role is distinct from new.role and 'owner' in (old.role, new.role))
  execute function public.check_one_owner();
drop trigger if exists members_one_owner_delete on public.members;
create constraint trigger members_one_owner_delete after delete on public.members
  deferrable initially immediate for each row when (old.role = 'owner') execute function public.check_one_owner();

/** Transfère la propriété à un administrateur de l'espace. Appelant : le propriétaire, personne d'autre. */
create or replace function public.transfer_ownership(p_workspace uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mine public.workspace_role;
  theirs public.workspace_role;
begin
  if me is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  -- Une ligne verrouillée par espace : deux transferts lancés ensemble passent l'un après l'autre
  perform 1 from public.workspaces where id = p_workspace for update;
  select role into mine from public.members where workspace_id = p_workspace and user_id = me for update;
  -- Même refus pour un espace inconnu et pour celui d'un autre : rien n'est révélé
  if mine is distinct from 'owner' then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select role into theirs from public.members where workspace_id = p_workspace and user_id = p_user for update;
  -- Soi-même, un éditeur, un lecteur, une personne hors de l'espace : refusés
  if theirs is distinct from 'admin' then raise exception 'TRANSFER_TARGET_NOT_ADMIN'; end if;
  -- Deux propriétaires entre ces deux lignes seulement : la vérification est faite juste après, dans la même transaction
  set constraints public.members_one_owner_update deferred;
  update public.members set role = 'owner' where workspace_id = p_workspace and user_id = p_user;
  update public.members set role = 'admin' where workspace_id = p_workspace and user_id = me;
  set constraints public.members_one_owner_update immediate;
end $$;
revoke all on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;

-- Une invitation ne porte plus le rôle Propriétaire : elle n'aurait pas pu être acceptée (guard_members la refuse). Une ancienne
-- encore en attente reste refusée ; le propriétaire peut changer son rôle dans Équipe (set_invitation_role).
alter policy inv_insert on public.invitations with check (
  public.has_role(workspace_id, 'admin') and role <> 'owner' and invited_by = (select auth.uid()));
