// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cloneFlat, hideInCopy, scopeSelector, shadowRoots } from './htmlShadow';

/** Comme le navigateur : un enfant est affiché s'il a un emplacement dans l'arbre caché. */
const shown = (el: Element) => !el.parentElement?.shadowRoot || el.assignedSlot !== null;

describe('cloneFlat : la copie reprend ce que le composant affiche', () => {
  it('met l’arbre caché à plat et range l’enfant à la place de son emplacement', () => {
    document.body.innerHTML = `<x-menu><button slot="bouton" id="b">Outils</button></x-menu><p id="hors">Texte</p>`;
    document.querySelector('x-menu')!.attachShadow({ mode: 'open' }).innerHTML =
      '<div class="barre"><span class="icone">☰</span><slot name="bouton"></slot></div>';
    const { clone, map } = cloneFlat(document.body, { shown });
    expect(clone.querySelector('x-menu')!.getAttribute('data-fd-sh')).toBe('1');
    expect(clone.querySelector('x-menu > .barre > .icone')!.textContent).toBe('☰');
    expect(clone.querySelector('x-menu > .barre > #b')!.textContent).toBe('Outils');
    expect(clone.querySelector('slot')).toBeNull();
    expect(clone.querySelector('#hors')!.textContent).toBe('Texte');
    // La table relie chaque nœud vivant à sa copie, arbre caché compris
    expect(map.get(document.getElementById('b')!)).toBe(clone.querySelector('#b'));
  });
  it('garde, caché, l’enfant que le composant n’a rangé nulle part', () => {
    document.body.innerHTML = `<x-carte><div id="liste">Convertisseur</div></x-carte>`;
    document.querySelector('x-carte')!.attachShadow({ mode: 'open' }).innerHTML = '<span>Carte</span>';
    const { clone } = cloneFlat(document.body, { shown });
    const liste = clone.querySelector('#liste')!;
    expect(liste.textContent).toBe('Convertisseur');
    expect(liste.getAttribute('style')).toContain('display:none!important');
    expect(clone.querySelector('x-carte > span')!.textContent).toBe('Carte');
  });
  it('emplacement vide : son contenu propre est affiché ; composants imbriqués', () => {
    document.body.innerHTML = `<x-a></x-a>`;
    const a = document.querySelector('x-a')!.attachShadow({ mode: 'open' });
    a.innerHTML = '<slot><em>Par défaut</em></slot><x-b></x-b>';
    a.querySelector('x-b')!.attachShadow({ mode: 'open' }).innerHTML = '<i>Dedans</i>';
    const { clone } = cloneFlat(document.body, { shown });
    expect(clone.querySelector('x-a > em')!.textContent).toBe('Par défaut');
    expect(clone.querySelector('x-a > x-b > i')!.textContent).toBe('Dedans');
    expect(clone.querySelector('x-b')!.getAttribute('data-fd-sh')).toBe('2');
    expect(shadowRoots(document)).toHaveLength(2);
  });
  it('sans composant : même résultat qu’une copie ordinaire ; l’interface de l’extension est laissée telle quelle', () => {
    document.body.innerHTML = `<div><span>Visible</span><template><b>inerte</b></template></div><div data-fd-ui><i>Barre</i></div>`;
    document.querySelector('[data-fd-ui]')!.attachShadow({ mode: 'open' }).innerHTML = '<u>caché</u>';
    const { clone } = cloneFlat(document.body, { shown });
    expect(clone.innerHTML).toBe(document.body.innerHTML);
    expect(shadowRoots(document)).toHaveLength(0);
  });
});

describe('scopeSelector : les styles d’un arbre caché ne valent que dans leur composant', () => {
  it('préfixe un sélecteur ordinaire, liste comprise', () => {
    expect(scopeSelector('button, .a:is(.b, .c)', '3')).toBe(
      '[data-fd-sh="3"] button, [data-fd-sh="3"] .a:is(.b, .c)',
    );
  });
  it(':host, :host(…), :host-context(…) et ::slotted(…)', () => {
    expect(scopeSelector(':host', '1')).toBe('[data-fd-sh="1"]');
    expect(scopeSelector(':host([open]) .panneau', '1')).toBe('[data-fd-sh="1"][open] .panneau');
    expect(scopeSelector(':host-context(.sombre) a', '1')).toBe('.sombre [data-fd-sh="1"] a');
    expect(scopeSelector('::slotted(a)', '2')).toBe('[data-fd-sh="2"] a');
    expect(scopeSelector('slot[name="x"]::slotted(.lien)', '2')).toBe('[data-fd-sh="2"] .lien');
  });
});

describe('hideInCopy', () => {
  it('cache l’élément en gardant son style', () => {
    document.body.innerHTML = `<div id="a" style="color:red">Menu</div>`;
    const a = document.getElementById('a')!;
    hideInCopy(a);
    expect(a.getAttribute('style')).toBe('color:red;display:none!important');
    expect(a.hasAttribute('data-fd-unslotted')).toBe(true);
  });
});
