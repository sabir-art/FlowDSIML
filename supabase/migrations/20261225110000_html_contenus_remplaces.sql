-- Un texte, une image ou un graphique remplacé suit la même règle qu'un contenu masqué (décision du chef du 25/12) : la
-- page est publiée en copie fixe, et le nom de son fichier dépend aussi du graphique redessiné.
-- Redéfinit les deux fonctions de 20261225100000_html_masquages_publies.sql, que publish_demo appelle. Idempotent.

-- ===== Opérations d'une page HTML (mêmes listes que packages/core/src/htmlBake.ts) =====
create or replace function private.html_ops_masked(p_ops jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_ops) = 'array' then p_ops else '[]'::jsonb end) o
                  where o ->> 'op' in ('blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart'));
$$;
revoke all on function private.html_ops_masked(jsonb) from public, anon, authenticated;

-- Texte vide sans opération de ce type : le nom du fichier publié ne change pas
create or replace function private.html_baked_ops(p_ops jsonb)
returns text language sql immutable set search_path = '' as $$
  select coalesce(string_agg((o.op - 'before')::text, ',' order by o.ord), '')
    from jsonb_array_elements(case when jsonb_typeof(p_ops) = 'array' then p_ops else '[]'::jsonb end)
         with ordinality as o(op, ord)
   where o.op ->> 'op' in ('blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart');
$$;
revoke all on function private.html_baked_ops(jsonb) from public, anon, authenticated;
