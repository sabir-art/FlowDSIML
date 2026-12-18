import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, undoPatches, type EditSnapshot } from './agentEdits';
import { fieldKey } from './agentFormFields';

const EMAIL = { key: 'email', label: 'E-mail professionnel', type: 'email', required: true };
const TEL = { key: 'telephone', label: 'Téléphone', type: 'tel', required: false };
const snap = (fields: unknown[] = [EMAIL, TEL], forms = true) =>
  ({
    steps: [],
    hotspots: [],
    forms: forms ? [{ id: 'F1', title: 'Accédez à la démo', fields }] : [],
  }) as unknown as EditSnapshot;

describe('add_form_field (M, agent-01-outils-plus-tard.md §4)', () => {
  it('champ ajouté en dernier ; aperçu « Nouveau champ » ; « Annuler » remet la liste', () => {
    const r = planEdit('add_form_field', { label: 'Société', type: 'text', required: true }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'add_form_field', part: 'form', step: 0 });
    expect(r.edit.changes).toEqual([
      {
        table: 'forms',
        id: 'F1',
        before: { fields: [EMAIL, TEL] },
        after: { fields: [EMAIL, TEL, { key: 'societe', label: 'Société', type: 'text', required: true }] },
      },
    ]);
    expect(JSON.parse(r.edit.preview[0]!.after)).toEqual({ label: 'Société', type: 'text', required: true });
    const u = undoPatches(r.edit.changes, () => r.edit.changes[0]!.after);
    expect(u.patches[0]?.after).toEqual({ fields: [EMAIL, TEL] });
  });
  it('refus : deuxième e-mail, 8 champs, démo sans formulaire, type inconnu', () => {
    expect(planEdit('add_form_field', { label: 'E-mail perso', type: 'email' }, snap())).toEqual({
      ok: false,
      code: 'FORM_EMAIL_DUP',
    });
    const eight = Array.from({ length: 8 }, (_, i) => ({ ...TEL, key: `t${i}` }));
    expect(planEdit('add_form_field', { label: 'Poste', type: 'text' }, snap(eight))).toEqual({
      ok: false,
      code: 'FORM_FIELDS_MAX',
      params: { max: 8 },
    });
    expect(planEdit('add_form_field', { label: 'Poste', type: 'text' }, snap([], false))).toEqual({
      ok: false,
      code: 'NO_FORM',
    });
    expect(planEdit('add_form_field', { label: 'Poste', type: 'choice' }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });
  it('clé tirée du libellé, unique', () => {
    expect(fieldKey('Téléphone', ['telephone'])).toBe('telephone_2');
    expect(fieldKey('123', [])).toBe('champ_123');
  });
});

describe('set_form_field (M, §4)', () => {
  it('libellé et obligatoire ; nom d’avant dans le libellé de ligne', () => {
    const r = planEdit(
      'set_form_field',
      { field: 'telephone', label: 'Numéro de téléphone', required: true },
      snap(),
    );
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['formFieldLabel', 'Téléphone', 'Numéro de téléphone'],
      ['formFieldRequired', 'false', 'true'],
    ]);
    expect(r.edit.labelParams).toEqual({ name: 'Téléphone' });
  });
  it('refus : e-mail facultatif, champ inconnu, rien ne change', () => {
    expect(planEdit('set_form_field', { field: 'email', required: false }, snap())).toEqual({
      ok: false,
      code: 'FORM_EMAIL_REQUIRED',
      params: { name: 'E-mail professionnel' },
    });
    expect(planEdit('set_form_field', { field: 'poste', label: 'Poste' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('set_form_field', { field: 'telephone', label: 'Téléphone' }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });
  it('registre : M, livrés', () => {
    for (const n of ['add_form_field', 'set_form_field']) {
      expect(core.toolByName(n)?.base).toBe('M');
      expect(core.SHIPPED_M.has(n)).toBe(true);
    }
  });
});
