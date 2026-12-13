import { describe, expect, it } from 'vitest';
import { formatDateWith, intlLocale } from './locale';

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

describe('formatDateWith', () => {
  const long: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  };
  it('écrit « 1er » pour le premier du mois en français, mois en lettres', () => {
    expect(formatDateWith('fr-FR', long, new Date('2026-12-01T10:00:00Z'))).toBe('1er décembre 2026');
    expect(formatDateWith('fr-FR', { ...long, month: 'short' }, new Date('2026-12-01T10:00:00Z'))).toBe(
      '1er déc. 2026',
    );
    expect(formatDateWith('fr-FR', long, new Date('2026-12-02T10:00:00Z'))).toBe('2 décembre 2026');
    expect(formatDateWith('fr-FR', long, new Date('2026-11-17T13:32:00Z'))).toBe('17 novembre 2026');
  });
  it('ne change ni une date en chiffres ni l’anglais', () => {
    const digits: Intl.DateTimeFormatOptions = {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    };
    expect(formatDateWith('fr-FR', digits, new Date('2026-12-01T10:00:00Z'))).toBe('01/12/2026');
    expect(formatDateWith('en-GB', long, new Date('2026-12-01T10:00:00Z'))).toBe('1 December 2026');
  });
});
