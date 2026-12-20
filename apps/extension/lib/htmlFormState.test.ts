// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { freezeFormState } from './htmlFormState';

/** Comme captureHtml : chaque nœud vivant associé à son clone. */
function cloneWithMap(live: Element) {
  const clone = live.cloneNode(true) as Element;
  const map = new Map<Node, Node>([[live, clone]]);
  const a = [...live.querySelectorAll('*')];
  const b = [...clone.querySelectorAll('*')];
  a.forEach((n, i) => map.set(n, b[i]!));
  return { clone, map };
}

describe('freezeFormState : la copie garde ce que la personne voyait', () => {
  it('case et bouton radio cochés par un script ou par la personne', () => {
    document.body.innerHTML = `<form>
      <input id="c1" type="checkbox"><input id="c2" type="checkbox" checked>
      <input id="r1" type="radio" name="t" checked><input id="r2" type="radio" name="t">
    </form>`;
    (document.getElementById('c1') as HTMLInputElement).checked = true;
    (document.getElementById('c2') as HTMLInputElement).checked = false;
    (document.getElementById('r2') as HTMLInputElement).checked = true;
    const { clone, map } = cloneWithMap(document.body);
    expect(freezeFormState(map)).toBe(4);
    const html = clone.innerHTML;
    expect(html).toMatch(/id="c1"[^>]*checked/);
    expect(html).not.toMatch(/id="c2"[^>]*checked/);
    expect(html).not.toMatch(/id="r1"[^>]*checked/);
    expect(html).toMatch(/id="r2"[^>]*checked/);
  });
  it('choix d’une liste déroulante', () => {
    document.body.innerHTML = `<select id="s"><option value="a" selected>A</option><option value="b">B</option></select>`;
    (document.getElementById('s') as HTMLSelectElement).value = 'b';
    const { clone, map } = cloneWithMap(document.body);
    freezeFormState(map);
    expect(clone.innerHTML).toMatch(/value="b"[^>]*selected/);
    expect(clone.innerHTML).not.toMatch(/value="a"[^>]*selected/);
  });
  it('ne recopie jamais le texte tapé dans un champ', () => {
    document.body.innerHTML = `<input id="t" type="text"><input id="p" type="password"><textarea id="a"></textarea>`;
    (document.getElementById('t') as HTMLInputElement).value = 'camille@exemple.example';
    (document.getElementById('p') as HTMLInputElement).value = 'motdepasse';
    (document.getElementById('a') as HTMLTextAreaElement).value = 'note privée';
    const { clone, map } = cloneWithMap(document.body);
    expect(freezeFormState(map)).toBe(0);
    expect(clone.innerHTML).not.toMatch(/camille|motdepasse|note privée/);
  });
});
