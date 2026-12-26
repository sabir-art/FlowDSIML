/**
 * P2 (docs/tech/poids-lecteur.md) : le lecteur public sert sa police lui-même. Sur une démo et sur un écran
 * d'erreur (même entrée que le Centre, la page publique et la porte) :
 *  - aucune requête vers fonts.googleapis.com ni fonts.gstatic.com (l'adresse IP du visiteur ne part pas chez Google) ;
 *  - la police du texte vient de l'origine du lecteur, en woff2, et elle est chargée (document.fonts) ;
 *  - sur un build de production (BUILD=1) : la police latine est préchargée dès le HTML.
 * Faux serveur par interception, données fictives. Usage : [PLAYER_URL=…] [BUILD=1] node e2e/lecteur-police.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const manifest = require('./player-maquette.cjs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

(async () => {
  const b = await chromium.launch();
  async function open(hash, opened) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const urls = [];
    p.on('request', (r) => urls.push(r.url()));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(opened), headers: cors }),
    );
    await p.route('**/rest/v1/rpc/**', (r) =>
      r.fulfill({ contentType: 'application/json', body: 'null', headers: cors }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, body: '{}', headers: cors }));
    await p.route('**/assets/a.webp', (r) =>
      r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, 'fixture.png')) }),
    );
    await p.goto(`${PLAYER}/${hash}`);
    return { p, urls };
  }
  async function check(label, p, urls) {
    await p.evaluate(() => document.fonts.ready);
    const google = urls.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u));
    ok(google.length === 0, `${label} : aucune requête vers Google Fonts (${google.join(', ')})`);
    const own = urls.filter(
      (u) => u.startsWith(PLAYER) && /plus-jakarta-sans-latin-wght-normal.*\.woff2/.test(u),
    );
    ok(own.length >= 1, `${label} : police latine servie par le lecteur (${own.length} requête)`);
    const loaded = await p.evaluate(() => ({
      regular: document.fonts.check('400 16px "Plus Jakarta Sans"'),
      bold: document.fonts.check('700 16px "Plus Jakarta Sans"'),
      family: getComputedStyle(document.body).fontFamily,
    }));
    ok(
      loaded.regular && loaded.bold && loaded.family.startsWith('"Plus Jakarta Sans"'),
      `${label} : « Plus Jakarta Sans » chargée, en 400 et 700 (${JSON.stringify(loaded)})`,
    );
    if (process.env.BUILD) {
      const preload = await p.evaluate(() =>
        [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => l.getAttribute('href')),
      );
      ok(
        preload.length === 1 && /plus-jakarta-sans-latin-wght-normal.*\.woff2$/.test(preload[0]),
        `${label} : police latine préchargée dès le HTML (${preload.join(', ')})`,
      );
    }
  }

  // ===== Une démo =====
  {
    const { p, urls } = await open(`#/d/${manifest.demoId}`, { status: 'ok', manifest });
    await p.locator('.p-img').first().waitFor();
    await check('Démo', p, urls);
    await p.close();
  }
  // ===== Écran d'erreur (démo introuvable) =====
  {
    const { p, urls } = await open(`#/d/${manifest.demoId}`, { status: 'not_found' });
    await p.getByRole('heading').first().waitFor();
    await check('Démo introuvable', p, urls);
    await p.close();
  }
  await b.close();
})();
