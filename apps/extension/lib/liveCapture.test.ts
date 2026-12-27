// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  collectLive,
  keptValues,
  pairsOf,
  readableText,
  redactLive,
  usedResources,
  type LiveFetch,
  type LiveRaw,
} from './liveCapture';

const PAGE = 'https://app.exemple.test/clients';
const SOURCE = `<!doctype html><html><head><base href="https://app.exemple.test/">
<meta http-equiv="refresh" content="0;url=https://ailleurs.test/">
<link rel="stylesheet" href="/s.css"><link rel="preload" href="/x.js">
<script src="https://www.googletagmanager.com/gtm.js"></script>
<script type="application/json" id="etat">{"page":1}</script>
</head><body><h1>Clients</h1><img src="/logo.png" srcset="/logo@2x.png 2x">
<script>window.liste = [];</script>
<script src="/app.js"></script>
<script src="https://chat.tiers.test/w.js"></script>
<script type="text/template">non exécuté</script>
<script src="/introuvable.js"></script>
<iframe src="https://ailleurs.test/"></iframe></body></html>`;

const get: LiveFetch = async (url, kind) => {
  if (kind === 'css') return 'h1{background:url(/fond.png)}';
  if (kind === 'image') return 'data:image/webp;base64,AAAA';
  if (kind === 'js') return url.endsWith('/introuvable.js') ? null : `/* ${url} */`;
  if (kind === 'data')
    return JSON.stringify({ type: 'application/json', status: 200, body: '[{"nom":"Durand"}]' });
  return null;
};

