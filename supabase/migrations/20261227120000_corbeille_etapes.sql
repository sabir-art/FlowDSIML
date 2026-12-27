-- AG3-6 « Corbeille de la démo » (docs/ux/specs/lot-b-editeur-2026-12-27.md) : une étape supprimée à la main se rétablit
-- pendant 30 jours depuis l'Historique, comme celles de l'assistant (AGENT-03).
--  * trash_steps : met à la corbeille et écrit la ligne d'historique, en une transaction (une ligne par geste, même
--    pour plusieurs étapes). soft_delete_steps reste pour l'assistant, qui écrit sa ligne, et pour les ajouts annulés.
--  * restore_ref.online : version en ligne qui montre encore une des étapes supprimées. Tant qu'elle est en ligne,
--    l'Historique le dit. Calculé par la base, pour l'assistant aussi.
--  * restore_step (« Annuler », Ctrl Z) : une suppression à la main annulée ne laisse pas de ligne.
--  * Étapes déjà à la corbeille depuis moins de 30 jours et sans ligne : reprises une fois.
-- La purge (30 jours) ne touche pas aux lignes : elles disent alors « Supprimée définitivement ». Idempotent.

-- ───────────────────────── 1. Encore en ligne ─────────────────────────
create or replace function private.steps_online(p_demo uuid, p_ids text[])
returns uuid language sql stable security definer set search_path = '' as $$
  select v.id from public.demos d join public.demo_versions v on v.id = d.current_version_id
   where d.id = p_demo and d.status = 'published' and jsonb_typeof(v.manifest -> 'steps') = 'array'
     and exists (select 1 from jsonb_array_elements(v.manifest -> 'steps') s where s ->> 'id' = any (p_ids))
$$;
revoke all on function private.steps_online(uuid, text[]) from public, anon, authenticated;

create or replace function private.agent_log_steps_online()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.restore_ref ->> 'kind' = 'steps' and jsonb_typeof(new.restore_ref -> 'ids') = 'array' then
    new.restore_ref := (new.restore_ref - 'online') || jsonb_strip_nulls(jsonb_build_object('online',
      private.steps_online(new.demo_id, array(select jsonb_array_elements_text(new.restore_ref -> 'ids')))));
  end if;
  return new;
end $$;
revoke all on function private.agent_log_steps_online() from public, anon, authenticated;
drop trigger if exists demo_agent_log_steps_online on public.demo_agent_log;
create trigger demo_agent_log_steps_online before insert on public.demo_agent_log
  for each row execute function private.agent_log_steps_online();

-- ───────────────────────── 2. Supprimer à la main ─────────────────────────
create or replace function private.log_trashed_steps(p_demo uuid, p_ids uuid[], p_user uuid, p_at timestamptz, p_step int)
returns uuid language sql volatile security definer set search_path = '' as $$
  insert into public.demo_agent_log (demo_id, workspace_id, user_id, at, tool, summary_key, summary_params, restore_ref)
  select p_demo, f.workspace_id, p_user, p_at, 'delete_steps', 'agent.history.delete_steps',
         jsonb_strip_nulls(jsonb_build_object('manual', true, 'step', p_step, 'count', cardinality(p_ids),
           'title', left(btrim(coalesce(f.title, '')), 120), 'image', f.image_path)),
         jsonb_build_object('kind', 'steps', 'ids', to_jsonb(p_ids))
    from public.steps f where f.id = p_ids[1]
  returning (restore_ref ->> 'online')::uuid
$$;
revoke all on function private.log_trashed_steps(uuid, uuid[], uuid, timestamptz, int) from public, anon, authenticated;

