import { describe, expect, it } from 'vitest';
import type { StepRow } from '../types';
import { arrange, describeEntry, many, type Change, type HistoryEntry, type StructOp } from './undoHistory';

const at = {
  stepNumber: (id: string) => ({ s1: 1, s2: 2 })[id] ?? 0,
  stepOfHotspot: (id: string) => ({ h1: 's1', h2: 's2' })[id],
};
const change = (table: Change['table'], id: string, after: Record<string, unknown>): Change => ({
  table,
  id,
  before: {},
  after,
});
const entry = (changes: Change[], more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  changes,
  key: null,
  at: 0,
  ...more,
});
const nom = (e: HistoryEntry) => describeEntry(e, at);

describe('describeEntry', () => {
  it('nomme le champ d’une étape, avec son numéro', () => {
    expect(nom(entry([change('steps', 's2', { title: 'x' })]))).toEqual({
      key: 'stepTitle',
      params: { n: 2 },
    });
    expect(nom(entry([change('steps', 's1', { blurs: [] })])).key).toBe('stepBlur');
    expect(nom(entry([change('steps', 's1', { options: {} })])).key).toBe('step');
    expect(
      nom(entry([change('steps', 's1', { image_path: 'a', image_width: 1, element_meta: {} })])).key,
    ).toBe('stepImage');
  });
  it('nomme la bulle ou la place du hotspot, par son étape', () => {
    expect(nom(entry([change('hotspots', 'h2', { body: 'x' })]))).toEqual({
      key: 'bubble',
      params: { n: 2 },
    });
    expect(nom(entry([change('hotspots', 'h1', { x: 0.1, y: 0.2 })])).key).toBe('hotspotPlace');
    expect(nom(entry([change('hotspots', 'h1', { action: null })])).key).toBe('hotspot');
  });
  it('plusieurs lignes : une seule étape, ou plusieurs éléments', () => {
    expect(
      nom(entry([change('steps', 's1', { title: '' }), change('hotspots', 'h1', { body: '' })])),
    ).toEqual({
      key: 'step',
      params: { n: 1 },
    });
    expect(nom(entry([change('steps', 's1', { title: '' }), change('steps', 's2', { title: '' })])).key).toBe(
      'several',
    );
  });
  it('retour à une version publiée (VE-02)', () => {
    expect(nom({ changes: [], key: null, at: 0, struct: { kind: 'version', n: 2, kept: 'k' } })).toEqual({
      key: 'version',
      params: { n: 2 },
    });
  });
  it('étape disparue, démo, assistant', () => {
    expect(nom(entry([change('steps', 'zz', { title: '' })])).key).toBe('other');
    expect(nom(entry([change('demos', 'd', { title: '' })])).key).toBe('demoTitle');
    expect(nom(entry([change('demos', 'd', { settings: {} })])).key).toBe('demo');
    expect(nom(entry([change('steps', 's1', { title: '' })], { tag: 'c1' })).key).toBe('assistant');
  });
  it('actions de structure', () => {
    const steps = [{ id: 's9' }] as StepRow[];
    const op: StructOp = {
      kind: 'steps',
      removed: true,
      verb: 'delete',
      steps,
      hotspots: [],
      order: [],
      n: 2,
    };
    expect(nom(entry([], { struct: op }))).toEqual({ key: 'step_delete', params: { n: 2 } });
    expect(
      nom(entry([], { struct: { ...op, removed: false, verb: 'import', steps: [...steps, ...steps] } })),
    ).toEqual({ key: 'steps_import', params: { count: 2 } });
    // Assistant : plusieurs lignes d'une même action ; une seule se dit comme une action simple
    const ligne = { kind: 'hotspot', removed: true, row: {} } as unknown as StructOp;
    expect(nom(entry([], { tag: 'c1', struct: many([ligne, ligne]) }))).toEqual({
      key: 'hotspots_delete',
      params: { count: 2 },
    });
    expect(nom(entry([], { tag: 'c1', struct: many([ligne]) }))).toEqual({ key: 'hotspot_delete' });
    expect(nom(entry([], { struct: { kind: 'move', before: [], after: [], n: 3 } }))).toEqual({
      key: 'step_move',
      params: { n: 3 },
    });
  });
});

describe('arrange', () => {
  const r = (ids: string) => [...ids].map((id) => ({ id }));
  const ids = (l: Array<{ id: string }>) => l.map((x) => x.id).join('');
  it('remet l’ordre voulu', () => {
    expect(ids(arrange(r('acbd'), [...'abcd']))).toBe('abcd');
  });
  it('une étape remise retrouve sa place', () => {
    expect(ids(arrange(r('acdb'), [...'abcd']))).toBe('abcd');
  });
  it('une étape ajoutée depuis reste après la même voisine', () => {
    expect(ids(arrange(r('aXcb'), [...'abc']))).toBe('aXbc');
    expect(ids(arrange(r('Xab'), [...'ab']))).toBe('Xab');
  });
  it('un identifiant absent est ignoré', () => {
    expect(ids(arrange(r('ab'), [...'azb']))).toBe('ab');
  });
});
