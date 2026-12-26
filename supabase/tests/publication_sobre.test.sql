-- Tests pgTAP : onglets, titre de page et sites autorisés du manifeste publié (migration 20261226210000). Données fictives.
begin;
set search_path = public, extensions;
select plan(12);

-- ===== Sites autorisés : mêmes valeurs que dans le lecteur (logic.test.ts) =====
select is(private.embed_site_key('demo-1', 'intranet.acme.example'), 'sha256:8d61db2fdda68044a3fda417d47be96d622473e7fcc9055ad7e3d1afe5997526', 'empreinte propre à la démo');
select is(private.embed_site_key('demo-1', ' HTTPS://Intranet.Acme.example:8443/page?x=1 '), 'sha256:8d61db2fdda68044a3fda417d47be96d622473e7fcc9055ad7e3d1afe5997526', 'adresse complète : le site seul');
select is(private.embed_site_key('demo-1', '*.partenaire.example'), 'sha256:657b4d8e048925ea0e8303f6f5293f8f8175f54c0448a4b1c9a0f9cc018acee3', 'sous-domaines');
select is(private.embed_site_key('demo-1', 'é té'), 'é té', 'nom illisible : gardé tel quel');

create temp table q as select private.manifest_quiet('{"demoId": "demo-1", "title": "x", "allowedEmbedOrigins": ["intranet.acme.example", "*.partenaire.example"], "steps": [
  {"id": "1", "kind": "image", "options": {"tab": {"n": 1, "title": "Onglet vu"}, "tabCaptured": {"n": 3, "title": "Dossier fictif"}, "crop": null}},
  {"id": "2", "kind": "image", "options": {"tab": {"n": 2, "title": "Vu aussi"}}},
  {"id": "3", "kind": "image", "options": {"tab": {"n": 1, "title": "Jamais montré"}, "showTabs": false}},
  {"id": "4", "kind": "html", "title": "Fiche", "html": {"url": "assets/p.html", "title": "Dossier fictif - Logiciel"}, "options": {"tab": {"n": 1, "title": "Sans onglets"}}},
  {"id": "5", "kind": "text", "html": null}]}') as m;
select ok((select m::text not like '%Dossier fictif%' from q), 'onglet d''origine et titre d''origine : absents');
select is((select m #>> '{steps,0,options,tab,title}' from q), 'Onglet vu', 'onglet montré : son titre reste');
select ok((select m #> '{steps,2,options}' = '{"tab": {"n": 1, "title": ""}, "showTabs": false}' and m #>> '{steps,3,options,tab,title}' = '' from q), 'onglet jamais montré : sans titre');
select ok((select m #>> '{steps,3,title}' = 'Fiche' and m #>> '{steps,3,html,url}' = 'assets/p.html' and m #> '{steps,4}' = '{"id": "5", "kind": "text", "html": null}' from q), 'le reste est inchangé');
select ok((select m::text not like '%acme.example%' and m::text not like '%partenaire%' and jsonb_array_length(m -> 'allowedEmbedOrigins') = 2 from q), 'sites autorisés : illisibles, tous là');
select is(private.manifest_quiet('{"steps": [], "allowedEmbedOrigins": []}'), '{"steps": [], "allowedEmbedOrigins": []}'::jsonb, 'tout site autorisé : liste vide gardée');

-- ===== Page HTML =====
insert into storage.buckets (id, name) values ('published', 'published') on conflict do nothing;
insert into storage.objects (bucket_id, name) values ('published', '00000000-0000-0000-0000-00000000d7d1/assets/p-c1.html');
select is(private.manifest_bake_pages('00000000-0000-0000-0000-00000000d7d1',
    '{"steps": [{"html": {"url": "assets/p.html", "ops": []}}, {"html": {"url": "assets/q.html"}}, {"html": null}, {"id": "x"}]}'),
  '{"steps": [{"html": {"url": "assets/p-c1.html", "ops": []}}, {"html": {"url": "assets/q.html"}}, {"html": null}, {"id": "x"}]}'::jsonb,
  'page sous son nom à jour, si son fichier est là');
select ok(not has_function_privilege('authenticated', 'private.manifest_quiet(jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.finalize_publication(uuid)', 'execute'), 'droits');
select * from finish();
rollback;