create or replace function public.trash_steps(p_demo uuid, p_steps uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.demos;
  v_ids uuid[];
  v_step int;
  v_online uuid;
begin
  if p_steps is null or cardinality(p_steps) = 0 or cardinality(p_steps) > 500 then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  select * into d from public.demos
   where id = p_demo and deleted_at is null and public.folder_visible(workspace_id, folder_id);
  if d.id is null then raise exception 'DEMO_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(d.workspace_id, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Les ids envoyés ne font pas foi : seules les étapes de CETTE démo comptent, dans leur ordre
  select array_agg(x.id order by x.n), min(x.n) into v_ids, v_step from (
    select s.id, row_number() over (order by s.position, s.created_at) as n
    from public.live_steps() s where s.demo_id = d.id) x
   where x.id = any (p_steps);
  if v_ids is null then return jsonb_build_object('count', 0, 'online', false); end if;
  update public.steps set deleted_at = now(), deleted_by = (select auth.uid()) where id = any (v_ids);
  v_online := private.log_trashed_steps(d.id, v_ids, (select auth.uid()), now(), v_step);
  return jsonb_build_object('count', cardinality(v_ids), 'online', v_online is not null);
end $$;
revoke all on function public.trash_steps(uuid, uuid[]) from public, anon;
grant execute on function public.trash_steps(uuid, uuid[]) to authenticated;

-- ───────────────────────── 3. Annuler, rétablir ─────────────────────────
create or replace function public.restore_step(p_step uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; v_demo uuid;
begin
  select workspace_id, demo_id into v_ws, v_demo from public.steps where id = p_step and deleted_at is not null;
  if v_ws is null then return false; end if;
  if not public.has_role(v_ws, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.steps set deleted_at = null, deleted_by = null where id = p_step;
  -- Suppression à la main annulée : pas de ligne dans l'Historique
  delete from public.demo_agent_log
   where demo_id = v_demo and tool = 'delete_steps' and summary_params -> 'manual' = 'true'::jsonb
     and restored_at is null and restore_ref -> 'ids' ? p_step::text;
  return true;
end $$;
revoke all on function public.restore_step(uuid) from public, anon;
grant execute on function public.restore_step(uuid) to authenticated;

create or replace function public.restore_agent_action(p_log bigint, p_replace boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  l public.demo_agent_log;
  v_kind text;
  v_ids uuid[];
  v_n int := 0;
  v_first uuid;
  qt public.quiz_trash;
  vt public.voice_trash;
  ht public.hotspot_trash;
  v_unlinked int := 0;
  v_action jsonb;
  s public.steps;
  v_base int;
  v_pos int;
  r record;
  v_new uuid;
  v_uid uuid := (select auth.uid());
begin
  select * into l from public.demo_agent_log where id = p_log;
  if l.id is null then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(l.workspace_id, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if l.restore_ref is null then raise exception 'NOT_RESTORABLE' using errcode = 'P0001'; end if;
  if l.restored_at is not null then raise exception 'ALREADY_RESTORED' using errcode = 'P0001'; end if;
  v_kind := l.restore_ref ->> 'kind';

  if v_kind = 'steps' then
    select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(coalesce(l.restore_ref -> 'ids', '[]')) x;
    -- Étapes de CETTE démo, encore à la corbeille et depuis moins de 30 jours ; positions d'origine
    -- AG3-6 : les étapes suivantes se décalent (une suppression à la main a renuméroté la liste)
    for s in select st.* from public.steps st
              where st.id = any (coalesce(v_ids, '{}')) and st.demo_id = l.demo_id and st.workspace_id = l.workspace_id
                and st.deleted_at is not null and st.deleted_at > now() - interval '30 days'
              order by st.position, st.created_at loop
      update public.steps set position = position + 1
       where demo_id = l.demo_id and deleted_at is null and position >= s.position;
      update public.steps set deleted_at = null, deleted_by = null where id = s.id;
      v_n := v_n + 1;
      v_first := coalesce(v_first, s.id);
    end loop;
    if v_n = 0 then raise exception 'EXPIRED' using errcode = 'P0001'; end if;

  elsif v_kind = 'quiz' and (l.restore_ref ->> 'trash') is not null then
    select * into qt from public.quiz_trash
     where id = (l.restore_ref ->> 'trash')::uuid and demo_id = l.demo_id and workspace_id = l.workspace_id;
    if qt.id is null or qt.deleted_at <= now() - interval '30 days' then
      raise exception 'EXPIRED' using errcode = 'P0001';
    end if;
    if qt.restored_at is not null then raise exception 'ALREADY_RESTORED' using errcode = 'P0001'; end if;
    -- Question liée à une étape à la corbeille : rétablir l'étape d'abord
    if exists (select 1 from jsonb_array_elements(qt.items) q join public.steps st on st.id = (q ->> 'step_id')::uuid
                where st.deleted_at is not null) then
      raise exception 'STEP_DELETED' using errcode = 'P0001';
    end if;
    -- Questions retirées d'un quiz qui continue : chacune reprend sa place, les suivantes se décalent.
    -- Quiz entier supprimé puis recréé : les anciennes questions vont à la fin, sans rien remplacer.
    select coalesce(max(position) + 1, 0) into v_base from public.quiz_questions where demo_id = l.demo_id;
    for r in select t.q, t.o from jsonb_array_elements(qt.items) with ordinality as t(q, o)
              order by (t.q ->> 'position')::int, t.o loop
      if qt.kind = 'questions' or v_base = 0 then
        v_pos := (r.q ->> 'position')::int;
        update public.quiz_questions set position = position + 1 where demo_id = l.demo_id and position >= v_pos;
      else
        v_pos := v_base + (r.o - 1)::int;
      end if;
      insert into public.quiz_questions (id, workspace_id, demo_id, position, type, prompt, answers, explanation,
                                         step_id, points)
      values (case when exists (select 1 from public.quiz_questions e where e.id = (r.q ->> 'id')::uuid)
                   then gen_random_uuid() else (r.q ->> 'id')::uuid end,
              l.workspace_id, l.demo_id, v_pos,
              r.q ->> 'type', r.q ->> 'prompt', r.q -> 'answers', coalesce(r.q ->> 'explanation', ''),
              case when exists (select 1 from public.steps st where st.id = (r.q ->> 'step_id')::uuid)
                   then (r.q ->> 'step_id')::uuid end,
              coalesce((r.q ->> 'points')::int, 1));
      v_n := v_n + 1;
    end loop;
    update public.quiz_trash set restored_at = now(), restored_by = v_uid where id = qt.id;
    v_kind := qt.kind;

  elsif v_kind = 'voice' and (l.restore_ref ->> 'trash') is not null then
    select * into vt from public.voice_trash
     where id = (l.restore_ref ->> 'trash')::uuid and demo_id = l.demo_id and workspace_id = l.workspace_id;
    if vt.id is null or vt.deleted_at <= now() - interval '30 days' then
      raise exception 'EXPIRED' using errcode = 'P0001';
    end if;
    if vt.restored_at is not null then raise exception 'ALREADY_RESTORED' using errcode = 'P0001'; end if;
    select * into s from public.steps where id = vt.step_id;
    if s.id is null then raise exception 'EXPIRED' using errcode = 'P0001'; end if;
    if s.deleted_at is not null then raise exception 'STEP_DELETED' using errcode = 'P0001'; end if;
    -- Jamais une voix vide : le fichier doit encore exister
    if not exists (select 1 from storage.objects o where o.bucket_id = 'voices' and o.name = vt.voice_path) then
      raise exception 'VOICE_FILE_MISSING' using errcode = 'P0001';
    end if;
    if s.voice_path is not null and s.voice_path <> vt.voice_path then
      if not p_replace then raise exception 'VOICE_EXISTS' using errcode = 'P0001'; end if;
      -- La voix actuelle entre à son tour dans la corbeille et dans l'Historique, rétablissable
      insert into public.voice_trash (step_id, demo_id, workspace_id, reason, voice_path, voice_duration_ms,
                                      voice_transcript, voice_autoplay, voice_options, deleted_by)
      values (s.id, s.demo_id, s.workspace_id, 'replaced', s.voice_path, s.voice_duration_ms, s.voice_transcript,
              s.voice_autoplay,
              jsonb_strip_nulls(jsonb_build_object('aiVoice', s.options -> 'aiVoice', 'aiVoiceName',
                                                   s.options -> 'aiVoiceName', 'voiceSource', s.options -> 'voiceSource')),
              v_uid)
      returning id into v_new;
      insert into public.demo_agent_log (demo_id, workspace_id, user_id, tool, summary_key, summary_params, restore_ref)
      values (l.demo_id, l.workspace_id, v_uid, 'restore_voice', 'agent.history.restore_voice',
              jsonb_build_object('step', private.step_number(s.id), 'count', 1),
              jsonb_build_object('kind', 'voice', 'trash', v_new));
    end if;
    update public.steps
       set voice_path = vt.voice_path, voice_duration_ms = vt.voice_duration_ms,
           voice_transcript = vt.voice_transcript, voice_autoplay = coalesce(vt.voice_autoplay, voice_autoplay),
           options = (coalesce(options, '{}'::jsonb) - 'aiVoice' - 'aiVoiceName' - 'voiceSource') || vt.voice_options
     where id = s.id;
    update public.voice_trash set restored_at = now(), restored_by = v_uid where id = vt.id;
    v_n := 1;
    v_first := s.id;
  elsif v_kind = 'bubbles' and (l.restore_ref ->> 'trash') is not null then
    select * into ht from public.hotspot_trash
     where id = (l.restore_ref ->> 'trash')::uuid and demo_id = l.demo_id and workspace_id = l.workspace_id;
    if ht.id is null or ht.deleted_at <= now() - interval '30 days' then
      raise exception 'EXPIRED' using errcode = 'P0001';
    end if;
    if ht.restored_at is not null then raise exception 'ALREADY_RESTORED' using errcode = 'P0001'; end if;
    -- Bulle d'une étape à la corbeille : rétablir l'étape d'abord ; étape purgée depuis : plus rien à rétablir
    if exists (select 1 from jsonb_array_elements(ht.items) b join public.steps st on st.id = (b ->> 'step_id')::uuid
                where st.deleted_at is not null) then
      raise exception 'STEP_DELETED' using errcode = 'P0001';
    end if;
    -- Chaque bulle reprend sa place sur son étape, les suivantes se décalent
    for r in select t.b from jsonb_array_elements(ht.items) as t(b)
              where exists (select 1 from public.steps st where st.id = (t.b ->> 'step_id')::uuid
                              and st.demo_id = l.demo_id)
              -- Dans l'ordre de la démo : étape, puis place dans l'étape (« Aller à l'étape » vise la première)
              order by (select st.position from public.steps st where st.id = (t.b ->> 'step_id')::uuid),
                       (t.b ->> 'position')::int loop
      v_pos := coalesce((r.b ->> 'position')::int, 0);
      -- Lien vers une étape supprimée ou disparue : la bulle revient sans lien (action par défaut)
      v_action := coalesce(r.b -> 'action', '{"type": "next"}'::jsonb);
      if v_action ->> 'type' = 'goto' and not exists (
           select 1 from public.steps st where st.id::text = v_action ->> 'stepId'
              and st.demo_id = l.demo_id and st.deleted_at is null) then
        v_action := '{"type": "next"}'::jsonb;
        v_unlinked := v_unlinked + 1;
      end if;
      update public.hotspots set position = position + 1
       where step_id = (r.b ->> 'step_id')::uuid and position >= v_pos;
      insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title, body, placement, action,
                                   cta, pulse, position, style, sel)
      values (case when exists (select 1 from public.hotspots e where e.id = (r.b ->> 'id')::uuid)
                   then gen_random_uuid() else (r.b ->> 'id')::uuid end,
              (r.b ->> 'step_id')::uuid, l.demo_id, l.workspace_id,
              (r.b ->> 'x')::real, (r.b ->> 'y')::real, coalesce((r.b ->> 'w')::real, 0.04),
              coalesce((r.b ->> 'h')::real, 0.04), coalesce(r.b ->> 'title', ''), coalesce(r.b ->> 'body', ''),
              coalesce(r.b ->> 'placement', 'auto'), v_action,
              r.b -> 'cta', coalesce((r.b ->> 'pulse')::boolean, true), v_pos,
              coalesce(r.b ->> 'style', 'beacon'), r.b ->> 'sel');
      v_n := v_n + 1;
      v_first := coalesce(v_first, (r.b ->> 'step_id')::uuid);
    end loop;
    if v_n = 0 then raise exception 'EXPIRED' using errcode = 'P0001'; end if;
    update public.hotspot_trash set restored_at = now(), restored_by = v_uid where id = ht.id;

  else
    raise exception 'NOT_RESTORABLE' using errcode = 'P0001';
  end if;

  update public.demo_agent_log set restored_at = now(), restored_by = v_uid where id = l.id;
  return jsonb_build_object('kind', v_kind, 'count', v_n,
                            'step', case when v_first is not null then private.step_number(v_first) end)
         || case when v_kind = 'bubbles' then jsonb_build_object('unlinked', v_unlinked) else '{}'::jsonb end;
end $$;
revoke all on function public.restore_agent_action(bigint, boolean) from public, anon;
grant execute on function public.restore_agent_action(bigint, boolean) to authenticated;

-- ───────────────────────── 4. Suppressions d'avant ce lot ─────────────────────────
-- Une ligne par geste (même démo, même auteur, même instant) ; une étape déjà citée par une ligne n'est pas reprise
create or replace function private.log_old_trash()
returns int language sql volatile security definer set search_path = '' as $$
  with g as (
    select st.demo_id, st.deleted_by, st.deleted_at, array_agg(st.id order by st.position, st.created_at) as ids,
           min(st.position) + 1 as step
      from public.steps st
     where st.deleted_at > now() - interval '30 days' and st.deleted_by is not null
       and not exists (select 1 from public.demo_agent_log l
                        where l.demo_id = st.demo_id and l.restored_at is null and l.restore_ref -> 'ids' ? st.id::text)
     group by st.demo_id, st.deleted_by, st.deleted_at
  ), done as materialized (
    select private.log_trashed_steps(g.demo_id, g.ids, g.deleted_by, g.deleted_at, g.step) from g
  )
  select count(*)::int from done
$$;
revoke all on function private.log_old_trash() from public, anon, authenticated;
select private.log_old_trash();
