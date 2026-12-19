import { describe, expect, it } from 'vitest';
import { pageTitle } from './pageLine';

describe('pageTitle', () => {
  it('garde le titre de la page', () => {
    expect(pageTitle('Page test', 'http://localhost:54400/page')).toBe('Page test');
  });
  it('page sans titre : Chrome donne l’adresse, on garde le nom du fichier', () => {
    expect(pageTitle('localhost:54400/guide.pdf', 'http://localhost:54400/guide.pdf')).toBe('guide.pdf');
    expect(
      pageTitle('https://exemple.fr/docs/Mon%20guide.pdf', 'https://exemple.fr/docs/Mon%20guide.pdf'),
    ).toBe('Mon guide.pdf');
    expect(pageTitle('exemple.fr/docs/guide.pdf?v=2', 'https://exemple.fr/docs/guide.pdf?v=2')).toBe(
      'guide.pdf',
    );
  });
  it('adresse sans fichier : aucun titre, le site est dit une seule fois', () => {
    expect(pageTitle('exemple.fr', 'https://exemple.fr/')).toBe('');
  });
  it('titre vide ou adresse illisible', () => {
    expect(pageTitle('', 'https://exemple.fr/a.pdf')).toBe('');
    expect(pageTitle('Titre', 'pas une adresse')).toBe('Titre');
  });
});
