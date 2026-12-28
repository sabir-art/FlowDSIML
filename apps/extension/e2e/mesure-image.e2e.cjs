/**
 * Mesure de l'image d'une capture d'écran : à chaque densité d'écran et à chaque zoom de Chrome, fenêtre stable ou
 * réduite pendant la capture, les zones masquées sont à leur place dans l'image reçue par le serveur. Les données
 * fictives de la page sont écrites en rouge : une fois masquées, il ne reste aucun point rouge dans l'image.
 * Même contrôle quand la page défile, se décale ou s'enrichit entre le clic et l'image.
 * Une image dont la taille ne s'explique pas n'est pas gardée, et la barre dit quoi faire.
 * Extension construite pour les tests (WXT_E2E=1, WXT_APP_URL), faux Supabase lancé : voir capture.e2e.cjs.
 * Usage : node e2e/mesure-image.e2e.cjs
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
require('./build-app-url.cjs')();
const MOCK = 'http://localhost:54400';
const ext = path.resolve(__dirname, '../.output/chrome-mv3');
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plat = (s) => (s || '').replace(/\s+/g, ' ').trim();
const PHRASE = 'La page a changé de taille. Remettez le zoom à 100 %, puis refaites ce clic.';
const PAGE = `<html><head><meta charset="utf-8"><title>Page test</title><style>.d{color:#f00}</style></head>
<body style="font-family:sans-serif"><h1>App de test</h1>
<button id="go" style="font-size:20px;padding:10px">Créer un projet</button><h2>Fiche usager</h2>
<p>Tél. <span class="d">06 12 34 56 78</span></p><p>Contact : <span class="d">camille.martin@exemple.example</span></p>
<p>NIR <span class="d">2 04 07 75 123 456 78</span></p>
<p style="margin-top:60px">Contact : <span class="d">paul.durand@exemple.example</span></p>
<div id="bas"></div></body></html>`;
const LIGNE = '<p>Contact : <span class="d">lea.petit@exemple.example</span></p>';
const BANDEAU = '<div style="height:90px;background:#eee">Bandeau</div>';
/** Ce que fait la page pendant la capture ; la page est assez longue pour défiler. */
const MOUVEMENTS = {
  'défilement pendant le clic': `let n = 0; const f = () => { scrollBy(0, 14); if (n++ < 60) requestAnimationFrame(f); };
    addEventListener('pointerdown', () => requestAnimationFrame(f), true);`,
  'défilement doux lancé par le clic': `addEventListener('pointerdown', () => scrollTo({ top: 400, behavior: 'smooth' }), true);`,
  'défilement rapide déjà lancé': `let n = 0; const f = () => { scrollBy(0, n++ % 8 < 4 ? 45 : -45); requestAnimationFrame(f); }; f();`,
  'bandeau inséré au-dessus': `addEventListener('pointerdown', () =>
    setTimeout(() => document.body.insertAdjacentHTML('afterbegin', '${BANDEAU}')), true);`,
  'bandeau inséré, page occupée 150 ms': `addEventListener('pointerdown', () => setTimeout(() => {
    const t = performance.now(); while (performance.now() - t < 150);
    document.body.insertAdjacentHTML('afterbegin', '${BANDEAU}'); }), true);`,
  'volet qui s’ouvre': `document.body.insertAdjacentHTML('afterbegin', '<div id="v" style="height:0;transition:height .2s linear"></div>');
    addEventListener('pointerdown', () => (document.getElementById('v').style.height = '150px'), true);`,
  'menu ouvert par l’appui, avec une donnée': `document.addEventListener('mousedown', () => document.body.insertAdjacentHTML('beforeend',
    '<div style="position:fixed;left:500px;top:100px;background:#fff;border:1px solid">${LIGNE}</div>'));`,
  'page animée': `document.body.animate([{ transform: 'none' }, { transform: 'translate(200px, 300px)' }],
    { duration: 400, direction: 'alternate', iterations: Infinity });`,
  'zone interne qui défile': `const h = document.createElement('div'); h.style.cssText = 'height:200px;overflow:auto';
    h.innerHTML = '${LIGNE}' + '<p>ligne</p>'.repeat(60); document.body.prepend(h);
    let n = 0; const f = () => { h.scrollTop += 6; if (n++ < 60) requestAnimationFrame(f); };
    addEventListener('pointerdown', () => requestAnimationFrame(f), true);`,
  'liste redessinée et décalée': `const h = document.getElementById('bas'); let y = 0; const f = () => { y = (y + 9) % 100;
    h.innerHTML = '<div style="height:' + y + 'px"></div>${LIGNE}'; requestAnimationFrame(f); }; f();`,
};

