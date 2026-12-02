-- INVITE-01 §3 et §7 (lot C, base) : côté admin.
-- - resend_invitation(p_token) : « Renvoyer l'invitation » depuis Paramètres › Équipe ou la cloche. Nouveau lien
--   (l'ancien mène au cas e′), expiration remise à 14 jours, rôle conservé, demande en attente close. Pour un
--   lien retiré (cas b), l'invitation est recréée avec le rôle d'origine. Un renvoi par invitation et par heure.
--   L'e-mail part ensuite par l'Edge Function invite-email, comme une première invitation (§7.5).
-- - « Pas envoyée » : invite_send_failed(p_invitation, p_reason) remplace invite_send_undo pour l'Edge Function
--   et garde la raison ; elle s'efface au prochain envoi réussi.
-- - invitation_requests_pending(p_workspace) : demandes de renvoi en attente, pour l'état « Demande reçue ».
-- - La notification « invite_request » porte aussi le nom de l'espace, et entre dans le résumé par e-mail.
-- Idempotent.

alter table public.invitations add column if not exists resent_at timestamptz;
alter table public.invitations add column if not exists send_error text;
alter table public.invitations drop constraint if exists invitations_send_error_check;
alter table public.invitations add constraint invitations_send_error_check
  check (send_error is null or send_error in ('unavailable', 'refused'));
alter table public.invitation_tombstones add column if not exists role public.workspace_role;
alter table public.invitation_requests add column if not exists handled_at timestamptz;

-- Trace d'un retrait ou d'un renvoi (lot A) : garde aussi le rôle, pour recréer l'invitation à l'identique
create or replace function private.invitation_trace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.accepted_at is null then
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

-- Un envoi réussi efface la raison d'un échec précédent
create or replace function private.invitation_sent_clear()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.sent_at is not null and old.sent_at is null then new.send_error := null; end if;
  return new;
end $$;
revoke all on function private.invitation_sent_clear() from public;
drop trigger if exists invitations_sent_clear on public.invitations;
create trigger invitations_sent_clear before update of sent_at on public.invitations
  for each row execute function private.invitation_sent_clear();

/** Envoi en échec (Edge Function invite-email) : comme invite_send_undo, et garde la raison (§7.1). */
create or replace function public.invite_send_failed(p_invitation uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.invitations set sent_at = null,
         send_error = case when p_reason in ('unavailable', 'refused') then p_reason else 'unavailable' end
   where id = p_invitation and sent_at is not null;
  if found then perform public.email_budget_release(); end if;
end $$;
revoke all on function public.invite_send_failed(uuid, text) from public, anon, authenticated;
grant execute on function public.invite_send_failed(uuid, text) to service_role;

/** INVITE-01 §7.3 : renvoi d'une invitation (nouveau lien), depuis Équipe ou la cloche. */
create or replace function public.resend_invitation(p_token uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  inv public.invitations;
  ts public.invitation_tombstones;
  v_ws uuid;
  v_email text;
begin
  select * into inv from public.invitations where token = p_token;
  if inv.id is null then
    -- Lien retiré (cas b) : l'invitation en cours pour la même adresse, sinon une nouvelle au même rôle
    select * into ts from public.invitation_tombstones where token = p_token;
    if ts.token is null then raise exception 'INVITE_NOT_FOUND'; end if;
    select * into inv from public.invitations
     where workspace_id = ts.workspace_id and email = ts.email and accepted_at is null;
    v_ws := ts.workspace_id; v_email := ts.email;
  else
    v_ws := inv.workspace_id; v_email := inv.email;
  end if;
  if not public.has_role(v_ws, 'admin') then raise exception 'FORBIDDEN'; end if;
  if inv.id is not null and inv.accepted_at is not null then raise exception 'INVITE_ACCEPTED'; end if;
  if exists (select 1 from public.members m join auth.users u on u.id = m.user_id
              where m.workspace_id = v_ws and lower(u.email) = v_email) then
    raise exception 'INVITE_ALREADY_MEMBER';
  end if;
  -- Un renvoi par invitation et par heure
  if inv.id is not null and inv.resent_at > now() - interval '1 hour' then
    raise exception 'INVITE_RESEND_LIMIT';
  end if;

  if inv.id is not null then
    -- Nouveau lien (l'ancien devient « remplacé »), 14 jours à partir du renvoi, rôle conservé
    update public.invitations
       set token = gen_random_uuid(), expires_at = now() + interval '14 days', sent_at = null,
           send_error = null, resent_at = now()
     where id = inv.id
    returning * into inv;
  else
    insert into public.invitations (workspace_id, email, role, invited_by, resent_at)
    values (v_ws, v_email, coalesce(ts.role, 'viewer'), (select auth.uid()), now())
    returning * into inv;
  end if;

  -- Les demandes en attente pour cette adresse sont closes, leurs notifications lues
  update public.notifications n set read_at = now()
   where n.workspace_id = v_ws and n.kind = 'invite_request' and n.read_at is null
     and (n.data ->> 'token')::uuid in (select r.token from public.invitation_requests r
                                         where r.workspace_id = v_ws and r.email = v_email);
  update public.invitation_requests set handled_at = now()
   where workspace_id = v_ws and email = v_email and handled_at is null;

  return jsonb_build_object('id', inv.id, 'email', inv.email, 'role', inv.role, 'resent_at', inv.resent_at);
end $$;
revoke all on function public.resend_invitation(uuid) from public, anon;
grant execute on function public.resend_invitation(uuid) to authenticated;

/** INVITE-01 §7.1 : demandes de renvoi en attente, par adresse (état « Demande reçue »). */
create or replace function public.invitation_requests_pending(p_workspace uuid)
returns table (email text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.email, max(r.created_at)
    from public.invitation_requests r
   where r.workspace_id = p_workspace and r.handled_at is null and public.has_role(p_workspace, 'admin')
   group by r.email;
$$;
revoke all on function public.invitation_requests_pending(uuid) from public, anon;
grant execute on function public.invitation_requests_pending(uuid) to authenticated;

-- Demande de renvoi (lot B) : la notification porte aussi le nom de l'espace (texte de la cloche et de l'e-mail)
create or replace function public.request_invitation(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  tok uuid;
  inv public.invitations;
  ts public.invitation_tombstones;
  v_ws uuid;
  v_email text;
  v_by uuid;
  v_ws_name text;
  v_inviter text;
  v_ip text := private.request_ip();
  v_last timestamptz;
  v_now timestamptz := now();
  v_to uuid[];
begin
  if coalesce(p_token, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'INVITE_NOT_REQUESTABLE';
  end if;
  tok := p_token::uuid;
  select * into inv from public.invitations where token = tok;
  if inv.id is not null then
    if inv.accepted_at is not null or inv.expires_at >= v_now then raise exception 'INVITE_NOT_REQUESTABLE'; end if;
    v_ws := inv.workspace_id; v_email := inv.email; v_by := inv.invited_by;
  else
    select * into ts from public.invitation_tombstones where token = tok and reason = 'revoked';
    if ts.token is null then raise exception 'INVITE_NOT_REQUESTABLE'; end if;
    v_ws := ts.workspace_id; v_email := ts.email; v_by := ts.invited_by;
  end if;
  select w.name into v_ws_name from public.workspaces w where w.id = v_ws;
  select private.short_name(p.full_name) into v_inviter from public.profiles p where p.id = v_by;

  select max(r.created_at) into v_last from public.invitation_requests r where r.token = tok;
  if v_last > v_now - interval '24 hours' then
    return jsonb_build_object('already', true, 'at', v_last, 'inviter', v_inviter);
  end if;
  if v_ip is not null and (select count(*) from public.invitation_requests r
                           where r.ip = v_ip and r.created_at > v_now - interval '1 hour') >= 5 then
    raise exception 'INVITE_REQUEST_RATE_LIMIT';
  end if;

  insert into public.invitation_requests (token, workspace_id, email, ip, created_at)
  values (tok, v_ws, v_email, v_ip, v_now);

  select array_agg(m.user_id) into v_to from public.members m
   where m.workspace_id = v_ws and m.user_id = v_by and m.role in ('owner', 'admin');
  if v_to is null then
    select array_agg(m.user_id) into v_to from public.members m
     where m.workspace_id = v_ws and m.role in ('owner', 'admin');
  end if;
  insert into public.notifications (workspace_id, user_id, kind, data)
  select v_ws, u, 'invite_request',
         jsonb_build_object('email', private.mask_email(v_email), 'token', tok, 'invitation_id', inv.id,
                            'workspace', left(v_ws_name, 80))
    from unnest(coalesce(v_to, '{}')) u
   where public.notification_wanted(u, 'invite_request');

  return jsonb_build_object('already', false, 'at', v_now, 'inviter', v_inviter);
end $$;
revoke all on function public.request_invitation(text) from public;
grant execute on function public.request_invitation(text) to anon, authenticated;

-- Résumé par e-mail : la demande d'invitation y entre (réglage « Demandes d'invitation », coché par défaut)
create or replace function private.digest_kind(p_kind text) returns boolean language sql immutable as $$
  select p_kind in ('mention', 'reply', 'comment', 'resolved', 'alert', 'invite', 'lead', 'invite_request')
$$;
revoke all on function private.digest_kind(text) from public, anon, authenticated;
