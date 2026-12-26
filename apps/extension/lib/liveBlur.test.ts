import { describe, expect, it } from 'vitest';
import { BLUR_STEPS, blurCss, blurStep } from './liveBlur';

describe('blurStep', () => {
  it('jamais moins de 8 px', () => {
    expect(blurStep(0)).toBe(8);
    expect(blurStep(6)).toBe(8);
    expect(blurStep(Number.NaN)).toBe(8);
  });
  it('au moins la taille du texte', () => {
    for (const px of [9, 12, 14, 16, 18, 24, 28, 33, 40, 56, 64, 72, 96, 120])
      expect(blurStep(px)).toBeGreaterThanOrEqual(px);
    expect(blurStep(14)).toBe(16);
    expect(blurStep(40)).toBe(40);
    expect(blurStep(64)).toBe(64);
  });
  it('au-delà du dernier palier : le dernier palier', () => {
    expect(blurStep(400)).toBe(BLUR_STEPS[BLUR_STEPS.length - 1]);
  });
});

describe('blurCss', () => {
  it('une règle par défaut à 8 px, puis une par palier', () => {
    const css = blurCss('data-x');
    expect(css.startsWith('[data-x]{filter:blur(8px)!important}')).toBe(true);
    for (const s of BLUR_STEPS.slice(1))
      expect(css).toContain(`[data-x="${s}"]{filter:blur(${s}px)!important}`);
  });
});
