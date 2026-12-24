import { describe, expect, it } from 'vitest';
import { safePageUrl } from './safeUrl';

describe('safePageUrl : adresse enregistrée avec une étape', () => {
  it('formulaire envoyé par l’adresse : le mot de passe tapé ne part pas (lot 15, vrai site)', () => {
    const out = safePageUrl(
      'https://site.example/submitted-form.html?my-text=Atelier+Durand&my-password=motdepasse-fictif&my-select=2',
    );
    expect(out).not.toContain('motdepasse-fictif');
    expect(out).toBe(
      'https://site.example/submitted-form.html?my-text=Atelier+Durand&my-password=***&my-select=2',
    );
  });
  it('jeton, clé, session : masqués ; e-mail reconnu dans une valeur : masqué', () => {
    const out = safePageUrl(
      'https://app.example/a?token=abc123&page=2&contact=camille%40exemple.example&api_key=k1',
    );
    expect(out).toBe('https://app.example/a?token=***&page=2&contact=***&api_key=***');
  });
  it('ancre d’une application à page unique et retour d’identification', () => {
    expect(safePageUrl('https://app.example/#/connexion?jeton=abc&vue=liste')).toBe(
      'https://app.example/#/connexion?jeton=***&vue=liste',
    );
    expect(safePageUrl('https://app.example/retour#access_token=abc&state=x')).toBe(
      'https://app.example/retour#access_token=***&state=x',
    );
  });
  it('identifiants écrits dans l’adresse : retirés', () => {
    expect(safePageUrl('https://camille:secret@site.example/page')).toBe('https://site.example/page');
  });
  it('adresse sans rien de sensible : inchangée, au caractère près', () => {
    for (const url of [
      'https://site.example/catalogue?page=2&tri=prix%20bas',
      'https://site.example/doc/#installation',
      'https://app.example/#/demos/12/edit',
      'pas une adresse',
    ])
      expect(safePageUrl(url)).toBe(url);
  });
});
