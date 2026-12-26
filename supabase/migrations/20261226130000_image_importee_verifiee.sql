-- CR-02 (passage « créateur débutant » du 26/12) : une image importée n'a aucune détection automatique. L'auteur la regarde et
-- coche « J'ai vérifié cette image ». L'étape garde qui et quand (`element_meta.verifiedBy`, `verifiedAt`), rien sur l'image.
--  - Le nom vient du compte connecté, jamais de la requête ; l'heure de la requête n'est gardée que si elle est proche de l'heure
--    du serveur (écriture différée de quelques secondes).
--  - Image remplacée, recadrée, ou autre fichier importé dans l'étape : la vérification est effacée.
--  - Cocher et décocher laissent une trace dans le journal de l'espace.

alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in
  ('learners.export', 'learner.erase', 'learners.purge', 'webhook.secret_revealed', 'webhook.secret_rotated',
   'settings.html_capture', 'leads.purge', 'api_key.create', 'api_key.revoke', 'settings.sandbox_live',
   'step.image_verified', 'step.image_unverified'));

/** Ce que l'auteur a regardé : fichiers et recadrage d'une étape. Change : la vérification ne vaut plus. */
create or replace function private.step_image_key(p public.steps)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_array(p.image_path, p.before_image_path, p.video_path, p.options -> 'crop', p.options -> 'beforeAfter' -> 'sources',
    case when jsonb_typeof(p.html_ops) = 'array'
      then jsonb_path_query_array(p.html_ops, '$[*] ? (@.op == "image")') end)
$$;
revoke all on function private.step_image_key(public.steps) from public, anon, authenticated;

/** Pose, garde ou efface la vérification. p_by, p_now : compte connecté et heure du serveur. */
create or replace function private.step_verified_meta(p_old public.steps, p_new public.steps, p_by uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_meta jsonb := p_new.element_meta;
  v_bare jsonb := p_new.element_meta - 'verifiedBy' - 'verifiedAt';
  v_was jsonb := p_old.element_meta -> 'verifiedAt';
  v_at timestamptz;
begin
  if v_meta is null or jsonb_typeof(v_meta) <> 'object' then return v_meta; end if;
  if v_meta -> 'verifiedAt' is null or p_by is null then return v_bare; end if;
  if v_was is not null and v_was = v_meta -> 'verifiedAt' then
    -- Déjà vérifiée : même auteur, sauf si l'image a changé
    if private.step_image_key(p_old) is distinct from private.step_image_key(p_new) then return v_bare; end if;
    return v_bare || jsonb_build_object('verifiedBy', p_old.element_meta -> 'verifiedBy', 'verifiedAt', v_was);
  end if;
  begin
    v_at := (v_meta ->> 'verifiedAt')::timestamptz;
  exception when others then
    v_at := null;
  end;
  if v_at is null or v_at not between now() - interval '10 minutes' and now() + interval '1 minute' then
    return v_bare || jsonb_build_object('verifiedBy', p_by, 'verifiedAt', now());
  end if;
  return v_bare || jsonb_build_object('verifiedBy', p_by, 'verifiedAt', v_meta -> 'verifiedAt');
end $$;
revoke all on function private.step_verified_meta(public.steps, public.steps, uuid) from public, anon, authenticated;

/**
 * L'écriture vient-elle de l'application, ou d'une de nos fonctions ? Le compte d'exécution le dit, à condition que ce premier
 * déclencheur s'exécute avec les droits de l'appelant (pas de « security definer »). Il passe avant l'autre (ordre des noms).
 */
create or replace function public.steps_image_direct()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform set_config('fd.step_direct', case when current_user = 'authenticated' then '1' else '0' end, true);
  return new;
end $$;
revoke all on function public.steps_image_direct() from public, anon, authenticated;

/**
 * Écriture directe d'une étape par l'application. Les copies faites par nos fonctions (dupliquer, revenir à une version)
 * gardent la vérification d'origine : la même image a bien été regardée.
 */
create or replace function public.steps_image_verified()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('fd.step_direct', true), '') <> '1' then return new; end if;
  if tg_op = 'INSERT' then
    if new.element_meta ? 'verifiedAt' or new.element_meta ? 'verifiedBy' then
      new.element_meta := new.element_meta - 'verifiedBy' - 'verifiedAt';
    end if;
    return new;
  end if;
  if not (coalesce(old.element_meta ? 'verifiedAt', false) or coalesce(new.element_meta ? 'verifiedAt', false)
          or coalesce(new.element_meta ? 'verifiedBy', false)) then return new; end if;
  new.element_meta := private.step_verified_meta(old, new, (select auth.uid()));
  if (old.element_meta ? 'verifiedAt') is distinct from (new.element_meta ? 'verifiedAt') then
    insert into public.audit_log (workspace_id, actor_id, action, target_ref, meta)
    values (new.workspace_id, (select auth.uid()),
      case when new.element_meta ? 'verifiedAt' then 'step.image_verified' else 'step.image_unverified' end,
      new.id::text, jsonb_build_object('demo', new.demo_id));
  end if;
  return new;
end $$;
revoke all on function public.steps_image_verified() from public, anon, authenticated;
drop trigger if exists steps_image_direct on public.steps;
create trigger steps_image_direct
  before insert or update of element_meta, image_path, before_image_path, video_path, options, html_ops on public.steps
  for each row execute function public.steps_image_direct();
drop trigger if exists steps_image_verified on public.steps;
create trigger steps_image_verified
  before insert or update of element_meta, image_path, before_image_path, video_path, options, html_ops on public.steps
  for each row execute function public.steps_image_verified();
