-- D20 (décision du propriétaire du 12/12, spec d20-premiere-demo-domaine.md 4187021a, accord du chef) : la première
-- démo d'un espace est d'office en accès « Par domaine e-mail », publiable sans les deux cases.
--  * Trigger AFTER INSERT sur demos : si l'espace n'a jamais eu de version publiée (une démo dépubliée compte), que le
--    domaine de l'adresse de l'auteur (auth.users) n'est pas une messagerie grand public (mail_domain_ok) et que les
--    règles de partage autorisent 'domain', l'accès de la démo est posé : mode 'domain', ce seul domaine. Une démo
--    qui a déjà un accès n'est pas touchée. Pas de rattrapage des démos existantes.
--  * my_mail_is_public() : la personne connectée a-t-elle une adresse de messagerie grand public (oui ou non) ;
--    la liste reste dans mail_domain_ok.
--  * publish_demo : redéfinie à l'identique de 20261208100000_html_vivant_d16.sql (dernière définition), sauf :
--    en mode 'domain', ni PUBLIC_DISABLED ni les deux cases ; le journal note { mode, domains } au lieu de
--    reviewed / fictional. Les autres modes sont inchangés.
--  * demo_gate (dernière définition : 20261125090000_acces_email.sql) et access_email_reserve (dernière définition :
--    20261202200000_acces_invitation_message.sql) : redéfinies à l'identique, sauf que « liens publics désactivés »
--    ne ferme plus une démo en mode 'domain' (avec au moins un domaine). L'adresse reste toujours vérifiée par e-mail ;
--    le domaine est comparé tel quel, en minuscules, sans sous-domaine (comportement existant). Accord du chef.
-- Idempotent.

-- ===== Première démo : accès par domaine =====
create or replace function private.demo_first_domain()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_dom text;
begin
  if new.created_by is null then return new; end if;
  -- Une démo dépubliée garde ses versions : l'espace a déjà publié
  if exists (select 1 from public.demo_versions where workspace_id = new.workspace_id) then return new; end if;
  if exists (select 1 from public.demo_access where demo_id = new.id) then return new; end if;
  select split_part(lower(coalesce(u.email, '')), '@', 2) into v_dom from auth.users u where u.id = new.created_by;
  if coalesce(v_dom, '') = '' or not public.mail_domain_ok(v_dom) then return new; end if;
  if not ('domain' = any ((public.share_rules_of(new.workspace_id)).modes)) then return new; end if;
  insert into public.demo_access (demo_id, workspace_id, mode, domains, updated_by)
  values (new.id, new.workspace_id, 'domain', array[v_dom], new.created_by)
  on conflict (demo_id) do nothing;
  return new;
end $$;
revoke all on function private.demo_first_domain() from public, anon, authenticated;

drop trigger if exists demos_first_domain on public.demos;
create trigger demos_first_domain after insert on public.demos
  for each row execute function private.demo_first_domain();

-- ===== Messagerie grand public de la personne connectée =====
create or replace function public.my_mail_is_public()
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.mail_domain_ok(split_part(lower(coalesce(u.email, '')), '@', 2))
    from auth.users u where u.id = (select auth.uid());
$$;
revoke all on function public.my_mail_is_public() from public, anon;
grant execute on function public.my_mail_is_public() to authenticated;

