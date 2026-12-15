-- Schéma public après les migrations, pour le garde scripts/check-db-types.mjs (dérive de
-- packages/supabase-types/src/database.ts). Une ligne par colonne de table ou de vue (avec son type, « notnull » ou
-- « null », le nom de l'énumération s'il y en a une, « defaut » si l'insertion peut l'omettre, « jamais » si elle ne
-- peut pas l'écrire), une par fonction,
-- une par argument d'entrée de fonction.
-- Hors comparaison : les partitions (events_AAAA_MM, créées selon la date) et les fonctions de déclencheur,
-- que le générateur de types ne liste pas.
with fns as (
  select p.*
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
   where p.prokind = 'f'
     and p.prorettype not in ('pg_catalog.trigger'::regtype, 'pg_catalog.event_trigger'::regtype)
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
), args as (
  -- Arguments d'entrée (IN, INOUT, VARIADIC) dans l'ordre ; « defaut » pour les derniers, qui ont une valeur par défaut
  select f.oid, f.proname, f.pronargs, f.pronargdefaults, coalesce(f.proargnames[u.k], '') as arg, u.t,
         row_number() over (partition by f.oid order by u.k) as pos
    from fns f
    cross join lateral unnest(coalesce(f.proallargtypes, f.proargtypes::oid[]), f.proargmodes)
                       with ordinality as u(t, mode, k)
   where u.mode is null or u.mode in ('i', 'b', 'v')
)
select 'table', c.relname, a.attname, format_type(a.atttypid, a.atttypmod),
       case when a.attnotnull then 'notnull' else 'null' end,
       case when ty.typtype = 'e' then ty.typname else '' end,
       -- identité « always » ou colonne calculée : jamais écrite (« never ») ; valeur par défaut : facultative
       case when a.attidentity = 'a' or a.attgenerated <> '' then 'jamais'
            when a.atthasdef or a.attidentity <> '' then 'defaut' else '' end
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  join pg_type ty on ty.oid = a.atttypid
 where c.relkind in ('r', 'p') and not c.relispartition
union all
select 'view', c.relname, a.attname, format_type(a.atttypid, a.atttypmod),
       case when a.attnotnull then 'notnull' else 'null' end,
       case when ty.typtype = 'e' then ty.typname else '' end, ''
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  join pg_type ty on ty.oid = a.atttypid
 where c.relkind in ('v', 'm')
union all
-- tables partitionnées : leurs partitions, nommées « <table>_… », sont ignorées des deux côtés
select 'partitioned', c.relname, '', '', '', '', ''
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
 where c.relkind = 'p'
union all
select distinct 'function', f.proname, '', '', '', '', '' from fns f
union all
-- nombre de définitions d'une fonction : au-delà d'une, surcharge (seul le nom est comparé)
select 'overloads', f.proname, count(*)::text, '', '', '', '' from fns f group by f.proname
union all
select 'arg', a.proname, a.arg, format_type(a.t, null),
       case when a.pos > a.pronargs - a.pronargdefaults then 'defaut' else '' end,
       case when ty.typtype = 'e' then ty.typname else '' end, ''
  from args a
  join pg_type ty on ty.oid = a.t
 order by 1, 2, 3;
