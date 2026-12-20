// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { hiddenByShadow, hideInCopy } from './htmlShadow';

/** Comme le navigateur : un enfant est affiché s'il a un emplacement dans l'arbre caché. */
const shown = (el: Element) => !el.parentElement?.shadowRoot || el.assignedSlot !== null;

describe('hiddenByShadow : la copie ne montre pas ce qu’un composant cachait', () => {
  it('relève l’enfant sans emplacement, pas celui qui est placé', () => {
    document.body.innerHTML = `<x-menu><button slot="bouton">Outils</button><div id="liste">Convertisseur</div></x-menu><p id="hors">Texte</p>`;
    const host = document.querySelector('x-menu')!;
    host.attachShadow({ mode: 'open' }).innerHTML = '<slot name="bouton"></slot>';
    const found = hiddenByShadow(document, { shown });
    expect(found.map((e) => e.id)).toEqual(['liste']);
  });
  it('laisse ce que le CSS de la page cache déjà', () => {
    document.body.innerHTML = `<x-menu><div id="css" style="display:none">Caché par la page</div></x-menu>`;
    document.querySelector('x-menu')!.attachShadow({ mode: 'open' }).innerHTML = '';
    expect(hiddenByShadow(document, { shown })).toEqual([]);
  });
  it('ignore les éléments sans arbre caché et l’interface de l’extension', () => {
    document.body.innerHTML = `<div><span>Visible</span></div><div data-fd-ui><i>Barre</i></div>`;
    document.querySelector('[data-fd-ui]')!.attachShadow({ mode: 'open' });
    expect(hiddenByShadow(document, { shown })).toEqual([]);
  });
  it('hideInCopy cache l’élément en gardant son style', () => {
    document.body.innerHTML = `<div id="a" style="color:red">Menu</div>`;
    const a = document.getElementById('a')!;
    hideInCopy(a);
    expect(a.getAttribute('style')).toBe('color:red;display:none!important');
    expect(a.hasAttribute('data-fd-unslotted')).toBe(true);
  });
});
