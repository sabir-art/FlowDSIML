import { describe, expect, it } from 'vitest';
import { shortAddress } from './pageAddress';

describe('adresse courte d’une page manquante', () => {
  it('domaine et chemin, sans paramètres ni ancre ni barre finale', () => {
    expect(shortAddress('https://app.example.com/clients/?tri=nom&jeton=abc#haut')).toBe(
      'app.example.com/clients',
    );
    expect(shortAddress('https://app.example.com/')).toBe('app.example.com');
  });
  it('coupée à 48 caractères, avec des points de suspension', () => {
    const longue = shortAddress(`https://app.example.com/${'dossier/'.repeat(12)}fiche`);
    expect(longue.length).toBe(48);
    expect(longue.endsWith('…')).toBe(true);
  });
  it('adresse illisible : rien', () => {
    expect(shortAddress('pas une adresse')).toBe('');
  });
});
