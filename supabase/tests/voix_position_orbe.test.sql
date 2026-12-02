-- Tests pgTAP : L62 (arbitrage UX du 02/12), position du lecteur Orbe dans le manifeste publié
-- (un coin choisi, seulement avec le lecteur Orbe ; sinon place automatique, sans clé).
begin;
set search_path = public, extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000098a1', 'voix-position@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000098a1');
create temp table ctx as select (public.create_workspace('Voix position')).id as ws;
grant all on ctx to anon, authenticated;
update public.workspaces set public_links_enabled = true;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000098d1', (select ws from ctx), 'Saisir un congé', auth.uid());
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-0000000098b1', '00000000-0000-0000-0000-0000000098d1', (select ws from ctx), 0, 'text', 'Bienvenue', 'Texte de la bulle');
create temp table p as select
  (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000098d1/00000000-0000-0000-0000-0000000098f1.webm' as voice;
grant all on p to authenticated;
reset role;
insert into storage.objects (bucket_id, name, metadata) values ('voices', (select voice from p), '{"size": 180000}');
select pg_temp.login('00000000-0000-0000-0000-0000000098a1');
update public.steps set voice_path = (select voice from p), voice_duration_ms = 12000
 where id = '00000000-0000-0000-0000-0000000098b1';
update public.steps set voice_transcript = 'Bienvenue dans le module.'
 where id = '00000000-0000-0000-0000-0000000098b1';
reset role;

create function pg_temp.place(v jsonb) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  update public.demos set settings = settings || jsonb_build_object('voice', v)
   where id = '00000000-0000-0000-0000-0000000098d1';
  perform pg_temp.login('00000000-0000-0000-0000-0000000098a1');
  r := public.publish_demo('00000000-0000-0000-0000-0000000098d1', '{"reviewed": true, "fictional": true}');
  execute 'reset role';
  return (select v.manifest -> 'voice' from public.demo_versions v where v.id = (r ->> 'versionId')::uuid);
end $$;

select is(pg_temp.place('{"player": "orb"}'),
  '{"captions": true, "player": "orb", "orbLook": "aura"}'::jsonb, 'orbe sans position : place automatique, sans clé');
select is(pg_temp.place('{"player": "orb", "orbPlace": "top-left"}') ->> 'orbPlace', 'top-left',
  'orbe en haut à gauche : repris dans le manifeste');
select is(pg_temp.place('{"player": "orb", "orbPlace": "bottom-right"}'),
  '{"captions": true, "player": "orb", "orbLook": "aura", "orbPlace": "bottom-right"}'::jsonb,
  'orbe en bas à droite : forme complète');
select is(pg_temp.place('{"player": "orb", "orbPlace": "auto"}') ? 'orbPlace', false,
  'Automatique : pas de clé, place automatique du lecteur');
select is(pg_temp.place('{"player": "orb", "orbPlace": "au-milieu"}') ? 'orbPlace', false,
  'position inattendue : place automatique, publication sans erreur');
select is(pg_temp.place('{"player": "bubble", "orbPlace": "top-right"}') ? 'orbPlace', false,
  'lecteur dans la bulle : la position de l’orbe ne s’applique pas');

select * from finish();
rollback;
