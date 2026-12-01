-- Assistant agent, lot A0 (docs/tech/assistant-agent.md §2.1 à §2.3) : réservation par demande, tours, débit.
-- Aujourd'hui une demande IA = un appel = une réservation (ai_reserve). Un agent fait plusieurs tours pour une demande :
--  * ai_reserve_run : une réservation par demande (droits, fonction « agent », plafond d'effort plan ∧ espace,
--    quota mensuel pondéré 1/2/4, limite du jour, 6 demandes par minute et par personne, une seule demande active) ;
--  * ai_run_turn : chaque tour suivant (tours restants selon le niveau, 15 min au plus, 60 tours par minute et par
--    espace), sans nouvelle réservation ;
--  * ai_run_end : fin, arrêt ou échec ; libère la personne ; rend la réservation si aucun tour n'a abouti.
-- Le jeton de demande signé (HMAC, secret du coffre) est fabriqué par l'Edge Function à partir du run rendu ici.
-- Exécutable par service_role seulement, comme ai_reserve. Migrations existantes intactes.

-- La fonction « agent » rejoint la liste (cochée par défaut, comme les autres sauf voix et sous-titres)
create or replace function public.ai_features()
returns text[] language sql immutable set search_path = '' as $$
  select array['write', 'translate', 'suggest', 'generate', 'dataset', 'chart', 'assistant', 'voice', 'captions', 'agent'];
$$;

-- Plafonds par plan (clés nouvelles, valeurs existantes intactes)
update public.plans set limits = limits || jsonb_build_object(
    'ai_agent_effort_max', case code when 'free' then 'fast' when 'pro' then 'balanced' else 'deep' end)
  where not (limits ? 'ai_agent_effort_max');
update public.plans set limits = limits || jsonb_build_object(
    'ai_agent_runs_monthly', case code when 'free' then 20 when 'pro' then 400 when 'business' then 2000 else 10000 end)
  where not (limits ? 'ai_agent_runs_monthly');

