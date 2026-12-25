-- Tests pgTAP : données repérées à la capture et encore lisibles (20261225140000_detections_couvertes.sql). Mêmes cas que
-- apps/web/src/pages/editor/detections.test.ts.
begin;
set search_path = public, extensions;
select plan(15);

create function pg_temp.n(p_pii text, p_blurs text default '[]', p_layout text default null) returns int language sql as $$
  select private.pii_open(p_pii::jsonb, p_blurs::jsonb, p_layout::jsonb);
$$;
create temp table k as select
  '[{"type":"email","rect":{"x":0.5,"y":0.1,"w":0.2,"h":0.04},"blurred":false}]'::text as mail;
grant select on k to authenticated;

select is((select pg_temp.n(mail) from k), 1, 'donnée repérée, rien dessus : encore lisible');
select is((select pg_temp.n(replace(mail, 'false', 'true')) from k), 0, 'floutée à la capture');
select is((select pg_temp.n(replace(mail, '"blurred"', '"ignored":true,"blurred"')) from k), 0, 'ignorée par l''auteur');
select is((select pg_temp.n(mail, '[{"x":0.49,"y":0.09,"w":0.22,"h":0.06}]') from k), 0, 'couverte en entier par une zone');
select is((select pg_temp.n(mail, '[{"x":0.49,"y":0.09,"w":0.1,"h":0.06}]') from k), 1, 'couverte à moitié : encore lisible');
select is((select pg_temp.n(mail, '[{"x":0.49,"y":0.09,"w":0.22,"h":0.06,"shape":"ellipse"}]') from k), 1,
  'une ellipse laisse voir les coins');
select is((select pg_temp.n(mail, '[]', '{"ox":-800,"oy":0,"dw":1000,"dh":500,"tw":500,"th":500}') from k), 0,
  'sortie du cadre par un changement de format');
select is((select pg_temp.n(mail, '[{"x":0.74,"y":0.09,"w":0.26,"h":0.06}]', '{"ox":0,"oy":0,"dw":1500,"dh":500,"tw":1000,"th":500}') from k), 0,
  'changement de format : la boîte suit l''image avant la comparaison');
select is(pg_temp.n('[{"type":"nir"},{"rect":{"x":"a"}},7,null]'), 4, 'boîte absente ou illisible : comptée');
select ok(pg_temp.n(null) = 0 and pg_temp.n('{}') = 0 and pg_temp.n('[{"rect":{"x":1e400,"y":0,"w":1,"h":1}}]', '{"a":1}', '[]') = 0,
  'valeurs absentes ou démesurées : jamais d''erreur');
select ok(not has_function_privilege('authenticated', 'private.pii_open(jsonb, jsonb, jsonb)', 'execute')
      and not has_function_privilege('anon', 'private.json_box(jsonb)', 'execute'), 'aucun droit direct');

-- Bilan gardé avec la version publiée
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000018a1', 'detections@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000018a1');
create temp table ctx as select (public.create_workspace('Détections')).id as ws;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000018d1', (select ws from ctx), 'Fiche', auth.uid());
insert into public.steps (demo_id, workspace_id, position, kind, title, blurs, element_meta)
select '00000000-0000-0000-0000-0000000018d1', ctx.ws, v.pos, 'text', v.title, v.blurs::jsonb, jsonb_build_object('pii', v.pii::jsonb)
from ctx, k, lateral (values
  (0, 'Lisible', '[]', k.mail),
  (1, 'Couverte', '[{"x":0.49,"y":0.09,"w":0.22,"h":0.06}]', k.mail),
  (2, 'Ignorée', '[]', replace(k.mail, '"blurred"', '"ignored":true,"blurred"'))) v(pos, title, blurs, pii);
select lives_ok($$select public.publish_demo('00000000-0000-0000-0000-0000000018d1', '{"reviewed": true, "fictional": true}')$$,
  'publiée');
create temp table ack as select public_ack as a from public.demo_versions where demo_id = '00000000-0000-0000-0000-0000000018d1';
select is((select a -> 'pendingSteps' from ack), '[1]'::jsonb, 'bilan : seule l''étape encore lisible');
select is((select (a ->> 'ignored')::int from ack), 1, 'bilan : une détection ignorée');
select is((select (a ->> 'blurred')::int from ack), 1, 'bilan : la zone posée compte une fois');

select * from finish();
rollback;
