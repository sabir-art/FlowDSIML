-- Tests pgTAP : coupes et noms des vidéos publiées (migration 20261226200000). Données fictives.
begin;
set search_path = public, extensions;
select plan(13);

-- ===== Coupes : fin réelle, et rien de ce qui est dedans =====
create temp table v as select private.manifest_cut_videos('{"title": "x", "steps": [
  {"id": "1", "kind": "text"},
  {"id": "2", "video": {"url": "assets/v.webm", "cuts": [{"from": 900, "to": 1200, "end": 2000}, {"from": 4200, "to": 4600}],
    "pauses": [{"id": "a", "t": 899}, {"id": "b", "t": 900}, {"id": "c", "t": 1999}, {"id": "d", "t": 2000}],
    "captions": [{"from": 0, "to": 950, "text": "avant"}, {"from": 900, "to": 2000, "text": "dedans"}, {"from": 4300, "to": 4400, "text": "dedans aussi"}, {"from": 4500, "to": 4700, "text": "après"}],
    "frames": {"a": "assets/a.webp", "b": "assets/b.webp", "d": "assets/d.webp"}, "hasVoice": true}},
  {"id": "3", "video": {"url": "assets/w.webm", "cuts": [], "pauses": [{"id": "z", "t": 5}], "frames": {"y": "assets/y.webp"}}}]}') as m;
select is((select m #> '{steps,1,video,cuts}' from v), '[{"from": 900, "to": 2000}, {"from": 4200, "to": 4600}]'::jsonb, 'fin réelle quand elle est connue');
select is((select jsonb_agg(p ->> 'id') from v, jsonb_array_elements(m #> '{steps,1,video,pauses}') p), '["a", "d"]'::jsonb, 'pauses coupées : absentes');
select is((select jsonb_agg(p ->> 'text') from v, jsonb_array_elements(m #> '{steps,1,video,captions}') p), '["avant", "après"]'::jsonb, 'sous-titres coupés : absents');
select is((select m #> '{steps,1,video,frames}' from v), '{"a": "assets/a.webp", "d": "assets/d.webp"}'::jsonb, 'images de pause coupées : absentes');
select is((select m #> '{steps,1,video,hasVoice}' from v), 'true'::jsonb, 'les autres réglages restent');
select is((select m #> '{steps,2}' from v), '{"id": "3", "video": {"url": "assets/w.webm", "cuts": [], "pauses": [{"id": "z", "t": 5}], "frames": {"y": "assets/y.webp"}}}'::jsonb, 'vidéo sans coupe : inchangée');

-- ===== Noms des fichiers =====
select is(private.video_clean_name('assets/v.webm', '[{"from": 900, "to": 2000}, {"from": 4200, "to": 6000}]'), 'assets/v-c1-b85d453ffe55.webm', 'même empreinte que l''app');
select is(private.video_clean_name('assets/v.mp4', '[]'), 'assets/v-c1.mp4', 'sans coupe : pas d''empreinte');
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;
insert into storage.objects (bucket_id, name) select 'published', '00000000-0000-0000-0000-00000000d6d1/assets/' || f
  from unnest(array['v-c1-b85d453ffe55.webm', 'w-c1-b85d453ffe55.webm', 'i-c1.mp4']) f;
create temp table b as select private.manifest_bake_videos('00000000-0000-0000-0000-00000000d6d1', '{"steps": [
  {"id": "1", "video": {"url": "assets/v.webm", "cuts": [{"from": 900, "to": 2000}, {"from": 4200, "to": 6000}], "webcam": {"url": "assets/w.webm", "pos": "br"}}},
  {"id": "2", "video": {"url": "assets/i.mp4", "cuts": [], "webcam": null}},
  {"id": "3", "video": {"url": "assets/x.webm", "cuts": []}}, {"id": "4", "video": null}, {"id": "5"}]}') -> 'steps' as s;
select ok((select s #>> '{0,video,url}' = 'assets/v-c1-b85d453ffe55.webm' and s #> '{0,video,webcam}' = '{"url": "assets/w-c1-b85d453ffe55.webm", "pos": "br"}' from b), 'vidéo et webcam : leur nom à jour');
select ok((select s #>> '{1,video,url}' = 'assets/i-c1.mp4' and s #> '{1,video,webcam}' = 'null' from b), 'vidéo importée');
select ok((select s #>> '{2,video,url}' = 'assets/x.webm' and s -> 3 = '{"id": "4", "video": null}' and s -> 4 = '{"id": "5"}' from b), 'sans fichier à jour : inchangée');

-- ===== Versions d'avant =====
select ok(private.manifest_videos_outdated('{"steps": [{"id": "1", "video": {"url": "assets/v.webm", "cuts": [{"from": 1, "to": 2}]}}]}')
  and not private.manifest_videos_outdated('{"steps": [{"id": "1", "video": {"url": "assets/v-c1-b85d453ffe55.webm", "cuts": [{"from": 1, "to": 2}]}}, {"id": "2", "video": {"url": "assets/w.webm", "cuts": []}}, {"id": "3"}]}'),
  'coupes sous un nom d''avant : à mettre à jour');
select ok(not has_function_privilege('authenticated', 'private.manifest_bake_videos(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.finalize_publication(uuid)', 'execute'), 'droits');
select * from finish();
rollback;