-- ===== Publication =====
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
  -- D20 : accès de la démo ; en mode domaine, la démo n'est pas publique
  v_access public.demo_access;
  v_domain boolean;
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

  -- D20 : une démo en accès « Par domaine e-mail » n'est pas publique : ni le réglage des liens publics de
  -- l'espace ni les deux cases ne s'appliquent ; le journal note le mode et les domaines
  select * into v_access from public.demo_access where demo_id = p_demo;
  v_domain := coalesce(v_access.mode = 'domain' and cardinality(v_access.domains) > 0, false);
  -- F1 : liens publics désactivables par workspace (désactivés par défaut pour les nouveaux)
  if not ws.public_links_enabled and not v_domain then
    raise exception 'PUBLIC_DISABLED' using errcode = 'P0001';
  end if;
  -- F1 : avertissement RGPD confirmé à chaque publication publique (deux cases), journalisé
  if not v_domain and (p_ack is null or not coalesce((p_ack ->> 'reviewed')::boolean, false)
     or not coalesce((p_ack ->> 'fictional')::boolean, false)) then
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
  -- D20 : en mode domaine, aucune case n'a été cochée : le journal ne le prétend pas
  if v_domain then
    v_ack := (v_ack - 'reviewed' - 'fictional')
      || jsonb_build_object('mode', 'domain', 'domains', to_jsonb(v_access.domains));
  end if;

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
      -- VIDEO-ZOOM-01 §1 : webcam enregistrée à part, composée à la lecture
      case when st.kind::text = 'video' and st.video_path is not null and st.webcam_path is not null
        then 'assets/' || st.id || '-w-' || md5(st.webcam_path) || '.webm' end as webcam_pub_path,
      case when st.kind::text = 'html' and st.html_path is not null
        then 'assets/' || st.id || '-h-' || md5(st.html_path) || '.html' end as html_pub_path,
      -- D16 : enregistrement vivant publié pour toute étape HTML qui en a un, démo guidée comprise
      case when st.kind::text = 'html' and st.html_path is not null and st.html_live_path is not null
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
        -- VIDEO-ZOOM-01 §2 : piste son (son de l'onglet ou micro) ; une ancienne vidéo avec voix en a une
        'hasSound', coalesce((s.video ->> 'hasSound')::boolean, coalesce((s.video ->> 'hasVoice')::boolean, false)),
        -- VIDEO-ZOOM-01 §1 : bulle webcam (fichier à part) et ses réglages ; sans fichier, pas de bulle
        'webcam', case when s.webcam_pub_path is not null then jsonb_build_object(
          'url', s.webcam_pub_path,
          'show', coalesce((s.video -> 'webcam' ->> 'show')::boolean, true),
          'pos', coalesce(s.video -> 'webcam' ->> 'pos', 'br'),
          'size', coalesce(s.video -> 'webcam' ->> 'size', 'm')) end,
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
        -- D16 : enregistrement rejouable ; tous ses scripts s'exécutent à la lecture
        'live', case when s.live_pub_path is not null then jsonb_build_object('url', s.live_pub_path) end) end,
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
    -- VIDEO-ZOOM-01 §1 : la webcam (bucket videos, copiée telle quelle)
    || coalesce(jsonb_agg(jsonb_build_object('from', s.webcam_path, 'to', p_demo::text || '/' || s.webcam_pub_path,
                                             'bucket', 'videos'))
      filter (where s.webcam_pub_path is not null), '[]'::jsonb)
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

revoke all on function public.publish_demo(uuid, jsonb) from public, anon;
grant execute on function public.publish_demo(uuid, jsonb) to authenticated;

