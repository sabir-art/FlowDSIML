import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, undoPatches, type EditSnapshot } from './agentEdits';
import { domainOf, layerRefs, shortName } from './agentContentDeletes';

const snap = (steps: Array<Record<string, unknown>>): EditSnapshot =>
  ({ steps, hotspots: [], demo: { id: 'd1', settings: {} } }) as unknown as EditSnapshot;

describe('bouton d’action supprimé par l’assistant (delete_cta, C)', () => {
  const s = snap([
    { id: 'a', title: 'Accueil', cta: null },
    {
      id: 'b',
      title: 'Offre',
      cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' },
    },
    { id: 'c', title: 'Fin', cta: { label: 'Continuer', url: '' } },
  ]);

  it('retire le bouton de l’étape, fenêtre avec le libellé et le seul domaine', () => {
    const r = planEdit('delete_cta', { step: '2' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'delete_cta', part: 'delete', step: 2, count: 1 });
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 'b',
        before: { cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' } },
        after: { cta: null },
      },
    ]);
    expect(r.edit.confirm).toEqual({
      kind: 'delete_cta',
      count: 1,
      items: [],
      n: 2,
      title: 'Essayer gratuitement',
      domain: 'acme.example',
    });
    // « Annuler » remet le bouton tel quel (la ligne n'a pas bougé depuis)
    const u = undoPatches(r.edit.changes, () => ({ cta: null }));
    expect(u.skipped).toBe(0);
    expect(u.patches[0]?.after).toEqual({
      cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' },
    });
  });

  it('sans destination : pas de domaine (la fenêtre dit « passe à l’étape suivante »)', () => {
    const r = planEdit('delete_cta', { step: 'c' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.confirm?.domain).toBeNull();
  });

  it('refus : étape sans bouton, étape inconnue, champ en trop', () => {
    expect(planEdit('delete_cta', { step: '1' }, s)).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(planEdit('delete_cta', { step: '9' }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_cta', { step: '2', url: 'x' }, s)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('domainOf : jamais l’adresse complète', () => {
    expect(domainOf('https://app.acme.example/a/b?c=1')).toBe('app.acme.example');
    expect(domainOf('pas une adresse')).toBeNull();
  });

  it('registre : classe C, livrée', () => {
    expect(core.toolByName('delete_cta')?.base).toBe('C');
    expect(core.SHIPPED_C.has('delete_cta')).toBe(true);
  });
});

describe('image ajoutée supprimée par l’assistant (delete_image_layer, C)', () => {
  const logo = {
    id: 'L1',
    path: 'ws/logo-acme.png',
    name: 'logo-acme.png',
    rect: { x: 1, y: 2, w: 3, h: 4 },
  };
  const fleche = { id: 'L2', path: 'ws/fleche.svg', name: 'fleche.svg', rect: { x: 5, y: 6, w: 7, h: 8 } };
  const s = snap([
    { id: 'a', title: 'Accueil', options: { zoom: 2 } },
    { id: 'b', title: 'Offre', options: { zoom: 1, images: [logo, fleche] } },
    { id: 'c', title: 'Fin', options: { images: [{ path: 'ws/ancienne.png' }] } },
  ]);

  it('retire l’image de son étape, garde les autres et leur ordre ; « Annuler » la remet au même rang', () => {
    const r = planEdit('delete_image_layer', { layer: 'L1' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'delete_image_layer', part: 'delete', step: 2, count: 1 });
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 'b',
        before: { options: { zoom: 1, images: [logo, fleche] } },
        after: { options: { zoom: 1, images: [fleche] } },
      },
    ]);
    expect(r.edit.confirm).toEqual({
      kind: 'delete_image_layer',
      count: 1,
      items: [],
      n: 2,
      title: 'logo-acme.png',
    });
    const u = undoPatches(r.edit.changes, () => ({ options: { zoom: 1, images: [fleche] } }));
    expect(u.skipped).toBe(0);
    expect(u.patches[0]?.after).toEqual({ options: { zoom: 1, images: [logo, fleche] } });
  });

  it('dernière image : la clé images disparaît ; image sans identifiant : référence « étape#rang »', () => {
    expect(layerRefs(s.steps[2]!)).toEqual([{ id: 'c#0', name: 'ancienne.png' }]);
    const r = planEdit('delete_image_layer', { layer: 'c#0' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.changes[0]?.after).toEqual({ options: {} });
    expect(r.edit.step).toBe(3);
  });

  it('refus : image inconnue, champ en trop', () => {
    expect(planEdit('delete_image_layer', { layer: 'L9' }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_image_layer', { layer: 'L1', step: '2' }, s)).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });

  it('nom trop long : coupé au milieu, extension gardée, 40 caractères au plus', () => {
    const long = 'capture-ecran-tableau-de-bord-version-finale-final.png';
    const c = shortName(long);
    expect(c.length).toBeLessThanOrEqual(40);
    expect(c).toMatch(/^capture-ecran-tableau.*….*final\.png$/);
    expect(shortName('court.png')).toBe('court.png');
  });

  it('registre : classe C, livrée', () => {
    expect(core.toolByName('delete_image_layer')?.base).toBe('C');
    expect(core.SHIPPED_C.has('delete_image_layer')).toBe(true);
  });
});

describe('formulaire supprimé par l’assistant (delete_form, C)', () => {
  const form = {
    id: 'F1',
    title: 'Accédez à la démo',
    fields: [{ key: 'email' }, { key: 'nom' }, { key: 'societe' }],
  };
  const withForms = (forms: unknown[]) =>
    ({
      ...snap([
        { id: 'a', title: 'Accueil', gate_form_id: null },
        { id: 'b', title: 'Offre', gate_form_id: 'F1' },
      ]),
      forms,
    }) as unknown as EditSnapshot;

  it('formulaire unique : désigné sans identifiant, fenêtre avec son titre et ses champs', () => {
    const r = planEdit('delete_form', {}, withForms([form]));
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'delete_form', part: 'delete', step: 0, changes: [] });
    expect(r.edit.struct).toEqual({ op: 'delete_form', id: 'F1' });
    expect(r.edit.confirm).toEqual({ kind: 'delete_form', count: 3, items: [], title: 'Accédez à la démo' });
  });

  it('plusieurs formulaires : identifiant demandé ; refus : inconnu, aucun, champ en trop', () => {
    const two = withForms([form, { id: 'F2', title: 'Inscription', fields: [{ key: 'email' }] }]);
    expect(planEdit('delete_form', {}, two)).toEqual({ ok: false, code: 'BAD_INPUT' });
    const r = planEdit('delete_form', { form: 'F2' }, two);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.confirm).toMatchObject({ count: 1, title: 'Inscription' });
    expect(planEdit('delete_form', { form: 'F9' }, two)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_form', {}, withForms([]))).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_form', { form: 'F1', step: '2' }, two)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('registre : classe C, livrée', () => {
    expect(core.toolByName('delete_form')?.base).toBe('C');
    expect(core.SHIPPED_C.has('delete_form')).toBe(true);
  });
});
