-- Vidéos publiées, règle de coupe r3 : le fichier publié n'occupe plus la place de ses coupes. Même calcul que l'app (CUT_RULE de
-- publishVideos.ts). Les noms des règles précédentes restent reconnus. Idempotent ; aucune version déjà en ligne réécrite.

/** Nom du fichier publié d'une vidéo : règle en cours, sinon les précédentes (onglet resté sur l'ancienne app), sinon null. */
create or replace function private.video_published_name(p_demo uuid, p_url text, p_cuts jsonb)
returns text language sql stable security definer set search_path = '' as $$
  with c as (
    select string_agg((k.v ->> 'from') || '-' || (k.v ->> 'to'), ',' order by k.o) as list
      from jsonb_array_elements(p_cuts) with ordinality k(v, o)
  ), n as (
    select r.o, regexp_replace(p_url, '\.(webm|mp4)$', '-c1-' || left(encode(sha256(convert_to(r.rule || c.list, 'UTF8')), 'hex'), 12) || '.\1') as name
      from c, (values (1, 'r3:'), (2, 'r2:')) r(o, rule) where c.list is not null
    union all
    select 3, private.video_clean_name(p_url, p_cuts)
  )
  select n.name from n where private.published_has(p_demo, n.name) order by n.o limit 1
$$;
revoke all on function private.video_published_name(uuid, text, jsonb) from public, anon, authenticated;
