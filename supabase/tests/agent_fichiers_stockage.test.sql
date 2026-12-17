-- Tests pgTAP : contenu des fichiers joints à l'Assistant (AGENT-01 §4.1 c, spec agent-01-fichier-joint §4.4).
begin;
set search_path = public, extensions;
select plan(9);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000af201', 'olga-stock@acme.example');
create temp table ctx as select gen_random_uuid() as ws, gen_random_uuid() as demo;
insert into public.workspaces (id, name, slug) select ws, 'Stock', 'stock-' || left(ws::text, 8) from ctx;
insert into public.demos (id, workspace_id, title, status) select demo, ws, 'Démo', 'draft' from ctx;

select ok((select relrowsecurity from pg_class where oid = 'public.agent_files'::regclass), 'RLS active');
select ok(not has_table_privilege('authenticated', 'public.agent_files', 'select'), 'aucune lecture pour authenticated');
select ok(not has_table_privilege('anon', 'public.agent_files', 'insert'), 'aucune écriture pour anon');
select ok(not has_function_privilege('authenticated', 'public.agent_files_purge()', 'execute'),
  'purge réservée au serveur');

insert into public.agent_files (workspace_id, demo_id, user_id, name, kind, size, content)
  select ws, demo, '00000000-0000-0000-0000-0000000af201', 'notes.md', 'md', 12, '# Notes' from ctx;
select is((select expires_at - created_at from public.agent_files where name = 'notes.md'), interval '24 hours',
  'effacé au plus tard 24 h après l’envoi');
select throws_ok($$ insert into public.agent_files (workspace_id, demo_id, user_id, name, kind, size)
  select ws, demo, '00000000-0000-0000-0000-0000000af201', 'logo.svg', 'svg', 1 from ctx $$, '23514', null,
  'type hors liste refusé (SVG)');
select throws_ok($$ insert into public.agent_files (workspace_id, demo_id, user_id, name, kind, size)
  select ws, demo, '00000000-0000-0000-0000-0000000af201', 'grand.txt', 'txt', 10485761 from ctx $$, '23514', null,
  'plus de 10 Mo refusé');

insert into public.agent_files (workspace_id, demo_id, user_id, name, kind, size, expires_at)
  select ws, demo, '00000000-0000-0000-0000-0000000af201', 'vieux.txt', 'txt', 3, now() - interval '1 minute' from ctx;
select is(public.agent_files_purge(), 1, 'purge : un fichier expiré supprimé');
select is((select count(*)::int from public.agent_files), 1, 'le fichier encore valable reste');

select * from finish();
rollback;