/** Une capture : `dens` densité de l'écran, `zoom` de Chrome, `simule` densité annoncée par la page seulement. */
async function capture({ dens = 1, zoom = 1, simule = 0, reduit = null, mouvement = null }) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-mesure-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    ...(simule ? { deviceScaleFactor: simule } : { viewport: null }),
    args: [
      `--force-device-scale-factor=${dens}`,
      '--window-size=1100,800',
      `--screen-info={${2200 * dens}x${1600 * dens} devicePixelRatio=${dens}}`,
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
    ],
  });
  try {
    await fetch(`${MOCK}/__image`);
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    await ctx.route(`${MOCK}/page`, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
    const page = await ctx.newPage();
    await page.goto(`${MOCK}/page`);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#modes .mode');
    const envoie = (m) => popup.evaluate((x) => chrome.runtime.sendMessage(x), m);
    const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, MOCK);
    if (zoom !== 1) await popup.evaluate(([t, z]) => chrome.tabs.setZoom(t, z), [tabId, zoom]);
    await envoie({
      type: 'fd:start',
      workspaceId: '11111111-1111-1111-1111-111111111111',
      title: 'Test',
      tabId,
    });
    await page.bringToFront();
    await page.waitForFunction(() => document.querySelector('[data-fd-ui]'));
    await page.waitForTimeout(800);
    // La fenêtre change de taille juste après la mesure faite au clic, avant l'image
    let refus = null;
    if (mouvement) {
      await page.evaluate(() =>
        document.body.insertAdjacentHTML('beforeend', '<div style="height:1500px"></div>'),
      );
      await page.evaluate(`(() => { ${MOUVEMENTS[mouvement]} })()`);
      await page.waitForTimeout(100);
    }
    if (reduit) {
      let fini;
      const change = new Promise((r) => (fini = r));
      await page.exposeFunction('__reduit', async () => {
        refus = await popup.evaluate(
          async ([t, d]) => {
            const w = await chrome.windows.get((await chrome.tabs.get(t)).windowId);
            const size = d.largeur ? { width: w.width - d.largeur } : { height: w.height - d.hauteur };
            return chrome.windows.update(w.id, size).then(
              () => null,
              (e) => e.message,
            );
          },
          [tabId, reduit],
        );
        fini();
      });
      await page.evaluate(() => addEventListener('pointerdown', () => window.__reduit(), true));
      await page.click('#go');
      await change;
    } else if (mouvement) {
      // Appui de 60 ms à un point fixe : la page bouge, un clic sur un élément attendrait son arrêt
      await page.mouse.click(700, 300, { delay: 60 });
    } else await page.click('#go');
    // Étape prise, ou annoncée comme non capturée
    const carte = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-fd-ui]')].map((h) => h.shadowRoot?.textContent ?? '').join(' '),
      );
    let etapes = 0;
    for (let i = 0; i < 40 && !etapes; i++) {
      await page.waitForTimeout(200);
      etapes = (await envoie({ type: 'fd:status' })).steps;
      if (/Étape non capturée|n’a pas été capturée/.test(await carte())) break;
    }
    if (!etapes) return { refus, etapes, carte: plat(await carte()) };
    const attend = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await envoie({ type: 'fd:stop' });
    const review = await attend;
    await review.waitForSelector('#state.is-done');
    await review.waitForSelector('.rv-row');
    await review.click('#send');
    let image = null;
    for (let i = 0; i < 50 && !image; i++) {
      await page.waitForTimeout(200);
      image = (await (await fetch(`${MOCK}/__image`)).json()).image;
    }
    if (!image) return { refus, etapes, lisibles: -1 };
    const lu = await popup.evaluate(async (b64) => {
      const b = await createImageBitmap(await (await fetch(`data:image/webp;base64,${b64}`)).blob());
      const g = new OffscreenCanvas(b.width, b.height).getContext('2d');
      g.drawImage(b, 0, 0);
      const { data } = g.getImageData(0, 0, b.width, b.height);
      let n = 0;
      let encre = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] - data[i + 1] > 90 && data[i] - data[i + 2] > 90) n++;
        if (data[i] < 90 && data[i + 1] < 90 && data[i + 2] < 90) encre++;
      }
      return { lisibles: n, encre, taille: `${b.width} × ${b.height}` };
    }, image);
    return { refus, etapes, ...lu };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const barre = { hauteur: 140 };
  const cas = [
    { dens: 1 },
    { dens: 1.25 },
    { dens: 1.5 },
    { dens: 2 },
    { zoom: 1.5 },
    { zoom: 0.8 },
    { reduit: barre },
    { dens: 2, reduit: barre },
    { zoom: 1.5, reduit: barre },
    { zoom: 0.8, reduit: barre },
    { zoom: 0.5, reduit: barre },
    { dens: 1.25, zoom: 0.67, reduit: barre },
    { simule: 2, reduit: barre },
  ];
  for (const c of cas) {
    const r = await capture(c);
    const nom = [
      `densité ${c.simule ? `${c.simule} annoncée par la page` : (c.dens ?? 1)}`,
      `zoom ${Math.round((c.zoom ?? 1) * 100)} %`,
      ...(c.reduit ? ['fenêtre réduite pendant la capture'] : []),
    ].join(', ');
    ok(
      !r.refus && r.lisibles === 0 && r.encre > 100,
      `${nom} : zones à leur place dans l’image reçue (${r.taille}, ${r.lisibles} point lisible${r.refus ? `, ${r.refus}` : ''})`,
    );
  }
  for (const mouvement of Object.keys(MOUVEMENTS)) {
    const r = await capture({ mouvement });
    ok(
      r.lisibles === 0 && r.encre > 100,
      `${mouvement} : zones à leur place dans l’image reçue (${r.taille}, ${r.lisibles} point lisible)`,
    );
  }
  const r = await capture({ reduit: { largeur: 300 } });
  ok(
    !r.refus && r.etapes === 0 && r.carte.includes(PHRASE),
    `page d’une autre largeur que l’image : étape non gardée, la barre dit quoi faire (${r.etapes} étape${r.refus ? `, ${r.refus}` : ''} ; ${(r.carte ?? '').includes(PHRASE) ? PHRASE : r.carte})`,
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
