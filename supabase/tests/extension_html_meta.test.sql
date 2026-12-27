-- FICHIER GÉNÉRÉ par scripts/build-extension-html-meta.mjs depuis apps/extension/lib/htmlUpload.ts : ne pas éditer à la main.
-- Ce que l'extension enregistre pour une page capturée, passé aux vraies contraintes de la base. Un « not ok » ici veut dire
-- que l'envoi échouerait chez les utilisateurs : il faut une migration avant de diffuser l'extension.
begin;
set search_path = public, extensions;
select plan(6);

select is(public.html_meta_ok($j${"title":"Page 1","url":"https://app.acme.example/page-1","bytes":1200,"viewport":{"w":1280,"h":720},"scroll":{"x":12,"y":901},"links":[{"sel":"#suite","href":"https://app.acme.example/page-2","label":"Suite"}],"blurred":1,"canvases":1,"live":{"scripts":[{"id":"s1","source":"page","category":"page","keep":true,"bytes":10}],"responses":0}}$j$::jsonb), true, 'page 1 : html_meta accepté');
select is(public.html_ops_ok($j$[{"id":"x1-1","sel":"#aide","op":"extlink","value":"https://aide.acme.example/","scope":"step"}]$j$::jsonb), true, 'page 1 : html_ops accepté');
select is(public.html_meta_ok($j${"title":"Page 2","url":"https://app.acme.example/page-2","bytes":1200,"viewport":{"w":1280,"h":720},"scroll":{"x":9999999,"y":9999999},"links":[{"sel":"#suite","href":"https://app.acme.example/page-2","label":"Suite"}],"blurred":1,"canvases":1,"liveSkip":"masked"}$j$::jsonb), true, 'page 2 : html_meta accepté');
select is(public.html_ops_ok($j$[{"id":"l2","sel":"#suite","op":"link","value":"00000000-0000-0000-0000-0000000030e3","scope":"step"}]$j$::jsonb), true, 'page 2 : html_ops accepté');
select is(public.html_meta_ok($j${"title":"Page 3","url":"https://app.acme.example/page-3","bytes":1200,"viewport":{"w":1280,"h":720},"links":[],"blurred":1,"canvases":1}$j$::jsonb), true, 'page 3 : html_meta accepté');
select is(public.html_ops_ok($j$[]$j$::jsonb), true, 'page 3 : html_ops accepté');

select * from finish();
rollback;
