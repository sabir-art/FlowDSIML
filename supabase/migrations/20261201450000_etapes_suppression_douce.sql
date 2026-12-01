-- Assistant agent, lot A0 (docs/tech/assistant-agent.md §1.7, décision du chef : option A) : suppression douce des
-- étapes, annulable, purgée après 30 jours.
--  * steps.deleted_at / deleted_by ;
--  * public.live_steps() : les étapes non supprimées. Fonction SQL `setof public.steps` : son type suit la table, une
--    colonne ajoutée plus tard y figure d'office (une vue figerait « * » à sa création) ;
--  * policies restrictives : une étape supprimée n'est ni lue ni modifiée par l'app (RLS) ;
--  * les fonctions security definer qui montrent ou copient le contenu lisent live_steps() (nouvelles versions
--    ci-dessous, copies exactes de leur dernière définition, lectures seules remplacées). Une garde CI
--    (scripts/check-live-steps.mjs) impose live_steps() à toute fonction qui lit public.steps, sauf exception listée ;
--  * soft_delete_steps / restore_step (RPC, rôle éditeur), purge_deleted_steps (chaque nuit, pg_cron).
-- Les zones, bulles et calques de l'étape restent en place, cachés avec elle ; les liens vers elle redeviennent valides
-- à la restauration. Migrations existantes intactes.

alter table public.steps add column if not exists deleted_at timestamptz;
alter table public.steps add column if not exists deleted_by uuid references auth.users (id) on delete set null;
create index if not exists steps_deleted_at on public.steps (deleted_at) where deleted_at is not null;

create or replace function public.live_steps()
returns setof public.steps language sql stable set search_path = '' as $$
  select * from public.steps where deleted_at is null
$$;
revoke all on function public.live_steps() from public, anon;
grant execute on function public.live_steps() to authenticated;

drop policy if exists steps_live_select on public.steps;
create policy steps_live_select on public.steps as restrictive for select to authenticated, anon
  using (deleted_at is null);
drop policy if exists steps_live_update on public.steps;
create policy steps_live_update on public.steps as restrictive for update to authenticated
  using (deleted_at is null);

