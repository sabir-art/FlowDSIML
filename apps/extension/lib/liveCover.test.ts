import { describe, expect, it } from 'vitest';
import { COVER_ATTR, coverCss } from './liveCover';

describe('coverCss', () => {
  it('aplat gris imposé sur l’élément qui porte l’attribut', () => {
    const css = coverCss();
    expect(css.startsWith(`[${COVER_ATTR}]{`)).toBe(true);
    expect(css).toContain('background-color:#8f8f8f!important');
    expect(css).toContain('filter:contrast(0)!important');
  });
  it('aucun flou : un flou laisse lire un grand texte', () => {
    expect(coverCss()).not.toContain('blur');
  });
  it('attribut au choix', () => {
    expect(coverCss('data-x').startsWith('[data-x]{')).toBe(true);
  });
});
