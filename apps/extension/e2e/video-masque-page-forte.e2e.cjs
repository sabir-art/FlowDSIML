/**
 * Masquage en direct (vidéo) sur une page qui impose ses propres styles : le masque de l'extension doit
 * l'emporter, et chaque élément masqué doit être un aplat gris uni dans l'image de l'onglet.
 * La page (fictive, données inventées) essaie d'annuler le masque de cinq façons :
 *  1. règle « !important » à sélecteur très fort (plusieurs identifiants) ;
 *  2. style « !important » écrit sur l'élément lui-même ;
 *  3. règle « !important » dans une couche CSS (@layer) ;
 *  4. champ de saisie rempli, avec sa propre règle « !important » ;
 *  5. très grand texte (64 px).
 * Chaque masque a le gris des autres masques (#8f8f8f), des coins droits et déborde de 2 px ; la barre dit
 * combien de données sont masquées.
 * Parcours réel : démarrage d'une vidéo avec « Masquer en direct » (le service de fond pose la barre et la règle).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
let SITE = '';
const CAS = {
  a: 'règle « !important » à sélecteur très fort',
  b: 'style « !important » écrit sur l’élément',
  c: 'règle « !important » dans une couche CSS',
  d: 'champ de saisie rempli, règle « !important » de la page',
  e: 'très grand texte (64 px)',
};
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Fiche fictive</title><style>' +
      'body{font-family:sans-serif;padding:16px;margin:0;background:#fff;color:#111}p,input{margin:0 0 14px;display:block;width:max-content}' +
      'html body main p#a#a#a#a{filter:none!important;background-color:transparent!important;background:none!important}' +
      '@layer forte{#c{filter:blur(0px)!important;background-color:#ff0!important}}' +
      'html body main input#d#d{filter:none!important;background-color:#fff!important;color:#111!important}' +
      '#e{font-size:64px;font-weight:700}' +
      '</style></head><body><main><h1>Fiche</h1>' +
      '<p id="a">camille.martin@exemple.example</p>' +
      '<p id="b" style="filter:none!important;background-color:#fff!important">alex.durand@exemple.example</p>' +
      '<p id="c">ines.petit@exemple.example</p>' +
      '<input id="d" type="email" name="email" size="30" value="lea.moreau@exemple.example">' +
      '<p id="e">06 12 34 56 78</p>' +
      '</main></body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};

(async () => {
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  SITE = `http://127.0.0.1:${site.address().port}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const page = await ctx.newPage();
    await page.goto(`${SITE}/fiche`);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
    await popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
    if (await popup.locator('#login').isVisible()) {
      await popup
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
      await popup.fill('#email', 'a@b.c');
      await popup.fill('#password', 'x');
      await popup.click('button[form=login]');
    }
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Fiche',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          liveMask: true,
        }),
      { WS, tabId },
    );
    await page.bringToFront();
    const pret = await until(
      () => page.evaluate(() => document.querySelectorAll('[data-fd-masked]').length >= 5),
      15000,
    );
    ok(pret, 'les cinq données de la page sont masquées en direct');
    // Fin du décompte (son voile assombrit la page) : l'image de l'onglet est alors celle que la vidéo garde
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    await until(async () => {
      const s = await status();
      return (
        s.recording &&
        !s.countdown &&
        !(await page.evaluate(() => !!document.querySelector('[data-fd-countdown]')))
      );
    }, 15000);
    await page.waitForTimeout(400);

    // Styles réellement appliqués, puis image de l'onglet : chaque élément masqué doit être un aplat uni
    const vus = await page.evaluate(() =>
      Object.fromEntries(
        ['a', 'b', 'c', 'd', 'e'].map((id) => {
          const el = document.getElementById(id);
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return [
            id,
            {
              masque: el.hasAttribute('data-fd-masked'),
              filtre: cs.filter,
              fond: cs.backgroundColor,
              coins: cs.borderTopLeftRadius,
              // Débord de 2 px : un point juste au-dessus de la boîte, au milieu
              dehors: { x: Math.round(r.x + r.width / 2), y: Math.floor(r.y) - 1 },
              boite: {
                x: Math.ceil(r.x) + 1,
                y: Math.ceil(r.y) + 1,
                w: Math.floor(r.width) - 2,
                h: Math.floor(r.height) - 2,
              },
            },
          ];
        }),
      ),
    );
    const png = (await page.screenshot()).toString('base64');
    const banc = await ctx.newPage();
    const ecarts = await banc.evaluate(
      async ([png, vus]) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bmp, 0, 0);
        const out = {};
        for (const [id, v] of Object.entries(vus)) {
          const d = g.getImageData(v.boite.x, v.boite.y, v.boite.w, v.boite.h).data;
          let clair = 0;
          let sombre = 255;
          for (let i = 0; i < d.length; i += 4)
            for (let k = 0; k < 3; k++) {
              clair = Math.max(clair, d[i + k]);
              sombre = Math.min(sombre, d[i + k]);
            }
          out[id] = {
            ecart: clair - sombre,
            gris: d[0],
            debord: g.getImageData(v.dehors.x, v.dehors.y, 1, 1).data[0],
          };
        }
        return out;
      },
      [png, vus],
    );
    await banc.close();
    for (const [id, nom] of Object.entries(CAS)) {
      const v = vus[id];
      const e = ecarts[id];
      ok(
        v.masque &&
          v.filtre.startsWith('contrast(0)') &&
          v.fond === 'rgb(143, 143, 143)' &&
          v.coins === '0px',
        `${nom} : le masque l’emporte (filtre ${v.filtre}, fond ${v.fond}, coins ${v.coins})`,
      );
      ok(e.ecart === 0, `${nom} : aplat uni dans l’image de l’onglet (écart entre pixels : ${e.ecart})`);
      ok(
        e.gris === 143 && e.debord === 143,
        `${nom} : gris du masque (#8f8f8f), jusqu’à 2 px autour de l’élément (dedans ${e.gris}, juste au-dessus ${e.debord})`,
      );
    }

    // Repère pour l'auteur : dans la barre, jamais dans la page filmée
    const pastille = await page.evaluate(() => {
      const hote = [...document.querySelectorAll('[data-fd-ui]')].find((h) =>
        h.shadowRoot?.querySelector('.msk'),
      );
      const m = hote?.shadowRoot.querySelector('.msk');
      return m
        ? {
            texte: m.textContent.trim(),
            nom: m.getAttribute('aria-label'),
            bulle: m.title,
            cache: m.hidden,
            annonce: m.hasAttribute('aria-live') || m.getAttribute('role') === 'status',
          }
        : null;
    });
    ok(
      pastille?.texte === '5 masquées' &&
        pastille.nom === '5 données masquées sur la page' &&
        pastille.bulle === pastille.nom &&
        !pastille.cache &&
        !pastille.annonce,
      `barre vidéo : pastille « 5 masquées », infobulle et nom accessible « 5 données masquées sur la page », sans annonce (${JSON.stringify(pastille)})`,
    );

    // Fin de l'enregistrement : la page retrouve ses propres styles
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const rendu = await until(() => page.evaluate(() => !document.querySelector('[data-fd-masked]')), 15000);
    ok(
      rendu && (await page.evaluate(() => getComputedStyle(document.getElementById('a')).filter)) === 'none',
      'fin de l’enregistrement : plus aucun masque, la page retrouve ses styles',
    );
  } finally {
    await ctx.close();
    site.close();
  }
})();
