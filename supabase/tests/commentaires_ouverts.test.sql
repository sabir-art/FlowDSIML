-- Tests pgTAP : commentaires ouverts par démo (RE-02) et recherche d'un e-mail dans les leads de l'espace (RE-04).
begin;
set search_path = public, extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000d5a01', 'olga-equipe@acme.example'),
  ('00000000-0000-0000-0000-0000000d5a02', 'vera-equipe@acme.example'),
  ('00000000-0000-0000-0000-0000000d5a03', 'hors-equipe@autre.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000d5a01');
create temp table ctx as select (public.create_workspace('Équipe')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d5a02', 'viewer');
insert into public.demos (id, workspace_id, title, deleted_at) values
  ('00000000-0000-0000-0000-0000000d5ad1', (select ws from ctx), 'Trois commentaires', null),
  ('00000000-0000-0000-0000-0000000d5ad2', (select ws from ctx), 'Tout est résolu', null),
  ('00000000-0000-0000-0000-0000000d5ad3', (select ws from ctx), 'À la corbeille', null);
insert into public.steps (id, demo_id, workspace_id, position, title) values
  ('00000000-0000-0000-0000-0000000d5b11', '00000000-0000-0000-0000-0000000d5ad1', (select ws from ctx), 0, 'Un'),
  ('00000000-0000-0000-0000-0000000d5b12', '00000000-0000-0000-0000-0000000d5ad1', (select ws from ctx), 1, 'Deux'),
  ('00000000-0000-0000-0000-0000000d5b13', '00000000-0000-0000-0000-0000000d5ad1', (select ws from ctx), 2, 'Retirée'),
  ('00000000-0000-0000-0000-0000000d5b21', '00000000-0000-0000-0000-0000000d5ad2', (select ws from ctx), 0, 'Un'),
  ('00000000-0000-0000-0000-0000000d5b31', '00000000-0000-0000-0000-0000000d5ad3', (select ws from ctx), 0, 'Un');
select pg_temp.login('00000000-0000-0000-0000-0000000d5a01');
insert into public.step_comments (id, step_id, demo_id, workspace_id, author_id, body)
select v.id::uuid, v.step::uuid, v.demo::uuid, (select ws from ctx), '00000000-0000-0000-0000-0000000d5a01', 'Texte fictif'
  from (values
    ('00000000-0000-0000-0000-0000000d5c01', '00000000-0000-0000-0000-0000000d5b12', '00000000-0000-0000-0000-0000000d5ad1'),
    ('00000000-0000-0000-0000-0000000d5c02', '00000000-0000-0000-0000-0000000d5b11', '00000000-0000-0000-0000-0000000d5ad1'),
    ('00000000-0000-0000-0000-0000000d5c03', '00000000-0000-0000-0000-0000000d5b12', '00000000-0000-0000-0000-0000000d5ad1'),
    ('00000000-0000-0000-0000-0000000d5c04', '00000000-0000-0000-0000-0000000d5b13', '00000000-0000-0000-0000-0000000d5ad1'),
    ('00000000-0000-0000-0000-0000000d5c05', '00000000-0000-0000-0000-0000000d5b21', '00000000-0000-0000-0000-0000000d5ad2'),
    ('00000000-0000-0000-0000-0000000d5c06', '00000000-0000-0000-0000-0000000d5b31', '00000000-0000-0000-0000-0000000d5ad3')
  ) as v(id, step, demo);
select public.set_comment_resolved('00000000-0000-0000-0000-0000000d5c05', true);
reset role;
update public.steps set deleted_at = now() where id = '00000000-0000-0000-0000-0000000d5b13';
update public.demos set deleted_at = now() where id = '00000000-0000-0000-0000-0000000d5ad3';

-- RE-02
select pg_temp.login('00000000-0000-0000-0000-0000000d5a01');
select results_eq(
  $$ select demo_id::text, open, step_id::text, comment_id::text from public.open_comments((select ws from ctx)) $$,
  $$ values ('00000000-0000-0000-0000-0000000d5ad1', 3, '00000000-0000-0000-0000-0000000d5b11',
             '00000000-0000-0000-0000-0000000d5c02') $$,
  'une ligne : 3 ouverts, premier de la première étape ; ni résolu, ni étape retirée, ni démo en corbeille');
select public.set_comment_resolved('00000000-0000-0000-0000-0000000d5c02', true);
select is((select open from public.open_comments((select ws from ctx))), 2, 'un commentaire résolu ne compte plus');
select is((select step_id::text from public.open_comments((select ws from ctx))), '00000000-0000-0000-0000-0000000d5b12',
  'le premier commentaire ouvert suit');
select pg_temp.login('00000000-0000-0000-0000-0000000d5a02');
select is((select count(*)::int from public.open_comments((select ws from ctx))), 1, 'un Lecteur voit le nombre');
select pg_temp.login('00000000-0000-0000-0000-0000000d5a03');
select is((select count(*)::int from public.open_comments((select ws from ctx))), 0, 'hors de l’espace : rien');
reset role;
select ok(not has_function_privilege('anon', 'public.open_comments(uuid)', 'execute'), 'open_comments fermée à anon');
-- Dossier restreint : invisible pour qui n'y a pas accès
insert into public.folders (id, workspace_id, name, restricted) values
  ('00000000-0000-0000-0000-0000000d5f01', (select ws from ctx), 'Direction', true);
update public.demos set folder_id = '00000000-0000-0000-0000-0000000d5f01' where id = '00000000-0000-0000-0000-0000000d5ad1';
select pg_temp.login('00000000-0000-0000-0000-0000000d5a02');
select is((select count(*)::int from public.open_comments((select ws from ctx))), 0, 'dossier restreint : rien');
reset role;

-- RE-04
insert into public.leads (workspace_id, demo_id, visitor_id, email) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d5ad2', 'v1', 'Lea.Exemple@mission.example'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d5ad2', 'v2', 'lea_test@mission.example'),
  ((select ws from ctx), '00000000-0000-0000-0000-0000000d5ad2', 'v3', 'sam@autre.example');