describe('Sandbox v2 : enregistrement vivant (extension)', () => {
  it('document source : scripts marqués à leur place, CSS et images intégrés, rien qui sorte', async () => {
    const raw = (await collectLive({ source: SOURCE, pageUrl: PAGE, recorded: [], get }))!;
    expect(raw.html).not.toMatch(/http-equiv|<base|<iframe|<link|srcset|text\/template/);
    expect(raw.html).toContain('<style>h1{background:url(data:image/webp;base64,AAAA)}</style>');
    expect(raw.html).toContain('src="data:image/webp;base64,AAAA"');
    expect(raw.html).toContain('<script type="application/json" id="etat">{"page":1}</script>');
    expect(raw.html.match(/data-fd-script="s\d"/g)).toEqual([
      'data-fd-script="s1"',
      'data-fd-script="s2"',
      'data-fd-script="s3"',
      'data-fd-script="s4"',
    ]);
    expect(raw.missing).toBe(1);
  });

  it('scripts (D16) : tous gardés, tiers et mesure d’audience compris ; la catégorie reste affichée', async () => {
    const raw = (await collectLive({ source: SOURCE, pageUrl: PAGE, recorded: [], get }))!;
    expect(raw.scripts.map((s) => [s.source, s.category, s.keep])).toEqual([
      ['https://www.googletagmanager.com/gtm.js', 'tracking', true],
      ['page', 'page', true],
      ['https://app.exemple.test/app.js', 'page', true],
      ['https://chat.tiers.test/w.js', 'third', true],
    ]);
    expect(raw.scripts[1]!.code).toBe('window.liste = [];');
  });

  it('scripts différés : defer et async relevés (scripts avec src, hors modules)', async () => {
    const source = `<!doctype html><html><head>
<script defer src="/a.js"></script><script async src="/b.js"></script><script src="/c.js"></script>
<script defer>window.x = 1;</script><script type="module" src="/m.js"></script></head><body></body></html>`;
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get }))!;
    expect(raw.scripts.map((s) => [s.source.replace('https://app.exemple.test', ''), !!s.defer])).toEqual([
      ['/a.js', true],
      ['/b.js', true],
      ['/c.js', false],
      ['page', false],
      ['/m.js', false],
    ]);
  });

  it('modules (D16) : morceaux importés suivis et lus (statiques, à la demande, depuis la racine), une fois chacun', async () => {
    const codes: Record<string, string> = {
      'https://app.exemple.test/assets/main.js':
        'import{a}from"./chunk-a.js";const r=()=>import("./routes/b.js");',
      'https://app.exemple.test/assets/chunk-a.js': 'import"../shared/c.js";export const a=1;',
      'https://app.exemple.test/assets/routes/b.js': 'import{a}from"/assets/chunk-a.js";export default a;',
      'https://app.exemple.test/shared/c.js': 'export {};',
    };
    const getM: LiveFetch = async (url, kind) => (kind === 'js' ? (codes[url] ?? null) : get(url, kind));
    const source = `<!doctype html><html><head><script type="module" src="/assets/main.js"></script></head><body></body></html>`;
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getM }))!;
    expect(raw.modules!.map((m) => m.url).sort()).toEqual([
      'https://app.exemple.test/assets/chunk-a.js',
      'https://app.exemple.test/assets/routes/b.js',
      'https://app.exemple.test/shared/c.js',
    ]);
    expect(raw.modules!.find((m) => m.url.endsWith('c.js'))!.code).toBe('export {};');
  });

  it('modules : ceux du démarrage passent avant ceux chargés à la demande quand la limite est atteinte', async () => {
    // Une grosse application : 250 pages chargées à la demande, citées AVANT le module dont elle a besoin pour
    // démarrer. La limite (200 scripts) ne doit pas écarter le démarrage au profit de pages jamais ouvertes
    const lazy = Array.from({ length: 250 }, (_, i) => `()=>import(\`./page-${i}.js\`)`).join(',');
    const codes: Record<string, string> = {
      'https://app.exemple.test/assets/main.js': `const pages=[${lazy}];import{c}from"./core.js";`,
      'https://app.exemple.test/assets/core.js': 'import"./deep.js";export const c=1;',
      'https://app.exemple.test/assets/deep.js': 'export {};',
    };
    const getM: LiveFetch = async (url, kind) =>
      kind === 'js'
        ? (codes[url] ?? (/page-\d+\.js$/.test(url) ? 'export default 0;' : null))
        : get(url, kind);
    const source = `<!doctype html><html><head><script type="module" src="/assets/main.js"></script></head><body></body></html>`;
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getM }))!;
    const urls = raw.modules!.map((m) => m.url);
    expect(urls).toContain('https://app.exemple.test/assets/core.js');
    expect(urls).toContain('https://app.exemple.test/assets/deep.js');
    // Le reste de la place va aux pages à la demande ; celles qui ne tiennent pas sont comptées
    expect(urls.length).toBe(199);
    expect(raw.missing).toBe(53);
  });

  it('modules : un import à la demande écrit entre accents graves est suivi (minifieurs récents), pas un gabarit', async () => {
    // Constaté sur un tableau de bord public : `import(\`./route-x.js\`)`. Non suivi, le morceau manquait à
    // l'enregistrement et la page vivante restait blanche à la relecture
    const codes: Record<string, string> = {
      'https://app.exemple.test/assets/main.js':
        'const a=()=>import(`./route-a.js`);const b=(n)=>import(`./lang/${n}.js`);const c=()=>import(`/assets/c.js`);',
      'https://app.exemple.test/assets/route-a.js': 'export default 1;',
      'https://app.exemple.test/assets/c.js': 'export default 3;',
    };
    const getM: LiveFetch = async (url, kind) => (kind === 'js' ? (codes[url] ?? null) : get(url, kind));
    const source = `<!doctype html><html><head><script type="module" src="/assets/main.js"></script></head><body></body></html>`;
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getM }))!;
    // L'adresse calculée (`./lang/${n}.js`) n'est pas une adresse : elle n'est ni suivie ni comptée manquante
    expect(raw.modules!.map((m) => m.url).sort()).toEqual([
      'https://app.exemple.test/assets/c.js',
      'https://app.exemple.test/assets/route-a.js',
    ]);
    expect(raw.missing ?? 0).toBe(0);
  });

  it('réponses : relevées, puis lues avant l’enregistreur (sans doublon)', async () => {
    const raw = (await collectLive({
      source: SOURCE,
      pageUrl: PAGE,
      recorded: [
        {
          method: 'GET',
          url: 'https://app.exemple.test/api/a',
          status: 200,
          type: 'application/json',
          body: '[]',
        },
      ],
      earlier: ['https://app.exemple.test/api/a', 'https://app.exemple.test/api/b'],
      get,
    }))!;
    expect(raw.responses.map((r) => r.url)).toEqual([
      'https://app.exemple.test/api/a',
      'https://app.exemple.test/api/b',
    ]);
    expect(raw.responses[1]!.body).toBe('[{"nom":"Durand"}]');
  });

  it('feuilles de style (lot 16, D17) : la feuille d’impression garde sa condition, la feuille de rechange est écartée', async () => {
    const source = `<!doctype html><html><head><link rel="stylesheet" href="/ecran.css">
<link rel="stylesheet" media="print" href="/impression.css">
<link rel="alternate stylesheet" href="/sombre.css" title="Sombre"></head><body><nav>Menu</nav></body></html>`;
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get }))!;
    const doc = new DOMParser().parseFromString(raw.html, 'text/html');
    const styles = [...doc.querySelectorAll('style')];
    expect(styles.map((st) => st.getAttribute('media'))).toEqual([null, 'print']);
    expect(doc.querySelectorAll('link').length).toBe(0);
  });
  it('sans source lisible : pas d’enregistrement vivant', async () => {
    expect(await collectLive({ source: null, pageUrl: PAGE, recorded: [], get })).toBeNull();
  });

  it('modules (0.4.29) : ceux que la page a réellement chargés passent avant les autres routes', async () => {
    // 250 routes à la demande ; la page affiche la dernière citée, qui a elle-même un morceau à la demande.
    // Sans la liste des fichiers chargés, la limite l'écartait : page vide à la lecture
    const lazy = Array.from({ length: 250 }, (_, i) => `()=>import("./page-${i}.js")`).join(',');
    const codes: Record<string, string> = {
      'https://app.exemple.test/assets/main.js': `const pages=[${lazy}];`,
      'https://app.exemple.test/assets/page-249.js':
        'const suite=()=>import("./detail.js");export default 0;',
      'https://app.exemple.test/assets/detail.js': 'export default 1;',
    };
    const getM: LiveFetch = async (url, kind) =>
      kind === 'js'
        ? (codes[url] ?? (/page-\d+\.js$/.test(url) ? 'export default 0;' : null))
        : get(url, kind);
    const source = `<!doctype html><html><head><script type="module" src="/assets/main.js"></script></head><body></body></html>`;
    const sans = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getM }))!;
    expect(sans.modules!.map((m) => m.url)).not.toContain('https://app.exemple.test/assets/page-249.js');
    const raw = (await collectLive({
      source,
      pageUrl: PAGE,
      recorded: [],
      get: getM,
      loaded: [
        'https://app.exemple.test/assets/main.js',
        'https://app.exemple.test/assets/page-249.js',
        'https://app.exemple.test/assets/detail.js',
      ],
    }))!;
    const urls = raw.modules!.map((m) => m.url);
    expect(urls.slice(0, 2)).toEqual([
      'https://app.exemple.test/assets/page-249.js',
      'https://app.exemple.test/assets/detail.js',
    ]);
    // La limite ne change pas (200 fichiers, script d'entrée compris) ; ce qui ne tient pas est compté
    expect(urls.length).toBe(199);
    expect(raw.missing).toBe(52);
  });

  it('polices et images des feuilles de style (0.4.31) : seules celles que la page a chargées sont écrites', async () => {
    const asked: string[] = [];
    const getF: LiveFetch = async (url, kind) => {
      asked.push(url);
      if (kind === 'css')
        return '@font-face{font-family:A;src:url(/f/a-400.woff2)}@font-face{font-family:A;font-weight:700;src:url("/f/a-700.woff2#iefix")}h1{background:url(/fond.png)}.autre{background:url(/jamais.png)}';
      if (kind === 'font') return 'data:font/woff2;base64,FFFF';
      if (kind === 'image') return 'data:image/webp;base64,AAAA';
      return null;
    };
    const source =
      '<!doctype html><html><head><link rel="stylesheet" href="/s.css"></head><body><h1>x</h1></body></html>';
    const used = new Set([
      'https://app.exemple.test/s.css',
      'https://app.exemple.test/f/a-700.woff2',
      'https://app.exemple.test/fond.png',
    ]);
    const raw = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getF, used }))!;
    // La graisse 700 (avec son fragment) et le fond sont écrits ; la graisse 400 et l'image d'un autre écran non
    expect(raw.html).toContain('src:url("data:font/woff2;base64,FFFF")');
    expect(raw.html).toContain('h1{background:url(data:image/webp;base64,AAAA)}');
    expect(raw.html).toContain('src:url()}');
    expect(raw.html).toContain('.autre{background:url()}');
    expect(asked).not.toContain('https://app.exemple.test/f/a-400.woff2');
    expect(asked).not.toContain('https://app.exemple.test/jamais.png');
    // Sans la liste (elle peut être incomplète) : tout est gardé, comme avant
    const tout = (await collectLive({ source, pageUrl: PAGE, recorded: [], get: getF }))!;
    expect(tout.html).not.toContain('url()');
  });

  it('ressources chargées (0.4.31) : rien n’est écarté quand la liste du navigateur peut être incomplète', () => {
    const perf = (n: number) =>
      ({
        getEntriesByType: () => Array.from({ length: n }, (_, i) => ({ name: `https://x.test/r${i}.png#f` })),
      }) as unknown as Performance;
    expect(usedResources(perf(3))).toEqual(
      new Set(['https://x.test/r0.png', 'https://x.test/r1.png', 'https://x.test/r2.png']),
    );
    expect(usedResources(perf(250))).toBeUndefined();
    expect(usedResources(perf(0))).toBeUndefined();
  });

  it('fragment HTML lu par la page (0.4.29) : mêmes remplacements que les autres réponses, forme échappée comprise', () => {
    const raw: LiveRaw = {
      url: PAGE,
      html: '<p>Dupont &amp; Fils</p>',
      scripts: [],
      responses: [
        {
          method: 'GET',
          url: 'https://app.exemple.test/contenu/fiche.html',
          status: 200,
          type: 'text/html; charset=utf-8',
          body: '<p>Client : Dupont &amp; Fils</p><p>Contact : lea.martin@acme.example · 06 12 34 56 78</p>',
        },
      ],
      missing: 0,
    };
    const out = redactLive(raw, pairsOf({ p1: { original: 'Dupont & Fils', masked: 'Xxxxxx & Xxxx' } }));
    const body = out.responses[0]!.body;
    expect(body).not.toMatch(/Dupont|lea\.martin|06 12 34 56 78/);
    expect(body).toContain('<p>Client : Xxxxxx & Xxxx</p>');
  });

  it('données personnelles : mêmes valeurs neutres que la copie, clés JSON comme libellés', () => {
    const raw: LiveRaw = {
      url: PAGE,
      html: '<p>Camille Durand</p><p>Contact : camille.durand@acme.example</p>',
      scripts: [
        { id: 's1', code: 'var u = {"n":"Camille Durand"};', keep: true, source: 'page', category: 'page' },
      ],
      responses: [
        {
          method: 'GET',
          url: 'https://app.exemple.test/api/clients',
          status: 200,
          type: 'application/json',
          body: JSON.stringify([
            {
              nom: 'Martin',
              ville: 'Lyon',
              email: 'lea.martin@acme.example',
              tel: '06 12 34 56 78',
              note: 'Camille Durand',
            },
          ]),
        },
      ],
      missing: 0,
    };
    const pairs = pairsOf({ p1: { original: 'Camille Durand', masked: 'Xxxxxxx Xxxxxx' } });
    const out = redactLive(raw, pairs);
    expect(out.html).toBe('<p>Xxxxxxx Xxxxxx</p><p>Contact : xxxxxxx.xxxxxx@xxxx.xxxxxxx</p>');
    expect(out.scripts[0]!.code).toBe('var u = {"n":"Xxxxxxx Xxxxxx"};');
    const r = JSON.parse(out.responses[0]!.body)[0];
    expect(r.nom).toBe('Xxxxxx');
    expect(r.ville).toBe('Lyon');
    expect(r.email).not.toContain('martin');
    expect(r.tel).toBe('00 00 00 00 00');
    expect(r.note).toBe('Xxxxxxx Xxxxxx');
    expect(out.piiReplaced).toBeGreaterThanOrEqual(6);
  });

  it('valeur lisible dans la copie inerte (jugée non personnelle) : lisible aussi dans les réponses', () => {
    const raw: LiveRaw = {
      url: PAGE,
      html: '',
      scripts: [],
      responses: [
        {
          method: 'GET',
          url: 'https://app.exemple.test/api/clients',
          status: 200,
          type: 'application/json',
          body: JSON.stringify([{ nom: 'Atelier Durand' }, { nom: 'Léa Martin' }]),
        },
      ],
      missing: 0,
    };
    const copie = readableText('<h1>Clients</h1><p class="carte"><a href="/1">Atelier Durand</a> · Lyon</p>');
    const out = JSON.parse(redactLive(raw, [], copie).responses[0]!.body);
    expect(out[0].nom).toBe('Atelier Durand');
    expect(out[1].nom).toBe('Xxx Xxxxxx');
  });

  it('valeur gardée par l’auteur : non remplacée', () => {
    const pairs = pairsOf({ p1: { original: 'Camille Durand', masked: 'Xxxxxxx Xxxxxx' } }, new Set(['p1']));
    const out = redactLive(
      { url: PAGE, html: '<p>Camille Durand</p>', scripts: [], responses: [], missing: 0 },
      pairs,
    );
    expect(out.html).toBe('<p>Camille Durand</p>');
  });

  it('valeur gardée : la détection automatique (e-mail, téléphone) ne la remplace pas non plus', () => {
    const originals = {
      p1: { original: 'camille.durand@exemple.example', masked: 'xxxxxxx.xxxxxx@xxxx.xxxxxxx' },
      p2: { original: '06 12 34 56 78', masked: '00 00 00 00 00' },
    };
    const kept = new Set(['p1']);
    const raw = {
      url: PAGE,
      html: '<p>camille.durand@exemple.example</p><p>06 12 34 56 78</p><p>autre@exemple.example</p>',
      scripts: [],
      responses: [
        {
          method: 'GET' as const,
          url: `${PAGE}/api`,
          status: 200,
          type: 'application/json',
          body: '{"email":"camille.durand@exemple.example"}',
        },
      ],
      missing: 0,
    };
    const out = redactLive(raw, pairsOf(originals, kept), '', keptValues(originals, kept));
    expect(out.html).toContain('camille.durand@exemple.example');
    expect(out.html).not.toContain('06 12 34 56 78');
    // Une autre adresse, jamais gardée, reste remplacée par la détection
    expect(out.html).not.toContain('autre@exemple.example');
    expect(JSON.parse(out.responses[0]!.body).email).toBe('camille.durand@exemple.example');
  });
});

