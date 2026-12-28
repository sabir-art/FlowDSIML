-- Tests pgTAP : nom des vidéos publiées selon la règle de coupe (migrations 20261226230000 et 20261228093000). Données fictives.
begin;
set search_path = public, extensions;
select plan(7);
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;
create temp table n as select '00000000-0000-0000-0000-00000000d9d1'::uuid as demo, '[{"from": 900, "to": 2000}, {"from": 4200, "to": 6000}]'::jsonb as cuts;
create function pg_temp.pose(f text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('published', '00000000-0000-0000-0000-00000000d9d1/assets/' || f) $$;

select is(private.video_published_name(demo, 'assets/v.webm', cuts), null, 'aucun fichier à jour : rien') from n;
select pg_temp.pose('v-c1-b85d453ffe55.webm');
select is(private.video_published_name(demo, 'assets/v.webm', cuts), 'assets/v-c1-b85d453ffe55.webm', 'déposé par l''ancienne app : son nom') from n;
select pg_temp.pose('v-c1-9097e6f7388e.webm');
select is(private.video_published_name(demo, 'assets/v.webm', cuts), 'assets/v-c1-9097e6f7388e.webm', 'déposé avec la règle r2 : avant le nom sans règle') from n;
select pg_temp.pose('v-c1-b2d80dc38c21.webm');
select is(private.video_published_name(demo, 'assets/v.webm', cuts), 'assets/v-c1-b2d80dc38c21.webm', 'même empreinte que l''app, règle en cours (r3) d''abord') from n;
select pg_temp.pose('i-c1.mp4');
select is(private.video_published_name(demo, 'assets/i.mp4', '[]'), 'assets/i-c1.mp4', 'sans coupe : nom inchangé') from n;
select is(private.manifest_bake_videos(demo, jsonb_build_object('steps', jsonb_build_array(
    jsonb_build_object('id', '1', 'video', jsonb_build_object('url', 'assets/v.webm', 'cuts', cuts, 'webcam', null))))) #>> '{steps,0,video,url}',
  'assets/v-c1-b2d80dc38c21.webm', 'version gardée : le fichier de la règle en cours') from n;
select ok(not has_function_privilege('authenticated', 'private.video_published_name(uuid, text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'private.manifest_bake_videos(uuid, jsonb)', 'execute'), 'droits');
select * from finish();
rollback;
