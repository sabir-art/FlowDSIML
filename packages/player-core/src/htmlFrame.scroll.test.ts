// @vitest-environment jsdom
/**
 * L21 : défilement des zones internes d'une copie HTML, script du cadre exécuté dans une fenêtre jsdom. jsdom ne
 * calcule pas la mise en page : la course de défilement d'une zone est simulée (`room`, en pixels).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { FRAME_RUNTIME } from './htmlFrame';

/** Course maximale simulée des zones (une zone dont les images ne sont pas chargées est trop courte). */
let room = 10_000;
const behaviors: unknown[] = [];

const send = (data: Record<string, unknown>) =>
  window.dispatchEvent(new MessageEvent('message', { data: { fd: 1, ...data }, source: window }));
const zone = (id: string) => document.getElementById(id)!;

beforeAll(() => {
  Element.prototype.scrollTo = function (this: Element, o?: ScrollToOptions | number) {
    if (typeof o !== 'object') return;
    behaviors.push(o.behavior);
    this.scrollTop = Math.min(o.top ?? 0, room);
    this.scrollLeft = Math.min(o.left ?? 0, room);
  } as Element['scrollTo'];
  document.body.innerHTML = `<div id="agenda" data-fd-scroll="480,12"><p id="t">Mardi</p></div>
    <div id="mauvais" data-fd-scroll="480;x">x</div><div id="sans">x</div>`;
  new Function(FRAME_RUNTIME)();
});

describe('L21 : zones internes défilées à la capture', () => {
  it('ouverture : position reposée d’un coup, valeur invalide ou absente ignorée ; reprise quand la page grandit', () => {
    room = 100;
    send({ t: 'init', mode: 'editor', ops: [] });
    expect(zone('agenda').scrollTop).toBe(100);
    room = 10_000;
    window.dispatchEvent(new Event('load'));
    expect([zone('agenda').scrollTop, zone('agenda').scrollLeft]).toEqual([480, 12]);
    expect([zone('mauvais').scrollTop, zone('sans').scrollTop]).toEqual([0, 0]);
    expect(new Set(behaviors)).toEqual(new Set(['instant']));
  });
  it('modification de l’auteur : le corps est remplacé, la position en cours est gardée', () => {
    const before = zone('agenda');
    before.scrollTop = 700;
    send({ t: 'ops', ops: [{ id: 'o1', sel: '#t', op: 'text', value: 'Mercredi' }] });
    expect(zone('agenda')).not.toBe(before);
    expect(zone('t').textContent).toBe('Mercredi');
    expect(zone('agenda').scrollTop).toBe(700);
  });
  it('un chargement tardif ne ramène pas une zone déjà défilée par la personne', () => {
    zone('agenda').scrollTop = 30;
    window.dispatchEvent(new Event('load'));
    expect(zone('agenda').scrollTop).toBe(30);
  });
});
