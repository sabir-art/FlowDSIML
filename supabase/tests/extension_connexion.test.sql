-- Tests pgTAP : plafond des codes de connexion de l'extension (« Se connecter avec TutoClick », voie B).
begin;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000ec001', 'olga-ext@acme.example'),
  ('00000000-0000-0000-0000-0000000ec002', 'hugo-ext@acme.example');

select ok((select relrowsecurity from pg_class where oid = 'public.extension_connects'::regclass), 'RLS active');
select ok(not has_table_privilege('authenticated', 'public.extension_connects', 'select'),
  'aucune lecture pour authenticated');
select ok(not has_table_privilege('authenticated', 'public.extension_connects', 'delete'),
  'personne ne peut remettre son compteur à zéro');
select ok(not has_function_privilege('authenticated', 'public.extension_connect_reserve(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.extension_connect_reserve(uuid)', 'execute'),
  'réservation réservée au serveur');
select ok(has_function_privilege('service_role', 'public.extension_connect_reserve(uuid)', 'execute'),
  'le rôle de service peut réserver');
select columns_are('public', 'extension_connects', array['id', 'user_id', 'created_at'],
  'ni code, ni jeton, ni adresse gardés');

select is((select count(*)::int from generate_series(1, 5)
            where public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001')), 5, '5 codes par heure');
select ok(not public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001'), 'le sixième est refusé');
select is((select count(*)::int from public.extension_connects), 5, 'un refus n’ajoute rien');
select ok(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec002'),
  'le plafond est par personne');
select ok(not public.extension_connect_reserve(null), 'sans personne : refus');

update public.extension_connects set created_at = now() - interval '61 minutes'
 where id = (select min(id) from public.extension_connects);
select ok(public.extension_connect_reserve('00000000-0000-0000-0000-0000000ec001'),
  'une place se libère après une heure');

delete from auth.users where id = '00000000-0000-0000-0000-0000000ec001';
select is((select count(*)::int from public.extension_connects
            where user_id = '00000000-0000-0000-0000-0000000ec001'), 0, 'compte supprimé : ses lignes aussi');

select * from finish();
rollback;
