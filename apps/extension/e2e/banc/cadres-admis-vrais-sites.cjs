/**
 * Banc : cadres de vidéos et de cartes admises sur de vrais sites (0.4.5). Pour décider si le réglage
 * WXT_LIVE_EMBEDS peut être allumé dans un paquet. Chaque page publique est capturée en Sandbox, réglage allumé
 * par l'essai (`fd.e2e.liveEmbeds`), envoyée au faux serveur, puis rejouée avec le lecteur (buildLiveHost).
 *
 * Par site, le rapport donne :
 *  - les cadres écrits dans la page (source) : admis ou non d'après `embedFrame` de packages/core ;
 *  - les cadres gardés dans l'enregistrement, avec leur adresse canonique ; ceux retirés, et pourquoi ;
 *  - un cadre retiré À TORT : admis par la liste, mais absent de l'enregistrement ;
 *  - la taille de l'enregistrement (document, scripts) ;
 *  - à la relecture : les cadres présents, leur taille à l'écran, et les demandes qui sortent.
 *
 * Hors CI (réseau). Rien de payant, aucune connexion. Les images restent hors du dépôt (SHOTS_DIR).
 * Usage : node e2e/banc/cadres-admis-vrais-sites.cjs [SITES=bootstrap,uikit] [CHUNKS=1] [SHOTS_DIR=…] [RAPPORT=…] [VIVANT=fichier hors dépôt]
 *   (build WXT_E2E=1, faux Supabase). CHUNKS=1 allume aussi les scripts chargés à la demande (L23).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const MOCK = 'http://localhost:54400';
const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const SHOTS = process.env.SHOTS_DIR;
const VIEW = { width: 1280, height: 800 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const journal = async () => (await fetch(`${MOCK}/__log`)).json();

/** Pages publiques de documentation dont le code source contient une vidéo ou une carte intégrée. */
const SITES = [
  { id: 'bootstrap', url: 'https://getbootstrap.com/docs/5.3/helpers/ratio/' },
  { id: 'tailwind', url: 'https://tailwindcss.com/docs/aspect-ratio' },
  { id: 'foundation', url: 'https://foundation.zurb.com/sites/docs/responsive-embed.html' },
  { id: 'uikit', url: 'https://getuikit.com/docs/cover' },
  { id: 'mdbootstrap-cartes', url: 'https://mdbootstrap.com/docs/standard/extended/google-maps/' },
];

async function capturer(site) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-cadres-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: VIEW,
    ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}),
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  ctx.setDefaultTimeout(30000);
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('load', { timeout: 30000 }).catch(() => undefined);
    await pause(2500);
    // Cadres ÉCRITS dans le document source (ce que le serveur envoie), et cadres présents dans la page affichée :
    // la différence, ce sont les cadres créés par un script, que ce lot ne garde pas (ils reviennent d'eux-mêmes
    // quand les scripts de la page sont rejoués)
    const { ecrits, affiches } = await page.evaluate(async () => {
      const source = await fetch(location.href, { cache: 'force-cache', credentials: 'include' })
        .then((r) => r.text())
        .catch(() => '');
      const doc = new DOMParser().parseFromString(source, 'text/html');
      const base = document.baseURI;
      const abs = (u) => {
        try {
          return new URL(u, base).href;
        } catch {
          return u;
        }
      };
      return {
        ecrits: [...doc.querySelectorAll('iframe[src]')].map((f) => ({ src: abs(f.getAttribute('src')) })),
        affiches: [...document.querySelectorAll('iframe[src]')].map((f) => abs(f.getAttribute('src'))),
      };
    });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${site.id}-site.png`) });
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?connect=0`);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id ?? null,
      page.url(),
    );
    const debut = (await journal()).length;
    await popup.evaluate(
      async (a) => {
        await chrome.storage.local.set({ 'fd.htmlKind': 'sandbox', 'fd.htmlNoticeOk': true });
        await chrome.storage.session.set({ 'fd.e2e.liveEmbeds': true, 'fd.e2e.liveChunks': a.chunks });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Cadres admis',
          tabId: a.tabId,
          mode: 'html',
        });
      },
      { WS, tabId, chunks: process.env.CHUNKS === '1' },
    );
    await page.bringToFront();
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    const fin = Date.now() + 60000;
    while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await pause(300);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), {
      timeout: 30000,
    });
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#send:not([disabled])', { timeout: 60000 });
    await review.click('#send');
    let vivant = null;
    let copie = null;
    const limite = Date.now() + 90000;
    while (Date.now() < limite && !vivant) {
      const envois = (await journal())
        .slice(debut)
        .filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
      vivant = envois.find((l) => l.live)?.live ?? null;
      copie = envois.find((l) => l.html)?.html ?? copie;
      if (!vivant) await pause(400);
    }
    return { adresse: page.url(), ecrits, affiches, vivant, copie };
  } finally {
    await ctx.close();
  }
}

