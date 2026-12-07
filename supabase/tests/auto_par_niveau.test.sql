-- Tests pgTAP : agent A0, « Auto » selon le niveau (docs/tech/assistant-agent.md §2.1).
-- Conditions : trois règles par défaut (Haiku, Sonnet, Opus) ; réglables par un administrateur de la plateforme,
-- avec le journal ; « next » réservé au repli ; règle inconnue refusée ; aucun accès pour un membre.
begin;
set search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000041f1', 'proprio-auto@example.com'),
  ('00000000-0000-0000-0000-0000000041f2', 'membre-auto@example.com');
insert into public.platform_admins (user_id, role) values ('00000000-0000-0000-0000-0000000041f1', 'admin');

select is((select string_agg(rule || '=' || model, ', ' order by rule) from public.ai_auto_rules
            where rule in ('fast', 'balanced', 'deep')),
  'balanced=claude-sonnet-5-5, deep=claude-opus-5-5, fast=claude-haiku-5-5',
  'règles par défaut : Rapide → Haiku, Équilibré → Sonnet, Approfondi → Opus');
select is((select count(*)::int from public.ai_auto_rules where rule in ('short', 'whole_demo', 'fallback')), 3,
  'les trois règles existantes sont gardées');

select is((public.ai_auto_rule_set('fast', 'claude-sonnet-5-5', '00000000-0000-0000-0000-0000000041f1') ->> 'old'),
  'claude-haiku-5-5', 'administrateur : Rapide réglé, ancien modèle rendu');
select is((select object_id || ' | ' || old_value || ' | ' || new_value from public.console_audit
            where action = 'ai.auto_rule' order by id desc limit 1),
  'fast | claude-haiku-5-5 | claude-sonnet-5-5', 'journal : règle, ancien et nouveau modèle');
select throws_ok($$ select public.ai_auto_rule_set('deep', 'next', '00000000-0000-0000-0000-0000000041f1') $$,
  'P0001', 'BAD_MODEL', '« le suivant de la liste » refusé hors du repli');
select lives_ok($$ select public.ai_auto_rule_set('fallback', 'next', '00000000-0000-0000-0000-0000000041f1') $$,
  '« le suivant de la liste » accepté pour le repli');
select throws_ok($$ select public.ai_auto_rule_set('ultra', 'claude-opus-5-5', '00000000-0000-0000-0000-0000000041f1') $$,
  'P0001', 'BAD_RULE', 'règle inconnue refusée');
select throws_ok($$ select public.ai_auto_rule_set('deep', 'claude-haiku-5-5', '00000000-0000-0000-0000-0000000041f2') $$,
  '42501', null, 'personne qui n''administre pas la plateforme : refusé');

select * from finish();
rollback;
