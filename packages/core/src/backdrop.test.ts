// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isBackdrop } from './backdrop';

type Box = [left: number, top: number, width: number, height: number];
const box = (el: Element, [left, top, width, height]: Box) => {
  el.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;
};
/** Cadre dans un conteneur, à `deep` niveaux : jsdom ne met rien en page, les boîtes sont données. */
function frame(style: string, outer: Box, inner: Box, deep = 0): Element {
  document.body.innerHTML = `<div id="o" style="${style}">${'<div>'.repeat(deep)}<iframe></iframe>`;
  box(document.getElementById('o')!, outer);
  const el = document.querySelector('iframe')!;
  box(el, inner);
  return el;
}
const CUT = 'overflow-x:hidden;overflow-y:hidden';
const BOX: Box = [100, 100, 800, 300];

describe('vidéo de fond, au rendu', () => {
  it('couvre son conteneur, qui la coupe des deux côtés', () => {
    expect(isBackdrop(frame(CUT, BOX, [100, 25, 800, 450]))).toBe(true);
    expect(isBackdrop(frame(CUT, BOX, [0, 100, 1000, 300], 2))).toBe(true);
    expect(isBackdrop(frame('overflow-x:clip;overflow-y:clip', BOX, [0, 0, 1000, 562]))).toBe(true);
  });

  it('vraie vidéo : à sa place, coupée d’un seul côté, ou dans un conteneur qui ne coupe pas', () => {
    expect(isBackdrop(frame(CUT, BOX, BOX))).toBe(false);
    expect(isBackdrop(frame(CUT, BOX, [98, 98, 804, 304]))).toBe(false);
    expect(isBackdrop(frame(CUT, BOX, [100, 100, 1200, 300]))).toBe(false);
    expect(isBackdrop(frame('', BOX, [0, 0, 1000, 562]))).toBe(false);
    expect(isBackdrop(frame(CUT, BOX, [0, 0, 1000, 562], 3))).toBe(false);
    expect(isBackdrop(frame(CUT, BOX, [0, 0, 0, 0]))).toBe(false);
  });

  it('sans clic', () => {
    const el = frame('', BOX, BOX) as HTMLElement;
    el.style.pointerEvents = 'none';
    expect(isBackdrop(el)).toBe(true);
  });

  it('se recopie dans une page : elle n’utilise que son paramètre', () => {
    const copie = new Function(`return (${isBackdrop.toString()})`)() as typeof isBackdrop;
    expect(copie(frame(CUT, BOX, [0, 0, 1000, 562]))).toBe(true);
  });
});
