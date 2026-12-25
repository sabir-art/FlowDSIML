-- VE-02 : « Revenir à cette version » (docs/ux/audit/passage-auteur-regulier-2026-12-25, accord du chef du 25/12).
--  * restore_version : le brouillon d'une version publiée remplace le brouillon actuel. La version en ligne, l'accès et les
--    liens ne changent pas : rien n'est publié ;
--  * le brouillon remplacé est gardé 30 jours ; restore_draft y revient (Ctrl Z), et rend à son tour ce qu'il remplace ;
--  * flous et masques reviennent tels quels ; une détection ignorée redevient à vérifier : Publier refait tout son bilan ;
--  * les étapes absentes de la version vont à la corbeille de 30 jours, avec leurs commentaires ;
--  * les déclencheurs des étapes s'appliquent : dossier de l'espace, liens bloqués depuis, règles des captures HTML.
-- Un fichier disparu depuis (image, vidéo, page) : refus, rien n'est changé. Une voix off disparue : l'étape revient sans elle.

-- Fichiers d'une étape, avec leur bucket
create or replace function private.step_files(s jsonb)
returns table (bucket text, path text) language sql immutable set search_path = '' as $$
  select x.b, x.p from (
    select 'captures' as b, s ->> 'image_path' as p
    union all select 'captures', s ->> 'before_image_path'
    union all select 'captures', s #>> '{options,fullPage,path}'
    union all select 'captures', i ->> 'path'
      from jsonb_array_elements(case when jsonb_typeof(s #> '{options,images}') = 'array' then s #> '{options,images}' else '[]'::jsonb end) i
    union all select 'captures', f.value #>> '{}'
      from jsonb_each(case when jsonb_typeof(s #> '{video,frames}') = 'object' then s #> '{video,frames}' else '{}'::jsonb end) f
    union all select 'videos', s ->> 'video_path'
    union all select 'videos', s ->> 'webcam_path'
    union all select 'html', s ->> 'html_path'
    union all select 'html_live', s ->> 'html_live_path'
  ) x where x.p is not null and x.p <> ''
$$;
revoke all on function private.step_files(jsonb) from public, anon, authenticated;

create or replace function private.apply_draft(p_demo uuid, p_draft jsonb, p_recheck boolean)
returns int language plpgsql security definer set search_path = '' as $$
declare
  d public.demos;
  v_now jsonb := private.draft_of(p_demo);
  v_steps jsonb;
  v_missing int;
  v_voices int := 0;
  v_cols text;
  v_vals text;
begin
  select * into d from public.demos where id = p_demo for update;

  -- Fichier disparu : numéro de la première étape concernée. Un fichier du brouillon actuel est présumé là.
  select min(e.n)::int into v_missing
    from jsonb_array_elements(p_draft -> 'steps') with ordinality as e(s, n), private.step_files(e.s) f
   where not exists (select 1 from storage.objects o where o.bucket_id = f.bucket and o.name = f.path)
     and not exists (select 1 from jsonb_array_elements(v_now -> 'steps') c, private.step_files(c) g
                      where g.bucket = f.bucket and g.path = f.path);
  if v_missing is not null then raise exception 'VERSION_FILES:%', v_missing using errcode = 'P0001'; end if;

  -- Voix disparue : retirée. Nouvelle vérification : aucune détection ne reste « ignorée ».
  select coalesce(jsonb_agg(x.s order by x.n), '[]'::jsonb), coalesce(sum(x.lost), 0)::int into v_steps, v_voices
  from (
    select e.n, v.lost,
      e.s || case when v.lost = 1 then '{"voice_path":null,"voice_duration_ms":null}'::jsonb else '{}'::jsonb end
          || case when p_recheck and jsonb_typeof(e.s #> '{element_meta,pii}') = 'array'
               then jsonb_build_object('element_meta', (e.s -> 'element_meta') || jsonb_build_object('pii',
                 coalesce((select jsonb_agg(case when jsonb_typeof(p.v) = 'object' then p.v - 'ignored' else p.v end order by p.o)
                             from jsonb_array_elements(e.s #> '{element_meta,pii}') with ordinality as p(v, o)), '[]'::jsonb)))
               else '{}'::jsonb end as s
    from jsonb_array_elements(p_draft -> 'steps') with ordinality as e(s, n),
    lateral (select case when nullif(e.s ->> 'voice_path', '') is not null
        and not exists (select 1 from storage.objects o where o.bucket_id = 'voices' and o.name = e.s ->> 'voice_path')
        and not exists (select 1 from jsonb_array_elements(v_now -> 'steps') c where c ->> 'voice_path' = e.s ->> 'voice_path')
      then 1 else 0 end as lost) v
  ) x;

  -- Chapitres et formulaires d'abord : les étapes s'y rattachent
  insert into public.chapters (id, demo_id, workspace_id, title, position)
    select c.id, d.id, d.workspace_id, c.title, c.position
      from jsonb_populate_recordset(null::public.chapters, p_draft -> 'chapters') c
  on conflict (id) do update set title = excluded.title, position = excluded.position
    where chapters.demo_id = d.id;
  insert into public.forms (id, demo_id, workspace_id, title, description, submit_label, fields, consent_text, skippable)
    select f.id, d.id, d.workspace_id, f.title, f.description, f.submit_label, f.fields, f.consent_text, f.skippable
      from jsonb_populate_recordset(null::public.forms, p_draft -> 'forms') f
  on conflict (id) do update set title = excluded.title, description = excluded.description, submit_label = excluded.submit_label,
      fields = excluded.fields, consent_text = excluded.consent_text, skippable = excluded.skippable
    where forms.demo_id = d.id;

  -- Étapes : corbeille pour celles que la version n'a pas ; les autres reprennent leur contenu, ou sont recréées
  update public.steps set deleted_at = now(), deleted_by = (select auth.uid())
   where demo_id = d.id and deleted_at is null
     and id not in (select (e ->> 'id')::uuid from jsonb_array_elements(v_steps) e);
  select string_agg(format('%I', a.attname), ', ' order by a.attnum), string_agg(format('r.%I', a.attname), ', ' order by a.attnum)
    into v_cols, v_vals
    from pg_catalog.pg_attribute a
   where a.attrelid = 'public.steps'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
     and a.attname not in ('id', 'demo_id', 'workspace_id', 'created_at', 'updated_at', 'deleted_at', 'deleted_by');
  -- Une colonne plus récente que la copie garde sa valeur actuelle
  execute format(
    'update public.steps s set (%s) = (select %s from jsonb_populate_record(s, e.doc) r), deleted_at = null, deleted_by = null
       from jsonb_array_elements($1) as e(doc)
      where s.id = (e.doc ->> ''id'')::uuid and s.demo_id = $2', v_cols, v_vals)
    using v_steps, d.id;
  -- Recréée après la purge : une colonne plus récente que la copie prend sa valeur par défaut
  select string_agg(format('%I', a.attname), ', ' order by a.attnum), string_agg(format('r.%I', a.attname), ', ' order by a.attnum)
    into v_cols, v_vals
    from pg_catalog.pg_attribute a
   where a.attrelid = 'public.steps'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
     and a.attname not in ('demo_id', 'workspace_id', 'deleted_at', 'deleted_by') and (v_steps -> 0) ? a.attname::text;
  if v_cols is not null then
    execute format(
      'insert into public.steps (demo_id, workspace_id, %s)
         select $2, $3, %s from jsonb_populate_recordset(null::public.steps, $1) r
          where not exists (select 1 from public.steps s where s.id = r.id)', v_cols, v_vals)
      using v_steps, d.id, d.workspace_id;
  end if;

  -- Hotspots et questions : ceux de la version, à l'identique
  delete from public.hotspots h
   where h.step_id in (select (e ->> 'id')::uuid from jsonb_array_elements(v_steps) e)
     and h.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_draft -> 'hotspots') e);
  insert into public.hotspots (id, step_id, demo_id, workspace_id, x, y, w, h, title, body, placement, action, cta, pulse, position, style, sel)
    select h.id, h.step_id, d.id, d.workspace_id, h.x, h.y, h.w, h.h, h.title, h.body, h.placement, h.action, h.cta, h.pulse,
           h.position, h.style, h.sel
      from jsonb_populate_recordset(null::public.hotspots, p_draft -> 'hotspots') h
  on conflict (id) do update set step_id = excluded.step_id, x = excluded.x, y = excluded.y, w = excluded.w, h = excluded.h,
      title = excluded.title, body = excluded.body, placement = excluded.placement, action = excluded.action, cta = excluded.cta,
      pulse = excluded.pulse, position = excluded.position, style = excluded.style, sel = excluded.sel
    where hotspots.demo_id = d.id;
  delete from public.quiz_questions q
   where q.demo_id = d.id and q.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_draft -> 'questions') e);
  insert into public.quiz_questions (id, workspace_id, demo_id, position, type, prompt, answers, explanation, step_id, points)
    select q.id, d.workspace_id, d.id, q.position, q.type, q.prompt, q.answers, q.explanation, q.step_id, q.points
      from jsonb_populate_recordset(null::public.quiz_questions, p_draft -> 'questions') q
  on conflict (id) do update set position = excluded.position, type = excluded.type, prompt = excluded.prompt,
      answers = excluded.answers, explanation = excluded.explanation, step_id = excluded.step_id, points = excluded.points
    where quiz_questions.demo_id = d.id;
  delete from public.chapters c
   where c.demo_id = d.id and c.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_draft -> 'chapters') e);
  delete from public.forms f
   where f.demo_id = d.id and f.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_draft -> 'forms') e);

  -- La démo : son contenu seulement. Dossier, statut, version en ligne et accès ne bougent pas.
  update public.demos x set title = r.title, settings = r.settings, sandbox = r.sandbox, device = r.device, viewport = r.viewport,
         cover_path = r.cover_path, presenter_notes = r.presenter_notes, updated_at = now(),
         theme_id = (select t.id from public.themes t where t.id = r.theme_id and t.workspace_id = d.workspace_id)
    from jsonb_populate_record(d, p_draft -> 'demo') r
   where x.id = d.id;
  return v_voices;
end $$;
revoke all on function private.apply_draft(uuid, jsonb, boolean) from public, anon, authenticated;

-- Garde le brouillon actuel, puis pose l'autre ; rend de quoi y revenir
create or replace function private.swap_draft(p_demo uuid, p_draft jsonb, p_recheck boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kept uuid;
  v_voices int;
begin
  if not exists (select 1 from public.demos d where d.id = p_demo and d.deleted_at is null
      and public.has_role(d.workspace_id, 'editor') and public.folder_visible(d.workspace_id, d.folder_id)) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into private.demo_drafts (demo_id, draft, created_by)
    values (p_demo, private.draft_of(p_demo), (select auth.uid())) returning id into v_kept;
  v_voices := private.apply_draft(p_demo, p_draft, p_recheck);
  return jsonb_build_object('kept', v_kept, 'voices', v_voices);
end $$;
revoke all on function private.swap_draft(uuid, jsonb, boolean) from public, anon, authenticated;

create or replace function public.restore_version(p_version uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k private.demo_drafts;
begin
  select * into k from private.demo_drafts where version_id = p_version;
  if k.id is null then raise exception 'VERSION_UNAVAILABLE' using errcode = 'P0001'; end if;
  return private.swap_draft(k.demo_id, k.draft, true);
end $$;
revoke all on function public.restore_version(uuid) from public, anon;
grant execute on function public.restore_version(uuid) to authenticated;

create or replace function public.restore_draft(p_kept uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k private.demo_drafts;
begin
  select * into k from private.demo_drafts where id = p_kept and version_id is null;
  if k.id is null then raise exception 'VERSION_UNAVAILABLE' using errcode = 'P0001'; end if;
  return private.swap_draft(k.demo_id, k.draft, false);
end $$;
revoke all on function public.restore_draft(uuid) from public, anon;
grant execute on function public.restore_draft(uuid) to authenticated;

-- Brouillons remplacés : 30 jours, comme la corbeille. Les copies des versions restent avec elles.
create or replace function public.purge_kept_drafts()
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  delete from private.demo_drafts where version_id is null and created_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.purge_kept_drafts() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('fd_purge_kept_drafts', '50 3 * * *', 'select public.purge_kept_drafts()');
  else
    raise notice 'pg_cron indisponible : purge des brouillons remplacés non planifiée';
  end if;
end $$;
