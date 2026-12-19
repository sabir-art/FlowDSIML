-- r119 : Paramètres › Page publique fusionnée dans Centre › Catalogue de démos (spec r109 paquet 2, choix
-- validés par le chef le 19/12). Nouveau fichier ; idempotent ; aucune suppression.
--  * Brouillon du centre : trois clés de plus. `demos` ('all' ou liste ordonnée, 100 au plus) choisit les démos
--    du Catalogue ; `logoMedia` reprend un logo de la médiathèque (utilisé seulement sans `logoPath`) ;
--    `madeWith` règle « Créé avec TutoClick » pour les deux types.
--  * center_demos n'expose plus une démo d'un dossier restreint (même règle que center_public_demo).
--  * Migration des espaces dont la page publique est active (r119_migrate_public_page) :
--      - aucun centre de formation publié : le centre devient un Catalogue publié avec les réglages de la page ;
--        le visiteur voit la même page, à la même adresse ;
--      - centre de formation publié : il reste en ligne ; les réglages restent dans `public_page` (réserve en
--        lecture seule) et `catalog_notice` fait afficher une fois l'encart du Centre ;
--      - page jamais activée : rien ne change.
--    Dans tous les cas `public_page_enabled` repasse à faux : center_open sert le centre. Rien n'est effacé.
--  * save_public_page n'est plus exécutable : la colonne `public_page` est une réserve en lecture seule.
--  * Le menu d'une démo (« Afficher dans le catalogue ») lit et change `draft.demos`, et la version publiée
--    quand le Catalogue est en ligne.

alter table public.training_centers
  add column if not exists catalog_notice boolean not null default false;
grant select (catalog_notice) on public.training_centers to authenticated;

-- ===== Validation du brouillon (contrainte de table) =====
-- Redéfinie à l'identique de 20261217170000_centre_sections.sql, avec les clés r119.
create or replace function public.center_draft_valid(d jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(d) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(d) k
      where k not in ('title', 'intro', 'brand', 'accent', 'style', 'logoPath', 'help', 'indexable', 'a11y', 'a11yUrl',
                    'privacyUrl', 'paths', 'sections', 'kind', 'heroTitle', 'heroSubtitle', 'cta',
                    'demos', 'logoMedia', 'madeWith'))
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
           or (d -> 'cta' ->> 'formId') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and d -> 'cta' -> 'url' is null)))
    -- r119 : démos du Catalogue (toutes, ou liste choisie et ordonnée), logo de la médiathèque, mention
    -- « Créé avec TutoClick »
    and (d -> 'demos' is null or d -> 'demos' = '"all"'::jsonb
         or (jsonb_typeof(d -> 'demos') = 'array' and jsonb_array_length(d -> 'demos') <= 100
             and not exists (select 1 from jsonb_array_elements(d -> 'demos') x
                              where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
             and (select count(distinct x) from jsonb_array_elements(d -> 'demos') x) = jsonb_array_length(d -> 'demos')))
    and (d -> 'logoMedia' is null or jsonb_typeof(d -> 'logoMedia') = 'null'
         or (jsonb_typeof(d -> 'logoMedia') = 'string' and (d ->> 'logoMedia') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.(png|jpe?g|svg|webp)$'))
    and (d -> 'madeWith' is null or jsonb_typeof(d -> 'madeWith') = 'boolean');
$$;

-- Redéfinie à l'identique de 20261217170000, plus les démos choisies et le logo de la médiathèque.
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
               where not exists (select 1 from public.tags x where x.id = i::uuid and x.workspace_id = p_ws))))
    -- r119 : démos choisies et logo de la médiathèque, tous de cet espace
    and not exists (
      select 1 from jsonb_array_elements_text(case when jsonb_typeof(d -> 'demos') = 'array' then d -> 'demos' else '[]'::jsonb end) i
      where not exists (select 1 from public.demos x where x.id = i::uuid and x.workspace_id = p_ws))
    and ((d ->> 'logoMedia') is null or exists (
      select 1 from public.media_files m
       where m.workspace_id = p_ws and m.path = d ->> 'logoMedia' and m.kind in ('logo', 'image')));
$$;
revoke all on function public.center_draft_valid(uuid, jsonb) from public, anon, authenticated;

