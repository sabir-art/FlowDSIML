-- Tests pgTAP : jeu de données publié et ligne d'un visiteur (migration 20261226220000). Données fictives.
begin;
set search_path = public, extensions;
select plan(29);

-- ===== Ce qui est publié =====
create temp table d as select '{"columns": ["Structure", "Dossiers", "Contact"], "linkColumn": "Structure",
  "rows": [["ML Alpha", "12", "alice@alpha.example"], ["ML Beta", "7", "bob@beta.example"], ["ML Gamma", "3", "carla@gamma.example"]]}'::jsonb as ds;
select is(private.dataset_published(ds || '{"rowMode": "link", "bindings": [{"kind": "variable", "column": "Structure", "key": "structure"}, {"kind": "element", "column": "Contact"}]}') -> 'rows',
  '[]'::jsonb, 'selon le lien : aucune ligne') from d;
select is(private.dataset_published(ds || '{"rowMode": "link", "bindings": []}') -> 'remote', 'true'::jsonb, 'selon le lien : la ligne se demande au serveur') from d;
select is(private.dataset_published(ds || '{"rowMode": "first", "bindings": [{"kind": "element", "column": "Contact"}]}') -> 'rows',
  '[["ML Alpha", "12", "alice@alpha.example"]]'::jsonb, 'première ligne : elle seule') from d;
select is(private.dataset_published(ds || '{"rowMode": "link", "bindings": [{"kind": "chart", "column": "Dossiers"}, {"kind": "element", "column": "Contact"}]}') -> 'rows',
  '[["ML Alpha", "12", ""], ["ML Beta", "7", ""], ["ML Gamma", "3", ""]]'::jsonb, 'graphique : ses colonnes, pas les autres') from d;
select is(private.dataset_published(ds || '{"rowMode": "first", "linkColumn": null, "bindings": [{"kind": "chart", "column": "Structure"}]}') -> 'rows',
  '[["ML Alpha", "12", "alice@alpha.example"], ["ML Beta", "7", ""], ["ML Gamma", "3", ""]]'::jsonb, 'graphique et première ligne') from d;
select is(private.dataset_published(p) , p, 'une seconde fois : plus rien à changer')
  from d, lateral (select private.dataset_published(ds || '{"rowMode": "link", "bindings": [{"kind": "chart", "column": "Dossiers"}]}') as p) x;

-- ===== Une vraie publication =====
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000d8a1', 'editrice-donnees@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-00000000d8a1');
create temp table ctx as select (public.create_workspace('Données')).id as ws;
grant all on ctx to authenticated, anon;
reset role;
update public.workspaces set plan_code = 'enterprise', public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title) values
  ('00000000-0000-0000-0000-00000000d8d1', (select ws from ctx), 'Suivi'), ('00000000-0000-0000-0000-00000000d8d2', (select ws from ctx), 'Avant');
delete from public.demo_access where demo_id::text like '00000000-0000-0000-0000-00000000d8d_';
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
  select ('00000000-0000-0000-0000-00000000d8e' || n)::uuid, ('00000000-0000-0000-0000-00000000d8d' || n)::uuid, (select ws from ctx), 1,
         jsonb_build_object('demoId', 'x', 'steps', '[]'::jsonb, 'dataset', ds || '{"rowMode": "link", "bindings": [{"kind": "variable", "column": "Structure", "key": "structure"}]}')
    from d, generate_series(1, 2) n;
