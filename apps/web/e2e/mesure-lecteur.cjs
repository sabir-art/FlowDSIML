/**
 * Mesure (pas un test) : temps d'affichage de la première étape du lecteur public compilé, sur un téléphone moyen simulé
 * (processeur ralenti 4 fois, réseau 4G lent : 1,6 Mbit/s, 150 ms), cache vide. Données fictives, serveur local.
 *   1. compiler : VITE_SUPABASE_URL=http://localhost:4190 VITE_SUPABASE_ANON_KEY=test VITE_PLAYER_URL=http://localhost:4190 \
 *      VITE_APP_ORIGIN=http://localhost:5173 npx vite build   (dans apps/player)
 *   2. node e2e/mesure-lecteur.cjs dossier/dist [autre/dist…]   (N=7 passages, médiane)
 * Première étape affichée : image chargée et visible, ou page HTML chargée dans son cadre et visible.
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium, devices } = require('playwright');

const PORT = 4190;
const N = Number(process.env.N ?? 7);
const TYPES = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  webp: 'image/webp',
  png: 'image/png',
  json: 'application/json',
};
const id = (n) => `0b5c1f0e-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Bruit reproductible : une image ou une page de poids réaliste, qui ne se compresse pas trop. */
let g = 7;
const alea = () => (g = (g * 48271) % 2147483647) / 2147483647;
const MOTS =
  'ventes tableau client revenu mensuel objectif région commande facture contact suivi relance marge projet'.split(
    ' ',
  );
const phrase = () => Array.from({ length: 9 }, () => MOTS[Math.floor(alea() * MOTS.length)]).join(' ');
/** Copie d'une page : 1 500 lignes de tableau et 200 Ko de styles, comme une application de gestion. */
const pageHtml = () => {
  const css = Array.from(
    { length: 4000 },
    (_, i) =>
      `.c${i}{color:#${Math.floor(alea() * 0xffffff)
        .toString(16)
        .padStart(6, '0')};padding:${i % 9}px}`,
  ).join('');
  const rows = Array.from(
    { length: 1500 },
    (_, i) => `<tr class="c${i}"><td>${i}</td><td>${phrase()}</td><td>${phrase()}</td></tr>`,
  ).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Ventes</title><style>${css}</style></head><body><h1 id="fixe">Ventes</h1><table>${rows}</table></body></html>`;
};

async function image(b) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(pageHtml());
  const png = await p.screenshot({ type: 'jpeg', quality: 70 });
  await p.close();
  return png;
}

function manifeste(kind) {
  const base = {
    schemaVersion: 1,
    demoId: id(1),
    versionId: id(2),
    workspaceId: 'w',
    title: 'Mesure',
    locale: 'fr',
    publishedAt: '2026-12-24T10:00:00Z',
    theme: {},
    variables: [],
    kind: 'guided',
  };
  const step = (n) =>
    kind === 'image'
      ? {
          id: id(10 + n),
          kind: 'image',
          title: `Étape ${n}`,
          image: { url: 'assets/a.jpg', width: 1440, height: 900 },
          hotspots: [
            { id: id(20 + n), x: 0.4, y: 0.4, w: 0.1, h: 0.05, title: 'Cliquez ici', body: '<p>Texte</p>' },
          ],
        }
      : {
          id: id(10 + n),
          kind: 'html',
          title: `Étape ${n}`,
          html: { url: 'assets/a.html', title: 'Ventes', viewport: { w: 1280, h: 800 }, ops: [], links: [] },
        };
  return { ...base, steps: [step(1), step(2)] };
}

(async () => {
  const b = await chromium.launch();
  const jpg = await image(b);
  const html = Buffer.from(pageHtml());
  let dist = '';
  let kind = 'image';
  const serveur = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname;
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    const rend = (type, body) => {
      const z = /text|json|svg/.test(type);
      r.writeHead(200, {
        ...cors,
        'content-type': type,
        'cache-control': 'max-age=31536000',
        ...(z ? { 'content-encoding': 'gzip' } : {}),
      });
      r.end(z ? zlib.gzipSync(body, { level: 9 }) : body);
    };
    if (q.method === 'OPTIONS') return r.writeHead(204, cors).end();
    if (u.endsWith('/open-demo'))
      return rend('application/json', JSON.stringify({ status: 'ok', manifest: manifeste(kind) }));
    if (u.startsWith('/functions/')) return rend('application/json', '{}');
    if (u.endsWith('/a.jpg')) return rend('image/jpeg', jpg);
    if (u.endsWith('/a.html')) return rend('text/html', html);
    const f = path.join(dist, u === '/' ? 'index.html' : u);
    if (!f.startsWith(dist) || !fs.existsSync(f)) return r.writeHead(404, cors).end();
    rend(TYPES[f.split('.').pop()] ?? 'application/octet-stream', fs.readFileSync(f));
  });
  await new Promise((ok) => serveur.listen(PORT, ok));
  const mediane = (l) => [...l].sort((x, y) => x - y)[Math.floor(l.length / 2)];
  for (kind of ['image', 'html'])
    for (dist of process.argv.slice(2).map((d) => path.resolve(d))) {
      const temps = [];
      let recu = 0;
      for (let i = 0; i < N + 1; i++) {
        const ctx = await b.newContext({ ...devices['Pixel 5'], locale: 'fr-FR' });
        const p = await ctx.newPage();
        const cdp = await ctx.newCDPSession(p);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false,
          latency: 150,
          downloadThroughput: (1.6e6 / 8) * 0.9,
          uploadThroughput: (750e3 / 8) * 0.9,
        });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        recu = 0;
        cdp.on('Network.loadingFinished', (e) => (recu += e.encodedDataLength));
        await p.addInitScript(() => {
          if (window !== top) return;
          const vu = (el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 50 &&
              r.height > 50 &&
              el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
            );
          };
          const charges = new WeakSet();
          document.addEventListener('load', (e) => charges.add(e.target), true);
          const tour = () => {
            const el = [...document.querySelectorAll('.p-stage img, .p-html-frame iframe')].find(
              (x) => vu(x) && (x.tagName === 'IMG' ? x.complete && x.naturalWidth > 0 : charges.has(x)),
            );
            if (el) requestAnimationFrame(() => (window.__vu = performance.now()));
            else requestAnimationFrame(tour);
          };
          requestAnimationFrame(tour);
        });
        await p.goto(`http://localhost:${PORT}/#/d/${id(1)}`);
        const t = await (await p.waitForFunction(() => window.__vu, null, { timeout: 60000 })).jsonValue();
        // Premier passage : mise en route du navigateur, écarté
        if (i) temps.push(t);
        await ctx.close();
      }
      console.log(
        `${kind.padEnd(6)} ${dist.replace(/.*\/(w-)?([^/]+)\/apps\/player\/dist$/, '$2').padEnd(12)} médiane ${Math.round(mediane(temps))} ms (${Math.round(Math.min(...temps))} à ${Math.round(Math.max(...temps))}), ${Math.round(recu / 1000)} Ko reçus`,
      );
    }
  await b.close();
  serveur.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