-- ===== Démos du Catalogue =====
-- Redéfinie à l'identique de 20261119160100_html_sandbox.sql, sans les dossiers restreints.
create or replace function public.center_demos(p_ws uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'demoId', d.id, 'title', d.title,
      'kind', d.kind,
      'steps', coalesce(jsonb_array_length(v.manifest -> 'steps'), 0),
      'section', f.name,
      'tags', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color) order by t.name), '[]'::jsonb)
               from public.demo_tags dt join public.tags t on t.id = dt.tag_id where dt.demo_id = d.id),
      'cover', case when (v.manifest -> 'steps' -> 0 -> 'image' ->> 'url') ~ '^assets/[\w.-]+$'
                    then v.manifest -> 'steps' -> 0 -> 'image' ->> 'url' end
    ) order by f.name nulls last, d.title), '[]'::jsonb)
  from public.demos d
  join public.demo_versions v on v.id = d.current_version_id
  left join public.folders f on f.id = d.folder_id
  left join public.demo_access a on a.demo_id = d.id
  where d.workspace_id = p_ws and d.status = 'published' and d.deleted_at is null
    and (a.demo_id is null or (a.mode = 'link' and (a.expires_at is null or a.expires_at > now())))
    -- r119 : jamais une démo d'un dossier restreint, même par un parent (comme center_public_demo)
    and public.center_public_demo(p_ws, d.id);
$$;
revoke all on function public.center_demos(uuid) from public, anon, authenticated;

