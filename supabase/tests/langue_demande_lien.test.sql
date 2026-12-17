-- Tests pgTAP : langue de l'e-mail de demande de lien d'un visiteur. Anglais si la démo est en anglais,
-- français sinon.
begin;
set search_path = public, extensions;
select plan(4);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000418a1', 'camille-dl@acme.example', now(), now());
insert into public.profiles (id, full_name, locale) values
  ('00000000-0000-0000-0000-0000000418a1', 'Camille Martin', 'en')
  on conflict (id) do update set full_name = excluded.full_name, locale = excluded.locale;
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000418a1', 'camille-dl@acme.example');
create temp table ctx as select (public.create_workspace('Acme demande')).id as ws;
grant all on ctx to authenticated;
reset role;
update public.workspaces set public_links_enabled = true where id = (select ws from ctx);
-- d1 en anglais, d2 en français, d3 en espagnol, d4 sans langue choisie ; toutes publiées, sur invitation
insert into public.demos (id, workspace_id, title, created_by, status, settings)
select d, (select ws from ctx), 'Démo', '00000000-0000-0000-0000-0000000418a1', 'published', s::jsonb
  from (values ('00000000-0000-0000-0000-0000000418d1'::uuid, '{"locale":"en"}'),
               ('00000000-0000-0000-0000-0000000418d2'::uuid, '{"locale":"fr"}'),
               ('00000000-0000-0000-0000-0000000418d3'::uuid, '{"locale":"es"}'),
               ('00000000-0000-0000-0000-0000000418d4'::uuid, '{}')) v(d, s);
insert into public.demo_access (demo_id, workspace_id, mode)
select id, workspace_id, 'invite' from public.demos where workspace_id = (select ws from ctx)
on conflict (demo_id) do update set mode = 'invite';
insert into public.demo_access_invites (workspace_id, demo_id, email)
select workspace_id, id, 'lea@globex.example' from public.demos where workspace_id = (select ws from ctx);

-- Une réservation par adresse et 10 minutes : la table des envois est vidée entre deux cas
create function pg_temp.lang(demo uuid) returns text language plpgsql as $$
declare r jsonb;
begin
  r := public.access_email_reserve('request', demo, 'lea@globex.example');
  delete from public.access_email_sends where demo_id = demo;
  return coalesce(r ->> 'lang', r ->> 'reason');
end $$;

select is(pg_temp.lang('00000000-0000-0000-0000-0000000418d1'), 'en', 'démo en anglais : anglais');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000418d2'), 'fr', 'démo en français : français');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000418d3'), 'fr', 'démo en espagnol : français');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000418d4'), 'fr', 'langue non choisie : français');

select * from finish();
rollback;
