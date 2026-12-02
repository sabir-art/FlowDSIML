-- Noms du schéma public après les migrations, pour le garde scripts/check-db-types.mjs (dérive de
-- packages/supabase-types/src/database.ts). Une ligne par colonne de table ou de vue, une par fonction.
-- Hors comparaison : les partitions (events_AAAA_MM, créées selon la date) et les fonctions de déclencheur,
-- que le générateur de types ne liste pas.
select 'table', c.relname, a.attname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
 where c.relkind in ('r', 'p') and not c.relispartition
union all
select 'view', c.relname, a.attname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
 where c.relkind in ('v', 'm')
union all
-- tables partitionnées : leurs partitions, nommées « <table>_… », sont ignorées des deux côtés
select 'partitioned', c.relname, ''
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
 where c.relkind = 'p'
union all
select distinct 'function', p.proname, ''
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
 where p.prokind = 'f'
   and p.prorettype not in ('pg_catalog.trigger'::regtype, 'pg_catalog.event_trigger'::regtype)
   and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
 order by 1, 2, 3;
