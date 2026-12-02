-- INVITE-01 §2 et §4 (lot A, base) : la page d'un lien d'invitation dit pourquoi elle ne s'ouvre pas.
-- - Une trace garde le jeton d'une invitation retirée (cas b) ou remplacée par un renvoi (cas e′) : la ligne
--   d'invitation, elle, disparaît ou change de jeton comme avant (aucun changement des écritures existantes).
-- - invitation_status(p_token) rend le cas et trois éléments seulement : l'espace, « Prénom I. » de la
--   personne qui a invité, l'adresse masquée (c••••@acme.example). Jeton inconnu ou mal formé : même réponse,
--   sans aucun détail.
-- - get_invitation ne rend plus l'adresse complète à qui détient le lien.
-- Idempotent.

create table if not exists public.invitation_tombstones (
  token uuid primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  invited_by uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('revoked', 'replaced')),
  at timestamptz not null default now()
);
alter table public.invitation_tombstones enable row level security;
-- Aucune politique : lue seulement par invitation_status (security definer)
revoke all on table public.invitation_tombstones from public, anon, authenticated;
create index if not exists invitation_tombstones_ws_idx on public.invitation_tombstones (workspace_id, email);

-- Trace d'un retrait (ligne supprimée avant acceptation) ou d'un renvoi (nouveau jeton)
create or replace function private.invitation_trace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.accepted_at is null then
      insert into public.invitation_tombstones (token, workspace_id, email, invited_by, reason)
      values (old.token, old.workspace_id, old.email, old.invited_by, 'revoked')
      on conflict (token) do nothing;
    end if;
    return old;
  end if;
  if new.token is distinct from old.token then
    insert into public.invitation_tombstones (token, workspace_id, email, invited_by, reason)
    values (old.token, old.workspace_id, old.email, old.invited_by, 'replaced')
    on conflict (token) do nothing;
  end if;
  return new;
end $$;
revoke all on function private.invitation_trace() from public;

drop trigger if exists invitations_trace_delete on public.invitations;
create trigger invitations_trace_delete after delete on public.invitations
  for each row execute function private.invitation_trace();
drop trigger if exists invitations_trace_token on public.invitations;
create trigger invitations_trace_token after update of token on public.invitations
  for each row execute function private.invitation_trace();

-- « c••••@acme.example » : première lettre, quatre points, domaine complet
create or replace function private.mask_email(p_email text)
returns text language sql immutable set search_path = '' as $$
  select case when coalesce(p_email, '') like '%_@_%'
    then left(p_email, 1) || '••••@' || split_part(p_email, '@', 2) end;
$$;
revoke all on function private.mask_email(text) from public;

-- « Camille M. » : prénom et initiale du dernier mot ; jamais le nom de famille
create or replace function private.short_name(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  parts text[] := regexp_split_to_array(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), ' ');
begin
  if coalesce(parts[1], '') = '' then return null; end if;
  if cardinality(parts) = 1 then return left(parts[1], 40); end if;
  return left(parts[1], 40) || ' ' || upper(left(parts[cardinality(parts)], 1)) || '.';
end $$;
revoke all on function private.short_name(text) from public;

/** INVITE-01 : état d'un lien d'invitation, pour la page /invite/:jeton (visiteur connecté ou non). */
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
begin
  -- Jeton mal formé ou inconnu : même réponse, rien n'est révélé (§4)
  if coalesce(p_token, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  tok := p_token::uuid;
  select * into inv from public.invitations where token = tok;
  if inv.id is not null then
    select w.name into ws_name from public.workspaces w where w.id = inv.workspace_id;
    select private.short_name(p.full_name) into inviter from public.profiles p where p.id = inv.invited_by;
    if inv.accepted_at is not null then
      return jsonb_build_object('state', 'accepted', 'workspace', ws_name, 'workspace_id', inv.workspace_id,
                                'at', inv.accepted_at);
    end if;
    if inv.expires_at < now() then
      return jsonb_build_object('state', 'expired', 'workspace', ws_name, 'inviter', inviter,
                                'email', private.mask_email(inv.email), 'at', inv.expires_at);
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
  return jsonb_build_object('state', 'revoked', 'workspace', ws_name, 'inviter', inviter,
                            'email', private.mask_email(ts.email), 'at', ts.at);
end $$;
revoke all on function public.invitation_status(text) from public;
grant execute on function public.invitation_status(text) to anon, authenticated;

-- INVITE-01 §4 : l'adresse invitée n'est plus rendue en entier à qui détient le lien
create or replace function public.get_invitation(p_token uuid)
returns table (workspace_name text, email text, role public.workspace_role, expired boolean, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select w.name, private.mask_email(i.email), i.role, i.expires_at < now(), i.accepted_at is not null
  from public.invitations i join public.workspaces w on w.id = i.workspace_id
  where i.token = p_token;
$$;
