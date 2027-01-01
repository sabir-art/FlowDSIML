import { afterEach, describe, expect, it, vi } from 'vitest';
import { shortDate, shortDay } from './dates';

describe('dates écrites par l’extension', () => {
  afterEach(() => vi.useRealTimers());
  it('le premier du mois s’écrit « 1er »', () => {
    // Date simulée : 1er janvier 2027, 9 h 05
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 9, 5));
    expect(shortDay(new Date())).toBe('1er janv.');
    expect(shortDate(new Date())).toBe('1er janv. 2027');
  });
  it('les autres jours ne changent pas', () => {
    expect(shortDay(new Date(2026, 11, 24))).toBe('24 déc.');
    expect(shortDay(new Date(2027, 0, 11))).toBe('11 janv.');
    expect(shortDay(new Date(2027, 0, 21))).toBe('21 janv.');
    expect(shortDate(new Date(2026, 10, 23))).toBe('23 nov. 2026');
  });
});
