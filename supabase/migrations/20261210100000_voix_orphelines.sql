-- Audios de voix off orphelins (dette du 10/12, décision du chef) : l'audio remplacé par une génération ou retiré par
-- « Supprimer la voix off » reste dans le bucket voices pour que « Annuler » le remette. Chaque nuit, avant la purge de
-- storage_orphans (3 h 41), voice_orphans_scan() repère les audios qu'aucune étape n'utilise plus et, s'ils le sont
-- toujours 30 jours après, les inscrit dans storage_orphans ; la purge existante les retire par l'API Storage.
--  * Seuls les chemins des espaces (<espace>/<démo>/<uuid>.<ext>, contrainte steps_voice_ok) sont visés : les exemples
--    de voix (voiceSample, hors des dossiers des espaces) ne le sont jamais.
--  * Le bucket voices ne sert qu'aux brouillons : une version publiée a sa copie (voice_pub_path, bucket published).
--  * Une étape à la corbeille garde son voice_path : son audio compte comme utilisé.
-- Aucune suppression directe dans storage.objects. Idempotent.

-- ===== Candidats (service_role seulement) =====
create table if not exists public.voice_orphan_candidates (
  path text primary key check (char_length(path) between 1 and 1024 and path !~ '\.\.'),
  seen_at timestamptz not null default now()
);
alter table public.voice_orphan_candidates enable row level security;
revoke all on public.voice_orphan_candidates from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.voice_orphan_candidates to service_role';
  end if;
end $$;

-- ===== Repérage, puis passage à la purge après 30 jours =====
create or replace function public.voice_orphans_scan()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  -- Redevenu utilisé (Annuler, étape rétablie) ou déjà absent du stockage : plus candidat
  delete from public.voice_orphan_candidates c
   where exists (select 1 from public.steps s where s.voice_path = c.path)
      or not exists (select 1 from storage.objects o where o.bucket_id = 'voices' and o.name = c.path);
  -- Audio d'un espace qu'aucune étape n'utilise : candidat (la date de première vue est gardée)
  insert into public.voice_orphan_candidates (path)
  select o.name from storage.objects o
   where o.bucket_id = 'voices'
     and o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp3|m4a|wav|webm)$'
     and not exists (select 1 from public.steps s where s.voice_path = o.name)
  on conflict (path) do nothing;
  -- Inutilisé depuis 30 jours : à la purge, puis plus candidat
  with gone as (
    delete from public.voice_orphan_candidates c
     where c.seen_at < now() - interval '30 days'
    returning c.path
  )
  insert into public.storage_orphans (bucket, path) select 'voices', g.path from gone g;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.voice_orphans_scan() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.voice_orphans_scan() to service_role';
  end if;
end $$;

-- ===== Chaque nuit, avant la purge de storage_orphans =====
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('fd_voice_orphans_scan', '21 3 * * *', 'select public.voice_orphans_scan()');
  else
    raise notice 'pg_cron indisponible : repérage des audios orphelins non planifié';
  end if;
end $$;
