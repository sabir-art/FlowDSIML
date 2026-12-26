-- AD-09 : transfert de la propriété d'un espace (Paramètres › Équipe). Idempotent.
-- Un seul chemin, une seule transaction : le nouveau propriétaire est nommé, puis l'ancien devient administrateur.
-- L'offre et l'abonnement sont rattachés à l'espace (workspaces.plan_code, subscriptions) : rien n'y change.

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
  -- Dans cet ordre : guard_members garde toujours au moins un propriétaire
  update public.members set role = 'owner' where workspace_id = p_workspace and user_id = p_user;
  update public.members set role = 'admin' where workspace_id = p_workspace and user_id = me;
end $$;
revoke all on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;
