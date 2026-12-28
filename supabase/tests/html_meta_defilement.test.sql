-- Tests pgTAP : hauteur de défilement d'une page capturée acceptée par la base (20261228090000_html_meta_defilement.sql).
begin;
set search_path = public, extensions;
select plan(9);

select ok(public.html_meta_ok('{"title":"Page","scroll":{"x":0,"y":900}}'), 'page capturée après défilement : acceptée');
select ok(public.html_meta_ok('{"title":"Page"}'), 'sans la valeur : inchangé');
select is(public.html_meta_ok('{"scroll":{"y":900}}'), false, 'une seule des deux valeurs : refusée');
select is(public.html_meta_ok('{"scroll":{"x":0,"y":900,"z":1}}'), false, 'clé en trop : refusée');
select is(public.html_meta_ok('{"scroll":{"x":"0","y":900}}'), false, 'texte à la place d''un nombre : refusé');
select is(public.html_meta_ok('{"scroll":{"x":0,"y":-1}}') or public.html_meta_ok('{"scroll":{"x":0,"y":10000000}}'), false, 'hors bornes : refusé');
select is(public.html_meta_ok('{"scroll":900}'), false, 'pas un objet : refusé, sans erreur');
select is(public.html_meta_ok('{"inconnu":1}'), false, 'clé inconnue : toujours refusée');

-- Comme l'extension : l'étape entière, avec toutes ses contraintes
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000029a1', 'meta@acme.example');
insert into public.workspaces (id, name, slug, created_by) values
  ('00000000-0000-0000-0000-0000000029b1', 'Meta', 'meta-defilement', '00000000-0000-0000-0000-0000000029a1');
insert into public.demos (id, workspace_id, title, created_by, kind) values
  ('00000000-0000-0000-0000-0000000029d1', '00000000-0000-0000-0000-0000000029b1', 'Guide', '00000000-0000-0000-0000-0000000029a1', 'guided');
insert into storage.objects (bucket_id, name) values
  ('html', '00000000-0000-0000-0000-0000000029b1/00000000-0000-0000-0000-0000000029d1/00000000-0000-0000-0000-0000000029f1.html');
select lives_ok($$
  insert into public.steps (demo_id, workspace_id, position, kind, title, html_path, html_meta) values
    ('00000000-0000-0000-0000-0000000029d1', '00000000-0000-0000-0000-0000000029b1', 0, 'html', 'Bas de page',
     '00000000-0000-0000-0000-0000000029b1/00000000-0000-0000-0000-0000000029d1/00000000-0000-0000-0000-0000000029f1.html',
     '{"title":"Page","url":"https://app.acme.example/","bytes":1200,"viewport":{"w":1280,"h":720},"scroll":{"x":0,"y":900},"links":[],"blurred":0,"canvases":0}')
$$, 'étape envoyée par l''extension 0.4.31 : enregistrée');

select * from finish();
rollback;
