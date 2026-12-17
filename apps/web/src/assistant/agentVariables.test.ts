import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: [
      {
        id: 's1',
        kind: 'image',
        title: 'Bienvenue chez Acme',
        body: 'Acme vous accompagne. {{first_name}}, Acme !',
        options: {},
        cta: null,
        video: {},
        chapter_id: null,
        zoom: null,
        blurs: [],
        image_path: 'cap/s1.png',
      },
    ],
    hotspots: [
      { id: 'h1', step_id: 's1', position: 0, title: 'Chez Acme', body: '', x: 0, y: 0, w: 0, h: 0 },
    ],
    variables: [{ id: 'v1', key: 'company_short', label: 'Nom court', default_value: 'votre équipe' }],
    demo: { id: 'd1', settings: {} },
  }) as unknown as EditSnapshot;
const plan = (input: Record<string, unknown>) => planEdit('apply_variable', input, snap());

describe('apply_variable (outils « plus tard », groupe 1)', () => {
  it('remplace chaque occurrence du passage dans un seul texte, sans toucher aux autres variables', () => {
    const r = plan({ key: 'company', item: 's:s1:body', find: 'Acme' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit.tool).toBe('apply_variable');
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 's1',
        before: { body: 'Acme vous accompagne. {{first_name}}, Acme !' },
        after: { body: '{{company}} vous accompagne. {{first_name}}, {{company}} !' },
      },
    ]);
    // Aperçu « texte » : la carte rend la variable en puce (VarText), jamais en {{…}}
    expect(r.edit.preview[0]).toMatchObject({ field: 'body', kind: 'text', step: 1 });
  });

  it('variable de l’espace et texte d’une bulle', () => {
    const r = plan({ key: 'company_short', item: 'h:h1:title', find: 'Acme' });
    expect(r.ok && r.edit.changes[0]).toMatchObject({
      table: 'hotspots',
      id: 'h1',
      after: { title: 'Chez {{company_short}}' },
    });
  });

  it('refus : variable inconnue, texte inconnu, passage absent, vide ou contenant une accolade', () => {
    expect(plan({ key: 'inconnue', item: 's:s1:body', find: 'Acme' })).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(plan({ key: 'company', item: 's:s9:body', find: 'Acme' })).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(plan({ key: 'company', item: 's:s1:cta', find: 'Acme' })).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(plan({ key: 'company', item: 's:s1:body', find: 'Globex' })).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
    for (const find of ['', '  ', '{{first_name}}', 'a}'])
      expect(plan({ key: 'company', item: 's:s1:body', find })).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(plan({ key: 'company', item: 's:s1:body', find: 'Acme', all: true })).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });

  it('livré (SHIPPED_M) ; set_variable et delete_variable restent « plus tard » dans ce commit', () => {
    for (const n of ['apply_variable', 'add_variable']) {
      expect(core.SHIPPED_M.has(n)).toBe(true);
      expect(core.toolByName(n)?.status).toBe('ready');
    }
    for (const n of ['set_variable', 'delete_variable']) expect(core.toolByName(n)?.status).toBe('later');
  });
});

describe('add_variable (outils « plus tard », groupe 1)', () => {
  const add = (input: Record<string, unknown>) => planEdit('add_variable', input, snap());
  it('création dans l’espace : une ligne « Libellé|valeur », faite par l’éditeur (structure), aucune ligne modifiée', () => {
    const r = add({ key: 'product', label: ' Produit ', value: 'notre outil' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit).toMatchObject({ tool: 'add_variable', part: 'variable', count: 1, changes: [] });
    expect(r.edit.preview).toEqual([
      { field: 'newVariable', kind: 'setting', before: '', after: 'Produit|notre outil', step: 0 },
    ]);
    expect(r.edit.struct).toEqual({
      op: 'add_variable',
      key: 'product',
      label: 'Produit',
      value: 'notre outil',
    });
    expect(add({ key: 'product', label: 'Produit' }).ok).toBe(true);
  });
  it('refus : clé déjà prise (espace ou catalogue), clé hors format, libellé vide ou trop long, accolades', () => {
    expect(add({ key: 'company_short', label: 'X' })).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(add({ key: 'company', label: 'X' })).toEqual({ ok: false, code: 'NO_CHANGE' });
    for (const input of [
      { key: 'Produit', label: 'Produit' },
      { key: '1abc', label: 'Produit' },
      { key: 'product', label: '' },
      { key: 'product', label: 'x'.repeat(81) },
      { key: 'product', label: 'Produit', value: '{{company}}' },
      { key: 'product', label: 'Produit', value: 'y'.repeat(201) },
      { key: 'product', label: 'Produit', scope: 'all' },
    ])
      expect(add(input)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });
});
