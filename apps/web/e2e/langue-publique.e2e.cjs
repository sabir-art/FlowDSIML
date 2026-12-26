/**
 * D23 (décision du chef du 19/12, rattachée à r118) : les pages publiques restent en français, même avec un
 * navigateur en anglais. La langue du navigateur ne compte plus pour l'interface (Centre public, lecteur) ;
 * une démo dont le manifeste dit « en » s'affiche aussi en français.
 * Données fictives (player-maquette, center-data). Usage : node e2e/langue-publique.e2e.cjs (serveurs lancés)
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { centerFixture } = require('./center-data.cjs');
const manifest = require('./player-maquette.cjs');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return { p, ctx };
  };

  // ===== Centre de formation public =====
  {
    const { p, ctx } = await page();
    await p.route('**/functions/v1/open-center', (r) =>
      r.request().method() === 'OPTIONS'
        ? r.fulfill({ status: 204, headers: cors })
        : r.fulfill({
            contentType: 'application/json',
            headers: cors,
            body: JSON.stringify(centerFixture()),
          }),
    );
    await p.goto(`${PLAYER}/#/c/ml-exemple`);
    await p.locator('h1').waitFor();
    const r = await p.evaluate(() => ({ nav: navigator.language, lang: document.documentElement.lang }));
    ok(r.nav.startsWith('en'), `navigateur en anglais (${r.nav})`);
    ok(
      r.lang === 'fr' &&
        (await p.getByRole('complementary', { name: 'Ma progression' }).count()) === 1 &&
        (await p.getByRole('complementary', { name: 'My progress' }).count()) === 0,
      `Centre public : interface en français, <html lang="${r.lang}">`,
    );
    await ctx.close();
  }

  // ===== Lecteur : manifeste en anglais, navigateur en anglais =====
  {
    const { p, ctx } = await page();
    const m = { ...manifest, locale: 'en' };
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', manifest: m }),
        headers: cors,
      }),
    );
    await p.route('**/assets/a.webp', (r) =>
      r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, 'fixture.png')) }),
    );
    await p.route('**/rest/v1/rpc/**', (r) =>
      r.fulfill({ contentType: 'application/json', body: '"ok"', headers: cors }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, body: '{}' }));
    await p.goto(`${PLAYER}/#/d/${m.demoId}`);
    await p.waitForSelector('.p-stage');
    await p.waitForTimeout(600);
    ok(
      (await p.locator('.p-meta').textContent()) === 'DSI Missions Locales · 6 étapes' &&
        (await p.locator('.p-lang').count()) === 0 &&
        (await p.evaluate(() => document.documentElement.lang)) === 'fr',
      'lecteur : interface en français, sans bouton de langue, même avec une démo « en »',
    );
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
