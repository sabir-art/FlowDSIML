-- AGENT-03 (spec agent-03-retablir-suppressions.md 0e354db2, accord du chef) : rétablir pendant 30 jours ce que
-- l'assistant a supprimé, depuis l'Historique de la démo.
--  * quiz_trash : questions (ou quiz entier) supprimées par l'assistant. Corbeille à part : aucun lecteur existant des
--    questions (publish_demo, duplicate_demo, editor_load, quiz_stats…) n'est retouché.
--  * voice_trash : voix off retirée (delete_voice) ou remplacée (generate_voice). L'audio reste dans le bucket voices :
--    voice_orphans_scan ne le passe à la purge que 30 jours après l'avoir vu inutilisé, et un audio rétabli redevient
--    utilisé (il sort des candidats).
--  * demo_agent_log : restore_ref (ce que la ligne permet de rétablir), restored_at, restored_by. Le journal reste sans
--    update pour authenticated : seule restore_agent_action écrit ces deux dernières colonnes.
--  * trash_questions : copie puis supprime, en une transaction ; trash_voice : enregistre la voix actuelle de l'étape
--    (l'assistant la retire ou la remplace ensuite, avec son annulation de session).
--  * restore_agent_action : rétablit étapes, questions, quiz ou voix ; refus explicites (EXPIRED, STEP_DELETED,
--    VOICE_EXISTS, VOICE_FILE_MISSING, ALREADY_RESTORED, NOT_RESTORABLE).
--  * purge_agent_trash : chaque nuit, entrées non rétablies de plus de 30 jours (une entrée rétablie n'est jamais purgée).
-- Rôle éditeur pour écrire ou rétablir ; lecture des corbeilles par les membres de l'espace. Idempotent.

-- ===== Corbeille des questions =====
create table if not exists public.quiz_trash (
  id uuid primary key default gen_random_uuid(),
  demo_id uuid not null references public.demos (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('questions', 'quiz')),
  -- Lignes de quiz_questions telles qu'elles étaient (to_jsonb), dans l'ordre des positions
  items jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 500000),
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id) on delete set null,
  restored_at timestamptz,
  restored_by uuid references auth.users (id) on delete set null
);
create index if not exists quiz_trash_demo on public.quiz_trash (demo_id, deleted_at desc);
alter table public.quiz_trash enable row level security;
drop policy if exists quiz_trash_select on public.quiz_trash;
create policy quiz_trash_select on public.quiz_trash for select to authenticated
  using (public.has_role(workspace_id, 'viewer'));
revoke all on public.quiz_trash from public, anon, authenticated;
grant select on public.quiz_trash to authenticated;

-- ===== Corbeille des voix off =====
create table if not exists public.voice_trash (
  id uuid primary key default gen_random_uuid(),
  step_id uuid not null references public.steps (id) on delete cascade,
  demo_id uuid not null references public.demos (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  reason text not null check (reason in ('deleted', 'replaced')),
  voice_path text not null check (char_length(voice_path) between 1 and 1024),
  voice_duration_ms int,
  voice_transcript text,
  voice_autoplay boolean,
  -- Réglages de la voix rangés dans steps.options (aiVoice, aiVoiceName, voiceSource)
  voice_options jsonb not null default '{}'::jsonb check (jsonb_typeof(voice_options) = 'object'
    and pg_column_size(voice_options) <= 2000),
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id) on delete set null,
  restored_at timestamptz,
  restored_by uuid references auth.users (id) on delete set null
);
create index if not exists voice_trash_step on public.voice_trash (step_id, deleted_at desc);
alter table public.voice_trash enable row level security;
drop policy if exists voice_trash_select on public.voice_trash;
create policy voice_trash_select on public.voice_trash for select to authenticated
  using (public.has_role(workspace_id, 'viewer'));
revoke all on public.voice_trash from public, anon, authenticated;
grant select on public.voice_trash to authenticated;

-- ===== Historique : ce qu'une ligne permet de rétablir =====
alter table public.demo_agent_log add column if not exists restore_ref jsonb;
alter table public.demo_agent_log add column if not exists restored_at timestamptz;
alter table public.demo_agent_log add column if not exists restored_by uuid references auth.users (id) on delete set null;
alter table public.demo_agent_log drop constraint if exists demo_agent_log_restore_ref_ok;
alter table public.demo_agent_log add constraint demo_agent_log_restore_ref_ok check (
  restore_ref is null or (jsonb_typeof(restore_ref) = 'object' and pg_column_size(restore_ref) <= 20000
    and restore_ref ->> 'kind' in ('steps', 'quiz', 'voice')));
