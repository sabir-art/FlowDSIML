-- PB-03 (recette UX du 25/12, D12) : une démo jamais publiée prend un accès permis par les règles de partage de
-- l'espace. Le défaut ne change pas quand « Toute personne avec le lien » est permis (D20 : première démo par domaine).
--  * private.demo_default_access : accès de départ d'une démo jamais publiée, quand le sien n'est pas permis. Dans
--    l'ordre : par domaine (celui de l'auteur, hors messagerie grand public), sur invitation, par domaine à compléter.
--    Seul « mot de passe » permis : rien n'est posé (un mot de passe se choisit), la publication l'exige.
--  * demos_first_domain : même déclencheur, qui appelle aussi cette fonction.
--  * share_rules_drafts : les règles changent, les démos jamais publiées suivent. Une démo publiée garde son accès,
--    comme aujourd'hui (mise en conformité par set_share_rules, sur demande).
--  * publish_rules_trigger : redéfinie à l'identique de 20261122090000_marque_regles.sql, sauf qu'une première
--    publication avec un accès non permis est refusée (RULE_MODE).
-- Idempotent.

-- ===== Accès de départ =====
create or replace function private.demo_default_access(p_demo uuid, p_ws uuid, p_author uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_modes text[] := (public.share_rules_of(p_ws)).modes;
  a public.demo_access;
  v_dom text;
  v_mode text;
begin
  if exists (select 1 from public.demo_versions where demo_id = p_demo) then return; end if;
  select * into a from public.demo_access where demo_id = p_demo;
  if coalesce(a.mode, 'link') = any (v_modes) then return; end if;

  if 'domain' = any (v_modes) and coalesce(cardinality(a.domains), 0) = 0 then
    select split_part(lower(coalesce(u.email, '')), '@', 2) into v_dom from auth.users u where u.id = p_author;
    if coalesce(v_dom, '') = '' or not public.mail_domain_ok(v_dom) then v_dom := null; end if;
  end if;
  v_mode := case
    when 'domain' = any (v_modes) and (v_dom is not null or coalesce(cardinality(a.domains), 0) > 0) then 'domain'
    when 'password' = any (v_modes) and a.password_hash is not null then 'password'
    when 'invite' = any (v_modes) then 'invite'
    when 'domain' = any (v_modes) then 'domain'
  end;
  if v_mode is null then return; end if;

  if a.demo_id is null then
    insert into public.demo_access (demo_id, workspace_id, mode, domains, updated_by)
    values (p_demo, p_ws, v_mode, case when v_mode = 'domain' and v_dom is not null then array[v_dom] else '{}'::text[] end,
            p_author)
    on conflict (demo_id) do nothing;
  else
    update public.demo_access
       set mode = v_mode, domains = case when v_mode = 'domain' and v_dom is not null then array[v_dom] else domains end,
           updated_at = now()
     where demo_id = p_demo;
  end if;
end $$;
revoke all on function private.demo_default_access(uuid, uuid, uuid) from public, anon, authenticated;

-- ===== À la création d'une démo =====
create or replace function private.demo_first_domain()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_dom text;
begin
  -- D20 : première démo d'un espace qui n'a jamais publié (une démo dépubliée garde ses versions)
  if new.created_by is not null
     and not exists (select 1 from public.demo_versions where workspace_id = new.workspace_id)
     and not exists (select 1 from public.demo_access where demo_id = new.id) then
    select split_part(lower(coalesce(u.email, '')), '@', 2) into v_dom from auth.users u where u.id = new.created_by;
    if coalesce(v_dom, '') <> '' and public.mail_domain_ok(v_dom)
       and 'domain' = any ((public.share_rules_of(new.workspace_id)).modes) then
      insert into public.demo_access (demo_id, workspace_id, mode, domains, updated_by)
      values (new.id, new.workspace_id, 'domain', array[v_dom], new.created_by)
      on conflict (demo_id) do nothing;
    end if;
  end if;
  perform private.demo_default_access(new.id, new.workspace_id, new.created_by);
  return new;
end $$;
revoke all on function private.demo_first_domain() from public, anon, authenticated;

-- ===== Quand les règles changent =====
create or replace function private.share_rules_drafts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.demo_default_access(d.id, d.workspace_id, d.created_by)
     from public.demos d
    where d.workspace_id = new.workspace_id and d.deleted_at is null
      and not exists (select 1 from public.demo_versions v where v.demo_id = d.id);
  return new;
end $$;
revoke all on function private.share_rules_drafts() from public, anon, authenticated;
drop trigger if exists share_rules_drafts on public.share_rules;
create trigger share_rules_drafts after insert or update of modes on public.share_rules
  for each row execute function private.share_rules_drafts();

-- ===== À la première publication =====
create or replace function public.publish_rules_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Champs propres à une table lus par to_jsonb (plpgsql résout tous les champs d'une condition)
  if tg_table_name = 'demo_pages' and (to_jsonb(new) ->> 'enabled') = 'false' then return new; end if;
  perform public.publish_rules_check(new.workspace_id);
  if tg_table_name = 'diffusions' and (to_jsonb(new) ->> 'kind') = 'scorm'
     and not (public.share_rules_of(new.workspace_id)).exports_allowed then
    raise exception 'RULE_EXPORTS' using errcode = 'P0001';
  end if;
  -- Une démo déjà publiée garde son accès, même s'il n'est plus proposé
  if tg_table_name = 'demo_versions'
     and not exists (select 1 from public.demo_versions v where v.demo_id = (to_jsonb(new) ->> 'demo_id')::uuid)
     and not (coalesce((select a.mode from public.demo_access a where a.demo_id = (to_jsonb(new) ->> 'demo_id')::uuid), 'link')
              = any ((public.share_rules_of(new.workspace_id)).modes)) then
    raise exception 'RULE_MODE' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.publish_rules_trigger() from public, anon, authenticated;

-- ===== Démos jamais publiées des espaces qui ont déjà de telles règles =====
select private.demo_default_access(d.id, d.workspace_id, d.created_by)
  from public.demos d join public.share_rules r on r.workspace_id = d.workspace_id
 where d.deleted_at is null and not ('link' = any (r.modes))
   and not exists (select 1 from public.demo_versions v where v.demo_id = d.id);