-- ===== Porte d'accès (open-demo) =====
create or replace function public.demo_gate(
  p_demo uuid, p_password text default null, p_grant text default null, p_client text default null,
  p_email text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d record;
  a public.demo_access;
  att public.demo_access_attempts;
  glob public.demo_access_attempts;
  global_key constant text := 'global:demo-limit';
  info jsonb;
  tok text;
begin
  select dm.id, dm.title, dm.status, dm.current_version_id, dm.deleted_at,
         w.name as ws_name, w.settings as ws_settings, w.public_links_enabled
    into d
    from public.demos dm join public.workspaces w on w.id = dm.workspace_id
   where dm.id = p_demo;
  if not found or d.deleted_at is not null or d.status <> 'published' or d.current_version_id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into a from public.demo_access where demo_id = p_demo;
  -- D20 : liens publics désactivés, seule une démo en accès par domaine reste ouverte (adresse vérifiée plus bas)
  if not d.public_links_enabled and not coalesce(a.mode = 'domain' and cardinality(a.domains) > 0, false) then
    return jsonb_build_object('status', 'not_found');
  end if;
  info := jsonb_build_object(
    'title', d.title,
    'workspace', d.ws_name,
    'website', case when coalesce(d.ws_settings ->> 'websiteUrl', '') ~ '^https://\S+$'
                    then d.ws_settings ->> 'websiteUrl' end);
  if a.demo_id is not null and a.locked_by_rules then
    return jsonb_build_object('status', 'not_found');
  end if;
  if a.demo_id is not null and a.expires_at is not null and a.expires_at <= now() then
    return info || jsonb_build_object('status', 'expired', 'expiredAt', a.expires_at);
  end if;
  if a.demo_id is null or a.mode = 'link' then
    return info || jsonb_build_object('status', 'ok');
  end if;

  -- L39 : invitation ou domaine. Accès en cours encore valable, ou adresse vérifiée par open-demo.
  if a.mode in ('invite', 'domain') then
    if p_grant is not null and exists (
      select 1 from public.demo_access_grants g
       where g.token_hash = encode(extensions.digest(p_grant, 'sha256'), 'hex')
         and g.demo_id = p_demo and g.expires_at > now() and g.email is not null
         and public.access_email_allowed(p_demo, g.email)
    ) then
      return info || jsonb_build_object('status', 'ok', 'mode', a.mode);
    end if;
    if p_email is not null then
      if not public.access_email_allowed(p_demo, p_email) then
        return info || jsonb_build_object('status', 'email_not_allowed', 'mode', a.mode)
          || case when a.mode = 'domain' then jsonb_build_object('domains', to_jsonb(a.domains)) else '{}'::jsonb end;
      end if;
      delete from public.demo_access_grants where demo_id = p_demo and expires_at <= now();
      tok := encode(extensions.gen_random_bytes(24), 'hex');
      insert into public.demo_access_grants (token_hash, demo_id, email, expires_at)
        values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_demo, lower(p_email), now() + interval '7 days');
      update public.demo_access_invites set opened_at = coalesce(opened_at, now())
       where demo_id = p_demo and email = lower(p_email);
      return info || jsonb_build_object('status', 'ok', 'mode', a.mode, 'grant', tok, 'grantDays', 7);
    end if;
    -- Domaine : les domaines autorisés sont montrés au visiteur (écran « Réservé au réseau »)
    return info || jsonb_build_object('status', 'email_required', 'mode', a.mode)
      || case when a.mode = 'domain' then jsonb_build_object('domains', to_jsonb(a.domains)) else '{}'::jsonb end;
  end if;

  -- Mot de passe : jeton déjà remis (jamais un accès obtenu par e-mail)
  if p_grant is not null and exists (
    select 1 from public.demo_access_grants g
     where g.token_hash = encode(extensions.digest(p_grant, 'sha256'), 'hex')
       and g.demo_id = p_demo and g.expires_at > now() and g.email is null
  ) then
    return info || jsonb_build_object('status', 'ok', 'askEmail', a.ask_email);
  end if;
  if p_password is null or p_password = '' then
    return info || jsonb_build_object('status', 'password_required', 'askEmail', a.ask_email);
  end if;
  if p_client is null or char_length(p_client) < 16 then
    raise exception 'CLIENT_REQUIRED' using errcode = 'P0001';
  end if;

  select * into glob from public.demo_access_attempts where demo_id = p_demo and client_key = global_key;
  if found and glob.locked_until is not null and glob.locked_until > now() then
    return info || jsonb_build_object('status', 'locked',
      'retryIn', ceil(extract(epoch from glob.locked_until - now()))::int);
  end if;

  select * into att from public.demo_access_attempts where demo_id = p_demo and client_key = p_client;
  if found and att.locked_until is not null and att.locked_until > now() then
    return info || jsonb_build_object('status', 'locked',
      'retryIn', ceil(extract(epoch from att.locked_until - now()))::int);
  end if;

  if extensions.crypt(p_password, a.password_hash) = a.password_hash then
    delete from public.demo_access_attempts where demo_id = p_demo and client_key = p_client;
    delete from public.demo_access_grants where demo_id = p_demo and expires_at <= now();
    tok := encode(extensions.gen_random_bytes(24), 'hex');
    insert into public.demo_access_grants (token_hash, demo_id)
      values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_demo);
    return info || jsonb_build_object('status', 'ok', 'grant', tok, 'askEmail', a.ask_email);
  end if;

  insert into public.demo_access_attempts as t (demo_id, client_key, failures, locked_until, window_start)
  values (p_demo, global_key, 1, null, now())
  on conflict (demo_id, client_key) do update
    set failures = case when t.window_start < now() - interval '1 hour' or t.locked_until is not null
                        then 1 else t.failures + 1 end,
        window_start = case when t.window_start < now() - interval '1 hour' or t.locked_until is not null
                            then now() else t.window_start end,
        locked_until = null, updated_at = now()
  returning * into glob;
  if glob.failures >= 50 then
    update public.demo_access_attempts
       set failures = 0, locked_until = now() + interval '15 minutes', window_start = now(), updated_at = now()
     where demo_id = p_demo and client_key = global_key;
    return info || jsonb_build_object('status', 'locked', 'retryIn', 900);
  end if;

  insert into public.demo_access_attempts as t (demo_id, client_key, failures, locked_until)
  values (p_demo, p_client, 1, null)
  on conflict (demo_id, client_key) do update
    set failures = case when t.locked_until is not null then 1 else t.failures + 1 end,
        locked_until = null, updated_at = now()
  returning * into att;
  if att.failures >= 5 then
    update public.demo_access_attempts
       set failures = 0, locked_until = now() + interval '1 minute', updated_at = now()
     where demo_id = p_demo and client_key = p_client;
    return info || jsonb_build_object('status', 'locked', 'retryIn', 60);
  end if;
  return info || jsonb_build_object('status', 'password_wrong', 'remaining', 5 - att.failures);
