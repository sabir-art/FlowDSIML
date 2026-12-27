/**
 * Site qui enveloppe `addEventListener` (suivi des tâches d'Angular, bibliothèques de mesure). L'enveloppe transmet
 * son `this`, la fenêtre vue par les scripts de la page, à la fonction du navigateur, qui n'accepte que la vraie. Sans
 * la traduction faite par LIVE_SHIM : « Illegal invocation », l'application s'arrête et la page vivante reste vide.
 * Fenêtre jsdom entière : dans l'environnement jsdom de Vitest, `window` n'est pas une vraie fenêtre.
 */
import { createRequire } from 'node:module';
import { types } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIVE_SHIM, wrapScript } from './liveFrame';

type Fenetre = Window & typeof globalThis & { eval: (code: string) => unknown };
/** jsdom n'a pas de types ici : le peu qui sert. */
const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (
    html: string,
    options: { runScripts: 'outside-only'; url: string; beforeParse: (w: Fenetre) => void },
  ) => { window: Fenetre };
};
const REPLAY = JSON.stringify({ url: 'https://site.example/app', responses: [] });
let dom: InstanceType<typeof JSDOM>;
let erreurs: string[];
/** Appels au vrai réseau de la fenêtre. */
let reseau: string[];

beforeEach(() => {
  erreurs = [];
  reseau = [];
  dom = new JSDOM(
    `<!doctype html><script type="application/json" id="fd-replay">${REPLAY}</script><p id="cible"></p>`,
    {
      runScripts: 'outside-only',
      url: 'https://lecteur.example/',
      beforeParse(w) {
        w.fetch = ((u: string) => {
          reseau.push(u);
          return Promise.resolve(new Response('réel'));
        }) as typeof fetch;
        w.Response = Response;
        // Comme un navigateur : ces fonctions refusent un Proxy de la fenêtre (jsdom l'accepte)
        const proto = w.EventTarget.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
        for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent'])
          proto[k] = new Proxy(proto[k]!, {
            apply(t, self, args) {
              if (types.isProxy(self)) throw new TypeError('Illegal invocation');
              return Reflect.apply(t, self, args) as unknown;
            },
          });
      },
    },
  );
  dom.window.eval(LIVE_SHIM);
});
afterEach(() => dom.window.close());

/** Script de la page, dans la portée que lui donne le lecteur ; rend ce qu'il a rangé dans `vu`. */
const joue = (code: string): unknown[] => {
  dom.window.eval('window.vu = []');
  try {
    dom.window.eval(wrapScript({ id: 's', code }));
  } catch (e) {
    erreurs.push((e as Error).message);
  }
  return Array.from((dom.window as unknown as { vu: unknown[] }).vu);
};
/** Écouter, recevoir, ne plus écouter : un seul évènement reçu. */
const ALLER_RETOUR = `
  function recu() { vu.push('reçu'); }
  window.addEventListener('essai', recu);
  window.dispatchEvent(new Event('essai'));
  window.removeEventListener('essai', recu);
  window.dispatchEvent(new Event('essai'));
`;

describe('site qui enveloppe addEventListener', () => {
  it('sans enveloppe', () => {
    expect(joue(ALLER_RETOUR)).toEqual(['reçu']);
    expect(erreurs).toEqual([]);
  });

  it('enveloppe sur le prototype : elle ne reçoit que la fenêtre vue par la page', () => {
    const vu = joue(`
      ['addEventListener', 'removeEventListener', 'dispatchEvent'].forEach(function (k) {
        var avant = EventTarget.prototype[k];
        EventTarget.prototype[k] = function () { vu.push(this === window); return avant.apply(this, arguments); };
      });
      ${ALLER_RETOUR}`);
    expect(erreurs).toEqual([]);
    expect(vu).toEqual([true, true, 'reçu', true, true]);
  });

  it('enveloppe sur la fenêtre, fonction prise sur le prototype', () => {
    const vu = joue(`
      var avant = EventTarget.prototype.addEventListener;
      window.addEventListener = function () { return avant.apply(this, arguments); };
      ${ALLER_RETOUR}`);
    expect(erreurs).toEqual([]);
    expect(vu).toEqual(['reçu']);
  });

  it('les autres cibles gardent leur comportement, erreurs comprises', () => {
    const vu = joue(`
      var p = document.getElementById('cible'), ecoute = EventTarget.prototype.addEventListener;
      ecoute.call(p, 'essai', function () { vu.push(this === p); });
      p.dispatchEvent(new Event('essai'));
      try { ecoute.call({}, 'essai', function () {}); } catch (e) { vu.push(e.name); }`);
    expect(erreurs).toEqual([]);
    expect(vu).toEqual([true, 'TypeError']);
  });

  it('avec une enveloppe, une écriture ne part toujours pas (D16)', async () => {
    joue(`
      var avant = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function () { return avant.apply(this, arguments); };
      window.addEventListener('essai', function () {
        window.fetch('https://site.example/api', { method: 'POST', body: '1' }).then(function (r) { vu.push(r.status); });
        window.navigator.sendBeacon('https://site.example/b', '1');
      });
      window.dispatchEvent(new Event('essai'));`);
    await new Promise((r) => setTimeout(r, 20));
    expect(erreurs).toEqual([]);
    expect(Array.from((dom.window as unknown as { vu: unknown[] }).vu)).toEqual([200]);
    expect(reseau).toEqual([]);
  });
});
