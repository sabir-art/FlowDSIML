/**
 * Application à page unique faite de modules : l'enregistrement vivant d'une « Page interactive » doit redémarrer
 * dans le lecteur. Essais du 27/12 sur de vraies applications (Angular, Vue) : la page vivante restait vide, pour
 * trois raisons que ce banc reproduit sur un site fictif servi par lui-même (rien n'est repris d'un vrai site) :
 *  1. capture : un fragment HTML lu par la page (fetch) AVANT le début de la capture n'est pas relu ;
 *  2. capture : avec plus de 200 fichiers de code, le module de la route affichée n'est pas gardé ;
 *     Ce fragment porte un e-mail et un nom inventés : à l'envoi, ils sont remplacés comme dans les autres
 *     réponses gardées (0.4.29) ;
 *  3. rejeu (packages/player-core) : le site a enveloppé `addEventListener` (comme le font des bibliothèques
 *     courantes) ; appelée sur la fenêtre vue par les scripts, l'enveloppe reçoit la fausse fenêtre et le
 *     navigateur refuse (« Illegal invocation ») : l'application s'arrête avant d'afficher quoi que ce soit.
 * Les trois points sont corrigés (extension 0.4.29, lecteur le 27/12) : ce banc est dans la CI, part 1.
 * Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1. Usage : node e2e/banc/spa-modules-vivant.cjs
 *
 * Sections : 1. site fictif · 2. capture avec l'extension · 3. rejeu avec le code du lecteur · 4. contrôles.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const os = require('os');
const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

// ───────────────────────── 1. Site fictif « ExempleDocs » ─────────────────────────
// 1 page, 1 script écrit dans la page, 1 module d'entrée, 12 modules importés au démarrage, 230 routes chargées à
// la demande (une par fichier), 1 fragment HTML lu au démarrage.
const ROUTES = 230;
const LIBS = 12;
const nom = (i) => `guide-${String(i).padStart(3, '0')}`;
const INDEX = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>ExempleDocs</title>
<style>body{font:16px system-ui;margin:0}nav{padding:12px;background:#eef}nav a{margin-right:12px}main{padding:24px}</style>
<script>
  // Comme une bibliothèque de suivi des tâches : addEventListener est enveloppé, l'enveloppe transmet « this »
  (function () {
    var natif = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function () { return natif.apply(this, arguments); };
  })();
</script>
<script type="module" src="/spa/main.js"></script></head>
<body><nav><a href="/spa/${nom(1)}" data-route>Guide 1</a><a href="/spa/${nom(2)}" data-route>Guide 2</a><a href="/spa/${nom(ROUTES)}" data-route>Guide ${ROUTES}</a></nav>
<main><section id="intro"></section><section id="vue"></section></main></body></html>`;
const MAIN = `${Array.from({ length: LIBS }, (_, i) => `import { outil${i + 1} } from './lib/outil-${i + 1}.js';`).join('\n')}
const routes = {
${Array.from({ length: ROUTES }, (_, i) => `  '${nom(i + 1)}': () => import('./routes/${nom(i + 1)}.js'),`).join('\n')}
};
const vue = document.getElementById('vue');
async function rendre() {
  const cle = window.location.pathname.split('/').pop();
  const charge = routes[cle];
  if (!charge) { vue.textContent = 'Page introuvable'; return; }
  (await charge()).default(vue, [${Array.from({ length: LIBS }, (_, i) => `outil${i + 1}`).join(', ')}]);
}
window.addEventListener('popstate', rendre);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-route]');
  if (!a) return;
  e.preventDefault();
  window.history.pushState({}, '', a.getAttribute('href'));
  rendre();
});
document.getElementById('intro').innerHTML = await (await fetch('/spa/contenu/accueil.html')).text();
rendre();
`;
const site = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  const send = (type, body) => {
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  if (u === '/spa/main.js') return send('text/javascript', MAIN);
  const lib = /^\/spa\/lib\/outil-(\d+)\.js$/.exec(u);
  if (lib) return send('text/javascript', `export const outil${lib[1]} = (t) => t + ' · outil ${lib[1]}';\n`);
  const route = /^\/spa\/routes\/guide-(\d+)\.js$/.exec(u);
  if (route)
    return send(
      'text/javascript',
      `export default (el, outils) => { el.innerHTML = '<h1>Guide ${Number(route[1])}</h1><p>Contenu du guide ${Number(route[1])}, ' + outils.length + ' outils chargés.</p>'; };\n`,
    );
  if (u === '/spa/contenu/accueil.html')
    return send(
      'text/html; charset=utf-8',
      '<p class="intro">Bienvenue dans ExempleDocs, la documentation fictive.</p><p>Contact : camille.durand@exempledocs.example</p><p>Nom : Camille Durand</p>',
    );
  return send('text/html; charset=utf-8', INDEX);
});

// ───────────────────────── 2. Capture avec l'extension ─────────────────────────
async function capturer(base) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    // La page est ouverte et affichée AVANT la capture, comme le fait un auteur
    await page.goto(`${base}/spa/${nom(ROUTES)}`, { waitUntil: 'load' });
    await page.getByRole('heading', { name: `Guide ${ROUTES}` }).waitFor();
    const affiche = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
      page.url(),
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'ExempleDocs',
          tabId: a.tabId,
          mode: 'html',
        }),
      { tabId, WS },
    );
    await page.bringToFront();
    const fin = Date.now() + 60000;
    let etapes = 0;
    while (Date.now() < fin && etapes < 1) {
      etapes = (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
      await new Promise((r) => setTimeout(r, 200));
    }
    const pages = await popup.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open('fd-html', 1);
          r.onsuccess = () => {
            const g = r.result.transaction('pages').objectStore('pages').getAll();
            g.onsuccess = () => res(g.result.sort((a, b) => a.order - b.order));
          };
          r.onerror = () => res([]);
        }),
    );
    // Envoi par l'écran de vérification : ce qui part vraiment (données personnelles remplacées)
    const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), {
      timeout: 30000,
    });
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
    await review.click('#send');
    // Le journal du faux serveur garde la copie fixe et l'enregistrement vivant dans deux entrées
    let fixe = null;
    let vivant = null;
    const limite = Date.now() + 60000;
    while (Date.now() < limite && !(fixe && vivant)) {
      const log = (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
      const recus = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
      fixe = recus.find((l) => l.html)?.html ?? null;
      vivant = recus.find((l) => l.live)?.live ?? null;
      // La copie fixe est arrivée, les étapes aussi : sans enregistrement vivant à ce moment, il n'y en aura pas
      if (fixe && log.some((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))) {
        await new Promise((r) => setTimeout(r, 2500));
        if (!vivant) break;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    const envoye = fixe ? { html: fixe, live: vivant } : null;
    return {
      affiche,
      live: pages[0]?.live ?? null,
      envoye,
    };
  } finally {
    await ctx.close();
  }
}

// ───────────────────────── 3. Rejeu avec le code du lecteur ─────────────────────────
/** L'enregistrement est rejoué dans la coque du lecteur (buildLiveHost), iframe à origine opaque, comme chez le visiteur. */
async function rejouer(live) {
  require('node:module').register(
    `data:text/javascript,${encodeURIComponent(
      "export async function resolve(s, c, n) { try { return await n(s, c); } catch (e) { if (s.startsWith('.') && !/\\.\\w+$/.test(s)) return n(s + '.ts', c); throw e; } }",
    )}`,
  );
  const { buildLiveHost } = await import('../../../../packages/player-core/src/liveShell.ts');
  const doc = await buildLiveHost({
    url: live.url,
    html: live.html,
    scripts: live.scripts,
    modules: live.modules,
    responses: live.responses,
  });
  const b = await chromium.launch();
  try {
    const page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    const vu = { erreurs: [], vide: false, texte: '' };
    page.on('pageerror', (e) => vu.erreurs.push(e.message.slice(0, 120)));
    await page.exposeFunction('__fdVu', (m) => {
      if (m.t === 'blank') vu.vide = true;
      if (m.t === 'health' && typeof m.text === 'string') vu.texte = m.text.replace(/\s+/g, ' ').trim();
    });
    await page.setContent(
      `<!doctype html><body style="margin:0"><iframe id="f" sandbox="allow-scripts" style="border:0;width:1280px;height:800px"></iframe>
       <script>addEventListener('message', (e) => { if (e.data && e.data.fd === 1) window.__fdVu(e.data); });</script>`,
    );
    await page.evaluate((d) => (document.getElementById('f').srcdoc = d), doc);
    await page.waitForTimeout(1200);
    await page.evaluate(() =>
      document
        .getElementById('f')
        .contentWindow.postMessage(
          { fd: 1, t: 'init', mode: 'player', ops: [], autoLinks: [], unlinked: 'toast' },
          '*',
        ),
    );
    await page.waitForTimeout(7000);
    return vu;
  } finally {
    await b.close();
  }
}

