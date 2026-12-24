// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { tidy } from './screenChange';

describe('tidy : texte d’un titre d’écran', () => {
  it('retire l’espace de largeur nulle laissé par l’ancre d’un titre (lot 15, documentation VitePress)', () => {
    document.body.innerHTML = '<h1>Getting Started <a class="header-anchor" href="#x">\u200b</a></h1>';
    expect(tidy(document.querySelector('h1')!.textContent)).toBe('Getting Started');
  });
  it('met le texte sur une ligne', () => {
    expect(tidy('  Tableau\n   de bord ')).toBe('Tableau de bord');
    expect(tidy(null)).toBe('');
  });
});
