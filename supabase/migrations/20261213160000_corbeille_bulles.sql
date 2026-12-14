-- Corbeille des bulles supprimées par l'assistant (suite d'AGENT-03, dette du 13/12, accord du chef) : delete_hotspots
-- passe par trash_hotspots, et la ligne d'Historique les rétablit pendant 30 jours, comme les questions.
--  * hotspot_trash : lignes de hotspots telles qu'elles étaient (to_jsonb), lecture par les membres de l'espace.
--  * trash_hotspots : bulles de CETTE démo seulement, toutes ou rien (INVALID) ; copie puis supprime.
--  * restore_ref.kind accepte « bubbles » ; restore_agent_action les remet à leur place (les suivantes se décalent) ;
--    STEP_DELETED si leur étape est à la corbeille, EXPIRED après 30 jours ou si leur étape n'existe plus. Une bulle
--    reliée à une étape supprimée revient sans lien (« unlinked » dans la réponse, spec AGENT-03 §7).
--  * purge_agent_trash purge aussi cette corbeille (jamais une entrée rétablie).
-- Idempotent.

-- ===== Corbeille des bulles =====
create table if not exists public.hotspot_trash (
  id uuid primary key default gen_random_uuid(),
  demo_id uuid not null references public.demos (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  items jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 500000),
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id) on delete set null,
  restored_at timestamptz,
  restored_by uuid references auth.users (id) on delete set null
);
create index if not exists hotspot_trash_demo on public.hotspot_trash (demo_id, deleted_at desc);
alter table public.hotspot_trash enable row level security;
drop policy if exists hotspot_trash_select on public.hotspot_trash;
create policy hotspot_trash_select on public.hotspot_trash for select to authenticated
  using (public.has_role(workspace_id, 'viewer'));
revoke all on public.hotspot_trash from public, anon, authenticated;
grant select on public.hotspot_trash to authenticated;

-- ===== Historique : « bubbles » parmi ce qu'une ligne peut rétablir =====
alter table public.demo_agent_log drop constraint if exists demo_agent_log_restore_ref_ok;
alter table public.demo_agent_log add constraint demo_agent_log_restore_ref_ok check (
  restore_ref is null or (jsonb_typeof(restore_ref) = 'object' and pg_column_size(restore_ref) <= 20000
    and restore_ref ->> 'kind' in ('steps', 'quiz', 'voice', 'bubbles')));

-- ===== Mettre des bulles à la corbeille (assistant : delete_hotspots) =====
create or replace function public.trash_hotspots(p_demo uuid, p_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  d public.demos;
  v_items jsonb;
  v_n int;
  v_id uuid;
begin
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 500 then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  select * into d from public.demos
   where id = p_demo and deleted_at is null and public.folder_visible(workspace_id, folder_id);
  if d.id is null then raise exception 'DEMO_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(d.workspace_id, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Les ids envoyés ne font pas foi : seules les bulles de CETTE démo comptent, toutes ou rien
  -- Alias « hs » : « h » est aussi une colonne de hotspots (hauteur), to_jsonb(h) la prendrait
  select coalesce(jsonb_agg(to_jsonb(hs) order by hs.step_id, hs.position), '[]'::jsonb), count(*)
    into v_items, v_n
    from public.hotspots hs where hs.demo_id = d.id and hs.id = any (p_ids);
  if v_n <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  insert into public.hotspot_trash (demo_id, workspace_id, items, deleted_by)
  values (d.id, d.workspace_id, v_items, (select auth.uid()))
  returning id into v_id;
  delete from public.hotspots where demo_id = d.id and id = any (p_ids);
  return v_id;
end $$;
revoke all on function public.trash_hotspots(uuid, uuid[]) from public, anon;
grant execute on function public.trash_hotspots(uuid, uuid[]) to authenticated;

-- ===== Rétablir depuis l'Historique (même fonction qu'AGENT-03, branche « bubbles » en plus) =====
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
    with r as (
      update public.steps set deleted_at = null, deleted_by = null
       where id = any (coalesce(v_ids, '{}')) and demo_id = l.demo_id and workspace_id = l.workspace_id
         and deleted_at is not null and deleted_at > now() - interval '30 days'
      returning id, position)
    select count(*), (array_agg(id order by position))[1] into v_n, v_first from r;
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

-- ===== Purge : les trois corbeilles, entrées non rétablies de plus de 30 jours =====
create or replace function public.purge_agent_trash()
returns int language plpgsql security definer set search_path = '' as $$
declare v_q int; v_v int; v_h int;
begin
  delete from public.quiz_trash where restored_at is null and deleted_at < now() - interval '30 days';
  get diagnostics v_q = row_count;
  delete from public.voice_trash where restored_at is null and deleted_at < now() - interval '30 days';
  get diagnostics v_v = row_count;
  delete from public.hotspot_trash where restored_at is null and deleted_at < now() - interval '30 days';
  get diagnostics v_h = row_count;
  return v_q + v_v + v_h;
end $$;
revoke all on function public.purge_agent_trash() from public, anon, authenticated;