update public.demos x set status = 'published', current_version_id = v.id from public.demo_versions v where v.demo_id = x.id and x.workspace_id = (select ws from ctx);
select ok((select manifest::text !~ 'alpha|Beta|carla' and manifest #> '{dataset,rows}' = '[]' from public.demo_versions where id = '00000000-0000-0000-0000-00000000d8e1'), 'version publiée : aucune ligne');
select is((select jsonb_array_length(dataset_rows) from public.demo_versions where id = '00000000-0000-0000-0000-00000000d8e1'), 3, 'le serveur garde les trois');

-- ===== Ligne d'un visiteur =====
insert into public.share_links (demo_id, workspace_id, token, name, dataset_row) values
  ('00000000-0000-0000-0000-00000000d8d1', (select ws from ctx), 'jeton-donnees-0001', 'Beta', 1),
  ('00000000-0000-0000-0000-00000000d8d2', (select ws from ctx), 'jeton-donnees-0002', 'Autre démo', 2);
set local role anon;
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', ' ml BETA '), '["ML Beta", "7", "bob@beta.example"]'::jsonb, 'valeur connue : sa ligne, sans tenir compte de la casse');
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Alpha', 'jeton-donnees-0001'), '["ML Beta", "7", "bob@beta.example"]'::jsonb, 'lien : sa ligne passe avant la valeur');
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Gamma', 'jeton-inconnu'), '["ML Gamma", "3", "carla@gamma.example"]'::jsonb, 'lien inconnu : la valeur');
select ok(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Delta') is null
  and public.dataset_row('00000000-0000-0000-0000-00000000d8d1', '') is null
  and public.dataset_row('00000000-0000-0000-0000-00000000d8d1') is null
  and public.dataset_row('00000000-0000-0000-0000-00000000d8d1', null, 'jeton-donnees-0002') is null
  and public.dataset_row('00000000-0000-0000-0000-0000000fffff', 'ML Alpha') is null, 'inconnue, vide, absente, autre démo, démo inconnue : même réponse');
-- 20 valeurs inconnues : plus de réponse, même pour une valeur connue
select ok((select bool_and(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'essai ' || i) is null) from generate_series(1, 19) i), 'essais');
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta'), null, 'débit dépassé : même réponse qu''une valeur inconnue');
select ok((select count(distinct coalesce(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', v)::text, 'null')) = 1
  from unnest(array['ML Alpha', 'ML Beta', 'ML Gamma', 'ML Delta', '']) v), 'débit dépassé : une seule réponse, que la valeur existe ou non');
reset role;
select is((select misses from public.dataset_row_attempts where demo_id = '00000000-0000-0000-0000-00000000d8d1'), 20, 'les essais suivants ne comptent plus');
update public.dataset_row_attempts set window_start = now() - interval '11 minutes';
set local role anon;
select isnt(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta'), null, 'dix minutes plus tard : de nouveau');
reset role;

update public.dataset_row_attempts set misses = 20;
set local role anon;
select isnt(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'x', 'jeton-donnees-0001'), null, 'débit dépassé : un lien personnalisé montre toujours sa ligne');
reset role;
update public.dataset_row_attempts set misses = 0;
update public.demo_versions set manifest = jsonb_set(manifest, '{dataset,rowMode}', '"first"') where id = '00000000-0000-0000-0000-00000000d8e1';
set local role anon;
select ok(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta') is null
  and public.dataset_row('00000000-0000-0000-0000-00000000d8d1', null, 'jeton-donnees-0001') is not null, 'première ligne : seule la ligne choisie pour un lien');
reset role;
update public.demo_versions set manifest = jsonb_set(manifest, '{dataset,rowMode}', '"link"') where id = '00000000-0000-0000-0000-00000000d8e1';

-- 1 000 demandes : même réponse pour une valeur connue, sans aucune valeur inconnue avant
update public.dataset_row_attempts set misses = 0, calls = 999;
set local role anon;
select isnt(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta'), null, '1 000e demande : sa ligne');
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta'), null, 'demande suivante : même réponse qu''une valeur inconnue');
reset role;
update public.dataset_row_attempts set calls = 0;

-- ===== Même accès que la démo =====
insert into public.demo_access (demo_id, workspace_id, mode, password_hash) values ('00000000-0000-0000-0000-00000000d8d1', (select ws from ctx), 'password', 'x');
insert into public.demo_access_grants (token_hash, demo_id) values (encode(extensions.digest('acces-remis', 'sha256'), 'hex'), '00000000-0000-0000-0000-00000000d8d1');
set local role anon;
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta'), null, 'démo protégée : rien sans accès');
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta', 'jeton-donnees-0001'), null, 'même avec un lien');
select isnt(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta', null, 'acces-remis'), null, 'accès remis : sa ligne');
reset role;
update public.demos set status = 'draft' where id = '00000000-0000-0000-0000-00000000d8d1';
set local role anon;
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d1', 'ML Beta', null, 'acces-remis'), null, 'dépubliée : rien');
reset role;

-- ===== Versions d'avant, droits =====
update public.demo_versions set dataset_rows = null, manifest = jsonb_set(manifest, '{dataset}', (select ds || '{"rowMode": "link", "bindings": []}' from d))
  where id = '00000000-0000-0000-0000-00000000d8e2';
select is(public.dataset_row('00000000-0000-0000-0000-00000000d8d2', 'ML Beta'), null, 'version d''avant : le lecteur a déjà les lignes');
select pg_temp.login('00000000-0000-0000-0000-00000000d8a1');
select results_eq($$ select title from public.demos_data_to_update((select ws from ctx)) $$, array['Avant'], 'version d''avant : à mettre à jour');
reset role;
select ok(not has_table_privilege('anon', 'public.dataset_row_attempts', 'select') and not has_table_privilege('authenticated', 'public.dataset_row_attempts', 'select')
  and not has_table_privilege('anon', 'public.demo_versions', 'select'), 'tables fermées aux visiteurs');
select ok((select relrowsecurity from pg_class where oid = 'public.dataset_row_attempts'::regclass), 'RLS');
select * from finish();
rollback;
