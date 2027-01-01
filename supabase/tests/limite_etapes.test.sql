-- Tests pgTAP : limite d'étapes par démo selon l'offre (déclencheur enforce_step_limit, message PLAN_LIMIT:steps_per_demo).
begin;
set search_path = public, extensions;
select plan(12);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000337a1', 'olga-etapes@acme.example', now(), now());
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
/** Ajoute n étapes de texte à la suite, avec les droits de la personne connectée. */
create function pg_temp.ajoute(demo uuid, n int) returns void language sql as $$
  insert into public.steps (demo_id, workspace_id, position, kind)
  select d.id, d.workspace_id, (select coalesce(max(position), -1) from public.steps where demo_id = d.id) + g, 'text'
  from public.demos d, generate_series(1, n) g where d.id = demo
$$;
create function pg_temp.etapes(demo uuid) returns int language sql as $$
  select count(*)::int from public.steps where demo_id = demo and deleted_at is null
$$;

select pg_temp.login('00000000-0000-0000-0000-0000000337a1', 'olga-etapes@acme.example');
create temp table ctx as select (public.create_workspace('Acme Étapes')).id as ws;
grant all on ctx to authenticated;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000337d1', (select ws from ctx), 'Démo pleine', auth.uid()),
  ('00000000-0000-0000-0000-0000000337d2', (select ws from ctx), 'Autre démo', auth.uid());

-- ===== Le déclencheur est en place =====
reset role;
select has_trigger('public', 'steps', 'enforce_step_limit', 'déclencheur enforce_step_limit sur les étapes');
select is((select plan_code from public.workspaces where id = (select ws from ctx)), 'free',
  'espace de test : offre Free');
select is((public.plan_limit((select ws from ctx), 'steps_per_demo') #>> '{}')::int, 30,
  'offre Free : 30 étapes par démo');

-- ===== Jusqu'à la limite, puis refus =====
select pg_temp.login('00000000-0000-0000-0000-0000000337a1', 'olga-etapes@acme.example');
select lives_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d1', 30) $$,
  '30 étapes : acceptées');
select throws_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d1', 1) $$,
  'P0001', 'PLAN_LIMIT:steps_per_demo', '31e étape : refusée');
select is(pg_temp.etapes('00000000-0000-0000-0000-0000000337d1'), 30, 'la démo garde ses 30 étapes');

-- ===== La limite compte par démo, et un ajout groupé est refusé en entier =====
select throws_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d2', 31) $$,
  'P0001', 'PLAN_LIMIT:steps_per_demo', '31 étapes d''un coup : refusées');
select is(pg_temp.etapes('00000000-0000-0000-0000-0000000337d2'), 0, 'ajout groupé refusé en entier');
select lives_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d2', 1) $$,
  'l''autre démo de l''espace n''est pas bloquée');

-- ===== Une étape à la corbeille libère sa place =====
reset role;
update public.steps set deleted_at = now()
  where demo_id = '00000000-0000-0000-0000-0000000337d1' and position = 0;
select pg_temp.login('00000000-0000-0000-0000-0000000337a1', 'olga-etapes@acme.example');
select lives_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d1', 1) $$,
  'étape à la corbeille : une place libérée');
select throws_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d1', 1) $$,
  'P0001', 'PLAN_LIMIT:steps_per_demo', 'place reprise : de nouveau refusé');

-- ===== Offre sans limite =====
reset role;
update public.workspaces set plan_code = 'enterprise' where id = (select ws from ctx);
select pg_temp.login('00000000-0000-0000-0000-0000000337a1', 'olga-etapes@acme.example');
select lives_ok($$ select pg_temp.ajoute('00000000-0000-0000-0000-0000000337d1', 1) $$,
  'offre sans limite : l''étape est ajoutée');

select * from finish();
rollback;
