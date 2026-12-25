-- Tests pgTAP : masquages de l'éditeur appliqués au fichier publié (20261225100000_html_masquages_publies.sql,
-- 20261225110000_html_contenus_remplaces.sql,
-- 20261225120000_bilan_flous_html.sql).
begin;
set search_path = public, extensions;
select plan(22);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000017a1', 'masques@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000017a1');
create temp table ctx as select (public.create_workspace('Masques')).id as ws;
grant all on ctx to authenticated;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, created_by, kind) values
  ('00000000-0000-0000-0000-0000000017d1', (select ws from ctx), 'Guide CRM', auth.uid(), 'guided');
reset role;
create temp table p as select (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000017d1/' as base;
grant all on p to authenticated;
insert into storage.objects (bucket_id, name) values
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000017f1.html'),
  ('html_live', (select base from p) || '00000000-0000-0000-0000-0000000017f1.json'),
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000017f2.html'),
  ('html_live', (select base from p) || '00000000-0000-0000-0000-0000000017f2.json');

insert into public.steps (id, demo_id, workspace_id, position, kind, title, html_path, html_live_path, html_ops, html_meta) values
  ('00000000-0000-0000-0000-0000000017e1', '00000000-0000-0000-0000-0000000017d1', (select ws from ctx), 0, 'html', 'Fiche',
   (select base from p) || '00000000-0000-0000-0000-0000000017f1.html', (select base from p) || '00000000-0000-0000-0000-0000000017f1.json',
   '[{"id":"o1","sel":"p.nom","op":"blur","before":"Nom fictif","scope":"step"}]', '{"url":"https://app.acme.example/fiche"}'),
  ('00000000-0000-0000-0000-0000000017e2', '00000000-0000-0000-0000-0000000017d1', (select ws from ctx), 1, 'html', 'Accueil',
   (select base from p) || '00000000-0000-0000-0000-0000000017f2.html', (select base from p) || '00000000-0000-0000-0000-0000000017f2.json',
   '[]', '{"url":"https://app.acme.example/accueil"}');

select pg_temp.login('00000000-0000-0000-0000-0000000017a1');
create function pg_temp.html(p_step int) returns jsonb language sql as $$
  select public.publish_demo('00000000-0000-0000-0000-0000000017d1', '{"reviewed": true, "fictional": true}') -> 'manifest' -> 'steps' -> p_step -> 'html';
$$;
create temp table pub as
  select public.publish_demo('00000000-0000-0000-0000-0000000017d1', '{"reviewed": true, "fictional": true}') as r;

select ok((select r -> 'manifest' -> 'steps' -> 0 -> 'html' -> 'live' = 'null'::jsonb from pub), 'page masquée : copie fixe seule');
select is((select count(*)::int from pub, jsonb_array_elements(r -> 'copies') c where c ->> 'bucket' = 'html_live'), 1,
  'page masquée : son enregistrement n''est pas copié');
select ok((select r -> 'manifest' -> 'steps' -> 1 -> 'html' -> 'live' ->> 'url' like 'assets/%-l-%.json' from pub),
  'page sans masquage : toujours vivante');
select ok((select r::text not like '%Nom fictif%' from pub), 'valeur d''avant modification : jamais publiée');
select ok((select manifest::text not like '%Nom fictif%' from public.demo_versions
            where demo_id = '00000000-0000-0000-0000-0000000017d1' limit 1), 'ni dans la version enregistrée');
select is((select r -> 'manifest' -> 'steps' -> 0 -> 'html' -> 'ops' -> 0 ->> 'sel' from pub), 'p.nom',
  'l''opération reste, pour l''affichage');
select is((select r -> 'manifest' -> 'steps' -> 1 -> 'html' ->> 'url' from pub),
  'assets/00000000-0000-0000-0000-0000000017e2-h-' || md5((select base from p) || '00000000-0000-0000-0000-0000000017f2.html') || '.html',
  'page sans modification : même nom de fichier qu''avant');
select isnt((select r -> 'manifest' -> 'steps' -> 0 -> 'html' ->> 'url' from pub),
  'assets/00000000-0000-0000-0000-0000000017e1-h-' || md5((select base from p) || '00000000-0000-0000-0000-0000000017f1.html') || '.html',
  'page masquée : nom à part, l''ancien fichier n''est pas repris');
select is(pg_temp.html(0) ->> 'url', (select r -> 'manifest' -> 'steps' -> 0 -> 'html' ->> 'url' from pub),
  'republiée sans changement : même nom');
select is((select r -> 'manifest' -> 'steps' -> 0 -> 'html' -> 'fixed' from pub), 'true'::jsonb, 'page masquée : signalée en copie fixe');
select is((select r -> 'manifest' -> 'steps' -> 1 -> 'html' -> 'fixed' from pub), 'false'::jsonb, 'page sans masquage : non');
update public.steps set html_live_path = null, html_meta = html_meta || '{"liveSkip":"masked"}' where id = '00000000-0000-0000-0000-0000000017e2';
select is(pg_temp.html(1) -> 'fixed', 'true'::jsonb, 'enregistrement non envoyé par l''extension : signalée aussi');
update public.steps set html_ops = '[{"id":"o1","sel":"p.nom","op":"hide","scope":"step"}]' where id = '00000000-0000-0000-0000-0000000017e1';
select isnt(pg_temp.html(0) ->> 'url', (select r -> 'manifest' -> 'steps' -> 0 -> 'html' ->> 'url' from pub),
  'masquage changé : nouveau nom');
update public.steps set html_ops = '[{"id":"o1","sel":"p.nom","op":"text","value":"Autre","scope":"step"}]' where id = '00000000-0000-0000-0000-0000000017e1';
select ok(pg_temp.html(0) -> 'live' = 'null'::jsonb and pg_temp.html(0) -> 'fixed' = 'true'::jsonb, 'texte remplacé : copie fixe seule');
update public.steps set html_ops = '[]' where id = '00000000-0000-0000-0000-0000000017e1';
select ok(pg_temp.html(0) -> 'live' ->> 'url' like 'assets/%-l-%.json', 'modification retirée : page de nouveau vivante');
reset role;
select ok(not has_function_privilege('authenticated', 'private.html_ops_masked(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'private.html_baked_ops(jsonb)', 'execute'),
  'fonctions internes : aucun droit direct');
select ok(not private.html_ops_masked(null) and private.html_baked_ops('{}') = '', 'opérations absentes ou illisibles : sans effet');

select ok(public.html_meta_ok('{"liveSkip":"masked"}') and not public.html_meta_ok('{"liveSkip":"autre"}')
      and not public.html_meta_ok('{"inconnu":1}'), 'liveSkip : une seule valeur ; clé inconnue toujours refusée');

-- Bilan gardé à la publication (export « Mes données ») : éléments floutés des pages HTML
select pg_temp.login('00000000-0000-0000-0000-0000000017a1');
update public.steps set html_meta = '{"blurred":2}', html_ops = '[{"id":"o1","sel":"p.nom","op":"blur","scope":"step"},
  {"id":"o2","sel":"p.age","op":"hide","scope":"step"},{"id":"o3","sel":"p.note","op":"remove","scope":"step"},
  {"id":"o4","sel":"p.ville","op":"blur","scope":"step"}]' where id = '00000000-0000-0000-0000-0000000017e1';
update public.steps set html_ops = '[{"id":"o1","sel":"p.nom","op":"text","value":"Autre","scope":"step"}]', html_meta = '{}'
  where id = '00000000-0000-0000-0000-0000000017e2';
select lives_ok($$select public.publish_demo('00000000-0000-0000-0000-0000000017d1', '{"reviewed": true, "fictional": true}')$$,
  'publiée avec des éléments floutés à la capture et dans l''éditeur');
select is((select (public_ack ->> 'blurred')::int from public.demo_versions
            where demo_id = '00000000-0000-0000-0000-0000000017d1' order by number desc limit 1), 4,
  'bilan : 2 floutés à la capture et 2 dans l''éditeur ; masqué, supprimé et remplacé ne comptent pas');
reset role;
select ok(private.html_blur_count(null, null) = 0 and private.html_blur_count('{}', '{"blurred":"3"}') = 0
      and private.html_blur_count('[]', '{"blurred":1e30}') = 100000, 'valeurs absentes, illisibles ou démesurées : jamais d''erreur');
select ok(not has_function_privilege('authenticated', 'private.html_blur_count(jsonb, jsonb)', 'execute'),
  'html_blur_count : aucun droit direct');

select * from finish();
rollback;