/** Rejoue l'enregistrement dans le cadre du lecteur ; rend les cadres vus et les demandes sorties. */
async function relire(b, live, shot, outils) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const ctx = await b.newContext({
    viewport: VIEW,
    locale: 'fr-FR',
    ...(proxy ? { proxy: { server: proxy } } : {}),
  });
  const sorties = [];
  ctx.on('request', (q) => {
    if (!/^(data|about|blob):/.test(q.url())) sorties.push(q.url());
  });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text().slice(0, 120)));
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0}iframe{border:0;width:${VIEW.width}px;height:${VIEW.height}px;display:block}</style></head><body><iframe id="f" sandbox="${outils.FRAME_SANDBOX}"></iframe></body></html>`,
  );
  const doc = await outils.buildLiveHost({
    url: live.url,
    html: live.html,
    scripts: live.scripts,
    modules: live.modules,
    ...(live.chunks ? { chunks: live.chunks } : {}),
    responses: live.responses,
  });
  await page.evaluate((d) => (document.getElementById('f').srcdoc = d), doc);
  await pause(9000);
  // Les cadres de vidéo et de carte, cherchés dans tous les documents de la relecture
  const cadres = [];
  for (const f of page.frames()) {
    const vus = await f
      .evaluate(() =>
        // Tous les cadres, pas seulement `iframe[src]` : un lecteur créé par un script (API YouTube) n'a pas
        // d'attribut `src` écrit, le lecteur le remplace par son encart et ne rend l'adresse qu'à la lecture.
        [...document.querySelectorAll('iframe')].map((x) => ({
          src: x.getAttribute('src'),
          w: Math.round(x.getBoundingClientRect().width),
          h: Math.round(x.getBoundingClientRect().height),
        })),
      )
      .catch(() => []);
    cadres.push(...vus.filter((x) => /^https:/.test(x.src ?? '')));
  }
  if (shot) await page.screenshot({ path: shot });
  // Ce que montre chaque cadre rejoué : son titre et son début de texte (encart du lecteur, carte, vidéo)
  const contenus = [];
  let n = 0;
  for (const f of page.frames()) {
    const el = await f.frameElement().catch(() => null);
    if (!el) continue;
    const src = await el.evaluate((x) => x.getAttribute('src')).catch(() => null);
    if (!/^https:/.test(src ?? '')) continue;
    n += 1;
    await el.scrollIntoViewIfNeeded().catch(() => undefined);
    await pause(1500);
    const vu = await f
      .evaluate(() => ({
        titre: document.title.slice(0, 60),
        texte: (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
        boutons: document.querySelectorAll('button').length,
      }))
      .catch(() => ({ titre: '', texte: '(illisible : document d’un autre site)', boutons: 0 }));
    // Taille lue au même moment que le texte : on sait de quel cadre on parle, sans se fier à l'ordre
    const boite = await el
      .evaluate((x) => {
        const r = x.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      })
      .catch(() => ({ w: 0, h: 0 }));
    contenus.push({ src: String(src), ...boite, adresseDuDocument: f.url().slice(0, 60), ...vu });
    if (shot) await el.screenshot({ path: shot.replace(/\.png$/, `-cadre-${n}.png`) }).catch(() => undefined);
  }
  await ctx.close();
  const hote = (u) => {
    try {
      return new URL(u).host;
    } catch {
      return '?';
    }
  };
  return {
    cadres,
    contenus,
    sorties: sorties.length,
    hotes: [...new Set(sorties.map(hote))].slice(0, 12),
    erreurs: erreurs.length,
    exemplesErreurs: [...new Set(erreurs)].slice(0, 3),
  };
}

(async () => {
  require('node:module').register(
    `data:text/javascript,${encodeURIComponent(
      "export async function resolve(s, c, n) { try { return await n(s, c); } catch (e) { if (s.startsWith('.') && !/\\.\\w+$/.test(s)) return n(s + '.ts', c); throw e; } }",
    )}`,
  );
  const { embedFrame } = await import('../../../../packages/core/src/embedFrame.ts');
  const { buildLiveHost } = await import('../../../../packages/player-core/src/liveShell.ts');
  const { FRAME_SANDBOX } = await import('../../../../packages/player-core/src/htmlFrame.ts');
  await fetch(`${MOCK}/__html-capture`, {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch();
  const rapport = [];
  const choisis = SITES.filter((x) => !process.env.SITES || process.env.SITES.split(',').includes(x.id));
  for (const site of choisis) {
    const r = { site: site.id, url: site.url };
    try {
      const c = await capturer(site);
      const admis = (src) => embedFrame(src ?? '', c.adresse);
      r.ecrits = c.ecrits.map((f) => ({
        ...f,
        src: String(f.src).slice(0, 110),
        admis: admis(f.src)?.src ?? null,
      }));
      if (!c.vivant) throw new Error('aucun enregistrement vivant envoyé');
      const gardes = (c.vivant.html.match(/<iframe[^>]*>/g) ?? []).map(
        (t) => /src="([^"]*)"/.exec(t)?.[1]?.replace(/&amp;/g, '&') ?? t,
      );
      r.gardes = gardes.map((s) => s.slice(0, 110));
      const attendus = c.ecrits.map((f) => admis(f.src)?.src).filter(Boolean);
      // Retiré à tort : admis par la liste commune, mais absent de l'enregistrement
      r.retiresATort = attendus.filter((s) => !gardes.includes(s)).map((s) => s.slice(0, 110));
      r.gardesATort = gardes.filter((s) => !attendus.includes(s)).map((s) => s.slice(0, 110));
      r.retires = r.ecrits.filter((f) => !f.admis).map((f) => f.src);
      // Créés par un script (absents de la source) et pourtant admis par la liste : non gardés par ce lot
      const sources = new Set(c.ecrits.map((f) => f.src));
      r.creesParScript = c.affiches
        // (une adresse que la page a seulement complétée après coup garde la même adresse canonique : elle est gardée)
        .filter((u) => !sources.has(u) && admis(u) && !gardes.includes(admis(u).src))
        .map((u) => admis(u).src.slice(0, 110));
      const poids = (xs) => (xs ?? []).reduce((n, x) => n + (x.code ?? x.body ?? '').length, 0);
      r.taille = {
        documentKo: Math.round(c.vivant.html.length / 1024),
        scriptsKo: Math.round((poids(c.vivant.scripts) + poids(c.vivant.modules)) / 1024),
        reponsesKo: Math.round(poids(c.vivant.responses) / 1024),
        copieFixeKo: Math.round((c.copie ?? '').length / 1024),
        cadresDansLaCopieFixe: ((c.copie ?? '').match(/<iframe[^>]*>/g) ?? []).length,
      };
      // Scripts gardés : adresses, pour savoir si un lecteur créé par un script pourra être rejoué
      r.scripts = (c.vivant.scripts ?? []).map((x) => String(x.source).slice(0, 90));
      r.chunks = c.vivant.chunks ? c.vivant.chunks.map((x) => String(x.url).slice(0, 90)) : null;
      if (process.env.VIVANT) fs.writeFileSync(process.env.VIVANT, JSON.stringify(c.vivant));
      r.relecture = await relire(b, c.vivant, SHOTS ? path.join(SHOTS, `${site.id}-relecture.png`) : null, {
        buildLiveHost,
        FRAME_SANDBOX,
      });
    } catch (e) {
      r.erreur = String(e.message).split('\n')[0].slice(0, 200);
    }
    rapport.push(r);
    console.log(`# ${site.id} : ${JSON.stringify(r)}`);
  }
  await b.close();
  if (process.env.RAPPORT) fs.writeFileSync(process.env.RAPPORT, JSON.stringify(rapport, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
