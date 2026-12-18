import { describe, expect, it } from 'vitest';
import { formRewire } from './formDelete';

describe('formRewire : annuler la suppression d’un formulaire par l’assistant (§1 quinquies)', () => {
  const steps = [
    { id: 'a', gate_form_id: null },
    { id: 'b', gate_form_id: null },
    { id: 'c', gate_form_id: 'F2' },
  ];
  it('étape restée sans formulaire : rebranchée, rien à signaler', () => {
    expect(formRewire(steps, ['b'])).toEqual({ rewire: ['b'] });
  });
  it('étape qui a reçu un autre formulaire depuis : gardée telle quelle, « à rebrancher sur l’étape 3 »', () => {
    expect(formRewire(steps, ['c'])).toEqual({ rewire: [], blocked: 3 });
    expect(formRewire(steps, ['b', 'c'])).toEqual({ rewire: ['b'], blocked: 3 });
  });
  it('étape supprimée depuis : ignorée', () => {
    expect(formRewire(steps, ['z'])).toEqual({ rewire: [] });
  });
});
