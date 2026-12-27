/**
 * 0.4.5 : les cadres écrits dans la page vers une vidéo ou une carte ADMISE sont gardés dans l'enregistrement
 * vivant, à leur place, avec leur adresse canonique et leurs attributs sûrs seulement. La liste des services admis
 * et la décision sont celles de packages/core (`embedFrame`), communes au lecteur et à la réception. Tout autre
 * cadre d'un autre site reste retiré. Site fictif servi par le test ; les sites de vidéo et de carte sont joués
 * par le test, aucune requête ne sort. Attendu, dans ce qui est ENVOYÉ :
 *  1. la vidéo et la carte restent à leur place, adresse canonique (ni suivi, ni lecture automatique) ;
 *  2. seuls src, id, title, class, style, width et height restent (ni allow, ni sandbox, ni srcdoc) ;
 *  3. le cadre d'un autre site, non admis, ne part pas ;
 *  4. vidéo de fond (vivant-video §9) : un cadre qui ne reçoit pas les clics part avec l'adresse « de fond » de la
 *     liste commune ; dans la copie fixe, sa place porte la marque de fond. La page du client n'est pas touchée ;
 *  5. réglage éteint : aucun cadre, comme avant.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1). Le réglage est allumé par l'essai (`fd.e2e.liveEmbeds`).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const page = (body) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai</title></head><body style="font-family:sans-serif;padding:16px">${body}</body></html>`;
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/app')
    return res.end(
      page(
        '<h1>Tableau de bord</h1>' +
          '<iframe id="v" class="video" title="Présentation" width="400" height="225" style="border:0" allow="autoplay; camera" ' +
          'sandbox="allow-scripts allow-same-origin" src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&si=suivi"></iframe>' +
          '<iframe title="Plan" width="300" height="200" src="https://www.openstreetmap.org/export/embed.html?bbox=2.2,48.8,2.4,48.9&layer=mapnik&suivi=1"></iframe>' +
          '<iframe width="200" height="100" src="https://pub.autre.example/bandeau"></iframe>' +
          // Vidéo de fond : rien dans l'adresse ne le dit, seul le rendu (elle ne reçoit pas les clics)
          '<div style="position:relative;height:120px"><iframe class="fond" width="400" height="120" ' +
          'style="pointer-events:none" src="https://player.vimeo.com/video/123456?h=abc"></iframe></div>',
      ),
    );
  res.end(
    page('<h1>Accueil</h1><p><a id="ouvrir" href="/app" style="font-size:20px">Ouvrir l’application</a></p>'),
  );
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

/** Une capture HTML : accueil, clic vers l'application, envoi. Rend l'enregistrement vivant de l'application. */
async function capturer(cadres) {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  // Rien de réel : les sites de vidéo et de carte sont joués ici, aucune requête ne sort
  await ctx.route(
    /^https:\/\/(www\.youtube(-nocookie)?\.com|www\.openstreetmap\.org|player\.vimeo\.com|pub\.autre\.example)\//,
    (r) =>
      r.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html><body><p>cadre joué par le test</p></body></html>',
      }),
  );
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`);
  const debut = (await journal()).length;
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
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      if (a.cadres) await chrome.storage.session.set({ 'fd.e2e.liveEmbeds': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Application',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId, cadres },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n) => {
    const fin = Date.now() + 30000;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1);
  await page.click('#ouvrir');
  await page.getByText('Tableau de bord').waitFor({ timeout: 30000 });
  const pages = await attendre(2);
  const touche = await page.evaluate(() => document.querySelector('iframe.fond').hasAttribute('tabindex'));
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.click('#send');
  const limite = Date.now() + 40000;
  let vivant = null;
  let copie = '';
  while (Date.now() < limite && !vivant) {
    const envois = (await journal()).slice(debut).filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
    vivant = envois.map((l) => l.live).find((l) => l && String(l.url).endsWith('/app')) ?? null;
    // La copie fixe part dans une demande à part : celle de l'application est la seule à porter le titre du tableau
    copie = String(envois.map((l) => l.html).find((h) => h && h.includes('Tableau de bord')) ?? '');
    if (!vivant) await new Promise((r) => setTimeout(r, 300));
  }
  await ctx.close();
  return { pages, vivant, copie, touche };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // ===== Réglage allumé =====
  const a = await capturer(true);
  const doc = String(a.vivant?.html ?? '');
  const cadres = doc.match(/<iframe[^>]*>/g) ?? [];
  ok(!!a.vivant, `la page part avec son enregistrement vivant (${a.pages} pages copiées)`);
  ok(
    cadres.length === 3 &&
      /src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/.test(cadres[0]) &&
      /src="https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=[^"]*&amp;layer=mapnik"/.test(
        cadres[1],
      ),
    `la vidéo et la carte restent à leur place, adresse canonique (${cadres.join(' ')})`,
  );
  const attributs = cadres.map((c) =>
    [...c.matchAll(/\s([a-z-]+)=/g)]
      .map((m) => m[1])
      .sort()
      .join(','),
  );
  ok(
    attributs[0] === 'class,height,id,src,style,title,width' && attributs[1] === 'height,src,title,width',
    `seuls les attributs sûrs restent : ni allow, ni sandbox, ni srcdoc (${attributs.join(' | ')})`,
  );
  const tout = JSON.stringify(a.vivant ?? {});
  ok(
    !/autre\.example|suivi|autoplay|youtube\.com\/embed/.test(tout),
    'le cadre non admis ne part pas ; ni suivi, ni lecture automatique, ni adresse d’origine',
  );

  // ===== Vidéo de fond =====
  ok(
    /src="https:\/\/player\.vimeo\.com\/video\/123456\?background=1"/.test(cadres[2] ?? ''),
    `vidéo de fond : elle part avec l’adresse « de fond » de la liste commune (${cadres[2]})`,
  );
  const places = a.copie.match(/<iframe[^>]*>/g) ?? [];
  ok(
    places.some((c) => /class="fond"/.test(c) && /data-tc-video="fond"|tabindex="-1"/.test(c)) &&
      places.filter((c) => /data-tc-video="fond"|tabindex="-1"/.test(c)).length === 1,
    `copie fixe : seule la place de la vidéo de fond porte la marque de fond (${places.join(' ')})`,
  );
  ok(a.touche === false, 'la page du client n’est pas modifiée (aucun tabindex posé sur son cadre)');

  // ===== Réglage éteint : comme avant =====
  const b = await capturer(false);
  ok(
    !!b.vivant && !/<iframe/i.test(b.vivant.html ?? ''),
    'réglage éteint : aucun cadre dans le document, comme avant',
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
