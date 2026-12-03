-- Tests pgTAP : VIDEO-ZOOM-01 §1 (bulle webcam). Fichier webcam de l'étape vidéo (steps.webcam_path), réglages
-- video.webcam, copie à la publication, step.video.webcam du manifeste et purge des vidéos orphelines.
begin;
set search_path = public, extensions;
select plan(16);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c8', 'editrice-webcam@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000000c8');
create temp table ctx as select (public.create_workspace('Webcam')).id as ws;
grant all on ctx to anon, authenticated;
update public.workspaces set public_links_enabled = true;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-00000000c801', (select ws from ctx), 'Vidéo avec webcam', auth.uid()),
  ('00000000-0000-0000-0000-00000000c802', (select ws from ctx), 'Ancienne vidéo (webcam incrustée)', auth.uid());
create temp table p as select
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000c801/00000000-0000-0000-0000-00000000c8f1.webm' as v1,
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000c801/00000000-0000-0000-0000-00000000c8f2.webm' as w1,
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000c802/00000000-0000-0000-0000-00000000c8f3.webm' as v2,
  -- Fichier présent mais jamais rattaché : seul orphelin attendu
  (select ws from ctx)::text || '/00000000-0000-0000-0000-00000000c801/00000000-0000-0000-0000-00000000c8f4.webm' as lost,
  -- Dossier d'un autre workspace
  '00000000-0000-0000-0000-00000000c8ee/00000000-0000-0000-0000-00000000c801/00000000-0000-0000-0000-00000000c8f5.webm'
    as other;
grant all on p to authenticated;
reset role;
insert into storage.objects (bucket_id, name, metadata, created_at) values
  ('videos', (select v1 from p), '{"size": 3000000}', now() - interval '2 days'),
  ('videos', (select w1 from p), '{"size": 1000000}', now() - interval '2 days'),
  ('videos', (select v2 from p), '{"size": 3000000}', now() - interval '2 days'),
  ('videos', (select lost from p), '{"size": 1000000}', now() - interval '2 days'),
  ('videos', (select other from p), '{"size": 1000000}', now() - interval '2 days');
select pg_temp.login('00000000-0000-0000-0000-0000000000c8');

insert into public.steps (id, demo_id, workspace_id, position, kind, title) values
  ('00000000-0000-0000-0000-00000000c811', '00000000-0000-0000-0000-00000000c801', (select ws from ctx), 0, 'video', 'Webcam'),
  ('00000000-0000-0000-0000-00000000c812', '00000000-0000-0000-0000-00000000c802', (select ws from ctx), 0, 'video', 'Ancienne'),
  ('00000000-0000-0000-0000-00000000c813', '00000000-0000-0000-0000-00000000c801', (select ws from ctx), 1, 'image', 'Capture');

-- ===== Fichier webcam =====
select throws_ok($$ update public.steps set webcam_path = (select w1 from p)
  where id = '00000000-0000-0000-0000-00000000c813' $$,
  '23514', null, 'webcam refusée sur une étape qui n''est pas une vidéo');
select throws_ok($$ update public.steps set webcam_path = (select ws from ctx)::text || '/x/y.mp4'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', null, 'chemin de webcam mal formé refusé');
select throws_ok($$ update public.steps set webcam_path = (select other from p)
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', 'VIDEO_PATH', 'webcam rangée dans un autre workspace refusée');
select throws_ok($$ update public.steps set webcam_path = replace((select w1 from p), 'c8f2', 'c8f9')
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  'P0001', 'VIDEO_OBJECT_MISSING', 'webcam absente du stockage refusée');
select lives_ok($$ update public.steps set video_path = (select v1 from p), video_duration_ms = 12000,
  webcam_path = (select w1 from p), video = '{"hasSound": true, "webcam": {"show": true, "pos": "tl", "size": "l"}}'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  'vidéo et webcam à part acceptées, réglages de la bulle compris');

-- ===== Réglages video.webcam =====
select throws_ok($$ update public.steps set video = '{"webcam": {"pos": "centre"}}'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', null, 'coin de la bulle hors liste refusé');
select throws_ok($$ update public.steps set video = '{"webcam": {"size": "xl"}}'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', null, 'taille de la bulle hors liste refusée');
select throws_ok($$ update public.steps set video = '{"webcam": {"show": "oui"}}'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', null, '« afficher » non booléen refusé');
select throws_ok($$ update public.steps set video = '{"webcam": {"url": "https://exemple.test/w.webm"}}'
  where id = '00000000-0000-0000-0000-00000000c811' $$,
  '23514', null, 'clé inconnue dans les réglages de la bulle refusée');
select lives_ok($$ update public.steps set video_path = (select v2 from p), video_duration_ms = 12000,
  video = '{"hasVoice": true}' where id = '00000000-0000-0000-0000-00000000c812' $$,
  'ancienne vidéo sans webcam à part toujours acceptée');

-- ===== Manifeste publié et copies =====
create temp table pub as select
  public.publish_demo('00000000-0000-0000-0000-00000000c801', '{"reviewed": true, "fictional": true}') as r1,
  public.publish_demo('00000000-0000-0000-0000-00000000c802', '{"reviewed": true, "fictional": true}') as r2;
select is((select r1 -> 'manifest' -> 'steps' -> 0 -> 'video' -> 'webcam' from pub),
  jsonb_build_object('url', 'assets/00000000-0000-0000-0000-00000000c811-w-' || md5((select w1 from p)) || '.webm',
                     'show', true, 'pos', 'tl', 'size', 'l'),
  'manifeste : bulle webcam (fichier publié, coin et taille)');
select ok((select r1 -> 'copies' from pub) @> jsonb_build_array(jsonb_build_object(
    'from', (select w1 from p), 'bucket', 'videos',
    'to', '00000000-0000-0000-0000-00000000c801/assets/00000000-0000-0000-0000-00000000c811-w-'
          || md5((select w1 from p)) || '.webm')),
  'publication : le fichier webcam est copié depuis le bucket videos');
select is((select r2 -> 'manifest' -> 'steps' -> 0 -> 'video' -> 'webcam' from pub), 'null'::jsonb,
  'ancienne vidéo : pas de bulle (webcam incrustée dans l''image)');
reset role;
update public.steps set video = '{}' where id = '00000000-0000-0000-0000-00000000c811';
select pg_temp.login('00000000-0000-0000-0000-0000000000c8');
select is((select public.publish_demo('00000000-0000-0000-0000-00000000c801', '{"reviewed": true, "fictional": true}')
                    -> 'manifest' -> 'steps' -> 0 -> 'video' -> 'webcam') - 'url',
  '{"show": true, "pos": "br", "size": "m"}'::jsonb,
  'sans réglage : bulle affichée, en bas à droite, taille moyenne');

-- ===== Purge des vidéos orphelines =====
reset role;
select is((select array_agg(name order by name) from public.orphan_videos(100) where name like (select ws from ctx)::text || '/%'),
  array[(select lost from p)],
  'purge : le fichier webcam rattaché n''est pas orphelin, le fichier perdu l''est');
select pg_temp.login('00000000-0000-0000-0000-0000000000c8');
select throws_ok($$ select public.orphan_videos(1) $$, '42501', null, 'purge : refusée aux utilisateurs');

select * from finish();
rollback;
