-- Tests pgTAP : démos à revoir (recadrage, masquage, vidéos à vérifier). Lecture seule. Données fictives.
begin;
set search_path = public, extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000c6a01', 'olga-revoir@acme.example'),
  ('00000000-0000-0000-0000-0000000c6a02', 'vera-revoir@acme.example'),
  ('00000000-0000-0000-0000-0000000c6a03', 'hors-revoir@autre.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000c6a01');
create temp table ctx as select (public.create_workspace('À revoir')).id as ws;
grant all on ctx to authenticated;
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000c6a03');
create temp table ctx2 as select (public.create_workspace('Autre espace')).id as ws;
grant all on ctx2 to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000c6a02', 'viewer');
insert into public.demos (id, workspace_id, title, status, deleted_at)
  select ('00000000-0000-0000-0000-0000000c6d0' || n)::uuid, (select ws from ctx), x, s::public.demo_status, del
    from (values (1, 'A masque ancien', 'published', null::timestamptz), (2, 'B masque à jour', 'published', null),
                 (3, 'C recadrage', 'published', null), (4, 'D avant après', 'published', null), (5, 'E brouillon', 'draft', null),
                 (6, 'F corbeille', 'published', now()), (7, 'G vidéos', 'draft', null)) v(n, x, s, del);
insert into public.demo_versions (id, demo_id, workspace_id, number, manifest)
  select ('00000000-0000-0000-0000-0000000c6e0' || n)::uuid, ('00000000-0000-0000-0000-0000000c6d0' || n)::uuid,
         (select ws from ctx), 1, m::jsonb
    from (values
      (1, '{"steps":[{"image":{"url":"assets/a.webp"},"blurs":[{"x":0,"y":0,"w":0.1,"h":0.1}],"options":{}},{"image":null}]}'),
      (2, '{"steps":[{"image":{"url":"assets/a-r-m3.webp"},"blurs":[{"x":0,"y":0,"w":0.1,"h":0.1}],"options":{}},{"image":{"url":"assets/b.webp"},"blurs":[]}]}'),
      (3, '{"steps":[{"image":{"url":"assets/a.webp"},"blurs":[],"options":{"crop":{"x":0,"y":0,"w":0.5,"h":0.5}}}]}'),
      (4, '{"steps":[{"image":{"url":"assets/a.webp"},"blurs":[],"beforeAfter":{"before":{"url":"assets/b.webp"},"beforeBlurs":[{"x":0,"y":0,"w":0.1,"h":0.1}]}}]}'),
      (5, '{"steps":[{"image":{"url":"assets/a.webp"},"blurs":[{"x":0,"y":0,"w":0.1,"h":0.1}]}]}'),
      (6, '{"steps":[{"image":{"url":"assets/a.webp"},"blurs":[{"x":0,"y":0,"w":0.1,"h":0.1}]}]}')) v(n, m);
update public.demos d set current_version_id = v.id from public.demo_versions v where v.demo_id = d.id;

-- G : v1 sans version ; v2 importée ; v3 extension à jour ; v4 supprimée ; v5 ancienne extension ; v6 version illisible
insert into storage.buckets (id, name) values ('videos', 'videos') on conflict do nothing;
create temp table vid as select (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000c6d07/'
  || '00000000-0000-0000-0000-0000000c6f01.webm' as path;
insert into storage.objects (bucket_id, name, metadata) select 'videos', path, '{"size": 10}' from vid;
insert into public.steps (id, demo_id, workspace_id, position, kind, video_path, video_duration_ms, element_meta, deleted_at)
  select ('00000000-0000-0000-0000-0000000c6b0' || n)::uuid, '00000000-0000-0000-0000-0000000c6d07', (select ws from ctx), n,
         'video', (select path from vid), 1000, meta::jsonb, del
    from (values (1, '{}', null::timestamptz), (2, '{"imported": true}', null),
                 (3, '{"capture": {"ext": "0.4.20", "masks": 2}}', null), (4, '{}', now()),
                 (5, '{"capture": {"ext": "0.4.19", "masks": 1}}', null), (6, '{"capture": {"ext": "dernière"}}', null)) v(n, meta, del);

select pg_temp.login('00000000-0000-0000-0000-0000000c6a01');
create temp table r as select * from public.demos_to_review((select ws from ctx));
grant select on r to authenticated;
select results_eq($$ select title from r order by title $$, $$ values ('A masque ancien'), ('C recadrage'), ('D avant après'), ('G vidéos') $$,
  'démos à revoir : ni celle à jour, ni le brouillon, ni la corbeille');
select ok((select online and masks and crops = 0 from r where title = 'A masque ancien'), 'masque d''avant : raison masquage seule');
select ok((select online and not masks and crops = 1 from r where title = 'C recadrage'), 'recadrage : raison recadrage seule');
select ok((select masks from r where title = 'D avant après'), 'masque de la capture « Avant »');
select ok((select not online and not masks and crops = 0 from r where title = 'G vidéos'), 'démo en brouillon : signalée pour ses vidéos seules');
select is((select videos from r where title = 'G vidéos'), array['00000000-0000-0000-0000-0000000c6b01', '00000000-0000-0000-0000-0000000c6b05',
  '00000000-0000-0000-0000-0000000c6b06']::uuid[], 'vidéos : ni importée, ni extension à jour, ni supprimée');
select is((select videos from r where title = 'A masque ancien'), '{}'::uuid[], 'sans vidéo : liste vide');
select is((select count(*)::int from public.demos_to_review((select ws from ctx), '00000000-0000-0000-0000-0000000c6d02')), 0,
  'une démo à jour : rien');
select is((select count(*)::int from public.demos_to_review((select ws from ctx), '00000000-0000-0000-0000-0000000c6d01')), 1,
  'filtre sur une démo');

-- « J'ai vérifié cette vidéo » vaut pour toute l'équipe
update public.steps set element_meta = element_meta || jsonb_build_object('verifiedAt', now(), 'verifiedBy', (select auth.uid()))
  where demo_id = '00000000-0000-0000-0000-0000000c6d07' and deleted_at is null;
select pg_temp.login('00000000-0000-0000-0000-0000000c6a02');
select is((select count(*)::int from public.demos_to_review((select ws from ctx), '00000000-0000-0000-0000-0000000c6d07')), 0,
  'vidéo vérifiée : le signalement part pour toute l''équipe');
select is((select count(*)::int from public.demos_to_review((select ws from ctx))), 3, 'un Lecteur voit les démos de son espace');
select is((select count(*)::int from public.demos_to_review((select ws from ctx2))), 0, 'un Lecteur ne voit rien d''un autre espace');
select pg_temp.login('00000000-0000-0000-0000-0000000c6a03');
select is((select count(*)::int from public.demos_to_review((select ws from ctx))), 0, 'hors de l''espace : rien');
select is((select count(*)::int from public.demos_to_review((select ws from ctx2), '00000000-0000-0000-0000-0000000c6d01')), 0,
  'démo d''un autre espace, demandée depuis le sien : rien');
reset role;
select ok(not has_function_privilege('anon', 'public.demos_to_review(uuid, uuid)', 'execute'), 'fermée à anon');
select ok(not has_function_privilege('authenticated', 'private.video_to_check(jsonb)', 'execute'), 'fonctions internes : fermées');
select ok(not private.video_to_check('{"capture": {"ext": "0.4.20"}}') and not private.video_to_check('{"capture": {"ext": "0.5"}}')
  and not private.video_to_check('{"capture": {"ext": "1.0.0"}}') and private.video_to_check('{"capture": {"ext": "0.4"}}'),
  'versions comparées nombre par nombre');
select * from finish();
rollback;
