-- Tests pgTAP : assistant agent, lot A0 (matrice réglée dans la Console, journal des actions).
begin;
set search_path = public, extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a7e01', 'plateforme-agent@example.com'),
  ('00000000-0000-0000-0000-0000000a7e02', 'olga-journal@acme.example'),
  ('00000000-0000-0000-0000-0000000a7e03', 'vera-journal@acme.example'),
  ('00000000-0000-0000-0000-0000000a7e04', 'autre-journal@acme.example');
insert into public.platform_admins (user_id, role) values ('00000000-0000-0000-0000-0000000a7e01', 'admin');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- ===== Matrice =====
select pg_temp.login('00000000-0000-0000-0000-0000000a7e02');
create temp table ctx as select (public.create_workspace('Journal')).id as ws;
grant all on ctx to authenticated;
select throws_ok($$ select public.console_set_agent_zone('share', 'L') $$, '42501', null,
  'propriétaire d’un espace : ne règle pas la matrice');
select throws_ok($$ select * from public.agent_zone_policy $$, '42501', null, 'matrice illisible pour un client');

select pg_temp.login('00000000-0000-0000-0000-0000000a7e01');
select is(public.console_set_agent_zone('share', 'L') ->> 'share', 'L', 'Console : zone Partage abaissée en L');
select throws_ok($$ select public.console_set_agent_zone('comments', 'C') $$, '22023', 'ABOVE_CODE_MAX',
  'au-dessus du plafond du code : refusé');
select throws_ok($$ select public.console_set_agent_zone('outside', 'L') $$, '22023', 'ABOVE_CODE_MAX',
  'zone « tout le reste » : reste à none');
select throws_ok($$ select public.console_set_agent_zone('billing', 'L') $$, '22023', 'INVALID_ZONE', 'zone inconnue');
select is((public.console_set_agent_zone('share', null)) ? 'share', false, 'retour au défaut du code');
reset role;
select ok((select count(*) from public.console_audit where action = 'ai.agent_zone') = 2, 'chaque réglage est journalisé');
select is(public.agent_zone_max('editor.voice'), 'C', 'plafond Voix off : C');

-- ===== Journal =====
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000a7e03', 'viewer');
insert into public.demos (id, workspace_id, title, status) values
  ('00000000-0000-0000-0000-0000000a7ed1', (select ws from ctx), 'Démo journal', 'draft');

select pg_temp.login('00000000-0000-0000-0000-0000000a7e02');
select lives_ok($$ insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, summary_params)
  values ('00000000-0000-0000-0000-0000000a7ed1', (select ws from ctx), '00000000-0000-0000-0000-0000000a7e02',
          'set_texts', 'agent.log.setTexts', '{"step": 3}') $$, 'éditeur : écrit sa propre ligne');
select throws_ok($$ insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key)
  values ('00000000-0000-0000-0000-0000000a7ed1', (select ws from ctx), '00000000-0000-0000-0000-0000000a7e03',
          'set_texts', 'agent.log.setTexts') $$, '42501', null, 'ligne au nom d’un autre : refusée');
select throws_ok($$ insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key)
  values ('00000000-0000-0000-0000-0000000a7ed1', (select ws from ctx), '00000000-0000-0000-0000-0000000a7e02',
          'set_texts', 'Voici ce que l’utilisateur a écrit') $$, '23514', null,
  'résumé : une clé i18n, jamais un texte libre de conversation');
select throws_ok($$ update public.demo_agent_log set summary_key = 'agent.log.x' $$, '42501', null, 'journal : pas de modification');

select pg_temp.login('00000000-0000-0000-0000-0000000a7e03');
select is((select count(*)::int from public.demo_agent_log), 1, 'Lecteur de l’espace : lit le journal de la démo');
select throws_ok($$ insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key)
  values ('00000000-0000-0000-0000-0000000a7ed1', (select ws from ctx), '00000000-0000-0000-0000-0000000a7e03',
          'set_texts', 'agent.log.setTexts') $$, '42501', null, 'Lecteur : n’écrit pas');

select pg_temp.login('00000000-0000-0000-0000-0000000a7e04');
select is((select count(*)::int from public.demo_agent_log), 0, 'hors de l’espace : rien de lisible');

select * from finish();
rollback;