select pg_temp.login('00000000-0000-0000-0000-0000000d5a01');
create function pg_temp.cherche(q text) returns int language sql as $$
  select (public.workspace_leads_search((select ws from ctx), q, now() - interval '1 day') ->> 'total')::int;
$$;
select is(pg_temp.cherche('LEA'), 2, 'partie d’adresse, majuscules ignorées');
select is(pg_temp.cherche('  sam@ '), 1, 'espaces autour ignorés');
select is(pg_temp.cherche('lea_'), 1, '« _ » est pris tel quel');
select is(pg_temp.cherche('%'), 0, '« % » n’est pas un joker');
select is(pg_temp.cherche(''), 3, 'recherche vide : tous les leads');
select is(pg_temp.cherche(null), 3, 'sans recherche : tous les leads');
select is((public.workspace_leads((select ws from ctx), now() - interval '1 day') ->> 'total')::int, 3,
  'workspace_leads : même résultat qu’avant');
select is(jsonb_array_length(public.workspace_leads_search((select ws from ctx), 'lea', now() - interval '1 day',
  p_limit => 1) -> 'rows'), 1, 'pages : la limite s’applique à la recherche');
select pg_temp.login('00000000-0000-0000-0000-0000000d5a02');
select throws_ok(format('select public.workspace_leads_search(%L::uuid, ''lea'', now() - interval ''1 day'')',
  (select ws from ctx)), '42501', null, 'Lecteur : refusé, comme workspace_leads');
reset role;
select ok(not has_function_privilege('anon',
  'public.workspace_leads_search(uuid, text, timestamptz, timestamptz, uuid, integer, integer, jsonb)', 'execute'),
  'workspace_leads_search fermée à anon');

select * from finish();
rollback;
