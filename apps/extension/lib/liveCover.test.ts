import { describe, expect, it } from 'vitest';
import { COVER_ATTR, coverCss } from './liveCover';

describe('coverCss', () => {
  it('aplat gris imposé sur l’élément qui porte l’attribut', () => {
    const css = coverCss();
    expect(css.startsWith(`[${COVER_ATTR}]{`)).toBe(true);
    expect(css).toContain('background-color:#8f8f8f!important');
    expect(css).toContain('filter:contrast(0) brightness(1.1216)!important');
  });
  it('coins droits et débord de 2 px, du même gris', () => {
    const css = coverCss();
    expect(css).toContain('border-radius:0!important');
    expect(css).toContain('box-shadow:0 0 0 2px #8f8f8f!important');
  });
  it('aucun flou : un flou laisse lire un grand texte', () => {
    expect(coverCss()).not.toContain('blur');
  });
  it('attribut au choix', () => {
    expect(coverCss('data-x').startsWith('[data-x]{')).toBe(true);
  });
});
