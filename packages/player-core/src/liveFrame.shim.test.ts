// @vitest-environment jsdom
/**
 * Couche de compatibilité de la lecture vivante (LIVE_SHIM), exécutée pour de vrai dans une fenêtre jsdom.
 * Règle D16 (décision du 08/12) : aucune ÉCRITURE de la page capturée ne part vers le site du client. POST, PUT,
 * PATCH, DELETE (fetch et XMLHttpRequest), sendBeacon, WebSocket et envoi de formulaire reçoivent un succès
 * fictif ou deviennent une navigation dans le lecteur ; seules les lectures non enregistrées vont au vrai site,
 * sans cookies. Stockage et cookies restent en mémoire, location est virtuelle.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_SHIM, modulePrelude, wrapScript } from './liveFrame';

const ORIGIN = 'https://site.example/app/clients?b=2&a=1';
/** Appels au vrai réseau (le fetch d'origine de la fenêtre, capturé par la couche). */
const network = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
/** Messages envoyés au lecteur (postMessage vers le parent ; ici, la fenêtre elle-même). */
const messages: Array<Record<string, unknown>> = [];
/** Requêtes WebSocket réelles : il ne doit y en avoir aucune. */
const realSockets: string[] = [];
/** Dernière mesure de santé reçue (r076) : la couche ne relance plus de minuteur après elle. */
let healthDone = false;

beforeAll(() => {
  const replay = document.createElement('script');
  replay.type = 'application/json';
  replay.id = 'fd-replay';
  replay.textContent = JSON.stringify({
    url: ORIGIN,
    responses: [
      { url: 'https://site.example/api/liste?y=2&x=1', status: 200, type: 'application/json', body: '[1,2]' },
      { url: 'https://site.example/api/vide', status: 204, type: 'text/plain', body: '' },
    ],
  });
  document.head.append(replay);
  const base = document.createElement('base');
  base.href = ORIGIN;
  document.head.append(base);
  window.fetch = network as unknown as typeof fetch;
  window.WebSocket = class {
    constructor(u: string) {
      realSockets.push(u);
    }
  } as unknown as typeof WebSocket;
  window.addEventListener('message', (e) => {
    if (e.data && (e.data as { fd?: number }).fd === 1) messages.push(e.data as Record<string, unknown>);
    if (
      e.data &&
      (e.data as { t?: string; last?: boolean }).t === 'health' &&
      (e.data as { last?: boolean }).last
    )
      healthDone = true;
  });
  new Function(LIVE_SHIM)();
});

// CI du 18/12 (c7fc4bc3) : la mesure de santé tourne 2,5 s ; si le fichier finit avant, son minuteur lisait document
// après la fermeture de jsdom (« document is not defined »). On attend sa dernière mesure : plus rien ne reste en vol.
afterAll(async () => {
  await vi.waitFor(
    () => {
      if (!healthDone) throw new Error('mesure de santé encore en cours');
    },
    { timeout: 5000, interval: 50 },
  );
});

beforeEach(() => {
  network.mockReset();
  network.mockResolvedValue(new Response('réel', { status: 200, headers: { 'content-type': 'text/plain' } }));
  messages.length = 0;
});

/** Dernier nombre d'écritures annoncé au lecteur (cumulé sur la visite). */
let seenWrites = 0;
/** Dernières statistiques envoyées au lecteur (envoi groupé, 50 ms après la dernière requête). */
const lastStats = async () => {
  const s = await vi.waitFor(() => {
    const m = messages.filter((x) => x.t === 'live').at(-1);
    if (!m) throw new Error('pas encore de statistiques');
    return m as { replayed: number; unreplayed: number; writes: number };
  });
  seenWrites = s.writes;
  return s;
};

