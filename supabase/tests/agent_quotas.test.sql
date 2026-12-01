-- Tests pgTAP : assistant agent, lot A0 (réservation par demande, tours, débit, plafond d'effort).
begin;
set search_path = public, extensions;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a6e01', 'olga-agent@acme.example'),
  ('00000000-0000-0000-0000-0000000a6e02', 'eddie-agent@acme.example'),
  ('00000000-0000-0000-0000-0000000a6e03', 'vera-agent@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000a6e01');
create temp table ctx as select (public.create_workspace('Agent')).id as ws;
grant all on ctx to authenticated;
select public.set_ai_settings((select ws from ctx), false);
reset role;
update public.workspaces set plan_code = 'pro' where id = (select ws from ctx);
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02', 'editor'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000000a6e03', 'viewer');
insert into public.demos (id, workspace_id, title, status) values
  ('00000000-0000-0000-0000-0000000a6ed1', (select ws from ctx), 'Démo agent', 'draft');
create temp table other as select (public.create_workspace('Autre')).id as ws;
insert into public.demos (id, workspace_id, title, status) values
  ('00000000-0000-0000-0000-0000000a6ed2', (select ws from other), 'Autre démo', 'draft');

select ok('agent' = any (public.ai_features()), 'fonction « agent » dans la liste');
select is((select limits ->> 'ai_agent_effort_max' from public.plans where code = 'pro'), 'balanced', 'plafond pro : Équilibré');
select ok((select limits ? 'ai_agent_runs_monthly' from public.plans where code = 'free'), 'quota mensuel des demandes par plan');

-- Droits et périmètre
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'ask') $$, 'P0001', 'AI_DISABLED', 'assistance désactivée : refusée');
select pg_temp.login('00000000-0000-0000-0000-0000000a6e01');
select public.set_ai_settings((select ws from ctx), true);
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e01',
  '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'ask') $$, '42501', null, 'pas exécutable par un client');
reset role;
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed2', 'fast', 'ask') $$, '42501', 'OUT_OF_SCOPE', 'démo d’un autre espace : OUT_OF_SCOPE');
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'max', 'ask') $$, '22023', 'EFFORT', 'niveau hors liste : EFFORT');
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'deep', 'ask') $$, '42501', 'EFFORT', 'au-dessus du plafond du plan : EFFORT');

-- Lecteur : lecture seule imposée
select is((public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e03',
  '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'apply')) ->> 'mode', 'read', 'Lecteur : mode read imposé');

-- Une seule demande active par personne
create temp table r1 as select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'balanced', 'apply') as v;
select is((select (v ->> 'weight')::int from r1), 2, 'Équilibré : poids 2');
select is((select (v ->> 'turns')::int from r1), 16, 'Équilibré : 16 tours');
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'ask') $$, 'P0001', 'RUN_ACTIVE', 'seconde demande pendant une autre : RUN_ACTIVE');

-- Tours
select is((public.ai_run_turn((select (v ->> 'runId')::uuid from r1), '00000000-0000-0000-0000-0000000a6e02')) ->> 'turnsLeft',
  '15', 'un tour compté, 15 restants');
select throws_ok($$ select public.ai_run_turn((select (v ->> 'runId')::uuid from r1), '00000000-0000-0000-0000-0000000a6e03') $$,
  'P0001', 'RUN_UNKNOWN', 'tour présenté par une autre personne : refusé');
update public.ai_agent_runs set turns_used = turns_max where id = (select (v ->> 'runId')::uuid from r1);
select throws_ok($$ select public.ai_run_turn((select (v ->> 'runId')::uuid from r1), '00000000-0000-0000-0000-0000000a6e02') $$,
  'P0001', 'RUN_LIMIT', 'au-delà des tours du niveau : RUN_LIMIT');

-- « Arrêter » libère
select lives_ok($$ select public.ai_run_end((select (v ->> 'runId')::uuid from r1), '00000000-0000-0000-0000-0000000a6e02', 'stopped') $$,
  'arrêt de la demande');
select lives_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'ask') $$, 'après l’arrêt : nouvelle demande permise');

-- Remboursement : aucune réservation comptée si aucun tour n'a abouti
create temp table req as select coalesce(sum(requests), 0) as n from public.ai_usage
  where workspace_id = (select ws from ctx) and user_id = '00000000-0000-0000-0000-0000000a6e02';
select public.ai_run_end((select id from public.ai_agent_runs where user_id = '00000000-0000-0000-0000-0000000a6e02' and status = 'active'),
  '00000000-0000-0000-0000-0000000a6e02', 'failed', true);
select is((select coalesce(sum(requests), 0) from public.ai_usage where workspace_id = (select ws from ctx)
  and user_id = '00000000-0000-0000-0000-0000000a6e02'), (select n - 1 from req), 'échec sans tour : réservation rendue');

-- Plafond de l'espace : il ne peut que baisser celui du plan
select set_config('fd.ai_set', '1', true);
update public.workspaces set settings = jsonb_set(settings, '{ai,agentEffortMax}', '"fast"') where id = (select ws from ctx);
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'balanced', 'ask') $$, '42501', 'EFFORT', 'plafond de l’espace plus bas : appliqué');
update public.workspaces set settings = jsonb_set(settings, '{ai,agentEffortMax}', '"deep"') where id = (select ws from ctx);
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'deep', 'ask') $$, '42501', 'EFFORT', 'plafond de l’espace plus haut : sans effet');

-- Débit : 6 demandes par minute et par personne
delete from public.ai_agent_runs where workspace_id = (select ws from ctx);
create function pg_temp.burst() returns int language plpgsql as $$
declare n int := 0; r jsonb;
begin
  for i in 1..7 loop
    r := public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
      '00000000-0000-0000-0000-0000000a6ed1', 'fast', 'ask');
    perform public.ai_run_end((r ->> 'runId')::uuid, '00000000-0000-0000-0000-0000000a6e02', 'done');
    n := n + 1;
  end loop;
  return n;
end $$;
select throws_ok($$ select pg_temp.burst() $$, 'P0001', 'RATE_LIMIT', '7e demande dans la minute : RATE_LIMIT');

-- Quota mensuel pondéré
update public.plans set limits = limits || '{"ai_agent_runs_monthly": 3}' where code = 'pro';
delete from public.ai_rate;
delete from public.ai_agent_runs where workspace_id = (select ws from ctx);
select public.ai_run_end((public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'balanced', 'ask') ->> 'runId')::uuid, '00000000-0000-0000-0000-0000000a6e02', 'done');
select throws_ok($$ select public.ai_reserve_run((select ws from ctx), '00000000-0000-0000-0000-0000000a6e02',
  '00000000-0000-0000-0000-0000000a6ed1', 'balanced', 'ask') $$, 'P0001', 'AI_QUOTA_WORKSPACE', 'quota pondéré (2 + 2 > 3) : refusé');

select * from finish();
rollback;
