import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));
import { popupHeight } from './hauteur';

describe('hauteur du popup', () => {
  it('600 px quand la fenêtre les laisse', () => {
    expect(popupHeight(600)).toBe(600);
    expect(popupHeight(900)).toBe(600);
    expect(popupHeight(Number.NaN)).toBe(600);
  });
  it('la hauteur disponible avec un zoom de Chrome (125 % : 480 px, 150 % : 400 px)', () => {
    expect(popupHeight(600 / 1.25)).toBe(480);
    expect(popupHeight(600 / 1.5)).toBe(400);
    expect(popupHeight(545.4)).toBe(545);
  });
  it('sous 360 px : repli, tout le popup défile', () => {
    expect(popupHeight(359)).toBeNull();
    expect(popupHeight(300)).toBeNull();
    expect(popupHeight(360)).toBe(360);
  });
});
