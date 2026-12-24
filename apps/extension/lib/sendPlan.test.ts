import { describe, expect, it } from 'vitest';
import { contentSig, fileExists, isUuid, rowExists } from './sendPlan';

describe('envoi rejouable : ce qui est déjà arrivé', () => {
  it('ligne déjà présente : code 23505 seulement', () => {
    expect(rowExists({ code: '23505' })).toBe(true);
    expect(rowExists({ code: '42501' })).toBe(false);
    expect(rowExists(null)).toBe(false);
  });
  it('fichier déjà présent : 409 ou message du stockage', () => {
    expect(fileExists({ statusCode: '409', message: 'x' })).toBe(true);
    expect(fileExists({ message: 'The resource already exists' })).toBe(true);
    expect(fileExists({ statusCode: '403', message: 'new row violates row-level security policy' })).toBe(
      false,
    );
    expect(fileExists(null)).toBe(false);
  });
  it('identifiant de capture utilisable comme identifiant d’étape', () => {
    expect(isUuid('7226632c-f81e-4600-93b9-41748dc07399')).toBe(true);
    expect(isUuid('capture-1')).toBe(false);
  });
  it('empreinte : change avec le contenu, stable sinon', () => {
    expect(contentSig('<p>Camille</p>')).toBe(contentSig('<p>Camille</p>'));
    expect(contentSig('<p>Camille</p>')).not.toBe(contentSig('<p>Claire-</p>'));
    expect(contentSig('')).toBe('0:5381');
  });
});
