-- Lot 2a (F4 §3) : sections du centre de formation : Parcours, Collection et Automatique.
--
--  * draft.sections : liste ordonnée (30 au plus). Parcours {pathId}, Collection {demoIds, 60 au plus},
--    Automatique {rule: par étiquettes (tagIds) ou récente (days), limit 1 à 24}. Un centre sans `sections`
--    garde son comportement : ses parcours visibles (draft.paths) font des sections Parcours implicites.
--  * center_draft_valid(d) : forme seule (contrainte de table, immuable). center_draft_valid(p_ws, d) : en plus,
--    chaque parcours, démo et étiquette cité appartient à l'espace (exigence du chef : refuser une démo d'un
--    autre espace). Appelée par save_center_draft et publish_center.
--  * center_public_demo : seule porte des modules d'une Collection ou d'une Automatique sur la page publique :
--    démo de l'espace du centre, publiée, non supprimée, hors de tout dossier restreint (même par un parent).
--    Une étiquette ou une date ne peut donc pas faire sortir une démo privée.
--  * center_payload : nouvelle clé `sections` ; publish_center accepte une Collection ou une Automatique non vide.
-- Fonctions redéfinies : à l'identique de 20261119160100_html_sandbox.sql, plus les ajouts marqués « Lot 2 ».

