-- Tests pgTAP : pages du site non ajoutées (demos.sandbox.skipped), écrites par l'extension et lues par le plan de l'éditeur.
begin;
set search_path = public, extensions;
select plan(23);

select is(public.sandbox_ok('{"skipped": []}'), true, 'liste vide acceptée');
select is(public.sandbox_ok('{"start": "00000000-0000-4000-8000-0000000000a1", "autoLink": true, "unlinked": "toast", "guide": false,
  "keyPages": [], "live": true, "skipped": [
    {"url": "https://site.acme.example/aide", "title": "Aide", "reason": "unchecked"},
    {"url": "http://site.acme.example/perdue", "title": "", "reason": "404"},
    {"url": "https://site.acme.example/lente", "title": "Lente", "reason": "timeout"}]}'), true,
  'démo telle que l''extension l''envoie : les trois raisons acceptées');
select is(public.sandbox_ok(jsonb_build_object('skipped', (select jsonb_agg(jsonb_build_object(
  'url', 'https://site.acme.example/p' || n, 'title', 'Page ' || n, 'reason', 'unchecked')) from generate_series(1, 200) n))),
  true, '200 pages : acceptées');
select is(public.sandbox_ok(jsonb_build_object('skipped', (select jsonb_agg(jsonb_build_object(
  'url', 'https://site.acme.example/p' || n, 'title', 'Page ' || n, 'reason', 'unchecked')) from generate_series(1, 201) n))),
  false, '201 pages : refusées');
select is(public.sandbox_ok(jsonb_build_object('skipped', jsonb_build_array(jsonb_build_object(
  'url', rpad('https://site.acme.example/', 2000, 'x'), 'title', 'Longue', 'reason', '404')))),
  true, 'adresse de 2000 caractères');
select is(public.sandbox_ok(jsonb_build_object('skipped', jsonb_build_array(jsonb_build_object(
  'url', rpad('https://site.acme.example/', 2001, 'x'), 'title', 'Longue', 'reason', '404')))),
  false, 'adresse de 2001 caractères');
select is(public.sandbox_ok(jsonb_build_object('skipped', jsonb_build_array(jsonb_build_object(
  'url', 'https://site.acme.example/', 'title', repeat('t', 200), 'reason', '404')))),
  true, 'titre de 200 caractères');
select is(public.sandbox_ok(jsonb_build_object('skipped', jsonb_build_array(jsonb_build_object(
  'url', 'https://site.acme.example/', 'title', repeat('t', 201), 'reason', '404')))),
  false, 'titre de 201 caractères');
select is(public.sandbox_ok('{"skipped": "https://site.acme.example/"}'), false, 'un texte au lieu de la liste : refusé');
select is(public.sandbox_ok('{"skipped": null}'), false, 'null au lieu de la liste : refusé');
select is(public.sandbox_ok('{"skipped": {"url": "https://site.acme.example/"}}'), false, 'un objet au lieu de la liste : refusé');
select is(public.sandbox_ok('{"skipped": ["https://site.acme.example/"]}'), false, 'élément qui n''est pas un objet : refusé');
select is(public.sandbox_ok('{"skipped": [{"url": "mailto:contact@acme.example", "title": "Nous écrire", "reason": "unchecked"}]}'), false, 'adresse e-mail : refusée');
select is(public.sandbox_ok('{"skipped": [{"url": "javascript:alert(1)", "title": "x", "reason": "unchecked"}]}'), false, 'adresse non http(s) : refusée');
select is(public.sandbox_ok('{"skipped": [{"title": "Aide", "reason": "timeout"}]}'), false, 'sans adresse : refusé');
select is(public.sandbox_ok('{"skipped": [{"url": "https://site.acme.example/", "reason": "timeout"}]}'), false, 'sans titre : refusé');
select is(public.sandbox_ok('{"skipped": [{"url": "https://site.acme.example/", "title": 12, "reason": "timeout"}]}'), false, 'titre qui n''est pas un texte : refusé');
select is(public.sandbox_ok('{"skipped": [{"url": "https://site.acme.example/", "title": "Aide", "reason": "autre"}]}'), false, 'raison inconnue : refusée');
select is(public.sandbox_ok('{"skipped": [{"url": "https://site.acme.example/", "title": "Aide", "reason": 404}]}'), false, 'raison en nombre : refusée');
select is(public.sandbox_ok('{"skipped": [{"url": "https://site.acme.example/", "title": "Aide", "reason": "404", "note": "x"}]}'), false, 'clé en trop : refusée');
select is(public.sandbox_ok('{"autre": true}'), false, 'clé inconnue du Sandbox : toujours refusée');

-- La contrainte de la table suit la fonction : la démo est créée, puis refusée si la liste est hors forme
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000360a1', 'olga-skip@acme.example');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000360a1', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000360a1"}', true);
create temp table ctx as select (public.create_workspace('Pages')).id as ws;
select lives_ok($$ insert into public.demos (workspace_id, title, kind, sandbox) values ((select ws from ctx), 'Site', 'sandbox',
  '{"skipped": [{"url": "https://site.acme.example/aide", "title": "Aide", "reason": "timeout"}]}') $$,
  'démo avec des pages non ajoutées : créée');
select throws_ok($$ insert into public.demos (workspace_id, title, kind, sandbox) values ((select ws from ctx), 'Site', 'sandbox',
  '{"skipped": [{"url": "https://site.acme.example/aide", "title": "Aide", "reason": "autre"}]}') $$,
  '23514', null, 'démo avec une liste hors forme : refusée');

select * from finish();
rollback;
