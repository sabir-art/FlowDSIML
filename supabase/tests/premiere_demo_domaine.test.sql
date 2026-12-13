-- Tests pgTAP : D20, première démo d'un espace en accès « Par domaine e-mail » (migration 20261213120000).
-- Accès posé à la création, messagerie grand public, publication sans les deux cases en mode domaine, retour au
-- public, liens publics désactivés (publication, porte, demande de lien par e-mail), démo dépubliée.
-- Données fictives : domaines en .example ; la messagerie grand public n'est utilisée que pour son domaine.
begin;
set search_path = public, extensions;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000d20a1', 'alice@nord-industrie.example'),
  ('00000000-0000-0000-0000-0000000d20a2', 'compte.fictif.d20@gmail.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

-- Trois espaces : Nord (Alice), Règles (Alice, partage sans « domaine »), Perso (adresse grand public)
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
create temp table ctx as select (public.create_workspace('Nord')).id as ws;
grant all on ctx to authenticated, service_role;
reset role;
insert into public.workspaces (id, name, slug) values
  ('00000000-0000-0000-0000-0000000d20b2', 'Règles', 'regles-d20'),
  ('00000000-0000-0000-0000-0000000d20b3', 'Perso', 'perso-d20');
insert into public.members (workspace_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000d20b2', '00000000-0000-0000-0000-0000000d20a1', 'owner'),
  ('00000000-0000-0000-0000-0000000d20b3', '00000000-0000-0000-0000-0000000d20a2', 'owner');
insert into public.share_rules (workspace_id, modes) values ('00000000-0000-0000-0000-0000000d20b2', array['link', 'password']);

-- ===== Messagerie grand public de la personne connectée =====
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
select is(public.my_mail_is_public(), false, 'adresse d''entreprise : pas une messagerie grand public');
select pg_temp.login('00000000-0000-0000-0000-0000000d20a2');
select is(public.my_mail_is_public(), true, 'adresse grand public : oui (la liste n''est pas exposée)');
reset role;
set local role anon;
select throws_ok($$ select public.my_mail_is_public() $$, '42501', null, 'anon : pas d''accès à my_mail_is_public');
reset role;

-- ===== Accès posé à la création =====
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
insert into public.demos (id, workspace_id, title, created_by)
  values ('00000000-0000-0000-0000-0000000d20d1', (select ws from ctx), 'Première', auth.uid());
reset role;
select is((select mode from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d1'), 'domain',
  'première démo : accès par domaine');
select is((select domains from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d1'),
  array['nord-industrie.example'], 'première démo : le seul domaine de l''auteur');

insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000d20d5', '00000000-0000-0000-0000-0000000d20b2', 'Règles', '00000000-0000-0000-0000-0000000d20a1'),
  ('00000000-0000-0000-0000-0000000d20d6', '00000000-0000-0000-0000-0000000d20b3', 'Perso', '00000000-0000-0000-0000-0000000d20a2'),
  ('00000000-0000-0000-0000-0000000d20d7', (select ws from ctx), 'Sans auteur', null);
select is((select count(*) from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d5')::int, 0,
  'règles de partage sans « domaine » : aucun accès posé');
select is((select count(*) from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d6')::int, 0,
  'auteur en messagerie grand public : aucun accès posé');
select is((select count(*) from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d7')::int, 0,
  'démo sans auteur : aucun accès posé');

select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
insert into public.steps (demo_id, workspace_id, position, kind, title, image_path, image_width, image_height) values
  ('00000000-0000-0000-0000-0000000d20d1', (select ws from ctx), 0, 'image', 'A', 'x/a.webp', 1280, 800);

-- ===== Publication en mode domaine : liens publics désactivés, sans les deux cases =====
select is((select public_links_enabled from public.workspaces where id = (select ws from ctx)), false,
  'espace neuf : liens publics désactivés');
create temp table pub as select public.publish_demo('00000000-0000-0000-0000-0000000d20d1') as r;
grant all on pub to authenticated, service_role;
select lives_ok($$ select public.finalize_publication((select (r ->> 'versionId')::uuid from pub)) $$,
  'domaine : publiée sans les cases, liens publics désactivés, puis mise en ligne');
select is((select public_ack ->> 'mode' from public.demo_versions where id = (select (r ->> 'versionId')::uuid from pub)),
  'domain', 'journal : mode domaine');
select is((select public_ack -> 'domains' from public.demo_versions where id = (select (r ->> 'versionId')::uuid from pub)),
  '["nord-industrie.example"]'::jsonb, 'journal : domaines');
select ok((select not (public_ack ? 'reviewed') and not (public_ack ? 'fictional') from public.demo_versions
            where id = (select (r ->> 'versionId')::uuid from pub)), 'journal : aucune case prétendue cochée');

-- Une démo créée après la première publication n'est pas touchée
insert into public.demos (id, workspace_id, title, created_by)
  values ('00000000-0000-0000-0000-0000000d20d2', (select ws from ctx), 'Deuxième', auth.uid());
reset role;
select is((select count(*) from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d2')::int, 0,
  'espace qui a déjà publié : aucun accès posé');

-- ===== Porte et demande de lien : liens publics désactivés, mode domaine =====
set local role service_role;
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1') ->> 'status', 'email_required',
  'porte : la démo en domaine reste ouverte, adresse exigée');
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1', null, null, null, 'lea@nord-industrie.example') ->> 'status',
  'ok', 'porte : adresse du domaine acceptée');
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1', null, null, null, 'lea@ailleurs.example') ->> 'status',
  'email_not_allowed', 'porte : adresse hors domaine refusée');
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1', null, null, null, 'lea@rh.nord-industrie.example') ->> 'status',
  'email_not_allowed', 'porte : sous-domaine refusé (domaine comparé exactement)');
select is(public.access_email_reserve('request', '00000000-0000-0000-0000-0000000d20d1', 'lea@ailleurs.example') ->> 'reason',
  'domain_refused', 'demande de lien : adresse hors domaine refusée');
select is(public.access_email_reserve('request', '00000000-0000-0000-0000-0000000d20d1', 'Lea@Nord-Industrie.example',
          null, 'client-d20-aaaaaaaaaaaa') ->> 'ok', 'true', 'demande de lien : adresse du domaine, envoi réservé');
reset role;

-- ===== Retour au public : liens publics désactivés, puis les cases =====
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
select public.set_demo_access('00000000-0000-0000-0000-0000000d20d1', 'link', false, null);
select throws_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1', '{"reviewed": true, "fictional": true}') $$,
  'P0001', 'PUBLIC_DISABLED', 'lien public, liens publics désactivés : PUBLIC_DISABLED');
reset role;
set local role service_role;
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1') ->> 'status', 'not_found',
  'porte : en lien public, liens publics désactivés, introuvable');
reset role;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
select throws_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1') $$,
  'P0001', 'GDPR_ACK_REQUIRED', 'repassée en public : les deux cases sont redemandées');
select throws_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1', '{"reviewed": true}') $$,
  'P0001', 'GDPR_ACK_REQUIRED', 'repassée en public : une seule case ne suffit pas');
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1', '{"reviewed": true, "fictional": true}') $$,
  'repassée en public : publiée avec les deux cases');

