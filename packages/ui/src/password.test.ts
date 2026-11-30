import { describe, expect, it } from 'vitest';
import { EYE_START, eyeOnValue, eyeVisible } from './password';

describe('œil du mot de passe (EXT-02 §7.1)', () => {
  it('apparaît après une frappe dans un champ parti de vide', () => {
    const s = eyeOnValue(EYE_START, 'a', true);
    expect(eyeVisible(s, {})).toBe(true);
    expect(eyeVisible(s, { noEye: true })).toBe(false);
  });
  it('jamais sur une valeur arrivée sans frappe (remplissage automatique), même après une frappe', () => {
    let s = eyeOnValue(EYE_START, 'rempli', false);
    expect(eyeVisible(s, {})).toBe(false);
    s = eyeOnValue(s, 'rempliX', true);
    expect(eyeVisible(s, {})).toBe(false);
  });
  it('vider le champ repart de zéro ; la frappe suivante rend l’œil', () => {
    let s = eyeOnValue(EYE_START, 'rempli', false);
    s = eyeOnValue(s, '', true);
    expect(s).toEqual(EYE_START);
    s = eyeOnValue(s, 'b', true);
    expect(eyeVisible(s, {})).toBe(true);
  });
  it('une valeur posée par le code remasque', () => {
    let s = { ...eyeOnValue(EYE_START, 'a', true), shown: true };
    s = eyeOnValue(s, 'autre', false);
    expect(s.shown).toBe(false);
    expect(eyeVisible(s, {})).toBe(false);
  });
});