describe('LIVE_SHIM : écritures jamais transmises au site (D16)', () => {
  it('la <base> du lecteur est lue « / » par un routeur ; les adresses relatives partent toujours de la page', () => {
    const base = document.querySelector('base')!;
    expect(base.getAttribute('href')).toBe('/');
    expect(base.href).toBe(ORIGIN);
    expect(document.baseURI).toBe(ORIGIN);
  });

  it('un script écrit dans la page reprend son adresse : depuis la racine sur le même site, entière ailleurs', () => {
    const ownSrc = (window as unknown as { __fdOwnSrc: (u: string) => void }).__fdOwnSrc;
    const el = document.createElement('script');
    Object.defineProperty(document, 'currentScript', { configurable: true, get: () => el });
    ownSrc('https://site.example/js/app.js?v=1');
    expect(el.getAttribute('src')).toBe('/js/app.js?v=1');
    expect(el.src).toBe('https://site.example/js/app.js?v=1');
    ownSrc('https://cdn.example/lib.js');
    expect(el.getAttribute('src')).toBe('https://cdn.example/lib.js');
    delete (document as unknown as { currentScript?: unknown }).currentScript;
    expect(() => ownSrc('https://cdn.example/lib.js')).not.toThrow();
  });

  it.each(['POST', 'PUT', 'PATCH'])(
    'fetch %s : succès fictif 200 « {} », rien sur le réseau',
    async (method) => {
      // Les trois cas se suivent : chacun ajoute exactement une écriture au compte de la visite
      const before = seenWrites;
      const res = await window.fetch('/api/clients', { method, body: JSON.stringify({ nom: 'Fictif' }) });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('{}');
      expect(network).not.toHaveBeenCalled();
      expect((await lastStats()).writes).toBe(before + 1);
    },
  );

  it('fetch DELETE : succès fictif 204 sans corps, rien sur le réseau', async () => {
    const res = await window.fetch('https://site.example/api/clients/7', { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(network).not.toHaveBeenCalled();
  });

  it('fetch avec un objet Request en POST : rien sur le réseau', async () => {
    const res = await window.fetch(
      new Request('https://site.example/api/x', { method: 'POST', body: 'a=1' }),
    );
    expect(res.status).toBe(200);
    expect(network).not.toHaveBeenCalled();
  });

  it('XMLHttpRequest POST : réponse fictive, rien sur le réseau', async () => {
    const x = new window.XMLHttpRequest();
    const done = new Promise<void>((ok) => x.addEventListener('load', () => ok()));
    x.open('POST', '/api/enregistrer');
    x.send('{"a":1}');
    await done;
    expect(x.status).toBe(200);
    expect(x.responseText).toBe('{}');
    expect(x.readyState).toBe(4);
    expect(network).not.toHaveBeenCalled();
  });

  it('sendBeacon : renvoie vrai, rien sur le réseau, compté comme écriture', async () => {
    messages.length = 0;
    expect(navigator.sendBeacon('https://site.example/collect', 'donnees')).toBe(true);
    expect(network).not.toHaveBeenCalled();
    expect((await lastStats()).writes).toBeGreaterThan(0);
  });

  it('WebSocket : canal inerte (aucune connexion réelle), ses envois sont des écritures fictives', async () => {
    const s = new window.WebSocket('wss://site.example/temps-reel');
    expect(realSockets).toEqual([]);
    const opened = new Promise<void>((ok) => s.addEventListener('open', () => ok()));
    await opened;
    expect(s.readyState).toBe(1);
    messages.length = 0;
    s.send('message');
    expect((await lastStats()).writes).toBeGreaterThan(0);
    s.close();
    expect(s.readyState).toBe(3);
  });

  it('Worker : inerte (son réseau échapperait à la couche)', () => {
    const w = new window.Worker('https://site.example/worker.js');
    expect(() => w.postMessage('x')).not.toThrow();
    expect(network).not.toHaveBeenCalled();
  });

  it('formulaire POST : jamais envoyé au site, devient une navigation du lecteur (méthode gardée)', async () => {
    document.body.innerHTML =
      '<form method="post" action="/clients/nouveau"><input name="nom" value="Fictif"></form>';
    const f = document.querySelector('form')!;
    f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const nav = await vi.waitFor(() => {
      const m = messages.find((x) => x.t === 'nav');
      if (!m) throw new Error('pas de navigation');
      return m;
    });
    expect(nav).toMatchObject({ url: 'https://site.example/clients/nouveau', method: 'POST' });
    expect(network).not.toHaveBeenCalled();
  });

  it('formulaire géré par la page (preventDefault) : la couche n’ajoute rien', async () => {
    document.body.innerHTML = '<form method="post" action="/x"></form>';
    const f = document.querySelector('form')!;
    f.addEventListener('submit', (e) => e.preventDefault());
    f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    expect(messages.filter((m) => m.t === 'nav')).toEqual([]);
  });
});

describe('LIVE_SHIM : lectures', () => {
  it('GET enregistré : rejoué, paramètres dans n’importe quel ordre, fragment ignoré ; rien sur le réseau', async () => {
    const res = await window.fetch('https://site.example/api/liste?x=1&y=2#haut');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('[1,2]');
    expect(network).not.toHaveBeenCalled();
  });

  it('GET enregistré en 204 : réponse sans corps', async () => {
    const res = await window.fetch('/api/vide');
    expect(res.status).toBe(204);
    expect(network).not.toHaveBeenCalled();
  });

  it('GET non enregistré : part vers le vrai site, sans cookies (credentials « omit »)', async () => {
    const res = await window.fetch('/api/inconnue');
    expect(await res.text()).toBe('réel');
    expect(network).toHaveBeenCalledWith('https://site.example/api/inconnue', {
      method: 'GET',
      credentials: 'omit',
    });
  });

  it('GET non enregistré en échec (CORS, réseau) : la page reçoit un 404 vide', async () => {
    network.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const res = await window.fetch('/api/bloquee');
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
  });

  it('XMLHttpRequest GET enregistré, réponse JSON décodée', async () => {
    const x = new window.XMLHttpRequest();
    x.responseType = 'json';
    const done = new Promise<void>((ok) => (x.onload = () => ok()));
    x.open('GET', 'https://site.example/api/liste?y=2&x=1');
    x.send();
    await done;
    expect(x.response).toEqual([1, 2]);
    expect(x.getResponseHeader('Content-Type')).toBe('application/json');
    expect(network).not.toHaveBeenCalled();
  });
});

describe('LIVE_SHIM : stockage, cookies et navigation propres à la visite', () => {
  it('localStorage et sessionStorage en mémoire', () => {
    localStorage.setItem('k', 'v');
    expect(localStorage.getItem('k')).toBe('v');
    expect(localStorage.length).toBe(1);
    localStorage.clear();
    expect(localStorage.getItem('k')).toBeNull();
    expect(sessionStorage.getItem('k')).toBeNull();
  });

  it('r076 : indexedDB en mémoire, vide à la visite (aucune session restituée)', async () => {
    const idb = window.indexedDB;
    expect(await idb.databases()).toEqual([]);
    const ev = <T>(r: IDBRequest<T>) =>
      new Promise<T>((ok, ko) => {
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ko(r.error);
      });
    const open = idb.open('firebaseLocalStorageDb', 1);
    let upgraded = 0;
    open.onupgradeneeded = (e) => {
      upgraded = (e as IDBVersionChangeEvent).newVersion ?? 0;
      open.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
    };
    const db = await ev(open);
    expect(upgraded).toBe(1);
    // Base vide : la session de l'auteur n'est jamais là
    const store = () =>
      db.transaction('firebaseLocalStorage', 'readwrite').objectStore('firebaseLocalStorage');
    expect(await ev(store().getAll())).toEqual([]);
    await ev(store().put({ fbase_key: 'k1', value: { a: 1 } }));
    expect(await ev(store().get('k1'))).toEqual({ fbase_key: 'k1', value: { a: 1 } });
    expect(await ev(store().count())).toBe(1);
    const tx = db.transaction('firebaseLocalStorage', 'readonly');
    const keys: unknown[] = [];
    await new Promise<void>((done) => {
      const c = tx.objectStore('firebaseLocalStorage').openCursor();
      c.onsuccess = () => {
        if (c.result) {
          keys.push(c.result.key);
          c.result.continue();
        } else done();
      };
    });
    expect(keys).toEqual(['k1']);
    await new Promise((done) => (tx.oncomplete = done));
    await ev(store().delete('k1'));
    expect(await ev(store().getAll())).toEqual([]);
  });

  it('document.cookie : bocal en mémoire (attributs ignorés)', () => {
    document.cookie = 'session=abc; Path=/; Secure';
    document.cookie = 'theme=sombre';
    expect(document.cookie).toBe('session=abc; theme=sombre');
  });

  it('location virtuelle : adresse d’origine, une affectation devient une navigation du lecteur', async () => {
    const loc = (window as unknown as { __fdLocation: Location }).__fdLocation;
    expect(loc.href).toBe('https://site.example/app/clients?b=2&a=1');
    expect(loc.pathname).toBe('/app/clients');
    loc.href = '/factures';
    const nav = await vi.waitFor(() => {
      const m = messages.find((x) => x.t === 'nav');
      if (!m) throw new Error('pas de navigation');
      return m;
    });
    expect(nav).toMatchObject({ url: 'https://site.example/factures', method: 'GET' });
  });

  it('lot C r109 : un routeur qui lit document.location ou globalThis.location (module) voit l’adresse d’origine', () => {
    const w = window as unknown as Record<string, unknown>;
    // Script classique : portée « with », document.location réécrit
    new Function(wrapScript({ id: 'r1', code: 'window.__seenDoc = document.location.pathname' }))();
    expect(w.__seenDoc).toBe('/app/clients');
    // En-tête de module (évalué ici en fonction) : globalThis est la fenêtre virtuelle
    new Function(
      modulePrelude('x') +
        'globalThis.__seenGlobal = globalThis.location.pathname; return globalThis.location.href',
    )();
    expect(w.__seenGlobal).toBe('/app/clients');
  });

  it('history.pushState : route annoncée au lecteur, adresse virtuelle mise à jour', async () => {
    history.pushState({ a: 1 }, '', '/app/clients/7');
    expect(document.URL).toBe('https://site.example/app/clients/7');
    await vi.waitFor(() => {
      if (!messages.some((m) => m.t === 'route' && m.url === 'https://site.example/app/clients/7'))
        throw new Error('route non annoncée');
    });
  });

  it('window.open : aucune nouvelle fenêtre', () => {
    expect(window.open('https://ailleurs.example/')).toBeNull();
  });

  it('cadre enfant : la couche réseau y est recopiée (pas de fetch « propre » détourné)', () => {
    const f = document.createElement('iframe');
    document.body.append(f);
    const cw = f.contentWindow as unknown as Window & typeof globalThis;
    expect(cw.fetch).toBe(window.fetch);
    expect(cw.XMLHttpRequest).toBe(window.XMLHttpRequest);
    expect(cw.WebSocket).toBe(window.WebSocket);
  });
});
