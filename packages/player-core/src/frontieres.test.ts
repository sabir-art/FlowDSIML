/**
 * Frontières du lecteur : messages venus de la page capturée (parseFromFrame), copie fixe nettoyée
 * (buildSrcdoc), choix de la page capturée lors d'une navigation (pageKey) et réponses rejouées
 * (mergeResponses). La page est du contenu non fiable : tout message hors format est refusé.
 */
import { describe, expect, it } from 'vitest';
import { buildSrcdoc, parseFromFrame } from './htmlFrame';
import { mergeChunks } from './liveChunks';
import { mergeResponses, pageKey, type LivePage } from './liveFrame';

describe('parseFromFrame : seuls les messages au format strict passent', () => {
  it('rejette ce qui n’est pas un message du cadre', () => {
    expect(parseFromFrame(null)).toBeNull();
    expect(parseFromFrame('fd')).toBeNull();
    expect(parseFromFrame({ fd: 2, t: 'hit' })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 7 })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'inconnu' })).toBeNull();
  });

  it('ready et applied : hauteur numérique, sélecteurs introuvables courts', () => {
    expect(parseFromFrame({ fd: 1, t: 'ready', h: 640 })).toEqual({ fd: 1, t: 'ready', h: 640 });
    expect(parseFromFrame({ fd: 1, t: 'ready', h: Infinity })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'applied', notFound: ['op1'], h: 10 })).toEqual({
      fd: 1,
      t: 'applied',
      notFound: ['op1'],
      h: 10,
    });
    expect(parseFromFrame({ fd: 1, t: 'applied', notFound: ['x'.repeat(41)], h: 10 })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'applied', notFound: 'op1', h: 10 })).toBeNull();
  });

  it('nav et route : adresse http(s) seulement, 2 000 caractères au plus ; rien d’autre n’est gardé', () => {
    expect(parseFromFrame({ fd: 1, t: 'nav', url: 'https://site.example/a', method: 'POST' })).toEqual({
      fd: 1,
      t: 'nav',
      url: 'https://site.example/a',
    });
    expect(parseFromFrame({ fd: 1, t: 'route', url: 'http://site.example/b' })).toEqual({
      fd: 1,
      t: 'route',
      url: 'http://site.example/b',
    });
    expect(parseFromFrame({ fd: 1, t: 'nav', url: 'javascript:alert(1)' })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'nav', url: 'data:text/html,x' })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'route', url: `https://s.example/${'a'.repeat(2000)}` })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'nav', url: 42 })).toBeNull();
  });

  it('live : trois compteurs numériques', () => {
    expect(parseFromFrame({ fd: 1, t: 'live', replayed: 3, unreplayed: 1, writes: 2 })).toEqual({
      fd: 1,
      t: 'live',
      replayed: 3,
      unreplayed: 1,
      writes: 2,
    });
    expect(parseFromFrame({ fd: 1, t: 'live', replayed: '3', unreplayed: 1, writes: 2 })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'live', replayed: 3, unreplayed: 1 })).toBeNull();
  });

  it('zones : entier de 0 à 5 000 ; ext : identifiant d’opération seulement', () => {
    expect(parseFromFrame({ fd: 1, t: 'zones', n: 5000 })).toEqual({ fd: 1, t: 'zones', n: 5000 });
    expect(parseFromFrame({ fd: 1, t: 'zones', n: 5001 })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'zones', n: 2.5 })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'zones-key', extra: 1 })).toEqual({ fd: 1, t: 'zones-key' });
    expect(parseFromFrame({ fd: 1, t: 'ext', id: 'a'.repeat(41) })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'ext', id: '<img>' })).toBeNull();
  });

  it('target : rectangle numérique et booléen found ; sinon refusé', () => {
    expect(
      parseFromFrame({ fd: 1, t: 'target', rect: { x: 1, y: 2, w: 3, h: 4, z: 9 }, found: true }),
    ).toEqual({ fd: 1, t: 'target', rect: { x: 1, y: 2, w: 3, h: 4 }, found: true });
    expect(parseFromFrame({ fd: 1, t: 'target', rect: { x: 1, y: 2, w: 3 }, found: true })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'target', rect: { x: 1, y: 2, w: 3, h: 4 }, found: 'oui' })).toBeNull();
    expect(parseFromFrame({ fd: 1, t: 'target', found: true })).toBeNull();
  });

  it('hit, scroll, probe et key : champs réduits à leur format', () => {
    expect(parseFromFrame({ fd: 1, t: 'hit', x: 1 })).toEqual({ fd: 1, t: 'hit' });
    expect(parseFromFrame({ fd: 1, t: 'scroll' })).toEqual({ fd: 1, t: 'scroll' });
    expect(parseFromFrame({ fd: 1, t: 'probe', ok: true })).toEqual({ fd: 1, t: 'probe', ok: true });
    expect(parseFromFrame({ fd: 1, t: 'probe', ok: 'true' })).toEqual({ fd: 1, t: 'probe', ok: false });
    expect(parseFromFrame({ fd: 1, t: 'key', key: 'hide' })).toEqual({ fd: 1, t: 'key', key: 'hide' });
    expect(parseFromFrame({ fd: 1, t: 'key', key: 'delete' })).toBeNull();
  });
});

