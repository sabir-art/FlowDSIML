-- Tests pgTAP : lien e-mail relevé sur une page capturée (steps.html_meta.links).
begin;
set search_path = public, extensions;
select plan(9);

select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "mailto:", "label": "Nous écrire"}]}'), true, 'lien e-mail sans adresse, comme l''extension l''envoie : accepté');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "mailto:contact@acme.example", "label": "Nous écrire"}]}'), false,
  'lien e-mail avec une adresse : refusé');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "mailto:?subject=Bonjour", "label": "Nous écrire"}]}'), false,
  'lien e-mail avec un objet : refusé');
select is(public.html_meta_ok(jsonb_build_object('links', jsonb_build_array(jsonb_build_object(
  'sel', '#a', 'href', E'mailto:\ncontact@acme.example')))), false, 'adresse après un retour à la ligne : refusée');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "https://app.acme.example/", "label": "Nous écrire"}]}'), true, 'lien https : toujours accepté');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "javascript:alert(1)", "label": "Nous écrire"}]}'), false, 'lien javascript : toujours refusé');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "tel:0100000000", "label": "Nous écrire"}]}'), false, 'lien de téléphone : toujours refusé');
select is(public.html_meta_ok('{"links": [{"sel": "#a", "href": "/aide?x=mailto:", "label": "Nous écrire"}]}'), false, 'adresse relative : toujours refusée');

-- Un lien e-mail n'est jamais relié à une page de la démo : rien à publier
select isnt(public.html_link_key('mailto:'), public.html_link_key('https://app.acme.example/'), 'lien e-mail : aucune page ne lui correspond');

select * from finish();
rollback;
