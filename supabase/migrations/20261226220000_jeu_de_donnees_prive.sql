-- Jeu de données : le fichier publié ne porte plus que ce que tout visiteur voit. Nouveau fichier ; idempotent ; aucune
-- version déjà en ligne réécrite : une démo déjà publiée est mise à jour quand elle est republiée.
--  * private.dataset_published : lignes du manifeste. Colonnes d'un graphique (et leurs libellés) : toutes les lignes. Mode
--    « première ligne » : la première en entier. Mode « selon le lien » : aucune, sauf les colonnes d'un graphique.
--  * demo_versions.dataset_rows : les lignes complètes de la version, lues par le serveur seulement.
--  * public.dataset_row : la ligne d'un visiteur (lien personnalisé ou valeur), avec le même accès que la démo et un débit
--    limité. Toujours null sinon, sans dire pourquoi.

alter table public.demo_versions add column if not exists dataset_rows jsonb;

create or replace function private.dataset_published(p_dataset jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with c as (
    -- Colonnes montrées par un graphique : la sienne, et celle de ses libellés (même choix que le lecteur, datasetChartRows)
    select coalesce(array_agg(distinct n.col) filter (where n.col is not null), '{}') as cols
      from jsonb_array_elements(case when jsonb_typeof(p_dataset -> 'bindings') = 'array' then p_dataset -> 'bindings' else '[]'::jsonb end) b
      cross join lateral (values (b ->> 'column'),
        (case when p_dataset ->> 'linkColumn' <> b ->> 'column' then p_dataset ->> 'linkColumn'
              else (select x.v from jsonb_array_elements_text(p_dataset -> 'columns') with ordinality x(v, o)
                     where x.v <> b ->> 'column' order by x.o limit 1) end)) n(col)
     where b ->> 'kind' = 'chart'
  )
  select p_dataset
    || jsonb_build_object('remote', true, 'rows', coalesce((
         select jsonb_agg(case when r.o = 1 and p_dataset ->> 'rowMode' is distinct from 'link' then r.v else (
                    select jsonb_agg(case when x.name = any (c.cols) then r.v -> (x.o::int - 1) else '""'::jsonb end order by x.o)
                      from jsonb_array_elements_text(p_dataset -> 'columns') with ordinality x(name, o)) end order by r.o)
           from jsonb_array_elements(p_dataset -> 'rows') with ordinality r(v, o)
          where cardinality(c.cols) > 0 or (r.o = 1 and p_dataset ->> 'rowMode' is distinct from 'link')), '[]'::jsonb))
    from c
$$;
revoke all on function private.dataset_published(jsonb) from public, anon, authenticated;

create or replace function public.demo_versions_reduced() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.manifest := private.manifest_quiet(private.manifest_cut_videos(private.manifest_reduced(new.manifest)));
  if jsonb_typeof(new.manifest -> 'dataset') = 'object' and not (new.manifest -> 'dataset' ? 'remote') then
    new.dataset_rows := new.manifest #> '{dataset,rows}';
    new.manifest := jsonb_set(new.manifest, '{dataset}', private.dataset_published(new.manifest -> 'dataset'));
  end if;
  return new;
end $$;
revoke all on function public.demo_versions_reduced() from public, anon, authenticated;

-- ===== Ligne d'un visiteur =====
create table if not exists public.dataset_row_attempts (
  demo_id uuid not null references public.demos (id) on delete cascade,
  client_key text not null check (char_length(client_key) = 64),
  misses int not null default 0,
  calls int not null default 0,
  window_start timestamptz not null default now(),
  primary key (demo_id, client_key)
);
alter table public.dataset_row_attempts enable row level security;
revoke all on public.dataset_row_attempts from anon, authenticated;

/**
 * p_value : valeur de la colonne de correspondance (adresse ou lien). p_link : jeton du lien personnalisé, dont la ligne
 * choisie passe avant la valeur, dans les deux modes. p_grant : accès déjà remis au visiteur d'une démo protégée. Réponse : la ligne, dans l'ordre
 * des colonnes du manifeste, ou null. Une valeur inconnue, une démo sans jeu de données, fermée, ou un débit dépassé : null.
 * Débit par visiteur et par démo, sur 10 minutes : 20 valeurs inconnues, 1 000 demandes. Un lien personnalisé n'y compte pas :
 * son jeton ne se devine pas, et une classe entière peut l'ouvrir derrière la même adresse.
 */
create or replace function public.dataset_row(p_demo uuid, p_value text default null, p_link text default null, p_grant text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  k constant text := encode(sha256(convert_to(p_demo::text || '|' || coalesce(private.request_ip(), 'inconnue'), 'UTF8')), 'hex');
  a public.dataset_row_attempts;
  v record;
  n int;
  col int;
  res jsonb;
begin
  if p_demo is null or char_length(coalesce(p_value, '')) > 200 or char_length(coalesce(p_link, '')) > 100 then return null; end if;
  select dv.dataset_rows as rows, dv.manifest -> 'dataset' as ds into v
    from public.demos d join public.demo_versions dv on dv.id = d.current_version_id
   where d.id = p_demo and d.status = 'published' and d.deleted_at is null and dv.dataset_rows is not null;
  if not found then return null; end if;
  if public.demo_gate(p_demo, null, left(p_grant, 100)) ->> 'status' is distinct from 'ok' then return null; end if;

  if p_link is not null then
    select l.dataset_row into n from public.share_links l
     where l.token = p_link and l.demo_id = p_demo and l.is_active and (l.expires_at is null or l.expires_at > now());
    if n is not null and n >= 0 then res := v.rows -> n; end if;
    if res is not null then return res; end if;
  end if;
  if v.ds ->> 'rowMode' is distinct from 'link' or btrim(coalesce(p_value, '')) = '' then return null; end if;

  delete from public.dataset_row_attempts where demo_id = p_demo and window_start < now() - interval '10 minutes';
  insert into public.dataset_row_attempts as t (demo_id, client_key, calls) values (p_demo, k, 1)
    on conflict (demo_id, client_key) do update set calls = t.calls + 1
    returning * into a;
  if a.misses >= 20 or a.calls > 1000 then return null; end if;

  select x.o::int - 1 into col from jsonb_array_elements_text(v.ds -> 'columns') with ordinality x(name, o)
   where x.name = v.ds ->> 'linkColumn' limit 1;
  select r.v into res from jsonb_array_elements(v.rows) with ordinality r(v, o)
   where lower(btrim(r.v ->> col)) = lower(btrim(p_value)) order by r.o limit 1;
  if res is null then
    update public.dataset_row_attempts set misses = misses + 1 where demo_id = p_demo and client_key = k;
  end if;
  return res;
end $$;
revoke all on function public.dataset_row(uuid, text, text, text) from public;
grant execute on function public.dataset_row(uuid, text, text, text) to anon, authenticated;

-- ===== Démos en ligne publiées avant =====
create or replace function private.manifest_dataset_outdated(p_manifest jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_manifest -> 'dataset') = 'object'
     and not (p_manifest -> 'dataset' ? 'remote')
     and private.dataset_published(p_manifest -> 'dataset') -> 'rows' is distinct from p_manifest #> '{dataset,rows}'
$$;
revoke all on function private.manifest_dataset_outdated(jsonb) from public, anon, authenticated;

create or replace function public.demos_data_to_update(p_ws uuid, p_demo uuid default null)
returns table (demo_id uuid, title text) language sql stable security definer set search_path = '' as $$
  select d.id, d.title
    from public.demos d
    join public.demo_versions v on v.id = d.current_version_id
   where public.has_role(p_ws, 'viewer')
     and d.workspace_id = p_ws and d.status = 'published'
     and (p_demo is null or d.id = p_demo)
     and d.deleted_at is null
     and public.folder_visible(d.workspace_id, d.folder_id)
     and (private.manifest_data_outdated(v.manifest) or private.manifest_videos_outdated(v.manifest)
          -- Onglet, titre de page ou site autorisé que le manifeste porte encore
          or private.manifest_quiet(v.manifest) is distinct from v.manifest
          or private.manifest_dataset_outdated(v.manifest))
   order by d.title, d.id;
$$;
revoke all on function public.demos_data_to_update(uuid, uuid) from public, anon;
grant execute on function public.demos_data_to_update(uuid, uuid) to authenticated;