// ───────────────────────── 4. Contrôles ─────────────────────────
(async () => {
  await new Promise((r) => site.listen(0, r));
  const base = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const { affiche, live, envoye } = await capturer(base);
  ok(
    /Bienvenue dans ExempleDocs/.test(affiche) &&
      new RegExp(`Contenu du guide ${ROUTES}, ${LIBS} outils`).test(affiche),
    `le site fictif affiche son fragment et sa route avant la capture (${affiche.slice(0, 90)})`,
  );
  ok(!!live, 'la page copiée a un enregistrement vivant');
  if (!live) return site.close();
  const modules = (live.modules ?? []).map((m) => String(m.url));
  ok(
    (live.responses ?? []).some(
      (r) => /\/spa\/contenu\/accueil\.html$/.test(r.url) && /Bienvenue/.test(r.body),
    ),
    `capture : le fragment HTML lu par la page avant la capture est gardé (${(live.responses ?? []).length} réponses gardées)`,
  );
  ok(
    modules.some((u) => u.endsWith(`/spa/routes/${nom(ROUTES)}.js`)),
    `capture : le module de la route affichée est gardé (${live.scripts.length} scripts et ${modules.length} modules gardés sur ${1 + 1 + LIBS + ROUTES} fichiers du site)`,
  );
  // Données personnelles du fragment : remplacées à l'envoi, comme dans la copie fixe et les autres réponses
  const parti = JSON.stringify(envoye?.live ?? null);
  ok(
    !!envoye?.live && !/camille\.durand@/.test(parti) && !/camille\.durand@/.test(envoye.html),
    `envoi : l’e-mail inventé du fragment n’est ni dans la copie fixe ni dans l’enregistrement vivant envoyés (vivant envoyé : ${envoye?.live ? 'oui' : 'non'})`,
  );
  const nomCopie = /Camille Durand/.test(envoye?.html ?? '');
  const nomVivant = /Camille Durand/.test(parti);
  ok(
    !!envoye && nomCopie === nomVivant,
    `envoi : le nom inventé a le même sort dans la copie fixe et dans le fragment gardé (lisible dans la copie : ${nomCopie} ; dans le vivant : ${nomVivant})`,
  );
  // Rejoué : ce qui est parti (données remplacées), sinon ce qui a été capturé
  const vu = await rejouer(envoye?.live ?? live);
  ok(
    !vu.erreurs.some((e) => /Illegal invocation/.test(e)),
    `rejeu : l’application démarre sans « Illegal invocation » (${vu.erreurs.join(' | ') || 'aucune erreur'})`,
  );
  ok(
    !vu.vide &&
      /Bienvenue dans ExempleDocs/.test(vu.texte) &&
      new RegExp(`Contenu du guide ${ROUTES}`).test(vu.texte),
    `rejeu : la page vivante montre le fragment et la route, sans écran vide (vide : ${vu.vide} ; texte : « ${vu.texte.slice(0, 90)} »)`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
