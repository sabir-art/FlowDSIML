-- Tests pgTAP : r093, lecture du centre de formation par un administrateur. La table n'est ouverte en lecture
-- que colonne par colonne : l'app nomme ces colonnes (pages/center/api.ts) ; `select *` est refusé en entier.
begin;
set search_path = public, extensions;
select plan(4);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000093a1', 'admin-r093@example.com');
create function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.login('00000000-0000-0000-0000-0000000093a1');
create temp table ctx as select (public.create_workspace('Espace r093 Exemple')).id as ws;
grant all on ctx to authenticated, anon, service_role;

select is(
  (select string_agg(column_name::text, ',' order by column_name::text) from information_schema.column_privileges
    where grantee = 'authenticated' and privilege_type = 'SELECT' and table_schema = 'public'
      and table_name = 'training_centers'),
  'access_mode,catalog_notice,draft,password_changed_at,public_page,public_page_enabled,published,published_at,slug,updated_at,workspace_id',
  'colonnes du centre lisibles par un membre connecté (celles que lit l''app)'
);
select lives_ok(
  $$select workspace_id, slug, draft, published, published_at, access_mode, password_changed_at, updated_at,
      public_page, public_page_enabled from public.training_centers where workspace_id = (select ws from ctx)$$,
  'r093 : la requête de la page Centre de formation passe pour un administrateur'
);
select throws_ok(
  $$select training_centers.* from public.training_centers$$,
  '42501', null,
  'select * refusé : password_hash et les colonnes internes restent fermées'
);
select throws_ok(
  $$select password_hash from public.training_centers$$,
  '42501', null,
  'le condensé du mot de passe du centre ne se lit pas'
);

select * from finish();
rollback;