describe('blocs de données de la page (<script type="application/json">) : gardés, données personnelles remplacées', () => {
  const page = (blocs: string) =>
    `<!doctype html><html><head><title>t</title>${blocs}</head><body><p>Bonjour</p><script src="/app.js"></script></body></html>`;
  const get = async (_u: string, kind: string) => (kind === 'js' ? 'app()' : null);

  it('collectLive les laisse à leur place, avec leurs attributs ; un bloc à adresse est retiré', async () => {
    const raw = await collectLive({
      source: page(
        '<script type="application/json" data-name="loader-params">{"basePath":"","aliasMap":{"jquery":"lib!jquery"}}</script>' +
          '<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>' +
          '<script type="application/json" src="/donnees.json"></script>',
      ),
      pageUrl: 'https://app.acme.example/',
      recorded: [],
      get,
    });
    expect(raw!.html).toContain(
      '<script type="application/json" data-name="loader-params">{"basePath":"","aliasMap":{"jquery":"lib!jquery"}}</script>',
    );
    expect(raw!.html).toContain(
      '<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>',
    );
    expect(raw!.html).not.toContain('donnees.json');
    // Le script de la page, lui, est une marque : son code est à part
    expect(raw!.html).toContain('<script data-fd-script="s1"></script>');
  });

  it('redactLive remplace les données personnelles dans ces blocs, même écrites en \\uXXXX, et le bloc reste du JSON', () => {
    const bloc =
      '{"user":{"name":"H\\u00e9l\\u00e8ne Martin","emailAddress":"helene.martin@acme.example"},"theme":"Dur\\u00e9e","url":"https:\\/\\/app.acme.example\\/"}';
    const raw = {
      url: 'https://app.acme.example/',
      html: `<html><head><script type="application/json" data-name="app-params">${bloc}</script></head><body><p>Xxxxxx Xxxxxx</p></body></html>`,
      scripts: [],
      responses: [],
      missing: 0,
    };
    const out = redactLive(raw, [['Hélène Martin', 'Xxxxxx Xxxxxx']]);
    const m = /<script type="application\/json" data-name="app-params">([\s\S]*?)<\/script>/.exec(out.html);
    expect(m).not.toBeNull();
    const data = JSON.parse(m![1]!) as {
      user: { name: string; emailAddress: string };
      theme: string;
      url: string;
    };
    expect(data.user.name).toBe('Xxxxxx Xxxxxx');
    expect(data.user.emailAddress).not.toContain('helene');
    expect(data.theme).toBe('Durée');
    expect(data.url).toBe('https://app.acme.example/');
    expect(out.html).not.toMatch(/H(é|\\u00e9)l/);
    expect(out.html).not.toContain('helene.martin');
    expect(m![1]).not.toContain('</');
  });

  it('la configuration d’une application n’est pas abîmée : une clé qui ressemble à un libellé ne fait rien remplacer', () => {
    const bloc =
      '{"aliasMap":{"intl-tel-input":"lib!intl-tel-input","jquery":"lib!jquery"},"name":"espocrm","email":{"from":"view"}}';
    const raw = {
      url: 'https://app.acme.example/',
      html: `<html><head><script type="application/json" data-name="loader-params">${bloc}</script></head><body></body></html>`,
      scripts: [],
      responses: [],
      missing: 0,
    };
    const m = /data-name="loader-params">([\s\S]*?)<\/script>/.exec(redactLive(raw, []).html);
    expect(JSON.parse(m![1]!)).toEqual(JSON.parse(bloc));
  });

  it('rien à remplacer : le texte d’origine est gardé, un très grand nombre n’est pas abîmé', () => {
    const bloc = '{ "id": 12345678901234567890, "html": "<b>gras</b>" }';
    const raw = {
      url: 'https://app.acme.example/',
      html: `<html><head><script type="application/json" id="etat">${bloc}</script></head><body></body></html>`,
      scripts: [],
      responses: [],
      missing: 0,
    };
    const m = /id="etat">([\s\S]*?)<\/script>/.exec(redactLive(raw, []).html);
    expect(m![1]).toBe('{ "id": 12345678901234567890, "html": "\\u003cb>gras\\u003c/b>" }');
  });

  it('un bloc qui n’est pas du JSON valide est traité comme du texte', () => {
    const raw = {
      url: 'https://app.acme.example/',
      html: '<html><head><script type="application/json">{pas du json, helene.martin@acme.example}</script></head><body></body></html>',
      scripts: [],
      responses: [],
      missing: 0,
    };
    expect(redactLive(raw, []).html).not.toContain('helene.martin');
  });
});