describe('buildSrcdoc : copie fixe sans les scripts de la page', () => {
  it('scripts et meta http-equiv de la page retirés, CSP et script du cadre ajoutés', async () => {
    const doc = await buildSrcdoc(
      '<html><head><meta http-equiv="refresh" content="0;url=https://ailleurs.example/"></head>' +
        '<body><p>x</p><script>alert(1)</script><SCRIPT src="https://tiers.example/a.js"></SCRIPT></body></html>',
    );
    expect(doc).not.toContain('alert(1)');
    expect(doc).not.toContain('tiers.example');
    expect(doc).not.toContain('refresh');
    expect(doc).toContain('Content-Security-Policy');
    expect(doc).toMatch(/<script>[\s\S]+<\/script><\/body>/);
  });

  it('document sans <head> ni <body> : en-tête en tête, script du cadre à la fin', async () => {
    const doc = await buildSrcdoc('<p>fragment</p>');
    expect(doc.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(doc).toContain('<p>fragment</p>');
    expect(doc.trimEnd().endsWith('</script>')).toBe(true);
  });
});

describe('pageKey : choix de la page capturée lors d’une navigation', () => {
  it('chemin sans barre finale, paramètres triés, sans fragment ni protocole', () => {
    expect(pageKey('https://site.example/app/clients/?b=2&a=1#haut')).toBe(
      'site.example/app/clients?a=1&b=2',
    );
    expect(pageKey('http://site.example/app/clients?a=1&b=2')).toBe('site.example/app/clients?a=1&b=2');
    expect(pageKey('https://site.example/')).toBe('site.example/');
    expect(pageKey('https://site.example')).toBe('site.example/');
  });

  it('adresse illisible : clé vide (aucune page choisie)', () => {
    expect(pageKey('pas une adresse')).toBe('');
  });
});

describe('mergeResponses : réponses de la page, puis celles des autres pages, sans doublon', () => {
  const p = (url: string, responses: LivePage['responses']): LivePage => ({
    url,
    html: '',
    scripts: [],
    responses,
  });
  const a = p('https://s.example/a', [
    { url: 'https://s.example/api/1', status: 200, type: 'application/json', body: 'a' },
  ]);
  const b = p('https://s.example/b', [
    { url: 'https://s.example/api/1', status: 200, type: 'application/json', body: 'b' },
    { url: 'https://s.example/api/2', status: 200, type: 'application/json', body: 'b2' },
    { url: 'https://s.example/api/1', method: 'post', status: 200, type: 'application/json', body: 'w' },
  ]);

  it('la page passe d’abord ; une même méthode et adresse n’apparaît qu’une fois', () => {
    const out = mergeResponses(a, [a, b]);
    expect(out.map((r) => r.body)).toEqual(['a', 'b2', 'w']);
  });

  it('la méthode distingue deux réponses à la même adresse', () => {
    const out = mergeResponses(b, [a, b]);
    expect(out.map((r) => `${(r.method ?? 'GET').toUpperCase()} ${r.body}`)).toEqual([
      'GET b',
      'GET b2',
      'POST w',
    ]);
  });
});

describe('mergeChunks : scripts à la demande de toute la démo', () => {
  it('ceux de la page d’abord, une adresse une seule fois, anciennes captures sans liste', () => {
    const c = (url: string, code: string) => ({ url, code });
    const page = { chunks: [c('https://site.example/a.js', '1')] };
    const autre = { chunks: [c('https://site.example/a.js', '2'), c('https://site.example/b.js', '3')] };
    expect(mergeChunks<{ chunks?: { url: string; code: string }[] }>(page, [{}, autre, page])).toEqual([
      c('https://site.example/a.js', '1'),
      c('https://site.example/b.js', '3'),
    ]);
  });
});
