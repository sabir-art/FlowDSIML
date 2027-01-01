import { afterEach, describe, expect, it, vi } from 'vitest';
import { clock, shortDate, shortDay } from './dates';

describe('dates écrites par l’extension', () => {
  afterEach(() => vi.useRealTimers());
  it('le premier du mois s’écrit « 1er »', () => {
    // Date simulée : 1er janvier 2027, 9 h 05
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 9, 5));
    expect(shortDay(new Date())).toBe('1er janv.');
    expect(shortDate(new Date())).toBe('1er janv. 2027');
  });
  it('une date d’une autre année porte son année, celle de l’année en cours non', () => {
    // Date simulée : 1er janvier 2027 ; la capture a commencé le 24 décembre 2026, l'an passé
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 9, 5));
    expect(shortDay(new Date(2026, 11, 24, 9, 5))).toBe('24 déc. 2026');
    expect(shortDay(new Date(2026, 11, 1))).toBe('1er déc. 2026');
    expect(shortDay(new Date(2027, 0, 1))).toBe('1er janv.');
    vi.setSystemTime(new Date(2026, 11, 30));
    expect(shortDay(new Date(2026, 11, 24))).toBe('24 déc.');
  });
  it('heure : deux chiffres pour les heures et les minutes', () => {
    expect(clock(new Date(2027, 0, 1, 9, 5))).toBe('09:05');
    expect(clock(new Date(2027, 0, 1, 14, 32))).toBe('14:32');
    expect(clock(new Date(2027, 0, 1, 0, 0))).toBe('00:00');
  });
  it('les autres jours ne changent pas', () => {
    const en2027 = new Date(2027, 5, 1);
    expect(shortDay(new Date(2027, 11, 24), en2027)).toBe('24 déc.');
    expect(shortDay(new Date(2027, 0, 11), en2027)).toBe('11 janv.');
    expect(shortDay(new Date(2027, 0, 21), en2027)).toBe('21 janv.');
    expect(shortDate(new Date(2026, 10, 23))).toBe('23 nov. 2026');
  });
});
