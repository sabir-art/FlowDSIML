import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, schemaNames, typesNames } from './check-db-types.mjs';

const TYPES = `export type Json = string | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      demos: {
        Row: {
          id: string;
          settings: NonNullable<Json>;
          title: string | null;
        };
        Insert: { id?: string; title?: string | null; oubli?: string };
        Relationships: [{ foreignKeyName: 'x'; columns: ['id']; referencedRelation: 'steps' }];
      };
      events: { Row: { id: number; "t": string }; Insert: { id?: number } };
      events_2026_12: { Row: { id: number; t: string } };
    };
    Views: { [_ in never]: never };
    Functions: {
      ab_end: { Args: { p_keep?: string; p_test: string }; Returns: undefined };
      demo_gate:
        | { Args: { p_demo: string }; Returns: Json }
        | { Args: { p_demo: string; p_email: string }; Returns: Json };
      now_utc: { Args: never; Returns: string };
    };
    Enums: { [_ in never]: never };
  };
};
`;
const tsv = (rows) => rows.map((r) => r.join('\t')).join('\n');
const DB = [
  ['function', 'ab_end', ''],
  ['function', 'demo_gate', ''],
  ['function', 'now_utc', ''],
  ['partitioned', 'events', ''],
  ['table', 'demos', 'id'],
  ['table', 'demos', 'settings'],
  ['table', 'demos', 'title'],
  ['table', 'events', 'id'],
  ['table', 'events', 't'],
];

test('database.ts : tables et colonnes de Row, fonctions (surcharges comprises), pas les autres clés', () => {
  const t = typesNames(TYPES);
  assert.deepEqual(t.tables, {
    demos: ['id', 'settings', 'title'],
    events: ['id', 't'],
    events_2026_12: ['id', 't'],
  });
  assert.deepEqual(t.views, {});
  assert.deepEqual(t.functions, ['ab_end', 'demo_gate', 'now_utc']);
});

test('types à jour : aucun écart ; les partitions datées ne comptent pas', () => {
  assert.deepEqual(compare(schemaNames(tsv(DB)), typesNames(TYPES)), []);
});

test('dérive : table, colonne ou fonction ajoutée par une migration sans régénérer les types', () => {
  const db = schemaNames(
    tsv([
      ...DB,
      ['table', 'invitations', 'id'],
      ['table', 'demos', 'archived_at'],
      ['function', 'invitation_status', ''],
    ]),
  );
  assert.deepEqual(compare(db, typesNames(TYPES)), [
    'table « invitations » : dans la base, absente de database.ts',
    'table « demos » : colonne « archived_at » absente de database.ts',
    'fonction « invitation_status » : dans la base, absente de database.ts',
  ]);
});

test('dérive inverse : database.ts garde une table, une colonne ou une fonction retirée de la base', () => {
  const db = schemaNames(tsv(DB.filter((r) => r[1] !== 'now_utc' && r[2] !== 'title' && r[1] !== 'events')));
  const gaps = compare(db, typesNames(TYPES));
  assert.ok(gaps.includes('table « events » : dans database.ts, absente de la base'));
  // sans table partitionnée déclarée, une « partition » de database.ts redevient une table ordinaire
  assert.ok(gaps.includes('table « events_2026_12 » : dans database.ts, absente de la base'));
  assert.ok(gaps.includes('table « demos » : colonne « title » absente de la base'));
  assert.ok(gaps.includes('fonction « now_utc » : dans database.ts, absente de la base'));
  assert.equal(gaps.length, 4);
});
