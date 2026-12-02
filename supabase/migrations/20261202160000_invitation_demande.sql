-- INVITE-01 §3 et §4 (lot B, base) : « Demander une nouvelle invitation » depuis la page d'un lien expiré
-- (cas a) ou retiré (cas b).
-- - request_invitation(p_token) ne prend que le jeton : le serveur déduit l'espace, l'adresse et la personne
--   à prévenir. Une demande par lien toutes les 24 h ; au plus 5 demandes par adresse IP et par heure.
-- - Chaque demande est journalisée (invitation_requests, sans accès client).
-- - Destinataire : la personne qui avait invité si elle est encore propriétaire ou admin de l'espace, sinon
--   tous les propriétaires et admins. Notification « invite_request » dans la cloche (réglable, cochée par
--   défaut) ; elle ne porte que l'adresse masquée et le jeton de l'invitation.
-- - invitation_status rend `requested_at` quand une demande a moins de 24 h : la page s'ouvre sur la
--   confirmation.
-- Idempotent.

create table if not exists public.invitation_requests (
  id uuid primary key default gen_random_uuid(),
  token uuid not null,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  ip text,
  created_at timestamptz not null default now()
);
alter table public.invitation_requests enable row level security;
-- Aucune politique : écrite et lue seulement par les fonctions ci-dessous
revoke all on table public.invitation_requests from public, anon, authenticated;
create index if not exists invitation_requests_token_idx on public.invitation_requests (token, created_at desc);
create index if not exists invitation_requests_ip_idx on public.invitation_requests (ip, created_at desc);

-- Nouvel événement de la cloche : mêmes références que « invite » (ni démo, ni étape, ni commentaire)
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'comment', 'reply', 'resolved', 'alert', 'webhook_paused', 'invite', 'lead',
                  'invite_request'));
alter table public.notifications drop constraint if exists notifications_kind_refs;
alter table public.notifications add constraint notifications_kind_refs check (case
  when kind = 'alert' then alert_id is not null and comment_id is null
  when kind in ('webhook_paused', 'invite', 'invite_request')
    then alert_id is null and comment_id is null and demo_id is null and step_id is null
  when kind = 'lead' then demo_id is not null and step_id is null and comment_id is null and alert_id is null
  else demo_id is not null and step_id is not null and alert_id is null end);

