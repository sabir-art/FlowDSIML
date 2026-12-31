import { describe, expect, it } from 'vitest';
import { isOne } from './plural';
import { plural } from './verifyStrings';
import { tr } from './reviewStrings';

describe('singulier pour 0 et 1 (français)', () => {
  it('isOne', () => {
    expect([0, 1, 2, 12].map(isOne)).toEqual([true, true, false, false]);
  });
  it('textes de la vérification d’une page', () => {
    expect(plural('{{n}} script', '{{n}} scripts', 0)).toBe('0 script');
    expect(plural('{{n}} script', '{{n}} scripts', 1)).toBe('1 script');
    expect(plural('{{n}} script', '{{n}} scripts', 2)).toBe('2 scripts');
  });
  it('textes de la vérification des captures', () => {
    expect(tr('captureCount', { count: 0 })).toBe('0 détection');
    expect(tr('captureCount', { count: 1 })).toBe('1 détection');
    expect(tr('captureCount', { count: 3 })).toBe('3 détections');
  });
});
