-- Tests pgTAP : « J'ai vérifié cette image » (CR-02). Qui et quand viennent du serveur ; une image changée efface la vérification.
begin;
set search_path = public, extensions;
select plan(19);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000002613a1', 'alice-iv@acme.example'),
  ('00000000-0000-0000-0000-0000002613a2', 'bruno-iv@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000002613a1');
create temp table ctx as select (public.create_workspace('Acme')).id as ws, gen_random_uuid() as demo, gen_random_uuid() as step;
grant all on ctx to authenticated;
insert into public.demos (id, workspace_id, title, created_by)
  select demo, ws, 'Importée', '00000000-0000-0000-0000-0000002613a1' from ctx;
insert into public.steps (id, demo_id, workspace_id, position, image_path, element_meta)
  select step, demo, ws, 0, ws || '/' || demo || '/a.png',
    jsonb_build_object('imported', true, 'verifiedBy', '00000000-0000-0000-0000-0000002613a2', 'verifiedAt', now()) from ctx;
reset role;
create function pg_temp.meta() returns jsonb language sql security definer as $$
  select s.element_meta from public.steps s join ctx on s.id = ctx.step $$;
create function pg_temp.journal() returns text language sql security definer as $$
  select string_agg(a.action || ':' || split_part(u.email, '-', 1), ' ' order by a.action desc)
  from public.audit_log a join ctx on a.workspace_id = ctx.ws join auth.users u on u.id = a.actor_id
  where a.action like 'step.image_%' and a.target_ref = ctx.step::text $$;
create function pg_temp.verifie(p_by text, p_at timestamptz) returns void language sql as $$
  update public.steps set element_meta = element_meta || jsonb_build_object('verifiedBy', p_by, 'verifiedAt', p_at)
   where id = (select step from ctx) $$;
select pg_temp.login('00000000-0000-0000-0000-0000002613a1');

select is(pg_temp.meta(), '{"imported": true}'::jsonb, 'à l’ajout : une vérification écrite d’avance est retirée');
select is(pg_temp.journal(), null, 'à l’ajout : rien au journal');

-- ===== Cocher =====
select pg_temp.verifie('00000000-0000-0000-0000-0000002613a2', now() - interval '3 seconds');
select is(pg_temp.meta() ->> 'verifiedBy', '00000000-0000-0000-0000-0000002613a1', 'cocher : le compte connecté, pas celui de la requête');
select is((pg_temp.meta() ->> 'verifiedAt')::timestamptz, now() - interval '3 seconds', 'cocher : l’heure de la requête, proche, est gardée');
select is(pg_temp.meta() ->> 'imported', 'true', 'cocher : le reste ne change pas');
select is(pg_temp.journal(), 'step.image_verified:alice', 'cocher : au journal');

-- ===== Autre personne, autre modification =====
reset role;
insert into public.members (workspace_id, user_id, role)
  values ((select ws from ctx), '00000000-0000-0000-0000-0000002613a2', 'editor');
select pg_temp.login('00000000-0000-0000-0000-0000002613a2');
update public.steps set element_meta = element_meta || '{"verifiedBy": "00000000-0000-0000-0000-0000002613a2", "pii": []}'::jsonb
  where id = (select step from ctx);
select is(pg_temp.meta() ->> 'verifiedBy', '00000000-0000-0000-0000-0000002613a1', 'autre personne, autre réglage : l’auteur de la vérification reste');
update public.steps set title = 'Renommée', blurs = '[{"x":0,"y":0,"w":0.1,"h":0.1}]'::jsonb where id = (select step from ctx);
select ok(pg_temp.meta() ? 'verifiedAt', 'titre et flou : la vérification reste');

-- ===== Copie par nos fonctions =====
create temp table copie as select public.duplicate_demo((select demo from ctx)) as demo;
reset role;
select is((select s.element_meta ->> 'verifiedBy' from public.steps s join copie on s.demo_id = copie.demo),
  '00000000-0000-0000-0000-0000002613a1', 'démo dupliquée : même image, même vérification');
select pg_temp.login('00000000-0000-0000-0000-0000002613a2');

-- ===== Image changée =====
update public.steps set image_path = replace(image_path, 'a.png', 'b.png') where id = (select step from ctx);
select ok(not (pg_temp.meta() ? 'verifiedAt') and not (pg_temp.meta() ? 'verifiedBy'), 'image remplacée : vérification effacée');
select is(pg_temp.journal(), 'step.image_verified:alice step.image_unverified:bruno', 'image remplacée : au journal');
select pg_temp.verifie(null, now());
update public.steps set options = options || '{"crop": {"x": 0, "y": 0, "w": 0.5, "h": 0.5}}'::jsonb where id = (select step from ctx);
select ok(not (pg_temp.meta() ? 'verifiedAt'), 'image recadrée : vérification effacée');
-- Remplacement puis coche dans la même écriture
update public.steps set image_path = replace(image_path, 'b.png', 'c.png'),
  element_meta = element_meta || jsonb_build_object('verifiedAt', now()) where id = (select step from ctx);
select is(pg_temp.meta() ->> 'verifiedBy', '00000000-0000-0000-0000-0000002613a2', 'image remplacée puis cochée : la nouvelle vérification vaut');

-- ===== Heures fausses =====
update public.steps set element_meta = element_meta - 'verifiedAt' where id = (select step from ctx);
select ok(not (pg_temp.meta() ? 'verifiedBy'), 'décocher : le nom part aussi');
select pg_temp.verifie(null, now() - interval '2 days');
select is((pg_temp.meta() ->> 'verifiedAt')::timestamptz, now(), 'heure ancienne : celle du serveur');
update public.steps set element_meta = element_meta - 'verifiedAt' where id = (select step from ctx);
update public.steps set element_meta = element_meta || '{"verifiedAt": "hier"}'::jsonb where id = (select step from ctx);
select is((pg_temp.meta() ->> 'verifiedAt')::timestamptz, now(), 'heure illisible : celle du serveur');

-- ===== Droits =====
select throws_ok($$ insert into public.audit_log (workspace_id, action) select ws, 'step.image_verified' from ctx $$,
  '42501', null, 'le journal ne s’écrit pas directement');
reset role;
select is((select count(*)::int from pg_proc p where p.proname in ('steps_image_verified', 'steps_image_direct', 'step_verified_meta', 'step_image_key')
  and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'fonctions internes : pas appelables');
select ok((select bool_and(p.proconfig::text like '%search_path=%') from pg_proc p
  where p.proname in ('steps_image_verified', 'steps_image_direct', 'step_verified_meta', 'step_image_key')), 'search_path fixé');

select * from finish();
rollback;
