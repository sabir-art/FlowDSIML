import { describe, expect, it } from 'vitest';
import { autoCompleteOf, labelInSentence } from './leadFields';

describe('champs du formulaire (VT-08, VT-09)', () => {
  it('autocomplétion d’après le type, la clé, puis le libellé', () => {
    const of = (label: string, labels: string[] = [], type = 'text', key = 'x') =>
      autoCompleteOf({ key, type, label }, labels);
    expect(of('E-mail', [], 'email')).toBe('email');
    expect(of('Entreprise', [], 'text', 'company')).toBe('organization');
    expect(of(' Prénom ')).toBe('given-name');
    expect(of('Nom', ['Prénom', 'Nom'])).toBe('family-name');
    expect(of('Nom', ['Nom'])).toBe('name');
    expect(of('Poste')).toBe('organization-title');
    expect(of('Fonction')).toBe('organization-title');
    expect(of('Nombre de postes')).toBe('on');
  });
  it('libellé dans la phrase « Indiquez votre … »', () => {
    expect(labelInSentence('Prénom')).toBe('prénom');
    expect(labelInSentence('Votre entreprise')).toBe('entreprise');
    expect(labelInSentence('SIRET')).toBe('SIRET');
    expect(labelInSentence('Combien êtes-vous ?')).toBeNull();
  });
});
