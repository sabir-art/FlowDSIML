-- Page capturée : hauteur de défilement au moment de la capture (steps.html_meta.scroll, posée par l'extension 0.4.31) dans la
-- version publiée, pour que le lecteur ouvre la page au même endroit. Absente : page ouverte en haut, comme avant.
-- Déclencheur à part : publish_demo ne change pas. Idempotent ; aucune version déjà en ligne réécrite.

/** « { x, y } » en pixels entiers, bornés, si la page n'était pas en haut à gauche ; sinon, ou si la valeur est mal formée, null. */
create or replace function private.html_scroll(p_meta jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with v as (
    select case when jsonb_typeof(p_meta -> 'scroll' -> 'x') = 'number' then least(greatest(round((p_meta -> 'scroll' ->> 'x')::numeric), 0), 9999999)::int else 0 end as x,
           case when jsonb_typeof(p_meta -> 'scroll' -> 'y') = 'number' then least(greatest(round((p_meta -> 'scroll' ->> 'y')::numeric), 0), 9999999)::int else 0 end as y
  )
  select case when v.x > 0 or v.y > 0 then jsonb_build_object('x', v.x, 'y', v.y) end from v
$$;
revoke all on function private.html_scroll(jsonb) from public, anon, authenticated;

create or replace function private.demo_versions_html_scroll() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_at jsonb;
begin
  if jsonb_typeof(new.manifest -> 'steps') is distinct from 'array' then return new; end if;
  select jsonb_object_agg(s.id::text, private.html_scroll(s.html_meta)) into v_at
    from public.live_steps() s
   where s.demo_id = new.demo_id and s.kind::text = 'html' and private.html_scroll(s.html_meta) is not null;
  if v_at is null then return new; end if;
  new.manifest := jsonb_set(new.manifest, '{steps}', (
    select coalesce(jsonb_agg(
             case when v_at ? (st ->> 'id') and jsonb_typeof(st -> 'html') = 'object'
                  then jsonb_set(st, '{html,scroll}', v_at -> (st ->> 'id')) else st end order by ord), '[]'::jsonb)
      from jsonb_array_elements(new.manifest -> 'steps') with ordinality as e(st, ord)));
  return new;
end $$;
revoke all on function private.demo_versions_html_scroll() from public, anon, authenticated;

drop trigger if exists demo_versions_html_scroll on public.demo_versions;
create trigger demo_versions_html_scroll before insert on public.demo_versions
  for each row execute function private.demo_versions_html_scroll();