describe('cadres d’un autre site admis (vidéo, carte) : gardés à leur place, adresse canonique (0.4.5)', () => {
  const page = (cadres: string) =>
    `<!doctype html><html><head><title>t</title></head><body><h1>Aide</h1>${cadres}<script src="/app.js"></script></body></html>`;
  const get = async (_u: string, kind: string) => (kind === 'js' ? 'app()' : null);
  const cadres = (html: string) => html.match(/<iframe[^>]*>/g) ?? [];
  const SOURCE = page(
    '<iframe id="v" class="video" title="Présentation" width="560" height="315" style="border:0" ' +
      'src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&si=suivi" allow="autoplay; camera" allowfullscreen ' +
      'sandbox="allow-scripts allow-same-origin" referrerpolicy="unsafe-url" onload="x()" srcdoc="&lt;p&gt;x&lt;/p&gt;" name="n"></iframe>' +
      '<iframe src="//www.openstreetmap.org/export/embed.html?bbox=2.2,48.8,2.4,48.9&layer=mapnik&suivi=1" width="300" height="200"></iframe>' +
      '<iframe src="https://pub.autre.example/bandeau"></iframe>' +
      '<iframe src="http://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>' +
      '<iframe src="https://www.youtube.com/embed/pas-un-identifiant-valable"></iframe>' +
      '<iframe data-fd-frame="f1" src="https://pub.autre.example/faux"></iframe>',
  );

  it('réglage allumé : vidéo et carte gardées, adresse canonique, attributs sûrs seulement', async () => {
    const raw = await collectLive({
      source: SOURCE,
      pageUrl: 'https://app.acme.example/aide',
      recorded: [],
      get,
      embeds: true,
    });
    expect(cadres(raw!.html)).toEqual([
      '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" id="v" title="Présentation" class="video" style="border:0" width="560" height="315">',
      '<iframe src="https://www.openstreetmap.org/export/embed.html?bbox=2.2%2C48.8%2C2.4%2C48.9&amp;layer=mapnik" width="300" height="200">',
      // Vidéo à l'identifiant illisible : gardée, le lecteur dira « Vidéo non disponible dans la démo »
      '<iframe src="https://www.youtube-nocookie.com/embed/">',
    ]);
    expect(raw!.html).not.toMatch(/autre\.example|suivi|autoplay|sandbox|srcdoc|onload|allow|data-fd-frame/);
  });

  it('réglage éteint : aucun cadre, comme avant', async () => {
    const raw = await collectLive({
      source: SOURCE,
      pageUrl: 'https://app.acme.example/aide',
      recorded: [],
      get,
    });
    expect(cadres(raw!.html)).toEqual([]);
  });
});
