-- Tests pgTAP : accès de départ d'une démo jamais publiée selon les règles de partage de l'espace (migration
-- 20261225130000). Données fictives : domaines en .example ; la messagerie grand public ne sert que par son domaine.
begin;
set search_path = public, extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ab01', 'alice@nord-industrie.example'),
  ('00000000-0000-0000-0000-00000000ab02', 'compte.fictif.ab@gmail.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- Espaces : Libre (aucune règle), Réservé (invitation et domaine), Secret (mot de passe seul). Tous ont déjà publié.
insert into public.workspaces (id, name, slug, public_links_enabled) values
  ('00000000-0000-0000-0000-00000000ab10', 'Libre', 'libre-ab', true),
  ('00000000-0000-0000-0000-00000000ab20', 'Réservé', 'reserve-ab', true),
  ('00000000-0000-0000-0000-00000000ab30', 'Secret', 'secret-ab', true);
insert into public.members (workspace_id, user_id, role)
  select w.id, u.id, 'editor' from public.workspaces w, auth.users u
   where w.slug in ('libre-ab', 'reserve-ab', 'secret-ab') and u.id::text like '%ab0_';
-- Une démo publiée dans chaque espace, avant les règles
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000ab1a', '00000000-0000-0000-0000-00000000ab10', 'Ancienne'),
  ('00000000-0000-0000-0000-00000000ab2a', '00000000-0000-0000-0000-00000000ab20', 'Ancienne'),
  ('00000000-0000-0000-0000-00000000ab3a', '00000000-0000-0000-0000-00000000ab30', 'Ancienne');
insert into public.demo_versions (demo_id, workspace_id, number, manifest)
  select id, workspace_id, 1, '{}'::jsonb from public.demos where title = 'Ancienne';
-- Des brouillons créés avant les règles
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000ab2b', '00000000-0000-0000-0000-00000000ab20', 'Brouillon', '00000000-0000-0000-0000-00000000ab01'),
  ('00000000-0000-0000-0000-00000000ab2c', '00000000-0000-0000-0000-00000000ab20', 'Brouillon en lien', '00000000-0000-0000-0000-00000000ab02');
insert into public.demo_access (demo_id, workspace_id, mode) values
  ('00000000-0000-0000-0000-00000000ab2c', '00000000-0000-0000-0000-00000000ab20', 'link');
select is((select count(*)::int from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2b'), 0,
  'sans règle : le défaut ne change pas');

insert into public.share_rules (workspace_id, modes) values
  ('00000000-0000-0000-0000-00000000ab20', array['invite', 'domain']),
  ('00000000-0000-0000-0000-00000000ab30', array['password']);

-- ===== Les règles changent =====
select results_eq($$ select mode, domains from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2b' $$,
  $$ values ('domain', array['nord-industrie.example']) $$, 'brouillon sans accès : par domaine, celui de l''auteur');
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2c'), 'invite',
  'brouillon en lien, auteur en messagerie grand public : sur invitation');
select is((select count(*)::int from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2a'), 0,
  'démo déjà publiée : accès gardé');

-- ===== Nouvelles démos =====
select pg_temp.login('00000000-0000-0000-0000-00000000ab01');
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000ab1d', '00000000-0000-0000-0000-00000000ab10', 'Neuve', auth.uid()),
  ('00000000-0000-0000-0000-00000000ab2d', '00000000-0000-0000-0000-00000000ab20', 'Neuve', auth.uid()),
  ('00000000-0000-0000-0000-00000000ab3d', '00000000-0000-0000-0000-00000000ab30', 'Neuve', auth.uid());
select pg_temp.login('00000000-0000-0000-0000-00000000ab02');
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000ab2e', '00000000-0000-0000-0000-00000000ab20', 'Neuve, grand public', auth.uid());
reset role;
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000ab2f', '00000000-0000-0000-0000-00000000ab20', 'Sans auteur');
select is((select count(*)::int from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab1d'), 0,
  'lien permis, espace qui a déjà publié : défaut actuel (D20)');
select results_eq($$ select mode, domains from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2d' $$,
  $$ values ('domain', array['nord-industrie.example']) $$, 'lien interdit : par domaine dès la création');
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2e'), 'invite',
  'lien interdit, messagerie grand public : sur invitation');
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2f'), 'invite',
  'lien interdit, démo sans auteur : sur invitation');
select is((select count(*)::int from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab3d'), 0,
  'mot de passe seul permis : rien n''est posé, il reste à choisir');

-- ===== Première publication =====
insert into public.steps (demo_id, workspace_id, position, kind, title, image_path, image_width, image_height)
  select id, workspace_id, 0, 'image', 'A', 'x/a.webp', 1280, 800 from public.demos
   where id in ('00000000-0000-0000-0000-00000000ab1d', '00000000-0000-0000-0000-00000000ab2d',
                '00000000-0000-0000-0000-00000000ab3d', '00000000-0000-0000-0000-00000000ab2a');
select pg_temp.login('00000000-0000-0000-0000-00000000ab01');
select throws_ok($$ select public.publish_demo('00000000-0000-0000-0000-00000000ab3d', '{"reviewed": true, "fictional": true}') $$,
  'P0001', 'RULE_MODE', 'première publication avec un accès non permis : refusée');
select is((select count(*)::int from public.demo_versions where demo_id = '00000000-0000-0000-0000-00000000ab3d'), 0,
  'refusée : aucune version');
select public.set_demo_password('00000000-0000-0000-0000-00000000ab3d', 'Phrase-fictive-42');
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-00000000ab3d', '{"reviewed": true, "fictional": true}') $$,
  'mot de passe choisi : publiée');
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-00000000ab2d') $$, 'par domaine : publiée en un clic');
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-00000000ab1d', '{"reviewed": true, "fictional": true}') $$,
  'lien permis : publiée');
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-00000000ab2a', '{"reviewed": true, "fictional": true}') $$,
  'démo déjà publiée, accès conservé : nouvelle publication permise');
reset role;

-- ===== Droits =====
select ok(not has_function_privilege('authenticated', 'private.demo_default_access(uuid, uuid, uuid)', 'execute'),
  'demo_default_access : interne');
select ok(not has_function_privilege('anon', 'private.demo_default_access(uuid, uuid, uuid)', 'execute'),
  'demo_default_access : interne (anonyme)');
select ok(not has_function_privilege('authenticated', 'private.share_rules_drafts()', 'execute'),
  'share_rules_drafts : interne');

-- ===== Règles assouplies =====
update public.share_rules set modes = array['link', 'password', 'invite', 'domain']
 where workspace_id = '00000000-0000-0000-0000-00000000ab20';
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2b'), 'domain',
  'règles assouplies : l''accès posé reste');
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-00000000ab2e'), 'invite',
  'règles assouplies : l''invitation reste');

select * from finish();
rollback;
