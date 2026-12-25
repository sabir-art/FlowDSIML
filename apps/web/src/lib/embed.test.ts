import { describe, expect, it } from 'vitest';
import { shortUrl } from './embed';

describe('shortUrl (SH-02)', () => {
  it('coupe l’identifiant au milieu, sans protocole ; « /#/ » reste, l’adresse recopiée doit s’ouvrir', () => {
    expect(shortUrl('https://demos.exemple/#/d/0b5c1f0e-0000-4000-8000-000000000001')).toBe(
      'demos.exemple/#/d/0b5c1f…0001',
    );
  });
  it('garde une adresse personnalisée en entier', () => {
    expect(shortUrl('https://demos.exemple/#/l/onboarding-crm-a1B2c3')).toBe(
      'demos.exemple/#/l/onboarding-crm-a1B2c3',
    );
  });
});