-- Réglage « Demandes d'invitation » (Paramètres › Notifications) : clé acceptée dans les préférences
create or replace function public.notification_prefs_valid(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
    and not exists (select 1 from jsonb_each(p) e
                    where e.key not in ('mention', 'reply', 'comment', 'resolved', 'alert', 'lead', 'invite_request')
                       or jsonb_typeof(e.value) <> 'boolean');
$$;

-- Adresse IP du visiteur, même règle que l'Edge Function open-demo : cf-connecting-ip, sinon x-real-ip,
-- sinon la dernière valeur de x-forwarded-for (celle ajoutée par le proxy)
create or replace function private.request_ip()
returns text language plpgsql stable set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  xff text[];
begin
  if coalesce(h ->> 'cf-connecting-ip', '') <> '' then return h ->> 'cf-connecting-ip'; end if;
  if coalesce(h ->> 'x-real-ip', '') <> '' then return h ->> 'x-real-ip'; end if;
  xff := regexp_split_to_array(coalesce(h ->> 'x-forwarded-for', ''), '\s*,\s*');
  return nullif(btrim(xff[cardinality(xff)]), '');
end $$;
revoke all on function private.request_ip() from public;

/** INVITE-01 §3 : demande de renvoi d'une invitation expirée ou retirée, par la personne invitée. */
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
    -- Seule une invitation expirée, ni acceptée, peut être redemandée (cas a)
    if inv.accepted_at is not null or inv.expires_at >= v_now then raise exception 'INVITE_NOT_REQUESTABLE'; end if;
    v_ws := inv.workspace_id; v_email := inv.email; v_by := inv.invited_by;
  else
    -- Invitation retirée par un admin (cas b) ; un lien remplacé renvoie au dernier e-mail (cas e′)
    select * into ts from public.invitation_tombstones where token = tok and reason = 'revoked';
    if ts.token is null then raise exception 'INVITE_NOT_REQUESTABLE'; end if;
    v_ws := ts.workspace_id; v_email := ts.email; v_by := ts.invited_by;
  end if;
  select w.name into v_ws_name from public.workspaces w where w.id = v_ws;
  select private.short_name(p.full_name) into v_inviter from public.profiles p where p.id = v_by;

  -- Une demande par lien toutes les 24 h : la page dit qu'elle est déjà partie
  select max(r.created_at) into v_last from public.invitation_requests r where r.token = tok;
  if v_last > v_now - interval '24 hours' then
    return jsonb_build_object('already', true, 'at', v_last, 'inviter', v_inviter);
  end if;
  -- Au plus 5 demandes par adresse IP et par heure, tous liens confondus
  if v_ip is not null and (select count(*) from public.invitation_requests r
                           where r.ip = v_ip and r.created_at > v_now - interval '1 hour') >= 5 then
    raise exception 'INVITE_REQUEST_RATE_LIMIT';
  end if;

  insert into public.invitation_requests (token, workspace_id, email, ip, created_at)
  values (tok, v_ws, v_email, v_ip, v_now);

  -- La personne qui avait invité si elle est encore propriétaire ou admin, sinon tous les propriétaires et admins
  select array_agg(m.user_id) into v_to from public.members m
   where m.workspace_id = v_ws and m.user_id = v_by and m.role in ('owner', 'admin');
  if v_to is null then
    select array_agg(m.user_id) into v_to from public.members m
     where m.workspace_id = v_ws and m.role in ('owner', 'admin');
  end if;
  insert into public.notifications (workspace_id, user_id, kind, data)
  select v_ws, u, 'invite_request',
         jsonb_build_object('email', private.mask_email(v_email), 'token', tok, 'invitation_id', inv.id)
    from unnest(coalesce(v_to, '{}')) u
   where public.notification_wanted(u, 'invite_request');

  return jsonb_build_object('already', false, 'at', v_now, 'inviter', v_inviter);
end $$;
revoke all on function public.request_invitation(text) from public;
grant execute on function public.request_invitation(text) to anon, authenticated;

-- invitation_status (lot A) : en plus, `requested_at` quand une demande a moins de 24 h (cas a et b)
create or replace function public.invitation_status(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  tok uuid;
  inv public.invitations;
  ts public.invitation_tombstones;
  ws_name text;
  inviter text;
  my_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
  newer timestamptz;
  asked timestamptz;
begin
  -- Jeton mal formé ou inconnu : même réponse, rien n'est révélé (§4)
  if coalesce(p_token, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  tok := p_token::uuid;
  select max(r.created_at) into asked from public.invitation_requests r
   where r.token = tok and r.created_at > now() - interval '24 hours';
  select * into inv from public.invitations where token = tok;
  if inv.id is not null then
    select w.name into ws_name from public.workspaces w where w.id = inv.workspace_id;
    select private.short_name(p.full_name) into inviter from public.profiles p where p.id = inv.invited_by;
    if inv.accepted_at is not null then
      return jsonb_build_object('state', 'accepted', 'workspace', ws_name, 'workspace_id', inv.workspace_id,
                                'at', inv.accepted_at);
    end if;
    if inv.expires_at < now() then
      return jsonb_strip_nulls(jsonb_build_object('state', 'expired', 'workspace', ws_name, 'inviter', inviter,
                                'email', private.mask_email(inv.email), 'at', inv.expires_at, 'requested_at', asked));
    end if;
    if (select auth.uid()) is not null and my_email <> inv.email then
      return jsonb_build_object('state', 'wrong_account', 'workspace', ws_name, 'inviter', inviter,
                                'email', private.mask_email(inv.email), 'me', private.mask_email(my_email));
    end if;
    return jsonb_build_object('state', 'pending', 'workspace', ws_name, 'inviter', inviter,
                              'email', private.mask_email(inv.email), 'role', inv.role, 'expires', inv.expires_at);
  end if;
  select * into ts from public.invitation_tombstones where token = tok;
  if ts.token is null then return jsonb_build_object('state', 'invalid'); end if;
  select w.name into ws_name from public.workspaces w where w.id = ts.workspace_id;
  select private.short_name(p.full_name) into inviter from public.profiles p where p.id = ts.invited_by;
  if ts.reason = 'replaced' then
    -- Date de l'invitation plus récente : celle en cours pour la même adresse, sinon le moment du remplacement
    select coalesce(i.sent_at, i.created_at) into newer from public.invitations i
     where i.workspace_id = ts.workspace_id and i.email = ts.email and i.accepted_at is null;
    return jsonb_build_object('state', 'replaced', 'workspace', ws_name, 'email', private.mask_email(ts.email),
                              'at', coalesce(newer, ts.at));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('state', 'revoked', 'workspace', ws_name, 'inviter', inviter,
                            'email', private.mask_email(ts.email), 'at', ts.at, 'requested_at', asked));
end $$;
revoke all on function public.invitation_status(text) from public;
grant execute on function public.invitation_status(text) to anon, authenticated;
