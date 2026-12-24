// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { absoluteCssUrls, frameBaseCss, frameBox, scopeFrameRules, scopeFrameSelector } from './htmlFrames';

const rulesOf = (css: string): CSSRuleList => {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  const rules = style.sheet!.cssRules;
  style.remove();
  return rules;
};
const flat = (css: string) => css.replace(/\s+/g, ' ').trim();

describe('cadres du même site : styles limités au bloc du cadre (lot 17)', () => {
  const B1 = frameBox('1');
  it('un sélecteur ordinaire ne vaut que dans le bloc du cadre, avec une priorité renforcée', () => {
    expect(B1).toBe('[data-fd-frame="1"]:not(#fd-0):not(#fd-1)');
    expect(scopeFrameSelector('h2', '1')).toBe(`${B1} h2`);
    expect(scopeFrameSelector('.a > p, ul li', '2')).toBe(`${frameBox('2')} .a > p, ${frameBox('2')} ul li`);
    expect(scopeFrameSelector('*', '1')).toBe(`${B1} *`);
  });
  it('html, :root et body deviennent les blocs qui en tiennent lieu', () => {
    expect(scopeFrameSelector('html', '1')).toBe(`${B1} [data-fd-fh="1"]`);
    expect(scopeFrameSelector(':root', '1')).toBe(`${B1} [data-fd-fh="1"]`);
    expect(scopeFrameSelector('body', '1')).toBe(`${B1} [data-fd-fb="1"]`);
    expect(scopeFrameSelector('html.theme body.mce p', '1')).toBe(
      `${B1} [data-fd-fh="1"].theme [data-fd-fb="1"].mce p`,
    );
    expect(scopeFrameSelector('body > p, html[dir=rtl] a', '3')).toBe(
      `${frameBox('3')} [data-fd-fb="3"] > p, ${frameBox('3')} [data-fd-fh="3"][dir=rtl] a`,
    );
  });
  it('un nom qui contient « body » ou « html » n’est pas touché', () => {
    expect(scopeFrameSelector('.tox-body, #htmlbox', '1')).toBe(`${B1} .tox-body, ${B1} #htmlbox`);
  });
  it('base du cadre : styles de la page annulés dans le bloc, racine qui n’hérite de rien', () => {
    const base = frameBaseCss('1');
    expect(base).toContain(`${B1} *{all:revert}`);
    expect(base).toContain(`${B1} > [data-fd-fh="1"]{all:initial`);
  });
  it('une condition de média est tranchée dans le cadre : gardée sans condition, ou retirée', () => {
    const rules = rulesOf(
      'p{color:red} @media (max-width: 500px){.etroit{display:block}} @media (min-width: 900px){.large{display:block}}',
    );
    const etroit = flat(scopeFrameRules(rules, '1', (c) => /max-width/.test(c)));
    expect(etroit).toContain(`${B1} p`);
    expect(etroit).toContain(`${B1} .etroit`);
    expect(etroit).not.toContain('.large');
    expect(etroit).not.toContain('@media');
  });
  it('adresses d’une feuille du cadre : absolues, résolues contre l’adresse de la feuille', () => {
    expect(absoluteCssUrls('a{background:url(img/a.png)}', 'https://app.example/sous/style.css')).toBe(
      'a{background:url(https://app.example/sous/img/a.png)}',
    );
    expect(absoluteCssUrls('a{background:url("../b.png")}', 'https://app.example/sous/style.css')).toBe(
      'a{background:url("https://app.example/b.png")}',
    );
    const kept =
      'a{background:url(data:image/png;base64,AAAA)} b{mask:url(#m)} c{x:url(https://cdn.example/c.png)}';
    expect(absoluteCssUrls(kept, 'https://app.example/')).toBe(kept);
  });
});
