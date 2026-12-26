/**
 * Coque de la page vivante et adresses admises dans ses cadres (D16, lot A). Le comportement dans un vrai navigateur
 * est vérifié par apps/web/e2e/vivant-cadres.e2e.cjs (serveur témoin).
 */
import { describe, expect, it } from 'vitest';
import { allowedFrame } from '../../core/src/htmlReview';
import { FRAME_SOURCES } from './liveFrames';
import { LIVE_SHIM } from './liveFrame';
import { buildLiveHost, LIVE_CSP } from './liveShell';

const page = {
  url: 'https://site.example/app?a=1&b=2',
  html: "<!doctype html><html><head><title>L'accueil & co</title></head><body><p title='x'>Bonjour</p></body></html>",
  scripts: [],
  responses: [],
};

describe('coque de la page vivante', () => {
  it('données, styles, images, polices et médias viennent de la capture ; ses scripts s’exécutent (D16), aucun autre n’est demandé au site', async () => {
    const doc = await buildLiveHost(page);
    const csp = [...doc.matchAll(/Content-Security-Policy" content="([^"]*)"/g)].map((m) => m[1]!);
    expect(csp).toEqual([LIVE_CSP]);
    const regles = Object.fromEntries(
      csp[0]!.split('; ').map((x) => [x.split(' ')[0], x.split(' ').slice(1)]),
    );
    expect(regles['script-src']).toEqual(["'unsafe-inline'", "'unsafe-eval'", 'blob:', 'data:']);
    expect(regles['default-src']).toEqual(["'unsafe-inline'", 'blob:', 'data:']);
    expect(regles['connect-src']).toEqual(['blob:', 'data:']);
    expect(regles['object-src']).toEqual(["'none'"]);
    expect(regles['frame-src']).toEqual(FRAME_SOURCES);
  });

  it('la page garde son isolation : allow-scripts seul, à l’intérieur de la coque', async () => {
    const doc = await buildLiveHost(page);
    expect([...doc.matchAll(/sandbox="([^"]*)"/g)].map((m) => m[1])).toEqual(['allow-scripts']);
  });

  it('le document passe tel quel : apostrophes et esperluettes de la page comprises', async () => {
    const doc = await buildLiveHost(page);
    const src = /srcdoc='([^']*)'/.exec(doc)![1]!;
    const back = src.replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    expect(back).toContain("<p title='x'>Bonjour</p>");
    expect(back).toContain('<base href="https://site.example/app?a=1&amp;b=2">');
    expect(doc).toContain("title='L&#39;accueil & co'");
  });

  it('chaque adresse admise l’est aussi dans la copie fixe', () => {
    for (const u of FRAME_SOURCES) expect(allowedFrame(`${u}?q=x&output=embed`), u).not.toBeNull();
  });

  it('la couche se recopie dans un document sans en casser la lecture (ni commentaire, ni fin de script)', () => {
    expect(LIVE_SHIM).not.toContain('<!--');
    expect(LIVE_SHIM).not.toMatch(/<\/script/i);
  });
});
