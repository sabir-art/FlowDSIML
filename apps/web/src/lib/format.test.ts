import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRecordDate,
  formatRecordDateTime,
  formatRelative,
  formatRelativeShort,
  formatTime,
} from './format';

// Jour simulé : une date courte dépend de l'année en cours
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 10) }));
afterEach(() => void vi.useRealTimers());

describe('date courte et heure (arbitrages de l’UX du 01/01/2027)', () => {
  const jours: Array<[string, Date, string, string]> = [
    // Jour simulé, date, année en cours, année suivante
    ['24 novembre', new Date(2026, 10, 24, 14, 32), '24 nov.', '24 nov. 2026'],
    ['1er janvier', new Date(2026, 0, 1, 9, 5), '1er janv.', '1er janv. 2026'],
    ['31 décembre', new Date(2026, 11, 31, 23, 59), '31 déc.', '31 déc. 2026'],
  ];
  it.each(jours)('%s : sans l’année cette année-là, avec l’année ensuite', async (_, d, cette, apres) => {
    await i18n.changeLanguage('fr');
    const iso = d.toISOString();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    expect(formatDate(iso)).toBe(cette);
    expect(formatDateTime(iso).startsWith(`${cette}, `)).toBe(true);
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
    expect(formatDate(iso)).toBe(apres);
    expect(formatDateTime(iso).startsWith(`${apres}, `)).toBe(true);
    expect(formatRelativeShort(new Date(2025, 5, 3, 12).toISOString())).toBe('3 juin 2025');
  });
  it('une date à venir suit la même règle', () => {
    vi.setSystemTime(new Date(2026, 11, 20));
    expect(formatDate(new Date(2027, 0, 1, 12).toISOString())).toBe('1er janv. 2027');
  });
  it('Console : l’année toujours écrite, même pour l’année en cours', () => {
    const iso = new Date(2026, 10, 24, 14, 32).toISOString();
    vi.setSystemTime(new Date(2026, 11, 31));
    expect(formatDate(iso)).toBe('24 nov.');
    expect(formatRecordDate(iso)).toBe('24 nov. 2026');
    expect(formatRecordDateTime(iso)).toBe('24 nov. 2026, 14:32');
    expect(formatRecordDate(new Date(2026, 0, 1, 12).toISOString())).toBe('1er janv. 2026');
    expect(formatRecordDate(null)).toBe('—');
  });
  it('heure : toujours « 14:32 », deux chiffres partout', () => {
    expect(formatTime(new Date(2026, 10, 9, 14, 32).toISOString())).toBe('14:32');
    expect(formatTime(new Date(2026, 10, 9, 9, 5).toISOString())).toBe('09:05');
    expect(formatTime(new Date(2026, 10, 9, 0, 0).toISOString())).toBe('00:00');
  });
});

describe('format', () => {
  it('formate selon la langue', async () => {
    await i18n.changeLanguage('fr');
    expect(formatDate('2026-11-17T10:00:00Z')).toBe('17 nov. 2026');
    expect(formatNumber(12345)).toMatch(/12\s345/);
    // L26-06 : séparateur des milliers visible (espace insécable, pas d'espace fine)
    if (formatNumber(1000).length > 4) expect(formatNumber(3127)).not.toContain('\u202f');
    expect(formatPercent(0.44)).toMatch(/44\s%/);
    await i18n.changeLanguage('en');
    expect(formatDate('2026-11-17T10:00:00Z')).toBe('17 Nov 2026');
  });
  it('écrit « 1er » pour le premier du mois, en français et avec un mois en lettres', async () => {
    await i18n.changeLanguage('fr');
    const long: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
    expect(formatDate('2026-12-01T10:00:00Z', long)).toBe('1er décembre 2026');
    expect(formatDate('2026-12-01T10:00:00Z')).toBe('1er déc. 2026');
    expect(formatDate('2026-12-02T10:00:00Z', long)).toBe('2 décembre 2026');
    expect(formatDate('2026-12-11T10:00:00Z', long)).toBe('11 décembre 2026');
    expect(formatDate('2026-12-21T10:00:00Z', long)).toBe('21 décembre 2026');
    expect(formatDate('2026-12-01T10:00:00Z', { day: '2-digit', month: '2-digit', year: 'numeric' })).toBe(
      '01/12/2026',
    );
    await i18n.changeLanguage('en');
    expect(formatDate('2026-12-01T10:00:00Z', long)).toBe('1 December 2026');
    await i18n.changeLanguage('fr');
  });
  it('ne produit jamais « Invalid Date »', () => {
    expect(formatDate('pas une date')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });
  it('formate les dates relatives', async () => {
    await i18n.changeLanguage('fr');
    const now = Date.parse('2026-11-17T12:00:00Z');
    expect(formatRelative('2026-11-17T10:00:00Z', now)).toBe('il y a 2 heures');
    expect(formatRelative('2026-11-16T12:00:00Z', now)).toBe('hier');
    expect(formatRelative('2026-11-17T11:59:50Z', now)).toBe('maintenant');
    // Recette PLAN-01 (P3) : « 1er » pour le premier du mois
    expect(formatRelative('2026-09-01T12:00:00Z', now)).toBe('1er sept.');
  });
});

describe('formatRelativeShort', () => {
  it('format abrégé de la maquette', async () => {
    await i18n.changeLanguage('fr');
    const now = Date.parse('2026-11-17T12:00:00Z');
    const ago = (s: number) => new Date(now - s * 1000).toISOString();
    expect(formatRelativeShort(ago(2 * 3600), now)).toBe('il y a 2 h');
    expect(formatRelativeShort(ago(30 * 3600), now)).toBe('hier');
    expect(formatRelativeShort(ago(3 * 86400), now)).toBe('il y a 3 j');
    expect(formatRelativeShort('2026-11-05T10:00:00Z', now)).toBe('5 nov.');
  });
});
