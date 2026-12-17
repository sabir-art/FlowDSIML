-- Langue de l'e-mail d'invitation (L11 §2, dette « Réglage de langue de démo ») :
-- l'invitation suit la langue de la démo (demos.settings.locale, réglée dans l'éditeur) quand elle est
-- le français ou l'anglais, les deux langues de l'e-mail. Sinon (langue non choisie ou autre langue),
-- la langue de l'invitant, puis le français, comme avant.
-- Reprise à l'identique de la version de 20261213120000_premiere_demo_domaine.sql, seule la langue change.

-- ===== Demande d'accès par e-mail =====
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
  select dm.id, dm.title, dm.workspace_id, dm.status, dm.deleted_at, w.name as ws_name, w.public_links_enabled,
         lower(coalesce(dm.settings ->> 'locale', '')) as demo_lang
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
    -- D20 : liens publics désactivés, la demande reste possible pour une démo en accès par domaine
    if d.status <> 'published' or a.demo_id is null
       or (not d.public_links_enabled and not (a.mode = 'domain' and cardinality(a.domains) > 0))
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
  -- Langue de la démo si l'e-mail existe dans cette langue, sinon celle de l'invitant, sinon le français
  return jsonb_build_object('ok', true, 'email', e, 'demoTitle', d.title, 'workspace', d.ws_name,
                            'inviter', v_name, 'message', inv.message, 'expiresAt', a.expires_at,
                            'lang', case when d.demo_lang like 'en%' then 'en'
                                         when d.demo_lang like 'fr%' then 'fr'
                                         when v_lang like 'en%' then 'en' else 'fr' end);
end $$;
revoke all on function public.access_email_reserve(text, uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.access_email_reserve(text, uuid, text, uuid, text) to service_role;
