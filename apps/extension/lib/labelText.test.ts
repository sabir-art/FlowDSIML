// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { labelText } from './labelText';

const el = (html: string) => {
  document.body.innerHTML = html;
  return document.body.firstElementChild!;
};

describe('labelText : nom de l’élément cliqué', () => {
  it('bouton écrit en <input> : son libellé (lot 14, bouton « Login » d’un vrai site)', () => {
    expect(labelText(el('<input type="submit" value="Login">'))).toBe('Login');
    expect(labelText(el('<input type="button" value="Ajouter au panier">'))).toBe('Ajouter au panier');
    expect(labelText(el('<input type="reset" value="Effacer">'))).toBe('Effacer');
  });
  it('champ de saisie : jamais ce qu’on y a tapé', () => {
    for (const type of ['text', 'password', 'email', 'search', 'tel']) {
      const input = el(`<input type="${type}">`) as HTMLInputElement;
      input.value = 'camille@exemple.example';
      expect(labelText(input)).toBe('');
    }
  });
});