/** Démos montrées par un Catalogue : toutes (rangées par dossier) ou la liste choisie, dans son ordre. */
create or replace function public.center_catalog_demos(p_ws uuid, p_conf jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.public_page_demos(p_ws, jsonb_build_object('demos', coalesce(p_conf -> 'demos', '"all"'::jsonb)));
$$;
revoke all on function public.center_catalog_demos(uuid, jsonb) from public, anon, authenticated;

-- ===== Contenu public du centre =====
-- Le contenu de 20261217170000 est gardé sous un autre nom ; center_payload y ajoute les clés r119.
do $$
begin
  if to_regprocedure('public.center_payload_base(uuid, text, text)') is null then
    alter function public.center_payload(uuid, text, text) rename to center_payload_base;
  end if;
end $$;
revoke all on function public.center_payload_base(uuid, text, text) from public, anon, authenticated;

create or replace function public.center_payload(p_ws uuid, p_link_token text, p_visitor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.training_centers;
  v jsonb;
begin
  v := public.center_payload_base(p_ws, p_link_token, p_visitor);
  select * into c from public.training_centers where workspace_id = p_ws;
  v := jsonb_set(v, '{center,madeWith}', to_jsonb(coalesce((c.published ->> 'madeWith')::boolean, true)));
  if (c.published ->> 'logoPath') is null and (c.published ->> 'logoMedia') is not null then
    v := jsonb_set(v, '{center,logoMedia}', to_jsonb(c.published ->> 'logoMedia'));
  end if;
  if c.published ->> 'kind' = 'demo' then
    v := jsonb_set(v, '{demos}', public.center_catalog_demos(p_ws, c.published));
  end if;
  return v;
end $$;
revoke all on function public.center_payload(uuid, text, text) from public, anon, authenticated;

-- ===== Publication =====
-- Redéfinie à l'identique de 20261217170000, sauf le contrôle du Catalogue : au moins une démo choisie montrable.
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
    if jsonb_array_length(public.center_catalog_demos(p_ws, c.draft)) = 0 then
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

-- ===== Page publique : réserve en lecture seule =====
revoke execute on function public.save_public_page(uuid, text, jsonb, boolean, boolean) from authenticated;

-- ===== Migration d'un espace =====
create or replace function public.r119_migrate_public_page(p_ws uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.training_centers;
  pg jsonb;
  cat jsonb;
  v_draft jsonb;
begin
  select * into c from public.training_centers where workspace_id = p_ws for update;
  if not found or not c.public_page_enabled then return 'unchanged'; end if;
  pg := c.public_page;
  cat := jsonb_strip_nulls(jsonb_build_object(
    'kind', 'demo',
    'title', nullif(btrim(pg ->> 'title'), ''),
    'heroTitle', nullif(btrim(pg ->> 'title'), ''),
    'heroSubtitle', nullif(btrim(pg ->> 'tagline'), ''),
    'demos', coalesce(pg -> 'demos', '"all"'::jsonb),
    'help', nullif(pg ->> 'contact', ''),
    'cta', case when (pg ->> 'contact') ~ '^https://\S+$'
                then jsonb_build_object('label', 'Nous contacter', 'url', pg ->> 'contact') end,
    'madeWith', pg -> 'madeWith',
    -- Logo de la page repris seulement si le centre n'en a pas
    'logoMedia', case when coalesce(c.draft ->> 'logoPath', '') = '' then pg ->> 'logo' end));
  v_draft := c.draft || cat;
  if (c.published is null or c.published ->> 'kind' = 'demo') and public.center_draft_valid(v_draft)
     and public.center_draft_valid(p_ws, v_draft) then
    -- Aucun centre de formation publié : le Catalogue prend la place de la page, à la même adresse
    update public.training_centers
       set draft = v_draft, published = v_draft, published_at = now(), access_mode = 'link',
           public_page_enabled = false, updated_at = now()
     where workspace_id = p_ws;
    return 'catalog';
  end if;
  -- Centre de formation publié : il reste en ligne ; les réglages restent dans la réserve
  update public.training_centers
     set public_page_enabled = false, catalog_notice = true, updated_at = now()
   where workspace_id = p_ws;
  return 'reserve';
end $$;
revoke all on function public.r119_migrate_public_page(uuid) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select workspace_id from public.training_centers where public_page_enabled loop
    perform public.r119_migrate_public_page(r.workspace_id);
  end loop;
end $$;

-- ===== Encart « Compris » du Centre =====
create or replace function public.dismiss_catalog_notice(p_ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_ws, 'admin') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.training_centers set catalog_notice = false where workspace_id = p_ws;
end $$;
revoke all on function public.dismiss_catalog_notice(uuid) from public, anon;
grant execute on function public.dismiss_catalog_notice(uuid) to authenticated;

-- ===== Menu d'une démo : « Afficher dans le catalogue » =====
--  enabled : le Centre est un Catalogue ; chosen : il montre des démos choisies (l'entrée n'existe que là) ;
--  shown : la démo y figure ; canEdit : administrateur ; reason : unpublished, restricted.
create or replace function public.public_page_demo(p_demo uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d public.demos;
  c public.training_centers;
  v_open boolean;
  v_listed boolean;
  v_catalog boolean;
begin
  select * into d from public.demos where id = p_demo and deleted_at is null;
  if d.id is null or not public.has_role(d.workspace_id, 'viewer') or not public.demo_visible(p_demo) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into c from public.training_centers where workspace_id = d.workspace_id;
  v_catalog := coalesce(c.draft ->> 'kind', '') = 'demo';
  v_open := exists (select 1 from jsonb_array_elements(public.center_demos(d.workspace_id)) x
                    where x ->> 'demoId' = p_demo::text);
  v_listed := jsonb_typeof(c.draft -> 'demos') = 'array' and (c.draft -> 'demos') ? p_demo::text;
  return jsonb_build_object(
    'enabled', v_catalog,
    'chosen', v_catalog and jsonb_typeof(c.draft -> 'demos') = 'array',
    'shown', v_open and v_listed,
    'listed', v_listed,
    'canEdit', public.has_role(d.workspace_id, 'admin'),
    'reason', case when d.status::text <> 'published' then 'unpublished' when not v_open then 'restricted' end);
end $$;
revoke all on function public.public_page_demo(uuid) from public, anon;
grant execute on function public.public_page_demo(uuid) to authenticated;

create or replace function public.set_public_page_demo(p_demo uuid, p_shown boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.demos;
  c public.training_centers;
  v_list jsonb;
begin
  select * into d from public.demos where id = p_demo and deleted_at is null;
  if d.id is null or not public.has_role(d.workspace_id, 'admin') or not public.demo_visible(p_demo) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into c from public.training_centers where workspace_id = d.workspace_id for update;
  if c.workspace_id is null or coalesce(c.draft ->> 'kind', '') <> 'demo'
     or jsonb_typeof(c.draft -> 'demos') is distinct from 'array' then
    raise exception 'NOT_CHOSEN' using errcode = 'P0001';
  end if;
  if p_shown and not exists (select 1 from jsonb_array_elements(public.center_demos(d.workspace_id)) x
                             where x ->> 'demoId' = p_demo::text) then
    raise exception 'DEMO_NOT_PUBLIC' using errcode = 'P0001';
  end if;
  v_list := c.draft -> 'demos';
  if p_shown then
    if not v_list ? p_demo::text then
      if jsonb_array_length(v_list) >= 100 then raise exception 'PAGE_FULL' using errcode = 'P0001'; end if;
      v_list := v_list || to_jsonb(p_demo::text);
    end if;
  else
    select coalesce(jsonb_agg(i order by o), '[]'::jsonb) into v_list
      from jsonb_array_elements(v_list) with ordinality as e(i, o) where i #>> '{}' <> p_demo::text;
  end if;
  -- Le brouillon, et la version en ligne quand le Catalogue est publié avec des démos choisies
  update public.training_centers
     set draft = jsonb_set(draft, '{demos}', v_list),
         published = case when published ->> 'kind' = 'demo' and jsonb_typeof(published -> 'demos') = 'array'
                          then jsonb_set(published, '{demos}', v_list) else published end,
         updated_at = now(), updated_by = (select auth.uid())
   where workspace_id = d.workspace_id;
  return public.public_page_demo(p_demo);
end $$;
revoke all on function public.set_public_page_demo(uuid, boolean) from public, anon;
grant execute on function public.set_public_page_demo(uuid, boolean) to authenticated;
