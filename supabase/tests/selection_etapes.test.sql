-- Tests pgTAP : SEL-M « Sélectionner plusieurs étapes » (migration 20261227130000). Plusieurs étapes supprimées d'un geste :
-- une ligne avec le détail, « Annuler » les rend d'un coup, « Rétablir » aussi, à leur place. Données fictives.
begin;
set search_path = public, extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000d0b01', 'editrice-selection@acme.example'),
  ('00000000-0000-0000-0000-0000000d0b02', 'lectrice-selection@acme.example'),
  ('00000000-0000-0000-0000-0000000d0b03', 'autre-selection@globex.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.id(k int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000d0b' || lpad(k::text, 2, '0'))::uuid
$$;
select pg_temp.login(pg_temp.id(1));
create temp table ctx as select (public.create_workspace('Sélection')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values ((select ws from ctx), pg_temp.id(2), 'viewer');
insert into public.demos (id, workspace_id, title) values
  (pg_temp.id(10), (select ws from ctx), 'Sélection'), (pg_temp.id(20), (select ws from ctx), 'Autre');
insert into public.steps (id, demo_id, workspace_id, position, kind, title)
  select pg_temp.id(10 + k), pg_temp.id(10), (select ws from ctx), k - 1, 'text', 'Écran ' || k from generate_series(1, 6) k;
insert into public.steps (id, demo_id, workspace_id, position, kind, title, deleted_at)
  values (pg_temp.id(21), pg_temp.id(20), (select ws from ctx), 0, 'text', 'Ailleurs', now());
create temp view lignes as select * from public.demo_agent_log where demo_id = pg_temp.id(10) order by id;
grant select on lignes to authenticated;
create function pg_temp.ordre() returns text language sql as $$
  select string_agg(right(id::text, 2), ' ' order by position, created_at) from public.live_steps() where demo_id = pg_temp.id(10)
$$;
create function pg_temp.trois() returns uuid[] language sql as $$ select array[pg_temp.id(15), pg_temp.id(12), pg_temp.id(13)] $$;

-- ===== Une seule étape : ligne inchangée =====
select pg_temp.login(pg_temp.id(1));
select is(public.trash_steps(pg_temp.id(10), array[pg_temp.id(12)]), '{"count": 1, "online": false}'::jsonb, 'une étape supprimée');
select is((select summary_params ? 'items' from lignes), false, 'une étape : pas de détail');
select is(public.restore_steps(pg_temp.id(10), array[pg_temp.id(12)]), 1, 'une étape rendue');
select is((select count(*)::int from lignes), 0, 'annulée : pas de ligne');

-- ===== Trois étapes non voisines =====
select is(public.trash_steps(pg_temp.id(10), pg_temp.trois()) ->> 'count', '3', 'trois étapes supprimées');
select is(pg_temp.ordre(), '11 14 16', 'elles quittent la démo');
select is((select count(*)::int from lignes), 1, 'une seule ligne');
select is((select summary_params -> 'items' from lignes),
  '[{"step": 2, "title": "Écran 2"}, {"step": 3, "title": "Écran 3"}, {"step": 5, "title": "Écran 5"}]'::jsonb,
  'détail : numéro et titre de chacune, dans l''ordre de la démo');
select is((select summary_params ->> 'count' || ' ' || (summary_params ->> 'step') from lignes), '3 2', 'nombre et première étape');

-- ===== Annuler : d'un coup, à leur place, sans ligne =====
select is(public.restore_steps(pg_temp.id(10), pg_temp.trois()), 3, 'les trois rendues');
select is(pg_temp.ordre(), '11 12 13 14 15 16', 'à leur place');
select is((select count(*)::int from lignes), 0, 'annulée : pas de ligne');
select is(public.restore_steps(pg_temp.id(10), pg_temp.trois()), 0, 'rejouée : plus rien à rendre');

-- ===== Une partie seulement : la ligne reste pour les autres =====
select public.trash_steps(pg_temp.id(10), pg_temp.trois());
select is(public.restore_steps(pg_temp.id(10), array[pg_temp.id(12)]), 1, 'une des trois rendue');
-- L'éditeur renumérote la liste après chaque suppression et chaque retour
update public.steps s set position = x.n - 1 from (select id, row_number() over (order by position) as n
  from public.live_steps() where demo_id = pg_temp.id(10)) x where s.id = x.id;
select is((select count(*)::int from lignes), 1, 'la ligne reste : deux étapes sont encore à la corbeille');
select is(public.restore_agent_action((select max(id) from lignes)) ->> 'count', '2', 'l''Historique rend les deux autres');
select is(pg_temp.ordre(), '11 12 13 14 15 16', 'chacune à sa place');

-- ===== Tout ou rien : une étape du groupe échoue, aucune ne revient =====
select public.trash_steps(pg_temp.id(10), pg_temp.trois());
reset role;
create function pg_temp.panne() returns trigger language plpgsql as $$ begin raise exception 'PANNE'; end $$;
create trigger zz_panne before update on public.steps for each row
  when (new.id = '00000000-0000-0000-0000-0000000d0b15' and new.deleted_at is null) execute function pg_temp.panne();
select pg_temp.login(pg_temp.id(1));
select throws_ok($$ select public.restore_steps(pg_temp.id(10), pg_temp.trois()) $$, 'P0001', 'PANNE', 'panne sur la troisième étape : le geste échoue');
select is(pg_temp.ordre(), '11 14 16', 'aucune des trois n''est revenue');
select is((select count(*)::int from lignes where restored_at is null), 1, 'leur ligne d''Historique est toujours là');
reset role;
drop trigger zz_panne on public.steps;
select pg_temp.login(pg_temp.id(1));
select throws_ok($$ select public.restore_steps(pg_temp.id(10), pg_temp.trois() || pg_temp.id(99)) $$, 'P0001', 'STEP_GONE', 'une étape purgée dans le groupe : refusé');
select is(pg_temp.ordre(), '11 14 16', 'là non plus, rien n''est revenu');
select is(public.restore_steps(pg_temp.id(10), pg_temp.trois()), 3, 'second essai : les trois reviennent');

-- ===== Refus =====
select throws_ok($$ select public.restore_steps(pg_temp.id(10), array[pg_temp.id(21)]) $$, 'P0001', 'STEP_GONE', 'étape d''une autre démo : refusée');
select throws_ok($$ select public.restore_steps(pg_temp.id(10), '{}') $$, '22023', 'INVALID', 'liste vide : refusée');
reset role;
select pg_temp.login(pg_temp.id(2));
select throws_ok($$ select public.restore_steps(pg_temp.id(10), array[pg_temp.id(12)]) $$, '42501', 'FORBIDDEN', 'lectrice : refusée');
reset role;
select pg_temp.login(pg_temp.id(3));
select throws_ok($$ select public.restore_steps(pg_temp.id(10), array[pg_temp.id(12)]) $$, null, null, 'autre espace : refusé');
reset role;
select is(has_function_privilege('anon', 'public.restore_steps(uuid, uuid[])', 'execute'), false, 'visiteur : aucun droit');
select is((select deleted_at is not null from public.steps where id = pg_temp.id(21)), true, 'l''étape de l''autre démo reste à la corbeille');

select * from finish();
rollback;
