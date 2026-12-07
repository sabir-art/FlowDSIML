-- Agent A0 (docs/tech/assistant-agent.md §2.1, arbitrage du chef du 01/12) : « Auto » selon le niveau d'effort.
-- Rapide → Haiku, Équilibré → Sonnet, Approfondi → Opus. Les modèles ne sont pas écrits en dur dans le code :
-- trois règles de plus dans ai_auto_rules (fast, balanced, deep), réglées dans la Console comme les autres.
-- Idempotente : contrainte remplacée, valeurs par défaut sans écraser un réglage existant.

alter table public.ai_auto_rules drop constraint if exists ai_auto_rules_rule_check;
alter table public.ai_auto_rules add constraint ai_auto_rules_rule_check
  check (rule in ('short', 'whole_demo', 'fallback', 'fast', 'balanced', 'deep'));

insert into public.ai_auto_rules (rule, model) values
  ('fast', 'claude-haiku-5-5'),
  ('balanced', 'claude-sonnet-5-5'),
  ('deep', 'claude-opus-5-5')
on conflict (rule) do nothing;

-- Règle d'Auto : mêmes contrôles et même journal, trois règles de plus
create or replace function public.ai_auto_rule_set(
  p_rule text, p_model text, p_actor uuid, p_label text default null, p_old text default null, p_new text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform private.ai_admin_or_fail(p_actor);
  if p_rule not in ('short', 'whole_demo', 'fallback', 'fast', 'balanced', 'deep') then raise exception 'BAD_RULE'; end if;
  if p_model is null or p_model !~ '^[a-z0-9._-]{1,80}$' then raise exception 'BAD_MODEL'; end if;
  -- « le suivant de la liste » n'a de sens que pour le repli
  if p_model = 'next' and p_rule <> 'fallback' then raise exception 'BAD_MODEL'; end if;
  select model into v_old from public.ai_auto_rules where rule = p_rule;
  insert into public.ai_auto_rules (rule, model, updated_by, updated_at) values (p_rule, p_model, p_actor, now())
  on conflict (rule) do update set model = excluded.model, updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;
  insert into public.console_audit (actor_id, action, object_type, object_id, object_label, old_value, new_value)
  values (p_actor, 'ai.auto_rule', 'ai', p_rule, left(coalesce(nullif(p_label, ''), p_rule), 200),
          left(coalesce(nullif(p_old, ''), v_old, '-'), 200), left(coalesce(nullif(p_new, ''), p_model), 200));
  return jsonb_build_object('old', v_old);
end $$;

revoke all on function public.ai_auto_rule_set(text, text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.ai_auto_rule_set(text, text, uuid, text, text, text) to service_role;
