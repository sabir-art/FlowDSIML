-- Tests pgTAP : langue de l'e-mail d'invitation (L11 §2). Langue de la démo si l'e-mail existe dans cette
-- langue (fr, en), sinon langue de l'invitant, sinon le français.
begin;
set search_path = public, extensions;
select plan(5);

insert into auth.users (id, email, last_sign_in_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000417a1', 'camille-lang@acme.example', now(), now()),
  ('00000000-0000-0000-0000-0000000417a2', 'eve-lang@acme.example', now(), now());
insert into public.profiles (id, full_name, locale) values
  ('00000000-0000-0000-0000-0000000417a1', 'Camille Martin', 'en'),
  ('00000000-0000-0000-0000-0000000417a2', 'Ève Durand', 'fr')
  on conflict (id) do update set full_name = excluded.full_name, locale = excluded.locale;
create function pg_temp.login(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail)::text, true);
  execute 'set local role authenticated';
end $$;
select pg_temp.login('00000000-0000-0000-0000-0000000417a1', 'camille-lang@acme.example');
create temp table ctx as select (public.create_workspace('Acme langue')).id as ws;
grant all on ctx to authenticated;
reset role;
insert into public.members (workspace_id, user_id, role) values
  ((select ws from ctx), '00000000-0000-0000-0000-0000000417a2', 'admin');
-- d1 en français, d2 en anglais, d3 en espagnol, d4 sans langue choisie
insert into public.demos (id, workspace_id, title, created_by, settings) values
  ('00000000-0000-0000-0000-0000000417d1', (select ws from ctx), 'Démo FR', '00000000-0000-0000-0000-0000000417a1',
   '{"locale":"fr"}'),
  ('00000000-0000-0000-0000-0000000417d2', (select ws from ctx), 'Demo EN', '00000000-0000-0000-0000-0000000417a1',
   '{"locale":"en"}'),
  ('00000000-0000-0000-0000-0000000417d3', (select ws from ctx), 'Demo ES', '00000000-0000-0000-0000-0000000417a1',
   '{"locale":"es"}'),
  ('00000000-0000-0000-0000-0000000417d4', (select ws from ctx), 'Démo', '00000000-0000-0000-0000-0000000417a1',
   '{}');
insert into public.demo_access_invites (workspace_id, demo_id, email)
select (select ws from ctx), d, 'lea@globex.example' from unnest(array[
  '00000000-0000-0000-0000-0000000417d1', '00000000-0000-0000-0000-0000000417d2',
  '00000000-0000-0000-0000-0000000417d3', '00000000-0000-0000-0000-0000000417d4']::uuid[]) d;

-- Une réservation par adresse et 10 minutes : la table des envois est vidée entre deux cas
create function pg_temp.lang(demo uuid, who uuid) returns text language plpgsql as $$
declare r text;
begin
  r := public.access_email_reserve('invite', demo, 'lea@globex.example', who) ->> 'lang';
  delete from public.access_email_sends where demo_id = demo;
  return r;
end $$;

select is(pg_temp.lang('00000000-0000-0000-0000-0000000417d1', '00000000-0000-0000-0000-0000000417a1'), 'fr',
          'démo en français, invitant anglophone : français');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000417d2', '00000000-0000-0000-0000-0000000417a2'), 'en',
          'démo en anglais, invitant francophone : anglais');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000417d3', '00000000-0000-0000-0000-0000000417a1'), 'en',
          'démo en espagnol (pas d''e-mail dans cette langue) : langue de l''invitant');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000417d3', '00000000-0000-0000-0000-0000000417a2'), 'fr',
          'démo en espagnol, invitant francophone : français');
select is(pg_temp.lang('00000000-0000-0000-0000-0000000417d4', '00000000-0000-0000-0000-0000000417a1'), 'en',
          'langue non choisie : langue de l''invitant');

select * from finish();
rollback;
