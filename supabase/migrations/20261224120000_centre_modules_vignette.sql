-- r108 (réponse UX, recette 5ec43699) : les modules du Centre de formation prennent la vignette choisie, comme
-- Mes démos et le catalogue ; sans image, le lecteur dessine l'illustration du type (d'où la clé 'type').
--  * demo_card_cover(manifest) : vignette choisie publiée (« assets/cover-… »), sinon l'image de l'étape 1.
--  * demo_card_type(kind, manifest) : même règle que center_demos (20261224110000_vignette_choisie.sql).
--  * center_section_modules : redéfinie à l'identique de 20261217170000_centre_sections.sql, plus les deux clés.
--  * center_payload_base : l'ancienne center_payload de 20261217170000_centre_sections.sql, renommée par
--    20261219200000_r119_catalogue_page_publique.sql ; redéfinie à l'identique, plus les deux clés.

create or replace function private.demo_card_cover(m jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when (m ->> 'cover') ~ '^assets/cover-[\w.-]+$' then m ->> 'cover'
              when (m -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
              then m -> 'steps' -> 0 -> 'image' ->> 'url' end;
$$;
revoke all on function private.demo_card_cover(jsonb) from public, anon, authenticated;

create or replace function private.demo_card_type(k text, m jsonb)
returns text language sql immutable set search_path = '' as $$
  select case
    when k = 'sandbox' then 'sandbox'
    when n.total > 0 and n.video * 2 > n.total then 'video'
    when n.total > 0 and n.html * 2 > n.total then 'html'
    else 'captures' end
  from (
    select count(*)::int as total,
           count(*) filter (where jsonb_typeof(s -> 'video') = 'object')::int as video,
           count(*) filter (where jsonb_typeof(s -> 'html') = 'object')::int as html
      from jsonb_array_elements(case when jsonb_typeof(m -> 'steps') = 'array' then m -> 'steps' else '[]'::jsonb end) s
  ) n;
$$;
revoke all on function private.demo_card_type(text, jsonb) from public, anon, authenticated;

/*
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
      -- r108 : vignette choisie publiée, sinon l'image de l'étape 1 ; type pour l'illustration de repli
      'cover', case when (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
                    then private.demo_card_cover(v.manifest) end,
      'type', private.demo_card_type(d.kind::text, v.manifest),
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

create or replace function public.center_payload_base(p_ws uuid, p_link_token text, p_visitor text)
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
            -- Couverture seulement pour un module ouvert (signée par open-center)
            -- r108 : vignette choisie publiée d'abord ; type pour l'illustration de repli
            'cover', case when (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
                          then private.demo_card_cover(v.manifest) end,
            'type', private.demo_card_type(d.kind::text, v.manifest),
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
revoke all on function public.center_payload_base(uuid, text, text) from public, anon, authenticated;
