-- Assistant agent, lot A0 (docs/tech/assistant-agent.md §1.8, §3.5) :
--  * agent_zone_policy : niveau de chaque zone de la matrice, réglé dans la Console (« Modèles IA › Droits de
--    l'agent ») par un administrateur de la plateforme seulement. Une zone sans ligne garde le défaut du code
--    (packages/core/src/agent/zones.ts). Le plafond du code reste la règle : un niveau au-dessus est refusé ici
--    (agent_zone_max, copie des plafonds du registre, contrôlée par un test de parité) ;
--  * demo_agent_log : une ligne par action appliquée par l'assistant, pour l'Historique de la démo. Ni texte de
--    conversation ni donnée masquée. Lisible par les membres qui ont accès à la démo ; écrite seulement par la
--    personne qui a agi, pour elle-même.

-- ===== Matrice : plafonds du code (miroir de ZONES[].max) =====
create or replace function public.agent_zone_max(p_zone text)
returns text language sql immutable set search_path = '' as $$
  select case p_zone
    when 'editor.content' then 'M' when 'editor.media' then 'M' when 'editor.blur' then 'M'
    when 'editor.links' then 'M' when 'editor.quiz_form' then 'M' when 'editor.voice' then 'C'
    when 'editor.design' then 'M' when 'editor.variables' then 'M' when 'comments' then 'L'
    when 'preview' then 'L' when 'analytics' then 'L' when 'leads' then 'M' when 'visitors' then 'L'
    when 'share' then 'C' when 'publish' then 'C' when 'outside' then 'none'
  end;
$$;

create table if not exists public.agent_zone_policy (
  zone text primary key check (public.agent_zone_max(zone) is not null),
  level text not null check (level in ('none', 'L', 'M', 'C')),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.agent_zone_policy enable row level security;
revoke all on public.agent_zone_policy from anon, authenticated;

-- Lecture : matrice effective (zone → niveau) pour le serveur et la Console
create or replace function public.agent_zone_levels()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(zone, level), '{}'::jsonb) from public.agent_zone_policy;
$$;
revoke all on function public.agent_zone_levels() from public, anon, authenticated;
grant execute on function public.agent_zone_levels() to service_role;

-- Console : réglage d'une zone (null : retour au défaut du code)
create or replace function public.console_set_agent_zone(p_zone text, p_level text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_max text := public.agent_zone_max(p_zone);
  v_old text;
  v_rank text[] := array['none', 'L', 'M', 'C'];
begin
  perform private.console_write();
  if v_max is null then raise exception 'INVALID_ZONE' using errcode = '22023'; end if;
  if p_level is not null and p_level <> all (v_rank) then raise exception 'INVALID' using errcode = '22023'; end if;
  if p_level is not null and array_position(v_rank, p_level) > array_position(v_rank, v_max) then
    raise exception 'ABOVE_CODE_MAX' using errcode = '22023';
  end if;
  select level into v_old from public.agent_zone_policy where zone = p_zone;
  if p_level is null then
    delete from public.agent_zone_policy where zone = p_zone;
  else
    insert into public.agent_zone_policy (zone, level, updated_by) values (p_zone, p_level, (select auth.uid()))
      on conflict (zone) do update set level = excluded.level, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform private.console_log('ai.agent_zone', 'zone', p_zone, p_zone, coalesce(v_old, 'défaut'), coalesce(p_level, 'défaut'));
  return public.agent_zone_levels();
end $$;
revoke all on function public.console_set_agent_zone(text, text) from public, anon;
grant execute on function public.console_set_agent_zone(text, text) to authenticated;

create or replace function public.console_agent_zones()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.console_read();
  return public.agent_zone_levels();
end $$;
revoke all on function public.console_agent_zones() from public, anon;
grant execute on function public.console_agent_zones() to authenticated;

-- ===== Journal des actions de l'assistant =====
create table if not exists public.demo_agent_log (
  id bigint generated always as identity primary key,
  demo_id uuid not null references public.demos (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid,
  at timestamptz not null default now(),
  tool text not null check (tool ~ '^[a-z]+(_[a-z]+)*$' and char_length(tool) <= 40),
  -- Résumé construit à partir de l'outil et de sa cible (clé i18n et paramètres), jamais d'un texte de conversation
  summary_key text not null check (summary_key ~ '^[a-zA-Z_.]{1,80}$'),
  summary_params jsonb not null default '{}'::jsonb check (jsonb_typeof(summary_params) = 'object'
    and pg_column_size(summary_params) <= 2000),
  -- Libellé exact de la confirmation acceptée (classe C)
  confirm_label text check (char_length(confirm_label) <= 300),
  before jsonb check (pg_column_size(before) <= 20000),
  after jsonb check (pg_column_size(after) <= 20000)
);
create index if not exists demo_agent_log_demo on public.demo_agent_log (demo_id, at desc);
alter table public.demo_agent_log enable row level security;

drop policy if exists demo_agent_log_select on public.demo_agent_log;
create policy demo_agent_log_select on public.demo_agent_log for select to authenticated
  using (exists (select 1 from public.demos d where d.id = demo_id and d.workspace_id = demo_agent_log.workspace_id
                 and public.has_role(d.workspace_id, 'viewer')));
drop policy if exists demo_agent_log_insert on public.demo_agent_log;
create policy demo_agent_log_insert on public.demo_agent_log for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.demos d where d.id = demo_id and d.workspace_id = demo_agent_log.workspace_id
                          and public.has_role(d.workspace_id, 'editor')));
revoke all on public.demo_agent_log from anon;
revoke update, delete, truncate on public.demo_agent_log from authenticated;
grant select, insert on public.demo_agent_log to authenticated;
