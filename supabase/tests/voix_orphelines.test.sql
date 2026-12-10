-- Tests pgTAP : audios de voix off orphelins (20261210100000). Un audio utilisé n'est jamais candidat ; un audio
-- inutilisé le devient, et ne passe à la purge (storage_orphans) qu'après 30 jours ; un audio redevenu utilisé ou
-- absent du stockage n'est plus candidat ; les exemples de voix hors des dossiers d'espace sont ignorés ; table et
-- fonction réservées au service.
begin;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000036a1', 'editrice-orphelins@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000036a1');
create temp table ctx as select (public.create_workspace('Orphelins')).id as ws;
grant all on ctx to authenticated;
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000036d1', (select ws from ctx), 'Démo des voix', auth.uid());
insert into public.steps (id, demo_id, workspace_id, position, kind, title, body) values
  ('00000000-0000-0000-0000-0000000036b1', '00000000-0000-0000-0000-0000000036d1', (select ws from ctx), 0, 'text', 'Une', 'Texte'),
  ('00000000-0000-0000-0000-0000000036b2', '00000000-0000-0000-0000-0000000036d1', (select ws from ctx), 1, 'text', 'Deux', 'Texte');
reset role;

-- Chemins : a utilisé, b inutilisé, c inutilisé depuis plus de 30 jours, d candidat ancien redevenu utilisé, e candidat
-- dont le fichier a disparu, et un exemple de voix hors des dossiers d'espace
create temp table p as select
  (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000036d1/00000000-0000-0000-0000-0000000036f' || x || '.mp3' as path,
  x as k
  from unnest(array['a', 'b', 'c', 'd', 'e']) as x;
create temp table at as select (select path from p where k = 'a') as a, (select path from p where k = 'b') as b,
  (select path from p where k = 'c') as c, (select path from p where k = 'd') as d, (select path from p where k = 'e') as e;
insert into storage.objects (bucket_id, name, metadata)
  select 'voices', path, '{"size": 1000}' from p where k <> 'e';
insert into storage.objects (bucket_id, name, metadata) values ('voices', 'samples/voix-lea/fr.mp3', '{"size": 1000}');
update public.steps set voice_path = (select a from at), voice_duration_ms = 4000
  where id = '00000000-0000-0000-0000-0000000036b1';
insert into public.voice_orphan_candidates (path, seen_at) values
  ((select c from at), now() - interval '31 days'),
  ((select d from at), now() - interval '40 days'),
  ((select e from at), now() - interval '40 days');
update public.steps set voice_path = (select d from at), voice_duration_ms = 3000
  where id = '00000000-0000-0000-0000-0000000036b2';
delete from public.storage_orphans;

select is(public.voice_orphans_scan(), 1, 'un seul audio passe à la purge : celui inutilisé depuis plus de 30 jours');
select ok(not exists (select 1 from public.voice_orphan_candidates where path = (select a from at)),
  'audio utilisé par une étape : jamais candidat');
select ok(exists (select 1 from public.voice_orphan_candidates where path = (select b from at)),
  'audio inutilisé : candidat');
select ok(not exists (select 1 from public.storage_orphans where path = (select b from at)),
  'audio inutilisé depuis moins de 30 jours : pas encore à la purge');
select is((select bucket from public.storage_orphans where path = (select c from at)), 'voices',
  'inutilisé depuis plus de 30 jours : inscrit à la purge (bucket voices)');
select ok(not exists (select 1 from public.voice_orphan_candidates where path = (select c from at)),
  'passé à la purge : plus candidat');
select ok(not exists (select 1 from public.voice_orphan_candidates where path = (select d from at))
  and not exists (select 1 from public.storage_orphans where path = (select d from at)),
  'redevenu utilisé (Annuler) : retiré des candidats, jamais purgé');
select ok(not exists (select 1 from public.voice_orphan_candidates where path = (select e from at)),
  'fichier déjà absent du stockage : plus candidat');
select ok(not exists (select 1 from public.voice_orphan_candidates where path like 'samples/%'),
  'exemple de voix hors des dossiers d''espace : ignoré');

-- Rejoué : rien de plus (date de première vue gardée, pas de doublon)
select is(public.voice_orphans_scan(), 0, 'second passage : rien de plus à purger');

-- Réservé au service
select ok((select relrowsecurity from pg_class where oid = 'public.voice_orphan_candidates'::regclass),
  'RLS activée sur les candidats');
select ok(not has_function_privilege('authenticated', 'public.voice_orphans_scan()', 'execute')
  and not has_function_privilege('anon', 'public.voice_orphans_scan()', 'execute'),
  'fonction fermée aux comptes et au public');
select ok((select proconfig::text from pg_proc where proname = 'voice_orphans_scan') like '%search_path=%',
  'search_path fixé');

select * from finish();
rollback;