end $$;
revoke all on function public.demo_gate(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.demo_gate(uuid, text, text, text, text) to service_role;

-- ===== Demande d'accès par e-mail =====
create or replace function public.access_email_reserve(p_kind text, p_demo uuid, p_email text,
  p_user uuid default null, p_client text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d record;
  a public.demo_access;
  inv public.demo_access_invites;
  e text := lower(trim(both from coalesce(p_email, '')));
  h text;
  who uuid;
  v_name text;
  v_lang text;
begin
  select dm.id, dm.title, dm.workspace_id, dm.status, dm.deleted_at, w.name as ws_name, w.public_links_enabled
    into d from public.demos dm join public.workspaces w on w.id = dm.workspace_id where dm.id = p_demo;
  if not found or d.deleted_at is not null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if e !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  select * into a from public.demo_access where demo_id = p_demo;
  if p_kind = 'invite' then
    if p_user is null or not exists (select 1 from public.members m where m.workspace_id = d.workspace_id
                                       and m.user_id = p_user and m.role >= 'admin') then
      return jsonb_build_object('ok', false, 'reason', 'forbidden');
    end if;
    select * into inv from public.demo_access_invites where demo_id = p_demo and email = e;
    if inv.email is null then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
  elsif p_kind = 'request' then
    -- D20 : liens publics désactivés, la demande reste possible pour une démo en accès par domaine
    if d.status <> 'published' or a.demo_id is null
       or (not d.public_links_enabled and not (a.mode = 'domain' and cardinality(a.domains) > 0))
       or a.mode not in ('invite', 'domain') or a.locked_by_rules
       or (a.expires_at is not null and a.expires_at <= now()) then
      return jsonb_build_object('ok', false, 'reason', 'not_found');
    end if;
    if a.mode = 'domain' and not (split_part(e, '@', 2) = any (a.domains)) then
      return jsonb_build_object('ok', false, 'reason', 'domain_refused');
    end if;
    if not public.access_email_allowed(p_demo, e) then
      return jsonb_build_object('ok', false, 'reason', 'not_allowed');
    end if;
  else
    raise exception 'KIND' using errcode = 'P0001';
  end if;

  h := encode(extensions.digest(e, 'sha256'), 'hex');
  -- Plafonds : 20 par heure en tout (le SMTP en permet 30), 10 par espace, 1 par adresse et 10 minutes,
  -- et 3 par client et par heure pour les demandes anonymes. Verrou : une réservation à la fois.
  perform pg_advisory_xact_lock(hashtext('fd.access_email_sends'));
  if (select count(*) from public.access_email_sends where sent_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.access_email_sends
          where workspace_id = d.workspace_id and sent_at > now() - interval '1 hour') >= 10
     or exists (select 1 from public.access_email_sends
                 where email_hash = h and sent_at > now() - interval '10 minutes')
     or (p_kind = 'request' and p_client is not null and (
           select count(*) from public.access_email_sends
            where client_key = p_client and sent_at > now() - interval '1 hour') >= 3) then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  insert into public.access_email_sends (workspace_id, demo_id, kind, email_hash, client_key)
  values (d.workspace_id, p_demo, p_kind, h,
          case when p_client is not null and char_length(p_client) between 16 and 128 then p_client end);
  update public.demo_access_invites set last_sent_at = now() where demo_id = p_demo and email = e;
  if p_kind <> 'invite' then
    return jsonb_build_object('ok', true, 'email', e, 'demoTitle', d.title, 'workspace', d.ws_name);
  end if;
  -- L11 : l'auteur du message est l'invitant d'origine ; sinon la personne qui envoie
  who := case when inv.message is not null then coalesce(inv.invited_by, p_user) else p_user end;
  select nullif(left(btrim(coalesce(p.full_name, '')), 80), ''), p.locale into v_name, v_lang
    from public.profiles p where p.id = who;
  return jsonb_build_object('ok', true, 'email', e, 'demoTitle', d.title, 'workspace', d.ws_name,
                            'inviter', v_name, 'message', inv.message, 'expiresAt', a.expires_at,
                            'lang', case when v_lang like 'en%' then 'en' else 'fr' end);
end $$;
revoke all on function public.access_email_reserve(text, uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.access_email_reserve(text, uuid, text, uuid, text) to service_role;
