/**
 * Lot 14 (vrais sites) : clics dans un cadre (iframe). Avant, un clic fait dans un cadre n'était ni capturé
 * ni annoncé. Aucune permission de plus, manifeste inchangé.
 *  1. Captures d'écran, cadre du MÊME site : le clic est capturé comme sur la page (étape, libellé du
 *     bouton, position du clic dans la fenêtre et non dans le cadre).
 *  2. Captures d'écran, cadre d'un AUTRE site : rien n'est capturé, et la barre le dit quand le focus entre
 *     dans le cadre (« Les clics dans ce cadre ne sont pas capturés »), une seule fois par cadre.
 *  3. HTML : même annonce, avec « Ajouter cette page ».
 *  4. Vidéo (lot 15, P9) : cadre du même site, le clic devient un repère nommé, sans annonce ; cadre d'un
 *     autre site : « Les clics dans ce cadre ne sont pas repérés. »
 * Le test sert lui-même un site (port libre choisi au lancement) et un autre site pour le cadre étranger (port libre choisi au lancement).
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
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let AUTRE = '';
const SHOTS = process.env.SHOTS_DIR;
const page0 = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title></head><body style="font-family:sans-serif;margin:0;padding:16px">${corps}</body></html>`;
const serve = (pages) =>
  new Promise((r) => {
    const s = require('http').createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(pages(req.url));
    });
    s.listen(0, () => r(s));
  });
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

(async () => {
  const site = await serve((u) =>
    u.startsWith('/dedans')
      ? page0(
          'Dedans',
          '<button id="dedans" style="font-size:16px;padding:8px">Valider dans le cadre</button>',
        )
      : page0(
          'Page avec cadres',
          `<h1 id="titre">Page avec cadres</h1>
           <iframe id="meme" src="/dedans" style="width:420px;height:120px;border:2px solid #99c;margin:8px 0;display:block"></iframe>
           <iframe id="autre" src="${AUTRE}/ailleurs" style="width:420px;height:120px;border:2px solid #c99;display:block"></iframe>`,
        ),
  );
  const autre = await serve(() =>
    page0(
      'Ailleurs',
      '<button id="ailleurs" style="font-size:16px;padding:8px">Bouton d’un autre site</button>',
    ),
  );
  SITE = `http://localhost:${site.address().port}`;
  AUTRE = `http://localhost:${autre.address().port}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const texts = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-fd-ui]')]
        .map((h) =>
          [...(h.shadowRoot?.querySelectorAll('.card:not([hidden]), .toast:not([hidden])') ?? [])]
            .map((e) => e.textContent.replace(/\s+/g, ' ').trim())
            .join(' '),
        )
        .join(' '),
    );
  for (const mode of ['clicks', 'html', 'video']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(`${SITE}/page`);
    await page.frameLocator('#meme').locator('#dedans').waitFor();
    await page.frameLocator('#autre').locator('#ailleurs').waitFor();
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
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    await popup.evaluate(
      async (a) => {
        await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Cadres',
          tabId: a.tabId,
          ...(a.mode === 'video' ? { mode: 'video', streamId: 'fd-e2e-faux-flux' } : {}),
          ...(a.mode === 'html' ? { mode: 'html' } : {}),
        });
      },
      { WS, tabId, mode },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    if (mode === 'video')
      await until(async () => (await status()).recording && !(await status()).countdown, 8000);
    if (mode === 'html') await until(async () => (await status()).steps >= 1, 15000);
    await page.waitForTimeout(1000);

    if (mode === 'clicks') {
      // 1. Cadre du même site : capturé
      const n0 = (await status()).steps;
      await page.frameLocator('#meme').locator('#dedans').click({ delay: 120 });
      const pris = await until(async () => (await status()).steps > n0, 8000);
      const derniere = await popup.evaluate(async () => {
        const db = await new Promise((r) => {
          const q = indexedDB.open('fd-pending', 1);
          q.onsuccess = () => r(q.result);
        });
        const all = await new Promise((r) => {
          const g = db.transaction('captures').objectStore('captures').getAll();
          g.onsuccess = () => r(g.result);
        });
        const c = all.sort((a, b) => b.order - a.order)[0];
        return c ? { label: c.label, click: c.click, element: c.element } : null;
      });
      const cadre = await page.locator('#meme').boundingBox();
      const dans =
        !!derniere &&
        derniere.click.x > cadre.x &&
        derniere.click.x < cadre.x + cadre.width &&
        derniere.click.y > cadre.y &&
        derniere.click.y < cadre.y + cadre.height &&
        !!derniere.element &&
        derniere.element.left > cadre.x &&
        derniere.element.top > cadre.y;
      ok(
        pris && derniere?.label === 'Valider dans le cadre' && dans,
        `captures · cadre du même site : le clic est capturé, à sa place dans la fenêtre (${JSON.stringify(derniere)}, cadre à ${Math.round(cadre.x)},${Math.round(cadre.y)})`,
      );
      ok(
        !/dans ce cadre/.test(await texts(page)),
        'captures · cadre du même site : aucune annonce « non capturés »',
      );
      await page.waitForTimeout(600);
      // 2. Cadre d'un autre site : annoncé, une fois
      const n1 = (await status()).steps;
      await page.frameLocator('#autre').locator('#ailleurs').click({ delay: 120 });
      const dit = await until(
        async () => /Les clics dans ce cadre ne sont pas capturés/.test(await texts(page)),
        4000,
      );
      const t = await texts(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/cadres-annonce-captures.png` });
      ok(
        dit && /Cliquez à côté du cadre pour garder l’écran\./.test(t) && (await status()).steps === n1,
        `captures · cadre d’un autre site : rien n’est capturé et la barre le dit (« ${t.slice(0, 120)} »)`,
      );
      // Clic sur la page (capturé, la carte d'étape remplace l'annonce), puis de nouveau dans le cadre
      await page.waitForTimeout(600);
      await page.locator('#titre').click({ delay: 120 });
      await until(async () => (await status()).steps > n1, 8000);
      await page.waitForTimeout(600);
      await page.frameLocator('#autre').locator('#ailleurs').click({ delay: 120 });
      await page.waitForTimeout(1200);
      ok(
        !/dans ce cadre/.test(await texts(page)),
        'captures · la même annonce ne revient pas pour le même cadre (une fois par cadre)',
      );
    } else {
      // Lot 15 (P9) : en vidéo, un clic dans le cadre du même site devient un repère nommé, sans annonce
      const n0 = (await status()).steps;
      if (mode === 'video') {
        await page.frameLocator('#meme').locator('#dedans').click({ delay: 120 });
        const pris = await until(async () => (await status()).steps > n0, 4000);
        await page.waitForTimeout(1200);
        ok(
          pris && !/dans ce cadre/.test(await texts(page)),
          `video · cadre du même site : le clic devient un repère, aucune annonce (${(await status()).steps - n0} repère)`,
        );
      }
      // L'annonce : en HTML pour tout cadre, en vidéo pour le cadre d'un autre site
      const cadre = mode === 'video' ? ['#autre', '#ailleurs'] : ['#meme', '#dedans'];
      await page.frameLocator(cadre[0]).locator(cadre[1]).click({ delay: 120 });
      const attendu =
        mode === 'html'
          ? /Les clics dans ce cadre ne sont pas capturés.*Utilisez « Ajouter cette page » pour garder l’écran\./
          : /Les clics dans ce cadre ne sont pas repérés\./;
      const dit = await until(async () => attendu.test(await texts(page)), 4000);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/cadres-annonce-${mode}.png` });
      // Recette UX : icône info en tête de la bulle, en HTML comme en vidéo
      const icone = await page.evaluate(() =>
        [...document.querySelectorAll('[data-fd-ui]')].some((h) =>
          [...(h.shadowRoot?.querySelectorAll('.toast:not([hidden])') ?? [])].some(
            (t) => /dans ce cadre/.test(t.textContent) && !!t.firstElementChild?.matches('svg, :has(> svg)'),
          ),
        ),
      );
      ok(
        dit && icone,
        `${mode} · le focus entre dans un cadre${mode === 'video' ? ' d’un autre site' : ''} : la barre le dit, icône info en tête (« ${(await texts(page)).slice(0, 120)} »)`,
      );
      if (mode === 'video') {
        ok((await status()).steps === n0 + 1, 'video · cadre d’un autre site : son clic n’est pas repéré');
        // Le nom du repère, lu dans l'enregistrement gardé par le navigateur
        const revueP = ctx.waitForEvent('page', (p) => p.url().includes('/video-review.html'), {
          timeout: 20000,
        });
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
        const revue = await revueP;
        await revue.waitForLoadState('domcontentloaded');
        let reperes = [];
        await until(async () => {
          reperes = await revue.evaluate(
            () =>
              new Promise((res) => {
                const q = indexedDB.open('fd-video', 1);
                q.onsuccess = () => {
                  const g = q.result.transaction('video').objectStore('video').get('current');
                  g.onsuccess = () => res((g.result?.marks ?? []).map((m) => m.label));
                  g.onerror = () => res([]);
                };
                q.onerror = () => res([]);
              }),
          );
          return reperes.length > 0;
        }, 10000);
        ok(
          reperes.includes('Valider dans le cadre'),
          `video · le repère porte le nom du bouton du cadre (${JSON.stringify(reperes)})`,
        );
      }
    }
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await ctx.close();
  }
  site.close();
  autre.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