-- L'invitation ne bénéficie pas de l'exception
reset role;
update public.workspaces set public_links_enabled = false where id = (select ws from ctx);
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
select public.add_demo_invites('00000000-0000-0000-0000-0000000d20d1', array['camille@nord-industrie.example']);
select public.set_demo_access('00000000-0000-0000-0000-0000000d20d1', 'invite', false, null);
select throws_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1', '{"reviewed": true, "fictional": true}') $$,
  'P0001', 'PUBLIC_DISABLED', 'invitation, liens publics désactivés : PUBLIC_DISABLED (pas d''exception)');
reset role;
set local role service_role;
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1', null, null, null, 'camille@nord-industrie.example') ->> 'status',
  'not_found', 'porte : invitation, liens publics désactivés, introuvable');
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
select public.set_demo_access('00000000-0000-0000-0000-0000000d20d1', 'domain', false, null);
select lives_ok($$ select public.publish_demo('00000000-0000-0000-0000-0000000d20d1') $$,
  'retour au domaine : publiable de nouveau sans les cases');

-- ===== Démo dépubliée : introuvable, même en domaine =====
select public.unpublish_demo('00000000-0000-0000-0000-0000000d20d1');
reset role;
set local role service_role;
select is(public.demo_gate('00000000-0000-0000-0000-0000000d20d1', null, null, null, 'lea@nord-industrie.example') ->> 'status',
  'not_found', 'dépubliée, domaine, liens publics désactivés : introuvable');
select is(public.access_email_reserve('request', '00000000-0000-0000-0000-0000000d20d1', 'theo@nord-industrie.example') ->> 'reason',
  'not_found', 'dépubliée : demande de lien refusée');
reset role;

-- Un espace qui a dépublié a déjà publié : la démo suivante n'est pas touchée
select pg_temp.login('00000000-0000-0000-0000-0000000d20a1');
insert into public.demos (id, workspace_id, title, created_by)
  values ('00000000-0000-0000-0000-0000000d20d3', (select ws from ctx), 'Après dépublication', auth.uid());
reset role;
select is((select count(*) from public.demo_access where demo_id = '00000000-0000-0000-0000-0000000d20d3')::int, 0,
  'espace qui a dépublié : aucun accès posé');

select * from finish();
rollback;
