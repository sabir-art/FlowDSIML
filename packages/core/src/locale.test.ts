import { describe, expect, it } from 'vitest';
import { intlLocale } from './locale';

describe('intlLocale', () => {
  it('donne en-GB pour toute langue anglaise', () => {
    for (const l of ['en', 'en-US', 'en-GB', 'EN']) expect(intlLocale(l)).toBe('en-GB');
  });
  it('donne fr-FR sinon, y compris sans langue', () => {
    for (const l of ['fr', 'fr-FR', 'de', '', null, undefined]) expect(intlLocale(l)).toBe('fr-FR');
  });
  it('date britannique en 24 h', () => {
    const d = new Date('2026-11-17T14:32:00Z');
    const f = new Intl.DateTimeFormat(intlLocale('en'), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    });
    expect(f.format(d)).toBe('17 Nov 2026, 14:32');
  });
});