create table if not exists public.ai_agent_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  demo_id uuid not null references public.demos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  level text not null check (level in ('fast', 'balanced', 'deep')),
  mode text not null check (mode in ('ask', 'apply', 'read')),
  weight int not null check (weight in (1, 2, 4)),
  turns_max int not null check (turns_max in (8, 16, 24)),
  turns_used int not null default 0 check (turns_used >= 0),
  status text not null default 'active' check (status in ('active', 'done', 'stopped', 'failed')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists ai_agent_runs_ws_month on public.ai_agent_runs (workspace_id, created_at);
create index if not exists ai_agent_runs_active on public.ai_agent_runs (user_id) where status = 'active';
alter table public.ai_agent_runs enable row level security;
revoke all on public.ai_agent_runs from anon, authenticated;

-- Débit, fenêtre à la minute : « user:<uuid>:runs » et « ws:<uuid>:turns »
create table if not exists public.ai_rate (
  bucket text not null,
  minute timestamptz not null,
  hits int not null default 0 check (hits >= 0),
  primary key (bucket, minute)
);
alter table public.ai_rate enable row level security;
revoke all on public.ai_rate from anon, authenticated;

create or replace function public.ai_rate_hit(p_bucket text, p_limit int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_hits int;
begin
  insert into public.ai_rate (bucket, minute, hits) values (p_bucket, v_minute, 1)
    on conflict (bucket, minute) do update set hits = public.ai_rate.hits + 1
    returning hits into v_hits;
  if v_hits > p_limit then raise exception 'RATE_LIMIT' using errcode = 'P0001'; end if;
  -- Ménage : fenêtres de plus d'une heure
  delete from public.ai_rate where bucket = p_bucket and minute < v_minute - interval '1 hour';
end $$;

create or replace function public.ai_reserve_run(p_ws uuid, p_user uuid, p_demo uuid, p_level text, p_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role public.workspace_role;
  v_cfg jsonb;
  v_plan_max text;
  v_ws_max text;
  v_cap text;
  v_levels text[] := array['fast', 'balanced', 'deep'];
  v_weight int;
  v_turns int;
  v_mode text := p_mode;
  v_month timestamptz := date_trunc('month', (now() at time zone 'utc')) at time zone 'utc';
  v_today date := (now() at time zone 'utc')::date;
  v_runs_max int;
  v_runs int;
  v_used int;
  v_tokens bigint;
  v_mine int;
  v_id uuid;
begin
  if p_level is null or p_level <> all (v_levels) then raise exception 'EFFORT' using errcode = '22023'; end if;
  if p_mode is null or p_mode not in ('ask', 'apply', 'read') then raise exception 'INVALID' using errcode = '22023'; end if;
  select m.role into v_role from public.members m where m.workspace_id = p_ws and m.user_id = p_user;
  if v_role is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- La démo ouverte, et rien d'autre : elle appartient à l'espace et n'est pas à la corbeille
  if not exists (select 1 from public.demos d where d.id = p_demo and d.workspace_id = p_ws and d.deleted_at is null) then
    raise exception 'OUT_OF_SCOPE' using errcode = '42501';
  end if;
  -- Lecteur : lecture seule imposée (le mode demandé est ignoré)
  if v_role < 'editor' then v_mode := 'read'; end if;
  perform 1 from public.workspaces where id = p_ws for update;
  v_cfg := public.ai_config(p_ws);
  if not (v_cfg ->> 'enabled')::boolean or not coalesce((v_cfg -> 'features' ->> 'agent')::boolean, false) then
    raise exception 'AI_DISABLED' using errcode = 'P0001';
  end if;
  -- Plafond d'effort : l'espace ne peut que baisser celui de son plan
  select coalesce(p.limits ->> 'ai_agent_effort_max', 'fast'), (w.settings -> 'ai' ->> 'agentEffortMax'),
         (p.limits ->> 'ai_agent_runs_monthly')::int
    into v_plan_max, v_ws_max, v_runs_max
    from public.workspaces w join public.plans p on p.code = w.plan_code where w.id = p_ws;
  v_cap := case when v_ws_max = any (v_levels) and array_position(v_levels, v_ws_max) < array_position(v_levels, v_plan_max)
                then v_ws_max else v_plan_max end;
  if array_position(v_levels, p_level) > array_position(v_levels, v_cap) then
    raise exception 'EFFORT' using errcode = '42501';
  end if;
  v_weight := (array[1, 2, 4])[array_position(v_levels, p_level)];
  v_turns := (array[8, 16, 24])[array_position(v_levels, p_level)];
  -- Une seule demande active par personne (une demande abandonnée expire au bout de 15 min)
  update public.ai_agent_runs set status = 'stopped', ended_at = now()
    where user_id = p_user and status = 'active' and created_at < now() - interval '15 minutes';
  if exists (select 1 from public.ai_agent_runs where user_id = p_user and status = 'active') then
    raise exception 'RUN_ACTIVE' using errcode = 'P0001';
  end if;
  -- Quota mensuel des demandes de l'agent, pondéré par le niveau
  select coalesce(sum(weight), 0) into v_runs from public.ai_agent_runs
    where workspace_id = p_ws and created_at >= v_month;
  if v_runs_max is not null and v_runs + v_weight > v_runs_max then
    raise exception 'AI_QUOTA_WORKSPACE' using errcode = 'P0001';
  end if;
  -- Quotas communs de l'assistance IA (requêtes et jetons du mois, limite du jour par personne)
  select coalesce(sum(requests), 0), coalesce(sum(input_tokens + output_tokens), 0) into v_used, v_tokens
    from public.ai_usage where workspace_id = p_ws and day >= v_month::date;
  if v_used >= (v_cfg ->> 'monthlyRequests')::int or v_tokens >= (v_cfg ->> 'monthlyTokens')::bigint then
    raise exception 'AI_QUOTA_WORKSPACE' using errcode = 'P0001';
  end if;
  select coalesce(sum(requests), 0) into v_mine
    from public.ai_usage where workspace_id = p_ws and user_id = p_user and day = v_today;
  if v_mine >= (v_cfg ->> 'userDailyRequests')::int then
    raise exception 'AI_QUOTA_USER' using errcode = 'P0001';
  end if;
  -- Débit : 6 demandes par minute et par personne
  perform public.ai_rate_hit('user:' || p_user || ':runs', 6);
  insert into public.ai_usage (workspace_id, user_id, day, requests) values (p_ws, p_user, v_today, 1)
    on conflict (workspace_id, user_id, day) do update set requests = public.ai_usage.requests + 1;
  insert into public.ai_agent_runs (workspace_id, demo_id, user_id, level, mode, weight, turns_max)
    values (p_ws, p_demo, p_user, p_level, v_mode, v_weight, v_turns)
    returning id into v_id;
  return jsonb_build_object('runId', v_id, 'mode', v_mode, 'level', p_level, 'turns', v_turns, 'weight', v_weight,
                            'expiresAt', now() + interval '15 minutes');
end $$;

-- Un tour de plus dans la demande : tours restants, expiration, 60 tours par minute et par espace
create or replace function public.ai_run_turn(p_run uuid, p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.ai_agent_runs;
begin
  select * into r from public.ai_agent_runs where id = p_run and user_id = p_user for update;
  if r.id is null or r.status <> 'active' then raise exception 'RUN_UNKNOWN' using errcode = 'P0001'; end if;
  if r.created_at < now() - interval '15 minutes' then
    update public.ai_agent_runs set status = 'stopped', ended_at = now() where id = p_run;
    raise exception 'RUN_EXPIRED' using errcode = 'P0001';
  end if;
  if r.turns_used >= r.turns_max then raise exception 'RUN_LIMIT' using errcode = 'P0001'; end if;
  perform public.ai_rate_hit('ws:' || r.workspace_id || ':turns', 60);
  update public.ai_agent_runs set turns_used = turns_used + 1 where id = p_run;
  return jsonb_build_object('turn', r.turns_used + 1, 'turnsLeft', r.turns_max - r.turns_used - 1);
end $$;

-- Fin de la demande (« Arrêter » libère) ; réservation rendue si aucun tour n'a abouti
create or replace function public.ai_run_end(p_run uuid, p_user uuid, p_status text, p_refund boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.ai_agent_runs;
begin
  if p_status not in ('done', 'stopped', 'failed') then raise exception 'INVALID' using errcode = '22023'; end if;
  select * into r from public.ai_agent_runs where id = p_run and user_id = p_user for update;
  if r.id is null then raise exception 'RUN_UNKNOWN' using errcode = 'P0001'; end if;
  if r.status <> 'active' then return; end if;
  if p_refund and r.turns_used = 0 then
    delete from public.ai_agent_runs where id = p_run;
    update public.ai_usage set requests = greatest(requests - 1, 0)
      where workspace_id = r.workspace_id and user_id = p_user and day = (r.created_at at time zone 'utc')::date;
    return;
  end if;
  update public.ai_agent_runs set status = p_status, ended_at = now() where id = p_run;
end $$;

revoke all on function public.ai_rate_hit(text, int) from public, anon, authenticated;
revoke all on function public.ai_reserve_run(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.ai_run_turn(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ai_run_end(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.ai_reserve_run(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.ai_run_turn(uuid, uuid) to service_role;
grant execute on function public.ai_run_end(uuid, uuid, text, boolean) to service_role;
