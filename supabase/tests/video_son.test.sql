-- Tests pgTAP : VIDEO-ZOOM-01 §2 (son). Clé hasSound de l'étape vidéo et step.video.hasSound du manifeste publié.
begin;
set search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b7', 'editrice-son@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000000b7');
create temp table ctx as select (public.create_workspace('Son')).id as ws;
grant all on ctx to anon, authenticated;
update public.workspaces set public_links_enabled = true;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000b701', (select ws from ctx), 'Son de l''onglet', auth.uid()),
  ('00000000-0000-0000-0000-00000000b702', (select ws from ctx), 'Ancienne vidéo avec voix', auth.uid()),
  ('00000000-0000-0000-0000-00000000b703', (select ws from ctx), 'Vidéo muette', auth.uid());
create temp table p as select
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000b701/00000000-0000-0000-0000-00000000b7f1.webm' as v1,
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000b702/00000000-0000-0000-0000-00000000b7f2.webm' as v2,
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000b703/00000000-0000-0000-0000-00000000b7f3.webm' as v3;
grant all on p to authenticated;
reset role;
insert into storage.objects (bucket_id, name, metadata) values
  ('videos', (select v1 from p), '{"size": 3000000}'),
  ('videos', (select v2 from p), '{"size": 3000000}'),
  ('videos', (select v3 from p), '{"size": 3000000}');
select pg_temp.login('00000000-0000-0000-0000-0000000000b7');

insert into public.steps (id, demo_id, workspace_id, position, kind, title) values
  ('00000000-0000-0000-0000-00000000b711', '00000000-0000-0000-0000-00000000b701', (select ws from ctx), 0, 'video', 'Onglet'),
  ('00000000-0000-0000-0000-00000000b712', '00000000-0000-0000-0000-00000000b702', (select ws from ctx), 0, 'video', 'Voix'),
  ('00000000-0000-0000-0000-00000000b713', '00000000-0000-0000-0000-00000000b703', (select ws from ctx), 0, 'video', 'Muette');

-- ===== Clé hasSound =====
select lives_ok($$ update public.steps set video_path = (select v1 from p), video_duration_ms = 12000,
  video = '{"hasSound": true, "hasVoice": false}' where id = '00000000-0000-0000-0000-00000000b711' $$,
  'hasSound booléen accepté');
select throws_ok($$ update public.steps set video = '{"hasSound": "oui"}' where id = '00000000-0000-0000-0000-00000000b711' $$,
  '23514', null, 'hasSound non booléen refusé');
select lives_ok($$ update public.steps set video_path = (select v2 from p), video_duration_ms = 12000,
  video = '{"hasVoice": true}' where id = '00000000-0000-0000-0000-00000000b712' $$,
  'ancienne vidéo (voix, sans hasSound) toujours acceptée');
select lives_ok($$ update public.steps set video_path = (select v3 from p), video_duration_ms = 12000,
  video = '{"hasSound": false, "hasVoice": false}' where id = '00000000-0000-0000-0000-00000000b713' $$,
  'vidéo sans son acceptée');

-- ===== Manifeste publié =====
create temp table pub as select
  public.publish_demo('00000000-0000-0000-0000-00000000b701', '{"reviewed": true, "fictional": true}') as r1,
  public.publish_demo('00000000-0000-0000-0000-00000000b702', '{"reviewed": true, "fictional": true}') as r2,
  public.publish_demo('00000000-0000-0000-0000-00000000b703', '{"reviewed": true, "fictional": true}') as r3;
select is((select r1 -> 'manifest' -> 'steps' -> 0 -> 'video' ->> 'hasSound' from pub), 'true',
  'son de l''onglet sans voix : hasSound vrai');
select is((select r1 -> 'manifest' -> 'steps' -> 0 -> 'video' ->> 'hasVoice' from pub), 'false',
  'son de l''onglet sans voix : hasVoice faux');
select is((select r2 -> 'manifest' -> 'steps' -> 0 -> 'video' ->> 'hasSound' from pub), 'true',
  'ancienne vidéo avec voix : hasSound vrai (repli sur hasVoice)');
select is((select r3 -> 'manifest' -> 'steps' -> 0 -> 'video' ->> 'hasSound' from pub), 'false',
  'vidéo muette : hasSound faux');

select * from finish();
rollback;
