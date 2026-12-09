import { describe, expect, it } from 'vitest';
import { centerUnder } from './useInertUnder';

const panel = { left: 1040, top: 0, right: 1440, bottom: 900 };

describe('centerUnder (audit clavier n° 2)', () => {
  it('élément entièrement sous le panneau', () => {
    expect(centerUnder({ left: 1200, top: 20, right: 1300, bottom: 56 }, panel)).toBe(true);
  });
  it('élément visible en grande partie : centre hors du panneau', () => {
    expect(centerUnder({ left: 900, top: 20, right: 1100, bottom: 56 }, panel)).toBe(false);
  });
  it('élément masqué (sans taille) : jamais recouvert', () => {
    expect(centerUnder({ left: 1200, top: 20, right: 1200, bottom: 20 }, panel)).toBe(false);
  });
});