create or replace function public.center_draft_valid(d jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(d) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(d) k
      where k not in ('title', 'intro', 'brand', 'accent', 'style', 'logoPath', 'help', 'indexable', 'a11y', 'a11yUrl',
                    'privacyUrl', 'paths', 'sections', 'kind', 'heroTitle', 'heroSubtitle', 'cta'))
    and (d -> 'title' is null or (jsonb_typeof(d -> 'title') = 'string' and char_length(d ->> 'title') <= 120))
    and (d -> 'intro' is null or (jsonb_typeof(d -> 'intro') = 'string' and char_length(d ->> 'intro') <= 600))
    and (d -> 'brand' is null or (d ->> 'brand') ~ '^#[0-9a-fA-F]{6}$')
    and (d -> 'accent' is null or (d ->> 'accent') ~ '^#[0-9a-fA-F]{6}$')
    and (d -> 'style' is null or (d ->> 'style') in ('workspace', 'sober', 'dark', 'contrast'))
    and (d -> 'logoPath' is null or jsonb_typeof(d -> 'logoPath') = 'null'
         or (d ->> 'logoPath') ~ '^[0-9a-f-]{36}/center-logo-[0-9a-z]{4,24}\.(png|svg|webp)$')
    and (d -> 'help' is null or (jsonb_typeof(d -> 'help') = 'string' and char_length(d ->> 'help') <= 200
         and ((d ->> 'help') = '' or (d ->> 'help') ~ '^https://\S+$' or (d ->> 'help') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')))
    and (d -> 'a11yUrl' is null or (jsonb_typeof(d -> 'a11yUrl') = 'string' and char_length(d ->> 'a11yUrl') <= 300
         and ((d ->> 'a11yUrl') = '' or (d ->> 'a11yUrl') ~ '^https://\S+$')))
    and (d -> 'privacyUrl' is null or (jsonb_typeof(d -> 'privacyUrl') = 'string' and char_length(d ->> 'privacyUrl') <= 300
         and ((d ->> 'privacyUrl') = '' or (d ->> 'privacyUrl') ~ '^https://\S+$')))
    and (d -> 'indexable' is null or jsonb_typeof(d -> 'indexable') = 'boolean')
    and (d -> 'a11y' is null or (d ->> 'a11y') in ('non_evalue', 'partiel', 'total'))
    and (d -> 'paths' is null or (
      jsonb_typeof(d -> 'paths') = 'array' and jsonb_array_length(d -> 'paths') <= 50
      and not exists (
        select 1 from jsonb_array_elements(d -> 'paths') p
        where jsonb_typeof(p) <> 'object'
           or (p ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           or jsonb_typeof(p -> 'visible') <> 'boolean')))
    -- Lot 2 (F4 §3) : sections ordonnées Parcours / Collection / Automatique (forme seule ; l'espace des
    -- identifiants est vérifié par center_draft_valid(p_ws, d))
    and (d -> 'sections' is null or (
      jsonb_typeof(d -> 'sections') = 'array' and jsonb_array_length(d -> 'sections') <= 30
      and (select count(distinct s ->> 'id') from jsonb_array_elements(d -> 'sections') s) = jsonb_array_length(d -> 'sections')
      and not exists (
        select 1 from jsonb_array_elements(d -> 'sections') s
        where jsonb_typeof(s) <> 'object'
           or coalesce(s ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           or jsonb_typeof(s -> 'visible') is distinct from 'boolean'
           or (s -> 'title' is not null and (jsonb_typeof(s -> 'title') <> 'string' or char_length(s ->> 'title') > 120))
           or case s ->> 'type'
                when 'path' then
                  exists (select 1 from jsonb_object_keys(s) k where k not in ('id', 'type', 'visible', 'title', 'pathId'))
                  or coalesce(s ->> 'pathId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                when 'collection' then
                  exists (select 1 from jsonb_object_keys(s) k where k not in ('id', 'type', 'visible', 'title', 'demoIds'))
                  or char_length(coalesce(btrim(s ->> 'title'), '')) = 0
                  or jsonb_typeof(s -> 'demoIds') is distinct from 'array' or jsonb_array_length(s -> 'demoIds') > 60
                  or exists (select 1 from jsonb_array_elements(s -> 'demoIds') x
                             where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
                  or (select count(distinct x) from jsonb_array_elements(s -> 'demoIds') x) <> jsonb_array_length(s -> 'demoIds')
                when 'auto' then
                  exists (select 1 from jsonb_object_keys(s) k where k not in ('id', 'type', 'visible', 'title', 'rule', 'limit'))
                  or char_length(coalesce(btrim(s ->> 'title'), '')) = 0
                  or (s -> 'limit' is not null and (jsonb_typeof(s -> 'limit') <> 'number'
                      or (s ->> 'limit') !~ '^[0-9]+$' or (s ->> 'limit')::int not between 1 and 24))
                  or jsonb_typeof(s -> 'rule') is distinct from 'object'
                  or case s -> 'rule' ->> 'by'
                       when 'tag' then
                         exists (select 1 from jsonb_object_keys(s -> 'rule') k where k not in ('by', 'tagIds'))
                         or jsonb_typeof(s -> 'rule' -> 'tagIds') is distinct from 'array'
                         or jsonb_array_length(s -> 'rule' -> 'tagIds') not between 1 and 10
                         or exists (select 1 from jsonb_array_elements(s -> 'rule' -> 'tagIds') x
                                    where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
                       when 'recent' then
                         exists (select 1 from jsonb_object_keys(s -> 'rule') k where k not in ('by', 'days'))
                         or jsonb_typeof(s -> 'rule' -> 'days') is distinct from 'number'
                         or (s -> 'rule' ->> 'days') !~ '^[0-9]+$' or (s -> 'rule' ->> 'days')::int not between 1 and 365
                       else true end
                else true end)))
    -- A8 : type de centre, héros, bouton « Nous contacter » (lien https ou formulaire de lead)
    and (d -> 'kind' is null or (d ->> 'kind') in ('training', 'demo'))
    and (d -> 'heroTitle' is null or (jsonb_typeof(d -> 'heroTitle') = 'string' and char_length(d ->> 'heroTitle') <= 120))
    and (d -> 'heroSubtitle' is null or (jsonb_typeof(d -> 'heroSubtitle') = 'string' and char_length(d ->> 'heroSubtitle') <= 240))
    and (d -> 'cta' is null or jsonb_typeof(d -> 'cta') = 'null' or (
      jsonb_typeof(d -> 'cta') = 'object'
      and not exists (select 1 from jsonb_object_keys(d -> 'cta') k where k not in ('label', 'url', 'formId'))
      and jsonb_typeof(d -> 'cta' -> 'label') = 'string' and char_length(d -> 'cta' ->> 'label') between 1 and 40
      and ((d -> 'cta' ->> 'url') ~ '^https://\S+$' and char_length(d -> 'cta' ->> 'url') <= 300 and d -> 'cta' -> 'formId' is null
           or (d -> 'cta' ->> 'formId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and d -> 'cta' -> 'url' is null)));
$$;

create or replace function public.center_draft_valid(p_ws uuid, d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.center_draft_valid(d)
    and not exists (
      select 1 from jsonb_array_elements(coalesce(d -> 'paths', '[]'::jsonb)) p
      where not exists (select 1 from public.paths x where x.id = (p ->> 'id')::uuid and x.workspace_id = p_ws))
    and not exists (
      select 1 from jsonb_array_elements(coalesce(d -> 'sections', '[]'::jsonb)) s
      where (s ->> 'type' = 'path'
             and not exists (select 1 from public.paths x where x.id = (s ->> 'pathId')::uuid and x.workspace_id = p_ws))
         or (s ->> 'type' = 'collection' and exists (
               select 1 from jsonb_array_elements_text(s -> 'demoIds') i
               where not exists (select 1 from public.demos x where x.id = i::uuid and x.workspace_id = p_ws)))
         or (s ->> 'type' = 'auto' and s -> 'rule' ->> 'by' = 'tag' and exists (
               select 1 from jsonb_array_elements_text(s -> 'rule' -> 'tagIds') i
               where not exists (select 1 from public.tags x where x.id = i::uuid and x.workspace_id = p_ws))));
$$;
revoke all on function public.center_draft_valid(uuid, jsonb) from public, anon, authenticated;

/** Démo montrable sur la page publique d'un centre (Collection, Automatique). */
create or replace function public.center_public_demo(p_ws uuid, p_demo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.demos d
    where d.id = p_demo and d.workspace_id = p_ws and d.status = 'published' and d.deleted_at is null
      and d.current_version_id is not null
      and not exists (
        with recursive anc as (
          select f.id, f.parent_id, f.restricted from public.folders f where f.id = d.folder_id
          union all
          select f.id, f.parent_id, f.restricted from public.folders f join anc on f.id = anc.parent_id
        )
        select 1 from anc where anc.restricted));
$$;
revoke all on function public.center_public_demo(uuid, uuid) from public, anon, authenticated;

/**
 * Modules d'une Collection (ordre de l'admin) ou d'une Automatique (plus récemment publiés d'abord ; date de
 * première publication), filtrés par center_public_demo. Même forme que les modules d'un parcours, sans `required`.
 */
create or replace function public.center_section_modules(p_ws uuid, p_sec jsonb, p_learner uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with ids as (
    select (e.v #>> '{}')::uuid as demo_id, e.ord
    from jsonb_array_elements(case when p_sec ->> 'type' = 'collection' then p_sec -> 'demoIds' else '[]'::jsonb end)
         with ordinality as e(v, ord)
    union all
    select d.id, row_number() over (order by fp.first desc, d.title, d.id)
    from public.demos d
    cross join lateral (select min(v.published_at) as first from public.demo_versions v where v.demo_id = d.id) fp
    where p_sec ->> 'type' = 'auto' and d.workspace_id = p_ws
      and case p_sec -> 'rule' ->> 'by'
            when 'tag' then exists (
              select 1 from public.demo_tags dt
              where dt.demo_id = d.id and dt.tag_id::text in (select jsonb_array_elements_text(p_sec -> 'rule' -> 'tagIds')))
            when 'recent' then fp.first > now() - make_interval(days => (p_sec -> 'rule' ->> 'days')::int)
            else false end
  ), kept as (
    select ids.demo_id, ids.ord from ids
    where public.center_public_demo(p_ws, ids.demo_id)
    order by ids.ord
    limit case when p_sec ->> 'type' = 'auto' then coalesce((p_sec ->> 'limit')::int, 12) else 60 end
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'demoId', d.id, 'title', d.title,
      'steps', coalesce(jsonb_array_length(v.manifest -> 'steps'), 0),
      'hasQuiz', jsonb_typeof(v.manifest -> 'quiz') = 'object' and v.manifest -> 'quiz' ->> 'mode' is distinct from 'survey',
      'access', case when a.expires_at is not null and a.expires_at <= now() then 'expired'
                     when a.mode in ('password', 'invite', 'domain') then 'password'
                     else 'open' end,
      'cover', case when (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
                         and (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
                    then v.manifest -> 'steps' -> 0 -> 'image' ->> 'url' end,
      'expiredAt', case when a.expires_at is not null and a.expires_at <= now() then a.expires_at end,
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color) order by t.name), '[]'::jsonb)
               from public.demo_tags dt join public.tags t on t.id = dt.tag_id where dt.demo_id = d.id),
      'best', case when lm.has_quiz then lm.best_score end,
      'status', lm.status, 'seen', lm.steps_seen, 'total', lm.total_steps
    ) order by k.ord), '[]'::jsonb)
  from kept k
  join public.demos d on d.id = k.demo_id
  join public.demo_versions v on v.id = d.current_version_id
  left join public.demo_access a on a.demo_id = d.id
  left join public.learner_modules(p_ws) lm on p_learner is not null and lm.learner_id = p_learner and lm.demo_id = d.id;
$$;
revoke all on function public.center_section_modules(uuid, jsonb, uuid) from public, anon, authenticated;

/** Parcours visibles : ceux des sections si le réglage en a, sinon ceux de `paths` (centres d'avant le lot 2). */
create or replace function public.center_visible_paths(p_ws uuid, p_conf jsonb)
returns table (path_id uuid, ord int) language sql stable security definer set search_path = '' as $$
  select (e.v ->> 'id')::uuid, e.ord::int
  from jsonb_array_elements(
         case when jsonb_typeof(p_conf -> 'sections') = 'array'
              then (select coalesce(jsonb_agg(jsonb_build_object('id', s ->> 'pathId', 'visible', s -> 'visible') order by o), '[]'::jsonb)
                    from jsonb_array_elements(p_conf -> 'sections') with ordinality as x(s, o) where s ->> 'type' = 'path')
              else coalesce(p_conf -> 'paths', '[]'::jsonb) end) with ordinality as e(v, ord)
  join public.paths p on p.id = (e.v ->> 'id')::uuid and p.workspace_id = p_ws
  where (e.v ->> 'visible')::boolean
    and exists (select 1 from public.path_modules m join public.demos d on d.id = m.demo_id
                where m.path_id = p.id and d.status = 'published' and d.deleted_at is null);
$$;
revoke all on function public.center_visible_paths(uuid, jsonb) from public, anon, authenticated;

/** Sections publiques dans l'ordre : sans `sections`, un Parcours par formation visible. */
create or replace function public.center_resolved_sections(p_ws uuid, p_conf jsonb, p_learner uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(p_conf -> 'sections') <> 'array' or p_conf -> 'sections' is null then
    (select coalesce(jsonb_agg(jsonb_build_object('id', vp.path_id, 'type', 'path', 'pathId', vp.path_id) order by vp.ord), '[]'::jsonb)
     from public.center_visible_paths(p_ws, p_conf) vp)
  else
    (select coalesce(jsonb_agg(r.sec order by r.o), '[]'::jsonb)
     from (
       select x.o, case when x.s ->> 'type' = 'path'
                        then jsonb_build_object('id', x.s ->> 'id', 'type', 'path', 'pathId', x.s ->> 'pathId')
                        else jsonb_build_object('id', x.s ->> 'id', 'type', x.s ->> 'type', 'title', btrim(x.s ->> 'title'),
                                                'modules', m.mods) end as sec
       from jsonb_array_elements(p_conf -> 'sections') with ordinality as x(s, o)
       cross join lateral (select case when x.s ->> 'type' in ('collection', 'auto')
                                       then public.center_section_modules(p_ws, x.s, p_learner) end as mods) m
       where (x.s ->> 'visible')::boolean
         and case x.s ->> 'type'
               when 'path' then exists (select 1 from public.center_visible_paths(p_ws, p_conf) vp
                                        where vp.path_id = (x.s ->> 'pathId')::uuid)
               else jsonb_array_length(m.mods) > 0 end
     ) r)
  end;
$$;
revoke all on function public.center_resolved_sections(uuid, jsonb, uuid) from public, anon, authenticated;

create or replace function public.center_payload(p_ws uuid, p_link_token text, p_visitor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.training_centers;
  v_link public.share_links;
  l public.learners;
  v_first text;
  v_learner uuid;
begin
  select * into c from public.training_centers where workspace_id = p_ws;
  if c.published ->> 'kind' = 'demo' then
    p_link_token := null;
    p_visitor := null;
  end if;
  -- Visiteur identifié : lien personnel actif, non expiré, sur une démo publiée du workspace
  if p_link_token is not null and char_length(p_link_token) between 8 and 128 then
    select sl.* into v_link from public.share_links sl join public.demos d on d.id = sl.demo_id
     where sl.token = p_link_token and sl.workspace_id = p_ws and sl.is_active
       and (sl.expires_at is null or sl.expires_at > now())
       and d.status = 'published' and d.deleted_at is null;
    if found then
      select * into l from public.learners where share_link_id = v_link.id;
      if found then
        v_learner := l.id;
        v_first := coalesce(nullif(btrim(v_link.variables ->> 'first_name'), ''), split_part(btrim(l.full_name), ' ', 1));
        -- Les modules ouverts depuis le centre comptent pour cet apprenant (le lien prime sur un formulaire)
        if p_visitor is not null and char_length(p_visitor) between 8 and 64 then
          perform public.learner_attach_visitor(p_ws, p_visitor, l.id, true);
        end if;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'center', jsonb_build_object(
      'title', coalesce(c.published ->> 'title', ''),
      'intro', coalesce(c.published ->> 'intro', ''),
      'brand', c.published ->> 'brand', 'accent', c.published ->> 'accent',
      'style', coalesce(c.published ->> 'style', 'workspace'),
      'logoPath', c.published ->> 'logoPath',
      'help', coalesce(c.published ->> 'help', ''),
      'a11y', coalesce(c.published ->> 'a11y', 'non_evalue'),
      'a11yUrl', coalesce(c.published ->> 'a11yUrl', ''),
      'privacyUrl', coalesce(c.published ->> 'privacyUrl', ''),
      'indexable', coalesce((c.published ->> 'indexable')::boolean, false),
      'workspace', (select name from public.workspaces where id = p_ws),
      -- A8 : type de centre, héros et bouton « Nous contacter » (Demo Center)
      'kind', coalesce(c.published ->> 'kind', 'training'),
      'heroTitle', coalesce(c.published ->> 'heroTitle', ''),
      'heroSubtitle', coalesce(c.published ->> 'heroSubtitle', ''),
      'cta', case when jsonb_typeof(c.published -> 'cta') = 'object' then c.published -> 'cta' end),
    -- A8 : Demo Center : démos publiées ouvertes (sans compte ni progression), sinon null
    'demos', case when c.published ->> 'kind' = 'demo' then public.center_demos(p_ws) end,
    'visitor', case when v_learner is not null then jsonb_build_object(
        'firstName', left(coalesce(v_first, ''), 60),
        -- Nom connu pour l'attestation (même règle qu'issue_certificate) : booléen seul, aucun nom ne sort
        'hasName', nullif(btrim(l.full_name), '') is not null
                   or nullif(btrim(concat_ws(' ', nullif(btrim(v_link.variables ->> 'first_name'), ''),
                                                  nullif(btrim(v_link.variables ->> 'last_name'), ''))), '') is not null) end,
    -- Lot 2 (F4 §3) : sections dans l'ordre de l'admin. Un Parcours renvoie à `paths` (pathId) ; une
    -- Collection ou une Automatique porte ses modules (démos publiques seulement, center_section_modules).
    -- Section masquée, Automatique ou Collection sans module : absente.
    'sections', case when c.published ->> 'kind' = 'demo' then '[]'::jsonb else public.center_resolved_sections(p_ws, c.published, v_learner) end,
    'paths', case when c.published ->> 'kind' = 'demo' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'description', p.description, 'ordered', p.ordered,
        'isNew', coalesce((c.path_first_published ->> p.id::text)::timestamptz > now() - interval '30 days', false),
        'tags', (select coalesce(jsonb_agg(distinct jsonb_build_object('name', t.name, 'color', t.color)), '[]'::jsonb)
                 from public.path_modules m join public.demos d on d.id = m.demo_id
                 join public.demo_tags dt on dt.demo_id = d.id join public.tags t on t.id = dt.tag_id
                 where m.path_id = p.id and d.status = 'published' and d.deleted_at is null),
        'modules', (select coalesce(jsonb_agg(jsonb_build_object(
            'demoId', d.id, 'title', d.title, 'required', m.required,
            'steps', coalesce(jsonb_array_length(v.manifest -> 'steps'), 0),
            'hasQuiz', jsonb_typeof(v.manifest -> 'quiz') = 'object' and v.manifest -> 'quiz' ->> 'mode' is distinct from 'survey',
            'access', case when a.expires_at is not null and a.expires_at <= now() then 'expired'
                           when a.mode = 'password' then 'password'
                           when a.mode in ('invite', 'domain') then 'password'
                           else 'open' end,
            -- Couverture : capture de l'étape 1, seulement pour un module ouvert (signée par open-center)
            'cover', case when (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
                               and (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
                          then v.manifest -> 'steps' -> 0 -> 'image' ->> 'url' end,
            -- Date d'expiration L11 (« plus disponible depuis le … ») et meilleur score de l'apprenant
            'expiredAt', case when a.expires_at is not null and a.expires_at <= now() then a.expires_at end,
            'best', case when lm.has_quiz then lm.best_score end,
            'status', lm.status, 'seen', lm.steps_seen, 'total', lm.total_steps
          ) order by m.position), '[]'::jsonb)
          from public.path_modules m
          join public.demos d on d.id = m.demo_id and d.status = 'published' and d.deleted_at is null
          left join public.demo_versions v on v.id = d.current_version_id
          left join public.demo_access a on a.demo_id = d.id
          left join public.learner_modules(p_ws) lm on v_learner is not null and lm.learner_id = v_learner and lm.demo_id = d.id
          where m.path_id = p.id)
      ) order by vp.ord), '[]'::jsonb)
      from public.center_visible_paths(p_ws, c.published) vp
      join public.paths p on p.id = vp.path_id) end
  );
end $$;
revoke all on function public.center_payload(uuid, text, text) from public, anon, authenticated;

create or replace function public.publish_center(p_ws uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  c public.training_centers;
  seen jsonb;
begin
  if not public.has_role(p_ws, 'admin') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into c from public.training_centers where workspace_id = p_ws for update;
  if not found then raise exception 'NO_VISIBLE_PATH' using errcode = 'P0001'; end if;
  if not (select public_links_enabled from public.workspaces where id = p_ws) then
    raise exception 'PUBLIC_DISABLED' using errcode = 'P0001';
  end if;
  -- Lot 2 : identifiants du brouillon tous dans l'espace (un brouillon ancien peut être republié)
  if not public.center_draft_valid(p_ws, c.draft) then raise exception 'CENTER_INVALID' using errcode = 'P0001'; end if;
  if c.draft ->> 'kind' = 'demo' then
    if jsonb_array_length(public.center_demos(p_ws)) = 0 then
      raise exception 'NO_VISIBLE_DEMO' using errcode = 'P0001';
    end if;
    if (c.draft -> 'cta' ->> 'formId') is not null and not exists (
      select 1 from public.forms f where f.id::text = c.draft -> 'cta' ->> 'formId' and f.workspace_id = p_ws) then
      raise exception 'CTA_FORM' using errcode = 'P0001';
    end if;
  elsif not exists (select 1 from public.center_visible_paths(p_ws, c.draft))
        and not exists (select 1 from jsonb_array_elements(coalesce(c.draft -> 'sections', '[]'::jsonb)) s
                        where s ->> 'type' in ('collection', 'auto') and (s ->> 'visible')::boolean
                          and jsonb_array_length(public.center_section_modules(p_ws, s, null)) > 0) then
    raise exception 'NO_VISIBLE_PATH' using errcode = 'P0001';
  end if;
  seen := c.path_first_published || coalesce((
    select jsonb_object_agg(v.path_id::text, to_jsonb(now()))
    from public.center_visible_paths(p_ws, c.draft) v
    where not c.path_first_published ? v.path_id::text), '{}'::jsonb);
  update public.training_centers
     set published = c.draft, published_at = now(), path_first_published = seen,
         updated_at = now(), updated_by = (select auth.uid())
   where workspace_id = p_ws;
  return now();
end $$;
revoke all on function public.publish_center(uuid) from public, anon;
grant execute on function public.publish_center(uuid) to authenticated;

-- save_center_draft redéfinie à l'identique de 20261118120000_centre_formation.sql, sauf la vérification
-- des identifiants, désormais center_draft_valid(p_ws, d) (parcours, démos et étiquettes de l'espace).
create or replace function public.save_center_draft(p_ws uuid, p_slug text, p_draft jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_ws, 'admin') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_slug, '') !~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$' or public.center_slug_reserved(p_slug) then
    raise exception 'SLUG_INVALID' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.training_centers where slug = p_slug and workspace_id <> p_ws) then
    raise exception 'SLUG_TAKEN' using errcode = 'P0001';
  end if;
  if not public.center_draft_valid(coalesce(p_draft, '{}'::jsonb)) then
    raise exception 'CENTER_INVALID' using errcode = 'P0001';
  end if;
  if (p_draft ->> 'logoPath') is not null and split_part(p_draft ->> 'logoPath', '/', 1) <> p_ws::text then
    raise exception 'CENTER_INVALID' using errcode = 'P0001';
  end if;
  if not public.center_draft_valid(p_ws, coalesce(p_draft, '{}'::jsonb)) then
    raise exception 'PATH_WORKSPACE' using errcode = 'P0001';
  end if;
  insert into public.training_centers (workspace_id, slug, draft, updated_by)
  values (p_ws, p_slug, coalesce(p_draft, '{}'::jsonb), (select auth.uid()))
  on conflict (workspace_id) do update
    set slug = excluded.slug, draft = excluded.draft, updated_at = now(), updated_by = excluded.updated_by;
end $$;
revoke all on function public.save_center_draft(uuid, text, jsonb) from public, anon;
grant execute on function public.save_center_draft(uuid, text, jsonb) to authenticated;