-- Supprimer (corbeille) : rôle éditeur dans l'espace de chaque étape
create or replace function public.soft_delete_steps(p_steps uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if p_steps is null or cardinality(p_steps) = 0 or cardinality(p_steps) > 500 then
    raise exception 'INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from public.steps s where s.id = any (p_steps) and not public.has_role(s.workspace_id, 'editor')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  update public.steps set deleted_at = now(), deleted_by = (select auth.uid())
    where id = any (p_steps) and deleted_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.soft_delete_steps(uuid[]) from public, anon;
grant execute on function public.soft_delete_steps(uuid[]) to authenticated;

-- Restaurer : l'étape revient à sa position d'origine (non modifiée par la suppression)
create or replace function public.restore_step(p_step uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from public.steps where id = p_step and deleted_at is not null;
  if v_ws is null then return false; end if;
  if not public.has_role(v_ws, 'editor') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.steps set deleted_at = null, deleted_by = null where id = p_step;
  return true;
end $$;
revoke all on function public.restore_step(uuid) from public, anon;
grant execute on function public.restore_step(uuid) to authenticated;

-- Purge : étapes supprimées depuis plus de 30 jours (leurs fichiers suivent les règles de nettoyage existantes)
create or replace function public.purge_deleted_steps()
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  delete from public.steps where deleted_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.purge_deleted_steps() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('fd_purge_deleted_steps', '45 3 * * *', 'select public.purge_deleted_steps()');
  else
    raise notice 'pg_cron indisponible : purge des étapes supprimées non planifiée';
  end if;
end $$;

-- ===== Lecteurs du contenu : dernières définitions, lectures des étapes par live_steps() =====
-- public.publish_demo : dernière définition (20261201360000_sandbox_v2_publication.sql), lectures des étapes par live_steps()
CREATE OR REPLACE FUNCTION public.publish_demo(p_demo uuid, p_ack jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.demos;
  ws public.workspaces;
  lim jsonb;
  n_published bigint;
  v_number int;
  v_id uuid := gen_random_uuid();
  v_theme jsonb;
  v_steps jsonb;
  v_copies jsonb;
  v_forms jsonb;
  v_manifest jsonb;
  lead_forms boolean;
  v_ack jsonb;
  v_quiz jsonb;
  v_bad int;
  v_ba int;
  v_glossary jsonb;
  v_dataset jsonb;
  v_ab jsonb;
  v_video int;
  v_html int;
begin
  select * into d from public.demos where id = p_demo and public.folder_visible(workspace_id, folder_id) and deleted_at is null;
  if d.id is null then raise exception 'DEMO_NOT_FOUND'; end if;
  if not public.has_role(d.workspace_id, 'editor') then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into ws from public.workspaces where id = d.workspace_id;
  select limits into lim from public.plans where code = ws.plan_code;

  if d.status <> 'published' then
    select count(*) into n_published from public.demos
      where workspace_id = d.workspace_id and status = 'published' and deleted_at is null;
    if public.limit_reached(d.workspace_id, 'published_demos', n_published) then
      raise exception 'PLAN_LIMIT:published_demos' using errcode = 'P0001';
    end if;
  end if;

  if not exists (select 1 from public.live_steps() where demo_id = p_demo) then
    raise exception 'DEMO_EMPTY';
  end if;

  -- L17 : une étape Avant / Après n'est publiable qu'avec ses deux captures
  select min(n) into v_ba from (
    select row_number() over (order by s.position, s.created_at) as n, s.*
    from public.live_steps() s where s.demo_id = p_demo
  ) x
  where x.kind::text = 'before_after' and (x.image_path is null or x.before_image_path is null);
  if v_ba is not null then
    raise exception 'BEFORE_AFTER_INCOMPLETE:%', v_ba using errcode = 'P0001';
  end if;

  -- F7 : une étape vidéo n'est publiable qu'avec son fichier et sa durée
  select min(n) into v_video from (
    select row_number() over (order by s.position, s.created_at) as n, s.*
    from public.live_steps() s where s.demo_id = p_demo
  ) x
  where x.kind::text = 'video' and (x.video_path is null or x.video_duration_ms is null);
  if v_video is not null then
    raise exception 'VIDEO_MISSING:%', v_video using errcode = 'P0001';
  end if;

  -- A8 : une étape HTML n'est publiable qu'avec sa page capturée
  select min(n) into v_html from (
    select row_number() over (order by s.position, s.created_at) as n, s.*
    from public.live_steps() s where s.demo_id = p_demo
  ) x
  where x.kind::text = 'html' and x.html_path is null;
  if v_html is not null then
    raise exception 'HTML_MISSING:%', v_html using errcode = 'P0001';
  end if;

  -- F2 : quiz du module (après la dernière étape). Publication bloquée tant qu'une question est invalide.
  select min(n) into v_bad from (
    select row_number() over (order by q.position, q.created_at) as n, q.*
    from public.quiz_questions q where q.demo_id = p_demo
  ) x
  where btrim(x.prompt) = ''
     -- L19 : note de 0 à 10 et réponse écrite, en mode Sondage seulement, sans choix de réponse
     or (x.type in ('nps', 'text') and coalesce(d.settings -> 'quiz' ->> 'mode', 'quiz') <> 'survey')
     or (x.type not in ('nps', 'text') and (jsonb_array_length(x.answers) < 2
       or exists (select 1 from jsonb_array_elements(x.answers) a where btrim(coalesce(a ->> 'label', '')) = '')
       or (coalesce(d.settings -> 'quiz' ->> 'mode', 'quiz') = 'quiz'
           and not exists (select 1 from jsonb_array_elements(x.answers) a where coalesce((a ->> 'correct')::boolean, false)))));
  if v_bad is not null then
    raise exception 'QUIZ_INVALID:%', v_bad using errcode = 'P0001';
  end if;
  select case when count(*) = 0 then null else jsonb_build_object(
      'mode', case when d.settings -> 'quiz' ->> 'mode' = 'survey' then 'survey' else 'quiz' end,
      'threshold', least(greatest(coalesce((d.settings -> 'quiz' ->> 'threshold')::int, 70), 0), 100),
      'attempts', least(greatest(coalesce((d.settings -> 'quiz' ->> 'attempts')::int, 3), 0), 5),
      'feedback', case when d.settings -> 'quiz' ->> 'feedback' = 'end' then 'end' else 'each' end,
      'shuffle', coalesce((d.settings -> 'quiz' ->> 'shuffle')::boolean, true),
      'required', coalesce((d.settings -> 'quiz' ->> 'required')::boolean, true),
      'questions', jsonb_agg(jsonb_build_object(
        'id', q.id::text, 'type', q.type, 'prompt', q.prompt, 'answers', q.answers,
        'explanation', q.explanation, 'stepId', q.step_id::text, 'points', q.points
      ) order by q.position, q.created_at)) end
  into v_quiz from public.quiz_questions q where q.demo_id = p_demo;

  -- F1 : liens publics désactivables par workspace (désactivés par défaut pour les nouveaux).
  -- Toute publication est publique tant que les modes restreints (F3) n'existent pas.
  if not ws.public_links_enabled then
    raise exception 'PUBLIC_DISABLED' using errcode = 'P0001';
  end if;
  -- F1 : avertissement RGPD confirmé à chaque publication publique (deux cases), journalisé
  if p_ack is null or not coalesce((p_ack ->> 'reviewed')::boolean, false)
     or not coalesce((p_ack ->> 'fictional')::boolean, false) then
    raise exception 'GDPR_ACK_REQUIRED' using errcode = 'P0001';
  end if;
  -- Bilan calculé côté serveur (zones floutées, détections laissées non floutées par étape)
  with st as (
    select row_number() over (order by s.position, s.created_at) as n, s.blurs, s.before_blurs, s.element_meta -> 'pii' as pii
    from public.live_steps() s where s.demo_id = p_demo
  )
  select jsonb_build_object(
    'by', (select auth.uid()),
    'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'reviewed', true,
    'fictional', true,
    'blurred', coalesce(sum(
      case when jsonb_typeof(st.blurs) = 'array' then jsonb_array_length(st.blurs) else 0 end
      -- L17 : zones floutées de la capture « Avant », comptées comme celles de l'étape
      + case when jsonb_typeof(st.before_blurs) = 'array' then jsonb_array_length(st.before_blurs) else 0 end
      + case when jsonb_typeof(st.pii) = 'array'
          then (select count(*) from jsonb_array_elements(st.pii) p where coalesce((p ->> 'blurred')::boolean, false))
          else 0 end), 0),
    'pendingSteps', coalesce(jsonb_agg(st.n order by st.n) filter (where jsonb_typeof(st.pii) = 'array'
      and exists (select 1 from jsonb_array_elements(st.pii) p where not coalesce((p ->> 'blurred')::boolean, false))), '[]'::jsonb))
  into v_ack from st;
  -- L25-09 : le bilan RGPD compte le jeu de données publié (lignes et colonnes liées)
  v_ack := v_ack || coalesce((select jsonb_build_object('dataset', jsonb_build_object(
      'rows', jsonb_array_length(ds.rows),
      'columns', (select count(*) from jsonb_array_elements_text(ds.columns) x(c)
                  where x.c = ds.link_column
                     or exists (select 1 from jsonb_array_elements(ds.bindings) b where b ->> 'column' = x.c))))
    from public.demo_datasets ds where ds.demo_id = p_demo), '{}'::jsonb);

  lead_forms := coalesce((lim ->> 'lead_forms')::boolean, false);

  select coalesce(max(number), 0) + 1 into v_number from public.demo_versions where demo_id = p_demo;

  -- Thème : thème choisi (ou défaut du workspace) + surcharges de la démo
  select coalesce(t.tokens, '{}'::jsonb) into v_theme from public.themes t
    where t.id = coalesce(d.theme_id, (select id from public.themes where workspace_id = d.workspace_id and is_default limit 1));
  v_theme := coalesce(v_theme, '{}'::jsonb) || coalesce(d.settings -> 'theme', '{}'::jsonb);
  v_theme := v_theme || jsonb_build_object(
    'showBranding', not coalesce((lim ->> 'remove_branding')::boolean, false) or coalesce((v_theme ->> 'showBranding')::boolean, true)
  );

  with s as (
    select st.*, row_number() over (order by st.position, st.created_at) - 1 as idx,
      case when st.image_path is not null
        then 'assets/' || st.id || '-' || md5(st.image_path || coalesce(nullif(st.blurs, '[]'::jsonb)::text, '')
               || coalesce(private.step_images(st.options)::text, '') || coalesce((st.options -> 'crop')::text, ''))
             || '.webp' end as pub_path,
      case when st.kind::text = 'before_after' and st.before_image_path is not null
        then 'assets/' || st.id || '-b-' || md5(st.before_image_path
               || coalesce(nullif(st.before_blurs, '[]'::jsonb)::text, '')) || '.webp' end as before_pub_path,
      case when st.kind::text = 'video' and st.video_path is not null
        then 'assets/' || st.id || '-v-' || md5(st.video_path)
             || case when st.video_path like '%.mp4' then '.mp4' else '.webm' end end as video_pub_path,
      case when st.kind::text = 'html' and st.html_path is not null
        then 'assets/' || st.id || '-h-' || md5(st.html_path) || '.html' end as html_pub_path,
      -- Sandbox v2 (étape 3c) : enregistrement vivant, publié seulement pour un Sandbox « live » d'un espace
      -- qui l'autorise
      case when st.kind::text = 'html' and st.html_path is not null and st.html_live_path is not null
             and d.kind = 'sandbox' and coalesce((d.sandbox ->> 'live')::boolean, false)
             and public.sandbox_live_allowed(d.workspace_id)
        then 'assets/' || st.id || '-l-' || md5(st.html_live_path) || '.json' end as live_pub_path,
      -- L25-01 : capture pleine page (animation de défilement), copiée comme l'image de l'étape
      case when st.image_path is not null and st.options #>> '{fullPage,path}' is not null
        then 'assets/' || st.id || '-p-' || md5(st.options #>> '{fullPage,path}') || '.webp' end as full_pub_path
    from public.live_steps() st where st.demo_id = p_demo
  )
  select
    jsonb_agg(jsonb_build_object(
      'id', s.id::text,
      'chapterId', s.chapter_id::text,
      'kind', s.kind,
      'image', case when s.pub_path is not null then jsonb_build_object(
        'url', s.pub_path, 'width', coalesce(s.image_width, 1280), 'height', coalesce(s.image_height, 800)) end,
      'snapshotUrl', null,
      'title', s.title,
      'body', s.body,
      'blurs', s.blurs,
      -- L17 : capture « Avant » et ses zones floutées (traitées comme blurs : incrustées à la publication)
      'beforeAfter', case when s.before_pub_path is not null then jsonb_build_object(
        'layout', coalesce(s.options #>> '{beforeAfter,layout}', 'side'),
        'labels', jsonb_build_object(
          'before', left(coalesce(s.options #>> '{beforeAfter,labels,before}', ''), 20),
          'after', left(coalesce(s.options #>> '{beforeAfter,labels,after}', ''), 20)),
        'notes', jsonb_build_object(
          'before', left(coalesce(s.options #>> '{beforeAfter,notes,before}', ''), 140),
          'after', left(coalesce(s.options #>> '{beforeAfter,notes,after}', ''), 140)),
        'before', jsonb_build_object('url', s.before_pub_path,
          'width', coalesce(s.before_image_width, 1280), 'height', coalesce(s.before_image_height, 800)),
        'beforeBlurs', s.before_blurs) end,
      -- F7 : vidéo de l'onglet (coupes, pauses-étapes, sous-titres) et image de chaque pause
      'video', case when s.video_pub_path is not null then jsonb_build_object(
        'url', s.video_pub_path,
        'durationMs', s.video_duration_ms,
        'cuts', coalesce(s.video -> 'cuts', '[]'::jsonb),
        'pauses', coalesce(s.video -> 'pauses', '[]'::jsonb),
        'captions', coalesce(s.video -> 'captions', '[]'::jsonb),
        'captionsDefault', coalesce((s.video ->> 'captionsDefault')::boolean, coalesce((s.video ->> 'hasVoice')::boolean, false)),
        'autoplayMuted', coalesce((s.video ->> 'autoplayMuted')::boolean, true),
        'hasVoice', coalesce((s.video ->> 'hasVoice')::boolean, false),
        'frames', coalesce((select jsonb_object_agg(f.key, 'assets/' || s.id || '-f-' || md5(f.value #>> '{}') || '.webp')
                            from jsonb_each(coalesce(s.video -> 'frames', '{}'::jsonb)) f), '{}'::jsonb)) end,
      -- A8 : page HTML capturée (servie en iframe srcdoc sandbox) et ses opérations. Les liens vers
      -- une étape absente de la démo sont retirés ; meta réduite à ce que le lecteur affiche.
      'html', case when s.html_pub_path is not null then jsonb_build_object(
        'url', s.html_pub_path,
        'ops', coalesce((select jsonb_agg(e.op order by e.ord) from jsonb_array_elements(s.html_ops) with ordinality as e(op, ord)
                         where e.op ->> 'op' <> 'link' or exists (
                           select 1 from public.live_steps() t where t.demo_id = p_demo and t.id::text = e.op ->> 'value')), '[]'::jsonb),
        'title', left(coalesce(s.html_meta ->> 'title', ''), 200),
        'viewport', s.html_meta -> 'viewport',
        -- Liens de la page résolus vers une autre page de la démo (même adresse au sens de
        -- html_link_key : route en ancre gardée, autre fragment et barre finale ignorés) : liaison
        -- automatique du Sandbox. Un lien vers l'adresse de sa propre page n'est jamais relié à une
        -- autre page de même adresse. Aucune adresse n'est publiée.
        'links', coalesce((select jsonb_agg(jsonb_build_object('sel', l ->> 'sel', 'step', t.id::text))
                           from jsonb_array_elements(coalesce(s.html_meta -> 'links', '[]'::jsonb)) l
                           join lateral (select t.id from public.live_steps() t
                                         where t.demo_id = p_demo and t.kind::text = 'html' and t.id <> s.id
                                           and public.html_link_key(l ->> 'href') <> public.html_link_key(s.html_meta ->> 'url')
                                           and public.html_link_key(t.html_meta ->> 'url') = public.html_link_key(l ->> 'href')
                                         order by t.position, t.created_at limit 1) t on true), '[]'::jsonb),
        -- Sandbox v2 : enregistrement rejouable et scripts gardés (choix de l'auteur, modifiable sans recapture)
        'live', case when s.live_pub_path is not null then jsonb_build_object(
          'url', s.live_pub_path,
          'keep', coalesce((select jsonb_agg(x ->> 'id') from jsonb_array_elements(coalesce(s.html_meta #> '{live,scripts}', '[]'::jsonb)) x
                            where (x ->> 'keep')::boolean), '[]'::jsonb)) end) end,
      'zoom', s.zoom,
      'cta', s.cta,
      -- L25-01 : le chemin de stockage de la page entière n'est jamais publié, seulement sa copie
      -- Images ajoutées : incrustées dans la copie publiée ; seuls la place et le texte alternatif sont publiés
      'options', (s.options - 'beforeAfter' - 'fullPage' - 'images')
        || case when s.pub_path is not null and private.step_images(s.options) is not null then jsonb_build_object(
             'images', (select coalesce(jsonb_agg(jsonb_build_object(
                          'x', i -> 'x', 'y', i -> 'y', 'w', i -> 'w', 'h', i -> 'h',
                          'alt', left(coalesce(i ->> 'alt', ''), 300)) order by o), '[]'::jsonb)
                        from jsonb_array_elements(private.step_images(s.options)) with ordinality as e(i, o)
                        where coalesce(i ->> 'decorative', 'false') <> 'true' and btrim(coalesce(i ->> 'alt', '')) <> ''))
           else '{}'::jsonb end
        || case when s.full_pub_path is not null then jsonb_build_object('fullPage', jsonb_build_object(
             'url', s.full_pub_path,
             'width', (s.options #>> '{fullPage,width}')::int,
             'height', (s.options #>> '{fullPage,height}')::int,
             'top', (s.options #>> '{fullPage,top}')::int,
             'viewportHeight', (s.options #>> '{fullPage,viewportHeight}')::int)) else '{}'::jsonb end,
      'gateFormId', case when lead_forms then s.gate_form_id::text end,
      'hotspots', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', h.id::text, 'x', h.x, 'y', h.y, 'w', h.w, 'h', h.h,
          'title', h.title, 'body', h.body, 'placement', h.placement,
          'action', h.action, 'cta', h.cta, 'pulse', h.pulse,
          -- A8 guide du Sandbox : ancrage par sélecteur sur une page HTML (rect de secours sinon)
          'sel', h.sel,
          -- mode Spotlight réglé pour toute la démo : il s'impose à chaque hotspot
          'style', case when d.settings ->> 'mode' = 'spotlight' then 'spotlight' else h.style end
        ) order by h.position, h.created_at)
        from public.hotspots h where h.step_id = s.id), '[]'::jsonb)
    ) order by s.idx),
    coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('from', s.image_path, 'to', p_demo::text || '/' || s.pub_path,
                                                            'images', private.step_images(s.options))))
      filter (where s.pub_path is not null), '[]'::jsonb)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.before_image_path, 'to', p_demo::text || '/' || s.before_pub_path))
      filter (where s.before_pub_path is not null), '[]'::jsonb)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.options #>> '{fullPage,path}', 'to', p_demo::text || '/' || s.full_pub_path))
      filter (where s.full_pub_path is not null), '[]'::jsonb)
    -- F7 : la vidéo (bucket videos, copiée telle quelle) et les images des pauses (bucket captures)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.video_path, 'to', p_demo::text || '/' || s.video_pub_path,
                                             'bucket', 'videos'))
      filter (where s.video_pub_path is not null), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('from', f.value #>> '{}',
                    'to', p_demo::text || '/assets/' || s2.id || '-f-' || md5(f.value #>> '{}') || '.webp'))
                 from public.live_steps() s2, jsonb_each(coalesce(s2.video -> 'frames', '{}'::jsonb)) f
                 where s2.demo_id = p_demo and s2.kind::text = 'video' and s2.video_path is not null), '[]'::jsonb)
    -- A8 : page HTML (bucket html, copiée telle quelle)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.html_path, 'to', p_demo::text || '/' || s.html_pub_path,
                                             'bucket', 'html'))
      filter (where s.html_pub_path is not null), '[]'::jsonb)
    -- Sandbox v2 : enregistrement vivant (bucket html_live, copié tel quel)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.html_live_path, 'to', p_demo::text || '/' || s.live_pub_path,
                                             'bucket', 'html_live'))
      filter (where s.live_pub_path is not null), '[]'::jsonb)
  into v_steps, v_copies
  from s;

  if lead_forms then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id::text, 'title', f.title, 'description', f.description, 'submitLabel', f.submit_label,
      'fields', f.fields, 'consentText', f.consent_text, 'skippable', f.skippable)), '[]'::jsonb)
    into v_forms from public.forms f where f.demo_id = p_demo;
  else
    v_forms := '[]'::jsonb;
  end if;

  -- L17 : glossaire (termes présents dans la démo), null si le soulignement est désactivé
  if coalesce((ws.settings #>> '{glossary,underline}')::boolean, true)
     and coalesce((d.settings ->> 'glossary')::boolean, true) then
    select coalesce(jsonb_agg(jsonb_build_object(
        'term', g.term, 'oldTerm', g.old_term, 'definition', g.definition, 'forms', to_jsonb(g.forms))
        order by g.term), '[]'::jsonb)
      into v_glossary
    from public.glossary_terms g
    where g.workspace_id = d.workspace_id
      and public.glossary_in_text(public.demo_text(p_demo), g.term, g.forms);
  end if;

  -- L18 : test A/B en cours (variante B rendue par le lecteur comme la bulle A)
  select jsonb_build_object('testId', t.id::text, 'hotspotId', t.hotspot_id::text, 'splitB', t.split_b,
      'b', jsonb_build_object('title', coalesce(t.variant_b ->> 'title', ''), 'body', coalesce(t.variant_b ->> 'body', ''),
                              'cta', case when jsonb_typeof(t.variant_b -> 'cta') = 'object' then t.variant_b -> 'cta' end))
    into v_ab
  from public.ab_tests t
  where t.demo_id = p_demo and t.status = 'running'
    and exists (select 1 from public.hotspots h where h.id = t.hotspot_id);

  -- L25-09 : jeu de données publié réduit aux colonnes liées (et à la colonne de correspondance)
  select case when ds.id is null then null else jsonb_build_object(
      'columns', coalesce((select jsonb_agg(x.c order by x.o) from jsonb_array_elements_text(ds.columns) with ordinality x(c, o)
                           where x.c = ds.link_column
                              or exists (select 1 from jsonb_array_elements(ds.bindings) b where b ->> 'column' = x.c)), '[]'::jsonb),
      'rows', coalesce((select jsonb_agg((select jsonb_agg(r -> (x.o::int - 1) order by x.o)
                                          from jsonb_array_elements_text(ds.columns) with ordinality x(c, o)
                                          where x.c = ds.link_column
                                             or exists (select 1 from jsonb_array_elements(ds.bindings) b where b ->> 'column' = x.c)))
                        from jsonb_array_elements(ds.rows) r), '[]'::jsonb),
      'bindings', ds.bindings, 'rowMode', ds.row_mode, 'linkColumn', ds.link_column) end
    into v_dataset
  from (select 1) one left join public.demo_datasets ds on ds.demo_id = p_demo;

  v_manifest := jsonb_build_object(
    'schemaVersion', 1,
    'demoId', p_demo::text,
    'versionId', v_id::text,
    'workspaceId', d.workspace_id::text,
    -- PLY-01 : nom du workspace (en-tête du lecteur, « Données traitées par … »)
    'workspaceName', left(coalesce(ws.name, ''), 120),
    'title', d.title,
    -- F7 : démo capturée au format mobile (cadre téléphone, feuille du bas, « Touchez »)
    'device', d.device,
    'viewport', d.viewport,
    -- A8 : démo guidée ou Sandbox (navigation libre entre pages HTML reliées)
    'kind', d.kind,
    'sandbox', case when d.kind = 'sandbox' then jsonb_build_object(
      'start', coalesce(
        (select t.id::text from public.live_steps() t where t.demo_id = p_demo and t.id::text = d.sandbox ->> 'start'),
        (select t.id::text from public.live_steps() t where t.demo_id = p_demo order by t.position, t.created_at limit 1)),
      'autoLink', coalesce((d.sandbox ->> 'autoLink')::boolean, true),
      'unlinked', coalesce(d.sandbox ->> 'unlinked', 'toast'),
      'guide', coalesce((d.sandbox ->> 'guide')::boolean, false),
      'keyPages', coalesce((select jsonb_agg(k) from jsonb_array_elements_text(coalesce(d.sandbox -> 'keyPages', '[]'::jsonb)) k
                            where exists (select 1 from public.live_steps() t where t.demo_id = p_demo and t.id::text = k)), '[]'::jsonb),
      -- A8 : étapes du guide dont la page et la bulle existent encore, dans l'ordre, 30 au plus
      'guideSteps', coalesce((select jsonb_agg(jsonb_build_object('page', g ->> 'page', 'hotspot', g ->> 'hotspot',
                                'advance', coalesce(g ->> 'advance', 'click')) order by o)
                              from jsonb_array_elements(coalesce(d.sandbox -> 'guideSteps', '[]'::jsonb)) with ordinality x(g, o)
                              where o <= 30 and exists (select 1 from public.hotspots h join public.live_steps() t on t.id = h.step_id
                                where t.demo_id = p_demo and t.id::text = g ->> 'page' and h.id::text = g ->> 'hotspot')),
                             '[]'::jsonb)) end,
    'locale', coalesce(d.settings ->> 'locale', 'fr'),
    'publishedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'theme', v_theme,
    -- L46 : valeur fixe de l'espace (sinon celle du lien ou du CSV), à défaut le repli saisi
    'variables', coalesce((select jsonb_agg(jsonb_build_object('key', v.key, 'label', v.label,
                                                               'default', coalesce(nullif(v.value, ''), v.default_value)))
                           from public.variables v where v.workspace_id = d.workspace_id), '[]'::jsonb),
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('id', c.id::text, 'title', c.title) order by c.position)
                          from public.chapters c where c.demo_id = p_demo), '[]'::jsonb),
    'steps', v_steps,
    'forms', v_forms,
    'allowedEmbedOrigins', coalesce(d.settings -> 'allowedEmbedOrigins', '[]'::jsonb),
    -- P6 : bouton d'action du client affiché en permanence dans le player (ex. « Réserver une démo »)
    'cta', case when jsonb_typeof(d.settings -> 'cta') = 'object' and d.settings -> 'cta' ? 'url' then d.settings -> 'cta' end,
    -- P13 : lien « Confidentialité » du workspace sous les formulaires de lead (https uniquement)
    'privacyUrl', case when (ws.settings ->> 'privacyUrl') ~ '^https://[^\s]+$' then ws.settings ->> 'privacyUrl' end,
    -- F1 : checklist de progression et lecture automatique (réglages de la démo)
    'checklist', case when jsonb_typeof(d.settings -> 'checklist') = 'object'
                       and coalesce((d.settings -> 'checklist' ->> 'enabled')::boolean, false)
                  then jsonb_build_object(
                    'title', left(coalesce(d.settings -> 'checklist' ->> 'title', ''), 80),
                    'position', case when d.settings -> 'checklist' ->> 'position' in ('left', 'right', 'collapsed')
                                     then d.settings -> 'checklist' ->> 'position' else 'right' end)
                  end,
    'autoplay', case when jsonb_typeof(d.settings -> 'autoplay') = 'object'
                      and coalesce((d.settings -> 'autoplay' ->> 'enabled')::boolean, false)
                 then jsonb_build_object('enabled', true,
                        'delayMs', least(greatest(coalesce((d.settings -> 'autoplay' ->> 'delayMs')::int, 4000), 1500), 30000))
                 end,
    -- F2 : quiz de validation (ou sondage) après la dernière étape
    'quiz', v_quiz,
    'glossary', v_glossary,
    'ab', v_ab,
    -- L25-09 : jeu de données (colonnes liées seulement, contrôlé à l'écriture)
    'dataset', v_dataset,
    'trackUrl', null
  );

  insert into public.demo_versions (id, demo_id, workspace_id, number, manifest, published_by, public_ack)
  values (v_id, p_demo, d.workspace_id, v_number, v_manifest, (select auth.uid()), v_ack);

  return jsonb_build_object('versionId', v_id, 'number', v_number, 'manifest', v_manifest, 'copies', v_copies);
end $function$;

-- public.editor_load : dernière définition (20261123230000_chargement_groupe.sql), lectures des étapes par live_steps()
create or replace function public.editor_load(p_demo uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_d public.demos;
begin
  select * into v_d from public.demos where id = p_demo;
  if v_d.id is null or not public.has_role(v_d.workspace_id, 'viewer') or not public.demo_visible(p_demo) then
    return null;
  end if;
  return jsonb_build_object(
    'demo', to_jsonb(v_d),
    'steps', coalesce((select jsonb_agg(to_jsonb(x_step) order by x_step.position, x_step.created_at)
                         from public.live_steps() x_step where x_step.demo_id = p_demo), '[]'::jsonb),
    'hotspots', coalesce((select jsonb_agg(to_jsonb(x_hs) order by x_hs.position, x_hs.created_at)
                            from public.hotspots x_hs where x_hs.demo_id = p_demo
                              and x_hs.step_id in (select ls.id from public.live_steps() ls where ls.demo_id = p_demo)), '[]'::jsonb),
    'chapters', coalesce((select jsonb_agg(to_jsonb(x_ch) order by x_ch.position)
                            from public.chapters x_ch where x_ch.demo_id = p_demo), '[]'::jsonb),
    'forms', coalesce((select jsonb_agg(to_jsonb(x_form) order by x_form.created_at)
                         from public.forms x_form where x_form.demo_id = p_demo), '[]'::jsonb),
    'variables', coalesce((select jsonb_agg(to_jsonb(x_var) order by x_var.key)
                             from public.variables x_var where x_var.workspace_id = v_d.workspace_id), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(to_jsonb(x_q) order by x_q.position, x_q.created_at)
                             from public.quiz_questions x_q where x_q.demo_id = p_demo), '[]'::jsonb)
  );
end $$;

-- public.duplicate_demo : dernière définition (20261122100000_acces_dossiers.sql), lectures des étapes par live_steps()
CREATE OR REPLACE FUNCTION public.duplicate_demo(p_demo uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.demos;
  v_new uuid := gen_random_uuid();
begin
  select * into d from public.demos where id = p_demo and public.folder_visible(workspace_id, folder_id) and deleted_at is null;
  if d.id is null or not public.has_role(d.workspace_id, 'editor') then raise exception 'Accès refusé' using errcode = '42501'; end if;

  insert into public.demos (id, workspace_id, folder_id, title, theme_id, settings, cover_path, created_by)
  values (v_new, d.workspace_id, d.folder_id, left(d.title || ' (copie)', 160), d.theme_id, d.settings, d.cover_path, (select auth.uid()));

  drop table if exists pg_temp._map;
  create temp table _map (old_id uuid primary key, new_id uuid not null) on commit drop;

  insert into _map select id, gen_random_uuid() from public.chapters where demo_id = p_demo;
  insert into public.chapters (id, demo_id, workspace_id, title, position)
    select m.new_id, v_new, d.workspace_id, c.title, c.position from public.chapters c join _map m on m.old_id = c.id;

  insert into _map select id, gen_random_uuid() from public.forms where demo_id = p_demo;
  insert into public.forms (id, workspace_id, demo_id, title, description, submit_label, fields, consent_text, skippable)
    select m.new_id, f.workspace_id, v_new, f.title, f.description, f.submit_label, f.fields, f.consent_text, f.skippable
    from public.forms f join _map m on m.old_id = f.id;

  insert into _map select id, gen_random_uuid() from public.live_steps() where demo_id = p_demo;
  insert into public.steps (id, demo_id, workspace_id, position, chapter_id, kind, image_path, image_width, image_height,
                            snapshot_path, title, body, zoom, blurs, gate_form_id, cta, page_url, page_title, element_meta, options,
                            before_image_path, before_image_width, before_image_height, before_blurs)
    select m.new_id, v_new, d.workspace_id, s.position, mc.new_id, s.kind, s.image_path, s.image_width, s.image_height,
           s.snapshot_path, s.title, s.body, s.zoom, s.blurs, mf.new_id, s.cta, s.page_url, s.page_title, s.element_meta,
           -- les choix de parcours (F1) pointent vers les nouvelles étapes et les nouveaux chapitres
           case when jsonb_typeof(s.options -> 'choices') = 'array' then jsonb_set(s.options, '{choices}', coalesce((
             select jsonb_agg(case
               when c -> 'action' ->> 'type' = 'goto' then jsonb_set(c, '{action,stepId}', to_jsonb(coalesce(
                 (select g.new_id::text from _map g where g.old_id::text = c -> 'action' ->> 'stepId'), c -> 'action' ->> 'stepId')))
               when c -> 'action' ->> 'type' = 'chapter' then jsonb_set(c, '{action,chapterId}', to_jsonb(coalesce(
                 (select g.new_id::text from _map g where g.old_id::text = c -> 'action' ->> 'chapterId'), c -> 'action' ->> 'chapterId')))
               else c end order by ord)
             from jsonb_array_elements(s.options -> 'choices') with ordinality as x(c, ord)), '[]'::jsonb))
           else s.options end,
           -- L17 : capture « Avant » (même fichier, comme image_path)
           s.before_image_path, s.before_image_width, s.before_image_height, s.before_blurs
    from public.live_steps() s join _map m on m.old_id = s.id
    left join _map mc on mc.old_id = s.chapter_id
    left join _map mf on mf.old_id = s.gate_form_id;

  -- L17 : origine « Étape n » d'une capture Avant / Après : vers la nouvelle étape
  update public.steps ns set options = jsonb_set(ns.options, array['beforeAfter', 'sources', k, 'stepId'], to_jsonb(g.new_id::text))
    from (values ('before'), ('after')) as side(k), _map g
    where ns.demo_id = v_new and ns.options #>> array['beforeAfter', 'sources', side.k, 'kind'] = 'step'
      and g.old_id::text = ns.options #>> array['beforeAfter', 'sources', side.k, 'stepId'];

  insert into public.hotspots (step_id, demo_id, workspace_id, x, y, w, h, title, body, placement, action, cta, pulse, position, style)
    select m.new_id, v_new, d.workspace_id, h.x, h.y, h.w, h.h, h.title, h.body, h.placement,
           -- les cibles "goto" pointent vers les nouvelles étapes
           case when h.action ->> 'type' = 'goto'
             then jsonb_build_object('type', 'goto', 'stepId', coalesce((select g.new_id::text from _map g where g.old_id::text = h.action ->> 'stepId'), h.action ->> 'stepId'))
             else h.action end,
           h.cta, h.pulse, h.position, h.style
    from public.hotspots h join _map m on m.old_id = h.step_id;

  -- F2 : questions du quiz, étapes liées remappées
  insert into public.quiz_questions (demo_id, workspace_id, position, type, prompt, answers, explanation, step_id, points)
    select v_new, d.workspace_id, q.position, q.type, q.prompt, q.answers, q.explanation, ms.new_id, q.points
    from public.quiz_questions q left join _map ms on ms.old_id = q.step_id
    where q.demo_id = p_demo;

  return v_new;
end $function$;

-- public.save_demo_as_template : dernière définition (20261122100000_acces_dossiers.sql), lectures des étapes par live_steps()
CREATE OR REPLACE FUNCTION public.save_demo_as_template(p_demo uuid, p_name text, p_description text, p_category text, p_with_captures boolean, p_ack boolean DEFAULT NULL::boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.demos;
  v_id uuid;
  v_struct jsonb;
begin
  select * into d from public.demos where id = p_demo and public.folder_visible(workspace_id, folder_id) and deleted_at is null;
  if d.id is null or not public.has_role(d.workspace_id, 'editor') then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'NAME_INVALID'; end if;
  -- Bilan RGPD : un modèle avec captures exige la même confirmation qu'une publication
  if coalesce(p_with_captures, false) and not coalesce(p_ack, false) then
    raise exception 'GDPR_ACK_REQUIRED' using errcode = 'P0001';
  end if;

  with st as (
    select s.*, (row_number() over (order by s.position, s.created_at) - 1)::int as idx
    from public.live_steps() s where s.demo_id = p_demo
  ), steps_json as (
    select st.chapter_id, st.idx, jsonb_strip_nulls(jsonb_build_object(
      'type', case when st.kind = 'text' and st.options ->> 'display' = 'popup' then 'popup'
                   when st.kind = 'text' then 'texte'
                   when st.options -> 'animation' ->> 'type' = 'typing' then 'saisie'
                   else 'bulle' end,
      'title', st.title,
      'body', st.body,
      'cta', st.cta,
      'options', case when p_with_captures then st.options - 'choices' - 'rules' - 'rulesElse' - 'branch' - 'beforeAfter'
                      else st.options - 'choices' - 'rules' - 'rulesElse' - 'branch' - 'beforeAfter' - 'tab' - 'tabCaptured'
                           - 'crop' - 'fullPage' end,
      'image', case when p_with_captures and st.image_path is not null then jsonb_build_object(
                 'path', st.image_path, 'width', st.image_width, 'height', st.image_height, 'blurs', st.blurs) end,
      'capture', case when st.kind = 'text' then null else true end,
      'hotspots', (select coalesce(jsonb_agg(jsonb_build_object(
                     'x', h.x, 'y', h.y, 'w', h.w, 'h', h.h, 'title', h.title, 'body', h.body,
                     'placement', h.placement, 'pulse', h.pulse, 'style', h.style, 'cta', h.cta,
                     'action', case when h.action ->> 'type' = 'goto' then jsonb_build_object('type', 'goto',
                                 'stepIndex', (select t.idx from st t where t.id::text = h.action ->> 'stepId'))
                               else h.action end) order by h.position), '[]'::jsonb)
                   from public.hotspots h where h.step_id = st.id)
    )) as j
    from st
  ), chapters_json as (
    select c.position, jsonb_build_object('title', c.title, 'steps',
      coalesce((select jsonb_agg(sj.j order by sj.idx) from steps_json sj where sj.chapter_id = c.id), '[]'::jsonb)) as j
    from public.chapters c where c.demo_id = p_demo
  )
  select jsonb_build_object(
    'settings', coalesce(d.settings, '{}'::jsonb) - 'variables' - 'allowedEmbedOrigins',
    'themeId', d.theme_id,
    'chapters',
      case when exists (select 1 from steps_json where chapter_id is null)
        then jsonb_build_array(jsonb_build_object('title', '', 'steps',
               (select jsonb_agg(sj.j order by sj.idx) from steps_json sj where sj.chapter_id is null)))
        else '[]'::jsonb end
      || coalesce((select jsonb_agg(cj.j order by cj.position) from chapters_json cj), '[]'::jsonb),
    'quiz', coalesce((select jsonb_agg(jsonb_build_object('type', q.type, 'prompt', q.prompt, 'answers', q.answers,
                        'explanation', q.explanation, 'points', q.points) order by q.position)
                      from public.quiz_questions q where q.demo_id = p_demo), '[]'::jsonb)
  ) into v_struct;

  insert into public.demo_templates (workspace_id, name, description, category, icon, structure, with_captures, created_by)
  values (d.workspace_id, btrim(p_name), left(coalesce(p_description, ''), 200), p_category, 'layout-template',
          v_struct, coalesce(p_with_captures, false), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $function$;

-- public.demo_step_counts : dernière définition (20261201090000_type_video.sql), lectures des étapes par live_steps()
create or replace function public.demo_step_counts(p_ws uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(
           jsonb_object_agg(s.demo_id, jsonb_build_object('n', s.n, 'html', s.html, 'video', s.video)),
           '{}'::jsonb)
    from (select st.demo_id,
                 count(*) as n,
                 count(*) filter (where st.kind = 'html') as html,
                 count(*) filter (where st.kind = 'video') as video
            from public.live_steps() st
            join public.demos d on d.id = st.demo_id
           where d.workspace_id = p_ws and d.deleted_at is null
           group by st.demo_id) s;
$$;

-- public.dashboard_home : dernière définition (20261125160000_types_contenu.sql), lectures des étapes par live_steps()
create or replace function public.dashboard_home(p_ws uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hidden uuid[];
  v_ids uuid[];
  v_now timestamptz := now();
begin
  if not public.has_role(p_ws, 'viewer') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_hidden := coalesce(public.my_hidden_folders(), '{}'::uuid[]);
  select coalesce(array_agg(d.id), '{}'::uuid[]) into v_ids
    from public.demos d
   where d.workspace_id = p_ws and d.deleted_at is null
     and (d.folder_id is null or not (d.folder_id = any (v_hidden)));
  return jsonb_build_object(
    'demos', coalesce((select jsonb_agg(to_jsonb(x_demo) order by x_demo.updated_at desc)
                         from public.demos x_demo where x_demo.id = any (v_ids)), '[]'::jsonb),
    'folders', coalesce((select jsonb_agg(to_jsonb(x_folder) order by x_folder.name)
                           from public.folders x_folder
                          where x_folder.workspace_id = p_ws and not (x_folder.id = any (v_hidden))), '[]'::jsonb),
    'overview', coalesce((select jsonb_agg(to_jsonb(x_ov)) from public.workspace_overview(p_ws, 30) x_ov), '[]'::jsonb),
    'kpis', jsonb_build_object(
      'cur', public.workspace_kpis(p_ws, v_now - interval '30 days', v_now),
      'prev', public.workspace_kpis(p_ws, v_now - interval '60 days', v_now - interval '30 days')),
    'locked', coalesce((select jsonb_agg(a.demo_id) from public.demo_access a
                         where a.workspace_id = p_ws and a.locked_by_rules and a.demo_id = any (v_ids)), '[]'::jsonb),
    'hidden', coalesce((select jsonb_object_agg(f.id, coalesce(public.folder_hidden_count(f.id), 0))
                          from public.folders f
                         where f.workspace_id = p_ws and f.restricted and not (f.id = any (v_hidden))), '{}'::jsonb),
    'stepCounts', coalesce((select jsonb_object_agg(s.demo_id, s.n)
                              from (select st.demo_id, count(*) as n from public.live_steps() st
                                     where st.demo_id = any (v_ids) group by st.demo_id) s), '{}'::jsonb),
    -- L48-G : étapes HTML par démo (type de contenu : « Démo HTML » si plus de la moitié des étapes)
    'htmlCounts', coalesce((select jsonb_object_agg(s.demo_id, s.n)
                              from (select st.demo_id, count(*) as n from public.live_steps() st
                                     where st.demo_id = any (v_ids) and st.kind = 'html' group by st.demo_id) s),
                           '{}'::jsonb),
    'publishedAt', coalesce((select jsonb_object_agg(d.id, v.published_at)
                               from public.demos d join public.demo_versions v on v.id = d.current_version_id
                              where d.id = any (v_ids) and d.status = 'published' and v.published_at is not null),
                            '{}'::jsonb),
    -- Couverture : image de la première étape qui en a une (chemin du bucket captures, signé côté client)
    'covers', coalesce((select jsonb_object_agg(x.demo_id, x.image_path)
                          from (select distinct on (st.demo_id) st.demo_id, st.image_path from public.live_steps() st
                                 where st.demo_id = any (v_ids) and st.image_path is not null
                                 order by st.demo_id, st.position, st.created_at) x), '{}'::jsonb),
    'shareRulesPlan', coalesce((select (p.limits ->> 'share_rules')::boolean
                                  from public.workspaces w join public.plans p on p.code = w.plan_code
                                 where w.id = p_ws), false),
    'memberCount', (select count(*) from public.members m where m.workspace_id = p_ws),
    -- L32 (squelettes) : état de la prise en main, pour réserver sa carte seulement si elle sera affichée
    -- (éditeurs et plus, comme workspace_onboarding ; null pour un lecteur)
    'onboarding', case when public.has_role(p_ws, 'editor') then public.workspace_onboarding(p_ws) end
  );
end $$;

-- public.demo_text : dernière définition (20261119110100_formation_plus.sql), lectures des étapes par live_steps()
create or replace function public.demo_text(p_demo uuid)
returns text language sql stable security definer set search_path = '' as $$
  select ' ' || public.glossary_fold(concat_ws(' ',
    (select string_agg(concat_ws(' ', s.title, s.body, s.options #>> '{beforeAfter,notes,before}',
                                 s.options #>> '{beforeAfter,notes,after}'), ' ')
       from public.live_steps() s where s.demo_id = p_demo),
    (select string_agg(concat_ws(' ', h.title, h.body), ' ') from public.hotspots h where h.demo_id = p_demo))) || ' '
$$;

-- public.enforce_step_limit : dernière définition (20261117130000_core_schema.sql), lectures des étapes par live_steps()
create or replace function public.enforce_step_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  select count(*) into n from public.live_steps() where demo_id = new.demo_id;
  if public.limit_reached(new.workspace_id, 'steps_per_demo', n) then
    raise exception 'PLAN_LIMIT:steps_per_demo' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- private.remote_payload : dernière définition (20261120100000_presentateur_complet.sql), lectures des étapes par live_steps()
create or replace function private.remote_payload(r public.present_remotes)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', d.title,
    'notes', d.presenter_notes,
    'steps', coalesce((select jsonb_agg(jsonb_build_object('title', s.title, 'notes', s.presenter_notes) order by s.position)
                       from public.live_steps() s where s.demo_id = d.id), '[]'::jsonb))
  from public.demos d where d.id = r.demo_id and d.deleted_at is null;
$$;
