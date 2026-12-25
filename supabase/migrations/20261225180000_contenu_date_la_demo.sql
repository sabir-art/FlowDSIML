-- Le statut « Modifiée » suit le contenu (accord du chef du 25/12). Avant, seule une modification de la ligne « démo »
-- la datait : une démo publiée dont on changeait une étape restait « Publiée ».
--  * étape, hotspot, chapitre, formulaire ou question ajouté, changé ou retiré : la démo prend la date du jour ;
--  * ne datent pas : la purge de la corbeille, une ligne réécrite à l'identique, les notes du présentateur (jamais
--    publiées), le journal et les corbeilles de l'assistant ;
--  * publier ou retirer ne date plus la démo : son contenu n'a pas changé. Un envoi de fichiers de plus de 2 s la rendait
--    « Modifiée » dès sa mise en ligne.
-- Les démos existantes ne sont pas rattrapées. Aucune donnée modifiée ; rejouable.

-- `security definer` : les membres n'ont pas le droit d'écrire `demos.updated_at`. La fonction n'écrit que cette date, une
-- fois par transaction ; `demos` n'écrit dans aucune des cinq tables, le déclencheur ne se relance donc pas.
create or replace function private.content_dates_demo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_skip constant text[] := array['created_at', 'updated_at', 'presenter_notes'];
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - v_skip end;
  b jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - v_skip end;
begin
  if tg_table_name = 'steps' then
    -- Étape déjà à la corbeille, avant et après : purge, ou lien coupé par une autre suppression
    if (a is null or a ->> 'deleted_at' is not null) and (b is null or b ->> 'deleted_at' is not null) then return null; end if;
  elsif tg_table_name = 'hotspots' then
    -- Hotspot d'une étape à la corbeille, ou emporté par sa purge
    if not exists (select 1 from public.live_steps() s where s.id = (coalesce(b, a) ->> 'step_id')::uuid) then return null; end if;
  elsif tg_table_name = 'quiz_questions' and tg_op = 'UPDATE' and b ->> 'step_id' is null and a ->> 'step_id' is not null
        and not exists (select 1 from public.live_steps() s where s.id = (a ->> 'step_id')::uuid) then
    -- Lien coupé par la purge de l'étape
    a := a - 'step_id';
    b := b - 'step_id';
  end if;
  if a is not distinct from b then return null; end if;
  update public.demos set updated_at = now()
   where id = (coalesce(b, a) ->> 'demo_id')::uuid and updated_at < now();
  return null;
end $$;
revoke all on function private.content_dates_demo() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['steps', 'hotspots', 'chapters', 'forms', 'quiz_questions'] loop
    execute format('drop trigger if exists content_dates_demo on public.%I', t);
    execute format('create trigger content_dates_demo after insert or update or delete on public.%I
                      for each row execute function private.content_dates_demo()', t);
  end loop;
end $$;

-- La démo elle-même : comme set_updated_at, sauf quand seuls le statut ou la version en ligne changent
create or replace function private.demo_updated_at()
returns trigger language plpgsql set search_path = '' as $$
declare v_skip constant text[] := array['status', 'current_version_id'];
begin
  if to_jsonb(new) <> to_jsonb(old) and to_jsonb(new) - v_skip = to_jsonb(old) - v_skip then return new; end if;
  new.updated_at := coalesce(nullif(current_setting('tutoclick.updated_at', true), '')::timestamptz, now());
  return new;
end $$;
revoke all on function private.demo_updated_at() from public, anon, authenticated;
drop trigger if exists set_updated_at on public.demos;
create trigger set_updated_at before update on public.demos
  for each row execute function private.demo_updated_at();
