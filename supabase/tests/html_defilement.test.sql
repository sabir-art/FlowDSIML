-- Tests pgTAP : défilement d'une page capturée dans la version publiée (20261228100000_html_defilement.sql).
begin;
set search_path = public, extensions;
select plan(11);

select is(private.html_scroll('{"scroll":{"x":0,"y":900}}'), '{"x":0,"y":900}'::jsonb, 'hauteur gardée');
select is(private.html_scroll('{"scroll":{"x":12.6,"y":-4}}'), '{"x":13,"y":0}'::jsonb, 'entiers, jamais négatifs');
select is(private.html_scroll('{"scroll":{"x":0,"y":1e300}}'), '{"x":0,"y":9999999}'::jsonb, 'valeur bornée');
select is(private.html_scroll('{"scroll":{"x":0,"y":0}}'), null, 'page en haut à gauche : rien');
select is(private.html_scroll('{"scroll":{"x":"a","y":null}}'), null, 'valeur mal formée : rien, sans erreur');
select is(private.html_scroll('{"scroll":"900"}'), null, 'pas un objet : rien');
select is(private.html_scroll(null), null, 'sans méta : rien');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000028a1', 'defile@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000028a1');
create temp table ctx as select (public.create_workspace('Defile')).id as ws;
grant all on ctx to authenticated;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, created_by, kind) values
  ('00000000-0000-0000-0000-0000000028d1', (select ws from ctx), 'Guide', auth.uid(), 'guided');
reset role;
create temp table p as select (select ws from ctx)::text || '/00000000-0000-0000-0000-0000000028d1/' as base;
grant all on p to authenticated;
insert into storage.objects (bucket_id, name) values
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000028f1.html'),
  ('html', (select base from p) || '00000000-0000-0000-0000-0000000028f2.html');
insert into public.steps (id, demo_id, workspace_id, position, kind, title, html_path, html_meta) values
  ('00000000-0000-0000-0000-0000000028e1', '00000000-0000-0000-0000-0000000028d1', (select ws from ctx), 0, 'html', 'Bas de page',
   (select base from p) || '00000000-0000-0000-0000-0000000028f1.html', '{"scroll":{"x":0,"y":900},"viewport":{"w":1280,"h":720}}'),
  ('00000000-0000-0000-0000-0000000028e2', '00000000-0000-0000-0000-0000000028d1', (select ws from ctx), 1, 'html', 'Haut de page',
   (select base from p) || '00000000-0000-0000-0000-0000000028f2.html', '{"viewport":{"w":1280,"h":720}}');

select pg_temp.login('00000000-0000-0000-0000-0000000028a1');
create temp table pub as
  select public.publish_demo('00000000-0000-0000-0000-0000000028d1', '{"reviewed": true, "fictional": true}') as r;
reset role;
create temp table v as select manifest as m from public.demo_versions where demo_id = '00000000-0000-0000-0000-0000000028d1';
select is((select m #> '{steps,0,html,scroll}' from v), '{"x":0,"y":900}'::jsonb, 'version publiée : hauteur de la page');
select ok((select not (m #> '{steps,1,html}' ? 'scroll') from v), 'page capturée en haut : aucune valeur publiée');
select is((select m #> '{steps,0,html,viewport}' from v), '{"w":1280,"h":720}'::jsonb, 'le reste de la page ne change pas');
select ok(not has_function_privilege('authenticated', 'private.demo_versions_html_scroll()', 'execute')
  and not has_function_privilege('anon', 'private.html_scroll(jsonb)', 'execute'), 'aucun droit donné');

select * from finish();
rollback;
