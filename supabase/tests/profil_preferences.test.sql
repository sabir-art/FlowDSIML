-- Tests pgTAP : préférences d'affichage du profil (AGENT-01 §6.4 et §4.3). Largeur du panneau de l'assistant et
-- choix « Modèle et effort », écrits par la personne sur sa propre ligne seulement, valeurs bornées.
begin;
set search_path = public, extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000330a1', 'olga-pref@acme.example'),
  ('00000000-0000-0000-0000-0000000330a2', 'eddie-pref@acme.example');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select is((select prefs from public.profiles where id = '00000000-0000-0000-0000-0000000330a1'), '{}'::jsonb,
  'nouveau profil : aucune préférence');

select pg_temp.login('00000000-0000-0000-0000-0000000330a1');
update public.profiles
  set prefs = '{"assistantWidth": 480, "assistantChoice": {"model": "claude-opus-5-5", "effort": "deep"}}'
  where id = auth.uid();
select is((select prefs ->> 'assistantWidth' from public.profiles where id = auth.uid()), '480',
  'largeur enregistrée par la personne');
select is((select prefs -> 'assistantChoice' ->> 'effort' from public.profiles where id = auth.uid()), 'deep',
  'modèle et effort enregistrés');
update public.profiles set prefs = '{"assistantChoice": {"model": "auto", "effort": "balanced"}}' where id = auth.uid();
select is((select prefs -> 'assistantChoice' ->> 'model' from public.profiles where id = auth.uid()), 'auto',
  'Auto accepté');

-- Bornes
select throws_ok($$ update public.profiles set prefs = '{"assistantWidth": 600}' where id = auth.uid() $$,
  '23514', null, 'largeur au-dessus de 560 : refusée');
select throws_ok($$ update public.profiles set prefs = '{"assistantWidth": 300}' where id = auth.uid() $$,
  '23514', null, 'largeur sous 320 : refusée');
select throws_ok($$ update public.profiles set prefs = '{"assistantWidth": 400.5}' where id = auth.uid() $$,
  '23514', null, 'largeur non entière : refusée');
select throws_ok($$ update public.profiles set prefs = '{"assistantChoice": {"model": "auto", "effort": "max"}}'
  where id = auth.uid() $$, '23514', null, 'niveau inconnu : refusé');
select throws_ok($$ update public.profiles set prefs = '{"assistantChoice": {"model": "<b>x</b>", "effort": "fast"}}'
  where id = auth.uid() $$, '23514', null, 'modèle au format inconnu : refusé');
select throws_ok($$ update public.profiles set prefs = '{"theme": "dark"}' where id = auth.uid() $$,
  '23514', null, 'clé inconnue : refusée');
select throws_ok($$ update public.profiles set prefs = '[]' where id = auth.uid() $$,
  '23514', null, 'autre chose qu''un objet : refusé');

-- EXT-CARD-01 §5 : carte « Installez l'extension » fermée, date ISO seulement
update public.profiles set prefs = '{"extensionCardDismissedAt": "2026-12-12T23:50:00.123Z"}' where id = auth.uid();
select is((select prefs ->> 'extensionCardDismissedAt' from public.profiles where id = auth.uid()),
  '2026-12-12T23:50:00.123Z', 'fermeture de la carte de l''extension : date ISO acceptée');
select throws_ok($$ update public.profiles set prefs = '{"extensionCardDismissedAt": "hier"}' where id = auth.uid() $$,
  '23514', null, 'fermeture de la carte : valeur non date refusée');
select throws_ok($$ update public.profiles set prefs = '{"extensionCardDismissedAt": "2026-13-40T25:00:00Z"}'
  where id = auth.uid() $$, '23514', null, 'fermeture de la carte : date impossible refusée');
select throws_ok($$ update public.profiles set prefs = '{"extensionCardDismissedAt": true}' where id = auth.uid() $$,
  '23514', null, 'fermeture de la carte : autre chose qu''un texte refusé');

-- La ligne d'une autre personne n'est pas modifiable
update public.profiles set prefs = '{"assistantWidth": 560}' where id = '00000000-0000-0000-0000-0000000330a2';
reset role;
select is((select prefs from public.profiles where id = '00000000-0000-0000-0000-0000000330a2'), '{}'::jsonb,
  'préférences d''une autre personne : inchangées');

select * from finish();
rollback;
