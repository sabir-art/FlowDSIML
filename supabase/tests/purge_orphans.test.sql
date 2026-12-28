-- Tests pgTAP : purge planifiée de storage_orphans (lots bornés, buckets de l'app, lignes traitées).
begin;
set search_path = public, extensions;
select plan(9);

delete from public.storage_orphans;
insert into public.storage_orphans (bucket, path) values
  ('avatars', '00000000-0000-0000-0000-0000000330a1/photo.webp'),
  ('captures', '00000000-0000-0000-0000-0000000330b1/a.webp'),
  ('captures', '00000000-0000-0000-0000-0000000330b1/b.webp'),
  ('autre', 'x/y.webp'),
  ('branding', '00000000-0000-0000-0000-0000000330b1/logo.png'),
  ('html_live', '00000000-0000-0000-0000-0000000330b1/00000000-0000-0000-0000-0000000330d1/page.json');
select is((select count(*)::int from public.storage_orphans_claim(10)), 5, 'buckets de l''app seulement');
select is((select count(*)::int from public.storage_orphans_claim(10) where bucket = 'branding'), 1, 'logos d''espace compris');
select is((select count(*)::int from public.storage_orphans_claim(10) where bucket = 'html_live'), 1, 'pages capturées comprises');
-- Tout bucket de l'app (hors fichiers d'un autre circuit) est dans la purge : un bucket ajouté plus tard ne s'oublie pas
insert into public.storage_orphans (bucket, path) select b.id, 'zz/controle' from storage.buckets b;
select is(
  (select coalesce(string_agg(b.id, ', ' order by b.id), '') from storage.buckets b
    where not exists (select 1 from public.storage_orphans_claim(1000) c where c.bucket = b.id and c.path = 'zz/controle')),
  '', 'aucun bucket de l''app hors de la purge');
delete from public.storage_orphans where path = 'zz/controle';
select ok(not has_function_privilege('authenticated', 'public.storage_orphans_claim(int)', 'execute'), 'réservée au serveur');
select is((select count(*)::int from public.storage_orphans_claim(2)), 2, 'lot borné');
select is((select bucket from public.storage_orphans_claim(1)), 'avatars', 'les plus anciens d''abord');
select is(public.storage_orphans_done(array(select id from public.storage_orphans_claim(2))), 2, 'lignes traitées supprimées');
select is((select count(*)::int from public.storage_orphans), 4, 'le reste attend le lot suivant');

select * from finish();
rollback;
