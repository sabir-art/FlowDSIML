import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audit, blank, destructive, keyOf } from './check-migrations-destructives.mjs';

const kinds = (sql) => destructive(sql).map((d) => `${d.kind}:${d.target}`);

test('relève drop table, drop schema, drop column, truncate et delete sans where', () => {
  assert.deepEqual(
    kinds(`
      drop table if exists public.clients;
      drop schema ancien cascade;
      alter table public.demos drop column if exists titre;
      truncate table public.journal;
      delete from public.steps;
    `),
    [
      'drop table:public.clients',
      'drop schema:ancien',
      'drop column:titre',
      'truncate:public.journal',
      'delete sans where:public.steps',
    ],
  );
});

test('laisse passer un delete avec condition, y compris sur plusieurs lignes', () => {
  assert.deepEqual(kinds('delete from public.steps\n  where demo_id = p_demo;'), []);
  assert.deepEqual(kinds('delete from public.a using public.b where a.id = b.id;'), []);
});

test('ignore les tables temporaires, les commentaires et les chaînes', () => {
  assert.deepEqual(
    kinds(`
      create temp table _map (id uuid);
      drop table if exists _map;
      drop table if exists pg_temp._autre;
      -- drop table public.clients;
      /* truncate public.journal; */
      select 'delete from public.steps;';
    `),
    [],
  );
});

test('ne confond pas un déclencheur ou des droits avec un truncate', () => {
  assert.deepEqual(kinds('create trigger t before truncate on public.audit execute function refuse();'), []);
  assert.deepEqual(kinds('revoke update, delete, truncate on public.journal from authenticated;'), []);
});

test('lit aussi le corps des fonctions', () => {
  const sql =
    'create function vider() returns void language plpgsql as $$ begin delete from public.steps; end $$;';
  assert.deepEqual(kinds(sql), ['delete sans where:public.steps']);
});

test('la mention « destructif : accepté » sur la ligne ou juste au-dessus fait passer', () => {
  const dessus = destructive(
    '-- destructif : accepté (propriétaire, table jamais utilisée)\ndrop table public.vieux;',
  );
  assert.equal(dessus[0].accepted, true);
  const meme = destructive('drop table public.vieux; -- destructif : accepté (propriétaire)');
  assert.equal(meme[0].accepted, true);
  const loin = destructive('-- destructif : accepté\n\n\ndrop table public.vieux;');
  assert.equal(loin[0].accepted, false);
});

test('garde les numéros de ligne', () => {
  assert.equal(blank("a -- x\n'b\nc'\nd").split('\n').length, 4);
  assert.equal(destructive('select 1;\n\ndrop table public.t;')[0].line, 3);
});

test('audit : une instruction connue passe, une de plus dans le même fichier est refusée', () => {
  const sql = 'drop table public.t;';
  const known = { [keyOf('a.sql', { kind: 'drop table', target: 'public.t' })]: 1 };
  assert.deepEqual(audit([{ file: 'a.sql', sql }], known), []);
  assert.equal(audit([{ file: 'a.sql', sql: `${sql}\n${sql}` }], known).length, 1);
  assert.equal(audit([{ file: 'b.sql', sql }], known).length, 1);
  assert.deepEqual(audit([{ file: 'b.sql', sql: `-- destructif : accepté (essai)\n${sql}` }], known), []);
});
