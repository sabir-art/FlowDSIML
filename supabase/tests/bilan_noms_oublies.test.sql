-- Tests pgTAP : le bilan gardé à la publication suit la fenêtre Publier (20261225190000_bilan_noms_oublies.sql).
begin;
set search_path = public, extensions;
select plan(8);

create function pg_temp.p(p_ack text, p_steps text, p_count int default 5) returns jsonb language sql as $$
  select private.ack_pending(p_ack::jsonb, p_steps::jsonb, p_count) -> 'pendingSteps';
$$;
select is(pg_temp.p('{"pendingSteps":[3]}', '[2,3,2]'), '[2, 3]'::jsonb, 'union, sans doublon, dans l''ordre');
select is(pg_temp.p('{"pendingSteps":[3]}', '[]'), '[3]'::jsonb, 'la fenêtre ne peut pas retirer une étape comptée par la base');
select ok(pg_temp.p('{"pendingSteps":[1]}', null) = '[1]' and pg_temp.p('{"pendingSteps":[1]}', '{"a":2}') = '[1]'
      and pg_temp.p('{}', '"x"') = '[]', 'liste absente ou illisible : ignorée');
select is(pg_temp.p('{"pendingSteps":[]}', '[0,-1,6,1.5,1e400,"2",null,{"n":3},[4],5]'), '[5]'::jsonb,
  'ce qui n''est pas un numéro d''étape est écarté');
select ok(not has_function_privilege('authenticated', 'private.ack_pending(jsonb, jsonb, integer)', 'execute')
      and not has_function_privilege('anon', 'private.ack_pending(jsonb, jsonb, integer)', 'execute'), 'aucun droit direct');

-- Bilan gardé avec la version publiée
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000019a1', 'noms-oublies@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000019a1');
create temp table ctx as select (public.create_workspace('Noms oubliés')).id as ws;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
insert into public.demos (id, workspace_id, title, created_by) values
  ('00000000-0000-0000-0000-0000000019d1', (select ws from ctx), 'Fiche', auth.uid());
insert into public.steps (demo_id, workspace_id, position, kind, title, blurs, element_meta)
select '00000000-0000-0000-0000-0000000019d1', ctx.ws, v.pos, 'text', v.title, '[]', jsonb_build_object('pii', v.pii::jsonb)
from ctx, lateral (values
  (0, 'Repérée par la base', '[{"type":"email","rect":{"x":0.5,"y":0.1,"w":0.2,"h":0.04},"blurred":false}]'),
  (1, 'Repérée par la fenêtre', '[]'),
  (2, 'Rien', '[]')) v(pos, title, pii);
select lives_ok($$select public.publish_demo('00000000-0000-0000-0000-0000000019d1',
  '{"reviewed": true, "fictional": true, "pendingSteps": [2, 9]}')$$, 'publiée');
create temp table ack as select public_ack as a from public.demo_versions where demo_id = '00000000-0000-0000-0000-0000000019d1';
select is((select a -> 'pendingSteps' from ack), '[1, 2]'::jsonb, 'bilan : les deux étapes, celle de trop écartée');
select ok((select (a ->> 'blurred')::int = 0 and (a ->> 'ignored')::int = 0 and a ? 'by' and a ? 'at' from ack),
  'le reste du bilan ne change pas');

select * from finish();
rollback;
