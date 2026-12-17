-- AGENT-01 §4.1 (c) « Joindre un fichier » (spec agent-01-fichier-joint §2 à §4.4) : contenu d'un fichier joint, déjà
-- contrôlé et masqué par la fonction Edge agent-file, gardé le temps de la conversation.
--  * Une ligne par fichier : espace, démo, personne, nom, type, taille, pages, nombre de données masquées et contenu
--    (texte masqué, ou résumé d'un CSV de personnes). Jamais dans la démo ni dans la médiathèque.
--  * Lu et écrit par le serveur seulement (service_role) : RLS active, aucun droit pour anon ni authenticated.
--  * Durée de vie : effacé à la fermeture de la conversation (agent-file, action « clear »), et au plus tard 24 h après
--    l'envoi (agent_files_purge, appelée à chaque envoi ; une ligne expirée n'est jamais relue).
-- Idempotente : if not exists, create or replace.
create table if not exists public.agent_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  demo_id uuid not null references public.demos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  kind text not null check (kind in ('txt', 'md', 'csv', 'pdf', 'png', 'jpeg', 'webp')),
  size int not null check (size between 0 and 10485760),
  pages int check (pages between 1 and 30),
  masked int not null default 0 check (masked >= 0),
  content text not null default '' check (char_length(content) <= 200000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists agent_files_owner on public.agent_files (user_id, demo_id);
create index if not exists agent_files_expiry on public.agent_files (expires_at);
alter table public.agent_files enable row level security;
revoke all on public.agent_files from public, anon, authenticated;

-- Fichiers expirés : supprimés (24 h au plus après l'envoi)
create or replace function public.agent_files_purge()
returns int language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  delete from public.agent_files where expires_at <= now();
  get diagnostics v = row_count;
  return v;
end $$;
revoke all on function public.agent_files_purge() from public, anon, authenticated;
grant execute on function public.agent_files_purge() to service_role;
