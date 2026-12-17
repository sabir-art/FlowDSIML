-- Tests pgTAP : démos dont la version en ligne a encore une étape recadrée (dette du 16/12, lecture seule).
begin;
set search_path = public, extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c4a01', 'olga-recadrage@acme.example'),
  ('00000000-0000-0000-0000-0000000c4a02', 'vera-recadrage@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000c4a01');
create temp table ctx as select (public.create_workspace('Recadrage')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000c4a02', 'viewer');
insert into public.demos (id, workspace_id, title, status, deleted_at) values
  ('00000000-0000-0000-0000-0000000c4ad1', (select ws from ctx), 'Ancienne publication', 'published', null),
  ('00000000-0000-0000-0000-0000000c4ad2', (select ws from ctx), 'Republiée', 'published', null),
  ('00000000-0000-0000-0000-0000000c4ad3', (select ws from ctx), 'Brouillon', 'draft', null),
  ('00000000-0000-0000-0000-0000000c4ad4', (select ws from ctx), 'À la corbeille', 'published', now());
-- Version en ligne : 2 étapes recadrées sur 3 ; version découpée (sans crop) ; brouillon et corbeille recadrés
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest) values
  ('00000000-0000-0000-0000-0000000c4ae1', '00000000-0000-0000-0000-0000000c4ad1', (select ws from ctx), 1,
   '{"steps":[{"options":{"crop":{"x":0,"y":0,"w":0.5,"h":0.5}}},{"options":{}},{"options":{"crop":{"x":0.1,"y":0.1,"w":0.5,"h":0.5}}}]}'),
  ('00000000-0000-0000-0000-0000000c4ae2', '00000000-0000-0000-0000-0000000c4ad2', (select ws from ctx), 2,
   '{"steps":[{"image":{"url":"a-r.webp"},"options":{}}]}'),
  ('00000000-0000-0000-0000-0000000c4ae3', '00000000-0000-0000-0000-0000000c4ad3', (select ws from ctx), 1,
   '{"steps":[{"options":{"crop":{"x":0,"y":0,"w":0.5,"h":0.5}}}]}'),
  ('00000000-0000-0000-0000-0000000c4ae4', '00000000-0000-0000-0000-0000000c4ad4', (select ws from ctx), 1,
   '{"steps":[{"options":{"crop":{"x":0,"y":0,"w":0.5,"h":0.5}}}]}');
update public.demos d set current_version_id = v.id from public.demo_versions v where v.demo_id = d.id;

select pg_temp.login('00000000-0000-0000-0000-0000000c4a01');
select results_eq($$ select demo_id::text, steps from public.demos_crop_to_republish((select ws from ctx)) $$,
  $$ values ('00000000-0000-0000-0000-0000000c4ad1', 2) $$,
  'seule la démo en ligne publiée avant le découpage est listée, avec ses 2 étapes recadrées');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx),
  '00000000-0000-0000-0000-0000000c4ad1')), 1, 'filtre sur une démo (bandeau de l’éditeur)');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx),
  '00000000-0000-0000-0000-0000000c4ad2')), 0, 'démo republiée depuis le découpage : rien à faire');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx),
  '00000000-0000-0000-0000-0000000c4ad3')), 0, 'brouillon : non listé');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx),
  '00000000-0000-0000-0000-0000000c4ad4')), 0, 'démo à la corbeille : non listée');

-- Lecteur : voit le bandeau, sans boutons (spec §3) ; une personne hors de l'espace ne voit rien
select pg_temp.login('00000000-0000-0000-0000-0000000c4a02');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx))), 1,
  'un Lecteur voit la démo à republier (bandeau sans boutons)');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000c4a03', 'hors-espace@autre.example');
select pg_temp.login('00000000-0000-0000-0000-0000000c4a03');
select is((select count(*)::int from public.demos_crop_to_republish((select ws from ctx))), 0,
  'hors de l’espace : rien');

-- Lecture seule : le manifeste n'est pas modifié
reset role;
select is((select manifest #>> '{steps,0,options,crop,w}' from public.demo_versions
  where id = '00000000-0000-0000-0000-0000000c4ae1'), '0.5', 'aucune réécriture du manifeste');
select ok(not has_function_privilege('anon', 'public.demos_crop_to_republish(uuid, uuid)', 'execute'),
  'fermée à anon');

select * from finish();
rollback;
