-- « Se connecter avec TutoClick » depuis l'extension (docs/tech/extension-connexion-app.md, voie B). Idempotent.
-- La fonction Edge extension-connect crée un code de connexion à usage unique pour la personne connectée à l'app.
-- Ici, seulement son plafond : 5 codes par heure et par personne. Aucun code, jeton ni adresse n'est gardé.

create table if not exists public.extension_connects (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists extension_connects_user_idx on public.extension_connects (user_id, created_at);
alter table public.extension_connects enable row level security;
revoke all on public.extension_connects from public, anon, authenticated;

-- Prend une place parmi les 5 de l'heure ; faux quand elles sont prises. Un code demandé compte, même si la suite
-- échoue. Les lignes de plus d'une heure de la personne ne servent plus : elles sont effacées au passage.
create or replace function public.extension_connect_reserve(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return false; end if;
  -- Deux demandes simultanées de la même personne passent l'une après l'autre
  perform pg_advisory_xact_lock(hashtextextended('extension_connect:' || p_user::text, 0));
  delete from public.extension_connects where user_id = p_user and created_at <= now() - interval '1 hour';
  if (select count(*) from public.extension_connects where user_id = p_user) >= 5 then return false; end if;
  insert into public.extension_connects (user_id) values (p_user);
  return true;
end $$;
revoke all on function public.extension_connect_reserve(uuid) from public, anon, authenticated;
grant execute on function public.extension_connect_reserve(uuid) to service_role;
