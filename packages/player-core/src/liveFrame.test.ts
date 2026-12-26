import { describe, expect, it } from 'vitest';
import { buildSrcdoc } from './htmlFrame';
import {
  LIVE_SHIM,
  absoluteImports,
  buildLiveSrcdoc,
  modulePrelude,
  virtualDocLocation,
  wrapScript,
  type LivePage,
} from './liveFrame';

const page = (over: Partial<LivePage> = {}): LivePage => ({
  url: 'https://site.example/app/clients?b=2&a=1',
  html:
    '<!doctype html><html><head><title>T</title><base href="https://ailleurs.example/">' +
    '<meta http-equiv="refresh" content="0;url=https://ailleurs.example/"></head><body><h1>Page</h1>' +
    '<script data-fd-script="s1"></script><script data-fd-script="s2"></script>' +
    '<script>alert("non marqué")</script></body></html>',
  scripts: [
    { id: 's1', code: 'document.title = location.pathname;', keep: true },
    { id: 's2', code: 'console.log("tiers")', keep: false, source: 'tiers.example', category: 'third' },
  ],
  responses: [{ url: 'https://site.example/api/x', status: 200, type: 'application/json', body: '[]' }],
  ...over,
});

describe('Lecture vivante (liveFrame), D16 : aucun script bloqué', () => {
  it('la couche de compatibilité est du JavaScript valide', () => {
    expect(() => new Function(LIVE_SHIM)).not.toThrow();
    // Jamais « </script> » dans son texte : il fermerait la balise qui la contient
    expect(LIVE_SHIM).not.toMatch(/<\/script/i);
  });

  it('la couche s’exécute : faux XMLHttpRequest et WebSocket construits (EventTarget en classe)', () => {
    // Environnement minimal : la couche remplace le réseau, le stockage et l’historique de cette fenêtre
    const listeners: Array<() => void> = [];
    const win: Record<string, unknown> = {
      parent: { postMessage: () => undefined },
      fetch: () => Promise.resolve(new Response('')),
      addEventListener: () => listeners.push(() => undefined),
      dispatchEvent: () => true,
      history: {},
    };
    const doc = {
      getElementById: () => ({
        textContent: JSON.stringify({ url: 'https://site.example/', responses: [] }),
      }),
      addEventListener: () => undefined,
      querySelector: () => null,
      write: () => undefined,
    };
    const run = new Function(
      'window',
      'document',
      'EventTarget',
      'Event',
      'Navigator',
      `${LIVE_SHIM.replace(/^\(function \(\) \{/, '').replace(/\}\)\(\);$/, '')}; return window;`,
    );
    const w = run(win, doc, EventTarget, Event, function Navigator() {}) as Record<
      string,
      new (u?: string) => EventTarget
    >;
    expect(() => new w.XMLHttpRequest!()).not.toThrow();
    expect(new w.XMLHttpRequest!()).toBeInstanceOf(EventTarget);
    expect(() => new w.WebSocket!('wss://site.example/')).not.toThrow();
  });

  it('aucune CSP ; adresse de base vers la page d’origine ; tous les scripts marqués s’exécutent', async () => {
    const doc = await buildLiveSrcdoc(page());
    expect(doc).not.toContain('Content-Security-Policy');
    expect(doc).toContain('<base href="https://site.example/app/clients?b=2&amp;a=1">');
    // La <base> et la meta http-equiv de la page sont retirées (la nôtre donne l’adresse d’origine)
    expect(doc).not.toContain('ailleurs.example');
    expect(doc).toContain('with (window.__fdScope) {\ndocument.title = location.pathname;\n}');
    // Le script que l’auteur avait « bloqué » avant D16 s’exécute aussi
    expect(doc).toContain('console.log("tiers")');
    // Une balise sans marque n’a jamais été capturée comme script de la page : retirée
    expect(doc).not.toContain('non marqué');
    // Ordre : base, données, couche, puis la page ; script du cadre en fin de corps
    expect(doc.indexOf('<base')).toBeLessThan(doc.indexOf('id="fd-replay"'));
    expect(doc.indexOf('id="fd-replay"')).toBeLessThan(doc.indexOf('W.__fdLive = true'));
    expect(doc.lastIndexOf('</body>')).toBeGreaterThan(doc.indexOf('<h1>Page</h1>'));
  });

  it('script différé (defer) : en fin de corps, après la page, avant le script du cadre', async () => {
    const doc = await buildLiveSrcdoc(
      page({
        html: '<html><head><script data-fd-script="s1"></script></head><body><div id="root"></div></body></html>',
        scripts: [{ id: 's1', code: 'monter(root)', defer: true }],
      }),
    );
    expect(doc.indexOf('monter(root)')).toBeGreaterThan(doc.indexOf('<div id="root">'));
    expect(doc.indexOf('monter(root)')).toBeLessThan(doc.lastIndexOf('</body>'));
  });

  it('modules : servis depuis la capture (carte d’imports), imports rendus absolus, fenêtre virtuelle en tête', async () => {
    const doc = await buildLiveSrcdoc(
      page({
        html: '<html><head><script data-fd-script="s1"></script></head><body></body></html>',
        scripts: [
          {
            id: 's1',
            code: 'import{a}from"./chunk-a.js";import("./b.js")',
            module: true,
            source: 'https://site.example/assets/main.js',
          },
        ],
        modules: [
          { url: 'https://site.example/assets/chunk-a.js', code: 'export const a=window.location.pathname;' },
        ],
      }),
    );
    expect(doc).toContain('<script type="module">');
    expect(doc).toContain('from"https://site.example/assets/chunk-a.js"');
    expect(doc).toContain('import("https://site.example/assets/b.js")');
    const data = JSON.parse(/id="fd-replay">([\s\S]*?)<\/script>/.exec(doc)![1]!);
    expect(data.modules).toEqual([
      {
        url: 'https://site.example/assets/chunk-a.js',
        code:
          'const window = __fdWindow, self = __fdWindow, globalThis = __fdWindow, location = __fdLocation;\n' +
          'export const a=window.location.pathname;',
      },
    ]);
  });

  it('imports absolus : relatifs et depuis la racine ; adresses complètes et noms de paquets inchangés', () => {
    const base = 'https://site.example/assets/main.js';
    expect(absoluteImports('import"./x.js";export*from"../y.js";import("/z.js")', base)).toBe(
      'import"https://site.example/assets/x.js";export*from"https://site.example/y.js";import("https://site.example/z.js")',
    );
    expect(absoluteImports('import"https://cdn.example/a.js";import"react"', base)).toBe(
      'import"https://cdn.example/a.js";import"react"',
    );
  });

  it('imports entre accents graves, calculés, import.meta : adresse d’origine du module', () => {
    const base = 'https://site.example/assets/main.js';
    expect(absoluteImports('import(`./a.js`)', base)).toBe('import("https://site.example/assets/a.js")');
    expect(absoluteImports('x(import.meta.url)', base)).toBe(`x("${base}")`);
    const calcule = absoluteImports('import(`./${n}.js`);import(e)', base);
    expect(calcule).toContain('__fdImport(`./${n}.js`);__fdImport(e)');
    expect(calcule).toMatch(/^const __fdImport = /);
    const resolu = absoluteImports('import.meta.resolve?import.meta.resolve(e):0', base);
    expect(resolu).toContain('__fdResolve?__fdResolve(e):0');
    // Une méthode nommée « import » n'est pas un import
    for (const code of ['o.import(e)', 'class A{import(e){}}', 'const o={import(a, b) {}}'])
      expect(absoluteImports(code, base)).toBe(code);
  });

  it('module de la page importé aussi par un autre module : une seule copie (sinon l’application tourne en double)', async () => {
    const main = 'https://site.example/assets/main.js';
    const html = '<html><head><script data-fd-script="s1"></script></head><body></body></html>';
    const scripts = [{ id: 's1', code: 'export const c={};', module: true, source: main }];
    for (const modules of [
      [{ url: 'https://site.example/assets/ecran.js', code: "import{c}from'./main.js';" }],
      [
        { url: 'https://site.example/assets/ecran.js', code: 'import{c}from`x`;' },
        { url: main, code: 'export const c={};' },
      ],
    ]) {
      const doc = await buildLiveSrcdoc(page({ html, scripts, modules }));
      expect(doc).toContain(`<script type="module">import "${main}";</script>`);
      const data = JSON.parse(/id="fd-replay">([\s\S]*?)<\/script>/.exec(doc)![1]!);
      expect(data.modules.filter((m: { url: string }) => m.url === main)).toHaveLength(1);
    }
  });

  it('en-tête de module : un nom que le module déclare lui-même n’est pas redéclaré', () => {
    expect(modulePrelude('x()')).toBe(
      'const window = __fdWindow, self = __fdWindow, globalThis = __fdWindow, location = __fdLocation;\n',
    );
    expect(modulePrelude('const self = this; let location = 1;')).toBe(
      'const window = __fdWindow, globalThis = __fdWindow;\n',
    );
    expect(wrapScript({ id: 'c', code: 'a = "</script>"' })).not.toContain('</script>');
  });

  it('un script venu d’une adresse la retrouve sur sa balise ; pas un script écrit dans la page, ni un module', () => {
    const source = 'https://site.example/a.js?</script>';
    const own = wrapScript({ id: 'c', code: 'x()', source });
    expect(own.startsWith('__fdOwnSrc("https://site.example/a.js?')).toBe(true);
    expect(own).not.toContain('</script>');
    expect(wrapScript({ id: 'c', code: 'x()', source: 'page' })).not.toContain('__fdOwnSrc');
    expect(wrapScript({ id: 'c', code: 'x()', source, module: true })).not.toContain('__fdOwnSrc');
  });

  it('lot C r109 : document.location réécrit vers la location virtuelle (lecture et affectation), pas les homonymes', () => {
    expect(virtualDocLocation('a=document.location.pathname;document.location="/x"')).toBe(
      'a=__fdScope.location.pathname;__fdScope.location="/x"',
    );
    expect(virtualDocLocation('frame.document.location;mydocument.location;document.locationBar')).toBe(
      'frame.document.location;mydocument.location;document.locationBar',
    );
    expect(wrapScript({ id: 'c', code: 'r(document.location.pathname)' })).toContain(
      'r(__fdScope.location.pathname)',
    );
  });

  it('données de rejeu : « </script> » d’une réponse ne ferme pas la balise', async () => {
    const doc = await buildLiveSrcdoc(
      page({
        responses: [
          { url: 'https://site.example/a', status: 200, type: 'text/html', body: '</script><b>x</b>' },
        ],
      }),
    );
    const data = /id="fd-replay">([\s\S]*?)<\/script>/.exec(doc)![1]!;
    expect(data).not.toContain('</script');
    expect(JSON.parse(data).responses[0].body).toBe('</script><b>x</b>');
  });

  it('la copie fixe (canevas d’édition) reste sans scripts', async () => {
    const inert = await buildSrcdoc(
      '<html><head></head><body><script>scriptDeLaPageInerte()</script></body></html>',
    );
    expect(inert).not.toContain('__fdLive = true');
    expect(inert).not.toContain('scriptDeLaPageInerte');
  });
});
