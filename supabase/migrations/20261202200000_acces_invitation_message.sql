-- L11 (INVITE-01 lot E) : e-mail d'invitation à une démo, avec le message facultatif de l'invitant.
-- - demo_access_invites.message : texte brut, 500 caractères et 10 lignes au plus, stocké avec l'invitation
--   (« Renvoyer » renvoie le même message). Il n'apparaît nulle part ailleurs.
-- - add_demo_invites(p_demo, p_emails, p_message) : même règle que la version à deux arguments, le message en
--   plus (un seul pour tous les destinataires d'un envoi).
-- - access_email_reserve rend en plus, pour une invitation : le nom de l'invitant (jamais son adresse), le
--   message, la fin de l'accès à la démo et la langue de l'invitant.
-- Idempotent.

alter table public.demo_access_invites add column if not exists message text;
alter table public.demo_access_invites drop constraint if exists demo_access_invites_message_check;
alter table public.demo_access_invites add constraint demo_access_invites_message_check
  check (message is null or (char_length(message) between 1 and 500
                             and cardinality(string_to_array(message, E'\n')) <= 10));

/** L11 §3 : ajout d'invités avec un message (texte brut, fins de ligne normalisées, vide = aucun). */
create or replace function public.add_demo_invites(p_demo uuid, p_emails text[], p_message text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  msg text := nullif(btrim(replace(replace(coalesce(p_message, ''), E'\r\n', E'\n'), E'\r', E'\n')), '');
  added text[];
begin
  if msg is not null and (char_length(msg) > 500 or cardinality(string_to_array(msg, E'\n')) > 10) then
    raise exception 'INVITE_MESSAGE_TOO_LONG' using errcode = 'P0001';
  end if;
  -- Droits, adresses et plafonds : la version à deux arguments
  added := public.add_demo_invites(p_demo, p_emails);
  update public.demo_access_invites i set message = msg
   where i.demo_id = p_demo
     and i.email in (select lower(btrim(x)) from unnest(coalesce(p_emails, '{}')) x);
  return added;
end $$;
revoke all on function public.add_demo_invites(uuid, text[], text) from public, anon;
grant execute on function public.add_demo_invites(uuid, text[], text) to authenticated;

-- Réservation d'un envoi (L39) : inchangée, avec pour une invitation l'invitant, le message, la fin de
-- l'accès et la langue de l'invitant (L11 §2)
create or replace function public.access_email_reserve(p_kind text, p_demo uuid, p_email text,
  p_user uuid default null, p_client text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d record;
  a public.demo_access;
  inv public.demo_access_invites;
  e text := lower(trim(both from coalesce(p_email, '')));
  h text;
  who uuid;
  v_name text;
  v_lang text;
begin
  select dm.id, dm.title, dm.workspace_id, dm.status, dm.deleted_at, w.name as ws_name, w.public_links_enabled
    into d from public.demos dm join public.workspaces w on w.id = dm.workspace_id where dm.id = p_demo;
  if not found or d.deleted_at is not null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if e !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  select * into a from public.demo_access where demo_id = p_demo;
  if p_kind = 'invite' then
    if p_user is null or not exists (select 1 from public.members m where m.workspace_id = d.workspace_id
                                       and m.user_id = p_user and m.role >= 'admin') then
      return jsonb_build_object('ok', false, 'reason', 'forbidden');
    end if;
    select * into inv from public.demo_access_invites where demo_id = p_demo and email = e;
    if inv.email is null then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
  elsif p_kind = 'request' then
    if d.status <> 'published' or not d.public_links_enabled or a.demo_id is null
       or a.mode not in ('invite', 'domain') or a.locked_by_rules
       or (a.expires_at is not null and a.expires_at <= now()) then
      return jsonb_build_object('ok', false, 'reason', 'not_found');
    end if;
    if a.mode = 'domain' and not (split_part(e, '@', 2) = any (a.domains)) then
      return jsonb_build_object('ok', false, 'reason', 'domain_refused');
    end if;
    if not public.access_email_allowed(p_demo, e) then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
  else
    raise exception 'KIND' using errcode = 'P0001';
  end if;

  h := encode(extensions.digest(e, 'sha256'), 'hex');
  -- Plafonds : 20 par heure en tout (le SMTP en permet 30), 10 par espace, 1 par adresse et 10 minutes,
  -- et 3 par client et par heure pour les demandes anonymes. Verrou : une réservation à la fois.
  perform pg_advisory_xact_lock(hashtext('fd.access_email_sends'));
  if (select count(*) from public.access_email_sends where sent_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.access_email_sends
          where workspace_id = d.workspace_id and sent_at > now() - interval '1 hour') >= 10
     or exists (select 1 from public.access_email_sends
                 where email_hash = h and sent_at > now() - interval '10 minutes')
     or (p_kind = 'request' and p_client is not null and (
           select count(*) from public.access_email_sends
            where client_key = p_client and sent_at > now() - interval '1 hour') >= 3) then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.access_email_sends (workspace_id, demo_id, kind, email_hash, client_key)
  values (d.workspace_id, p_demo, p_kind, h,
          case when p_client is not null and char_length(p_client) between 16 and 128 then p_client end);
  update public.demo_access_invites set last_sent_at = now() where demo_id = p_demo and email = e;
  if p_kind <> 'invite' then
    return jsonb_build_object('ok', true, 'email', e, 'demoTitle', d.title, 'workspace', d.ws_name);
  end if;
  -- L11 : l'auteur du message est l'invitant d'origine ; sinon la personne qui envoie
  who := case when inv.message is not null then coalesce(inv.invited_by, p_user) else p_user end;
  select nullif(left(btrim(coalesce(p.full_name, '')), 80), ''), p.locale into v_name, v_lang
    from public.profiles p where p.id = who;
  return jsonb_build_object('ok', true, 'email', e, 'demoTitle', d.title, 'workspace', d.ws_name,
                            'inviter', v_name, 'message', inv.message, 'expiresAt', a.expires_at,
                            'lang', case when v_lang like 'en%' then 'en' else 'fr' end);
end $$;
revoke all on function public.access_email_reserve(text, uuid, text, uuid, text) from public, anon, authenticated;
