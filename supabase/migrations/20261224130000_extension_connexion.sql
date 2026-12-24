-- « Se connecter avec TutoClick » depuis l'extension (docs/tech/extension-connexion-app.md, voie B). Idempotent.
-- La fonction Edge extension-connect crée un code de connexion à usage unique pour la personne connectée à l'app.
-- Ici, ce qui décide si elle le peut :
--  * 5 codes par heure et par personne ;
--  * aucun lien d'Auth en attente. Auth ne garde qu'un jeton de ce type par personne : créer un code annulerait un
--    lien d'accès à une démo, de connexion ou de mot de passe oublié pas encore ouvert (mesuré sur un vrai GoTrue,
--    supabase/tests/local/liens_auth.mjs). Dans ce cas, on refuse (décision du chef, 24/12).
-- Aucun code, jeton ni adresse n'est gardé : seulement l'empreinte SHA-256 de nos codes, pour qu'un code jamais
-- utilisé ne soit pas pris pour un lien reçu par e-mail.

create table if not exists public.extension_connects (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  code_digest text check (code_digest ~ '^[0-9a-f]{64}$')
);
create index if not exists extension_connects_user_idx on public.extension_connects (user_id, created_at);
alter table public.extension_connects enable row level security;
revoke all on public.extension_connects from public, anon, authenticated;

-- Un lien d'Auth de cette personne est-il encore valable ? Lecture seule d'une table interne d'Auth, qui peut changer
-- avec une version : la lecture échoue alors, et avec elle la demande de code (jamais de code dans le doute).
-- Auth laisse expires_at vide : la durée des liens est donnée par la fonction Edge (AUTH_LINK_TTL_SECONDS, 3600 par
-- défaut ; un jour au plus, le maximum d'Auth). created_at est sans fuseau, en UTC.
create or replace function private.auth_link_pending(p_user uuid, p_ttl integer)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_ttl is null or p_ttl not between 60 and 86400 then raise exception 'BAD_TTL'; end if;
  -- La table a la RLS active et aucune règle : un rôle qui n'en est pas exempté lirait « aucun lien » en silence
  if row_security_active('auth.one_time_tokens') then raise exception 'AUTH_UNREADABLE'; end if;
  return exists (
    select 1 from auth.one_time_tokens t
     where t.user_id = p_user
       and t.created_at > (now() at time zone 'utc') - make_interval(secs => p_ttl)
       and not exists (
         select 1 from public.extension_connects c
          where c.user_id = p_user
            and c.code_digest = encode(sha256(convert_to(t.token_hash, 'UTF8')), 'hex')));
end $$;
revoke all on function private.auth_link_pending(uuid, integer) from public, anon, authenticated;

-- « ok » : une place est prise parmi les 5 de l'heure ; « pending » : un lien est en attente, aucune place prise ;
-- « limit » : les 5 places sont prises. Un code demandé compte, même si la suite échoue. Les lignes de la personne
-- sont effacées au passage quand elles ne servent plus : ni au plafond (une heure), ni à reconnaître un de nos codes
-- encore valable (un jour au plus).
create or replace function public.extension_connect_reserve(p_user uuid, p_ttl integer)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then raise exception 'BAD_USER'; end if;
  -- Deux demandes simultanées de la même personne passent l'une après l'autre
  perform pg_advisory_xact_lock(hashtextextended('extension_connect:' || p_user::text, 0));
  delete from public.extension_connects where user_id = p_user and created_at <= now() - interval '1 day';
  if private.auth_link_pending(p_user, p_ttl) then return 'pending'; end if;
  if (select count(*) from public.extension_connects
        where user_id = p_user and created_at > now() - interval '1 hour') >= 5 then return 'limit'; end if;
  insert into public.extension_connects (user_id) values (p_user);
  return 'ok';
end $$;
revoke all on function public.extension_connect_reserve(uuid, integer) from public, anon, authenticated;
grant execute on function public.extension_connect_reserve(uuid, integer) to service_role;

-- Empreinte du code qui vient d'être créé, posée sur la dernière place prise ; faux s'il n'y en a pas.
create or replace function public.extension_connect_issued(p_user uuid, p_digest text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.extension_connects set code_digest = p_digest
   where id = (select max(id) from public.extension_connects where user_id = p_user and code_digest is null);
  return found;
end $$;
revoke all on function public.extension_connect_issued(uuid, text) from public, anon, authenticated;
grant execute on function public.extension_connect_issued(uuid, text) to service_role;