-- L'app écrit restore_ref à l'insertion ; restored_at et restored_by ne s'écrivent que par restore_agent_action
create or replace function private.agent_log_restore_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and current_user = 'authenticated'
     and (new.restored_at is not null or new.restored_by is not null) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.agent_log_restore_guard() from public, anon, authenticated;
drop trigger if exists demo_agent_log_restore_guard on public.demo_agent_log;
create trigger demo_agent_log_restore_guard before insert on public.demo_agent_log
  for each row execute function private.agent_log_restore_guard();

-- ===== Mettre des questions à la corbeille (assistant : delete_questions, delete_quiz) =====
create or replace function public.trash_questions(p_demo uuid, p_ids uuid[], p_whole_quiz boolean default false)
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
  -- Les ids envoyés ne font pas foi : seules les questions de CETTE démo comptent, toutes ou rien
  select coalesce(jsonb_agg(to_jsonb(q) order by q.position, q.created_at), '[]'::jsonb), count(*)
    into v_items, v_n
    from public.quiz_questions q where q.demo_id = d.id and q.id = any (p_ids);
  if v_n <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  insert into public.quiz_trash (demo_id, workspace_id, kind, items, deleted_by)
  values (d.id, d.workspace_id, case when p_whole_quiz then 'quiz' else 'questions' end, v_items, (select auth.uid()))
  returning id into v_id;
  delete from public.quiz_questions where demo_id = d.id and id = any (p_ids);
  return v_id;
end $$;
revoke all on function public.trash_questions(uuid, uuid[], boolean) from public, anon;
grant execute on function public.trash_questions(uuid, uuid[], boolean) to authenticated;

-- ===== Garder la voix actuelle d'une étape (assistant : delete_voice, generate_voice) =====
create or replace function public.trash_voice(p_step uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.steps;
  v_id uuid;
begin
  if p_reason is null or p_reason not in ('deleted', 'replaced') then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  select st.* into s from public.steps st join public.demos d on d.id = st.demo_id
   where st.id = p_step and st.deleted_at is null and d.deleted_at is null
     and public.folder_visible(d.workspace_id, d.folder_id);
  if s.id is null then raise exception 'STEP_NOT_FOUND' using errcode = 'P0001'; end if;
  if not public.has_role(s.workspace_id, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if s.voice_path is null then return null; end if;
  insert into public.voice_trash (step_id, demo_id, workspace_id, reason, voice_path, voice_duration_ms,
                                  voice_transcript, voice_autoplay, voice_options, deleted_by)
  values (s.id, s.demo_id, s.workspace_id, p_reason, s.voice_path, s.voice_duration_ms, s.voice_transcript,
          s.voice_autoplay,
          jsonb_strip_nulls(jsonb_build_object('aiVoice', s.options -> 'aiVoice', 'aiVoiceName', s.options -> 'aiVoiceName',
                                               'voiceSource', s.options -> 'voiceSource')),
          (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.trash_voice(uuid, text) from public, anon;
grant execute on function public.trash_voice(uuid, text) to authenticated;

-- ===== Rétablir depuis l'Historique =====
-- Numéro (1, 2…) d'une étape parmi les étapes non supprimées de sa démo, pour « Aller à l'étape n »
create or replace function private.step_number(p_step uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.steps x
           where x.demo_id = s.demo_id and x.deleted_at is null
             and (x.position < s.position or (x.position = s.position and x.id < s.id)))::int + 1
    from public.steps s where s.id = p_step;
$$;
revoke all on function private.step_number(uuid) from public, anon, authenticated;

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
  else
    raise exception 'NOT_RESTORABLE' using errcode = 'P0001';
  end if;

  update public.demo_agent_log set restored_at = now(), restored_by = v_uid where id = l.id;
  return jsonb_build_object('kind', v_kind, 'count', v_n,
                            'step', case when v_first is not null then private.step_number(v_first) end);
end $$;
revoke all on function public.restore_agent_action(bigint, boolean) from public, anon;
grant execute on function public.restore_agent_action(bigint, boolean) to authenticated;

-- ===== Purge : entrées non rétablies de plus de 30 jours (une entrée rétablie reste, c'est l'historique) =====
create or replace function public.purge_agent_trash()
returns int language plpgsql security definer set search_path = '' as $$
declare v_q int; v_v int;
begin
  delete from public.quiz_trash where restored_at is null and deleted_at < now() - interval '30 days';
  get diagnostics v_q = row_count;
  delete from public.voice_trash where restored_at is null and deleted_at < now() - interval '30 days';
  get diagnostics v_v = row_count;
  return v_q + v_v;
end $$;
revoke all on function public.purge_agent_trash() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('fd_purge_agent_trash', '43 3 * * *', 'select public.purge_agent_trash()');
  else
    raise notice 'pg_cron indisponible : purge des corbeilles de l''assistant non planifiée';
  end if;
end $$;
