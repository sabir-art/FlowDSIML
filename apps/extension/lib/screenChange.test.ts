// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { headingText, tidy } from './screenChange';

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

describe('headingText : titre sans son ancre de documentation', () => {
  it('retire « # » et « ¶ » (lot 16, « # Vertical Bar Chart »)', () => {
    document.body.innerHTML =
      '<h1 id="t"><a href="#t" class="header-anchor">#</a> Vertical Bar Chart</h1><h2 id="u">Installation<a href="#u">¶</a></h2>';
    expect(headingText(document.querySelector('h1')!)).toBe('Vertical Bar Chart');
    expect(headingText(document.querySelector('h2')!)).toBe('Installation');
  });
  it('garde un lien qui porte du texte', () => {
    document.body.innerHTML = '<h1><a href="#clients">Clients</a> du mois</h1>';
    expect(headingText(document.querySelector('h1')!)).toBe('Clients du mois');
  });
});
