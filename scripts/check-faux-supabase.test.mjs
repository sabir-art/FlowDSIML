import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { audit, citedTables, declared, servedEdge, servedRpcs } from './check-faux-supabase.mjs';

const TYPES = `export type Database = {
  graphql_public: {
    Functions: {
      graphql: { Args: {}; Returns: unknown };
    };
  };
  public: {
    Tables: {
      demos: {
        Row: { id: string };
      };
      steps: {
        Row: { id: string };
      };
    };
    Views: {
      demo_stats: {
        Row: { id: string };
      };
    };
    Functions: {
      list_members: { Args: { p_workspace: string }; Returns: unknown };
      merge_tags:
        | { Args: { p_from: string }; Returns: undefined }
        | { Args: { p_from: string; p_to: string }; Returns: undefined };
    };
  };
};
`;
const FAKE = `
    if (p.startsWith('/functions/v1/open-demo')) return 1;
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.split('/').pop();
      if (fn === 'list_members') return 2;
      switch (fn) {
        case 'merge_tags':
          return 3;
      }
    }
    if (p.startsWith('/rest/v1/')) {
      const t = state.tables;
      switch (op) {
        case 'eq':
          return t.demos;
      }
      return state.tables.steps;
    }
`;
const base = { fake: FAKE, types: TYPES, edgeDirs: new Set(['open-demo']) };

test('lit les rubriques du schéma public seulement, surcharges comprises', () => {
  assert.deepEqual([...declared(TYPES, 'Tables')], ['demos', 'steps']);
  assert.deepEqual([...declared(TYPES, 'Views')], ['demo_stats']);
  assert.deepEqual([...declared(TYPES, 'Functions')], ['list_members', 'merge_tags']);
});

test('relève les RPC du bloc rpc seulement, les tables et les fonctions Edge', () => {
  assert.deepEqual([...servedRpcs(FAKE)].sort(), ['list_members', 'merge_tags']);
  assert.deepEqual([...citedTables(FAKE, ['state.tables.demo_stats.push(x)'])].sort(), [
    'demo_stats',
    'demos',
    'steps',
  ]);
  assert.deepEqual([...servedEdge(FAKE)], ['open-demo']);
});

test('un faux fidèle passe', () => {
  assert.deepEqual(audit(base), []);
});

test('une RPC, une table ou une fonction Edge inconnue est vue', () => {
  const fake = FAKE.replace("'merge_tags'", "'merge_tagz'").replace('t.demos', 't.demoz');
  assert.deepEqual(audit({ ...base, fake, edgeDirs: new Set() }), [
    { kind: 'fonction RPC', name: 'merge_tagz' },
    { kind: 'table', name: 'demoz' },
    { kind: 'fonction Edge', name: 'open-demo' },
  ]);
  assert.deepEqual(audit({ ...base, others: ['state.tables.ghosts = []'] }), [
    { kind: 'table', name: 'ghosts' },
  ]);
});

test('un faux ou des types illisibles échouent au lieu de passer à vide', () => {
  assert.equal(audit({ ...base, fake: 'rien' })[0].kind, 'structure');
  assert.equal(audit({ ...base, types: '' })[0].kind, 'structure');
});

test('le faux du dépôt ne sert que des noms de la vraie base', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const dir = new URL('../apps/web/e2e/', import.meta.url);
  const others = readdirSync(dir)
    .filter((f) => f.endsWith('.cjs') && f !== 'fake-supabase.cjs')
    .map((f) => readFileSync(new URL(f, dir), 'utf8'));
  const edgeDirs = new Set(readdirSync(new URL('../supabase/functions/', import.meta.url)));
  const fake = read('apps/web/e2e/fake-supabase.cjs');
  assert.deepEqual(
    audit({ fake, others, types: read('packages/supabase-types/src/database.ts'), edgeDirs }),
    [],
  );
  assert.ok(servedRpcs(fake).size > 100);
});
