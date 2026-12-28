import { describe, expect, it } from 'vitest';
import { anchorOptions, toPlace, unanchored } from './bubbleAnchor';

describe('bulle à placer', () => {
  it('lit le marqueur ; une valeur inconnue compte comme une bulle placée', () => {
    expect([
      toPlace({ options: { anchor: 'missing' } }),
      unanchored({ options: { anchor: 'missing' } }),
    ]).toEqual([true, true]);
    expect([
      toPlace({ options: { anchor: 'center' } }),
      unanchored({ options: { anchor: 'center' } }),
    ]).toEqual([false, true]);
    for (const options of [null, {}, { anchor: 'autre' }, { anchor: { missing: 'covered' } }])
      expect([toPlace({ options }), unanchored({ options })]).toEqual([false, false]);
    expect(unanchored(undefined)).toBe(false);
  });
  it('placée ou centrée : marqueur et raison retirés, le reste gardé', () => {
    const options = { anchor: 'missing', anchorWhy: 'covered', address: 'site.example' };
    expect(anchorOptions({ options }, null)).toEqual({ address: 'site.example' });
    expect(anchorOptions({ options }, 'center')).toEqual({ address: 'site.example', anchor: 'center' });
    expect(anchorOptions({ options: {} }, null)).toEqual({});
  });
});
