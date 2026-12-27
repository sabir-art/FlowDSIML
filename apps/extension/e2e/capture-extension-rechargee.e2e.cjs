/**
 * Passage « tout va mal » : l'extension est mise à jour (rechargée) PENDANT une capture. La barre posée dans la
 * page n'a alors plus de lien avec l'extension : elle restait affichée, mais les clics n'étaient plus capturés
 * et « Terminer » ne faisait rien, sans un mot. Les étapes déjà prises, elles, sont gardées dans le navigateur.
 * Attendu, en captures d'écran et en copie HTML :
 *  1. la barre morte laisse la place à une carte « La capture s'est arrêtée » (role=alert) ;
 *  2. la carte dit que les étapes sont gardées et où les retrouver (l'icône TutoClick, dans la barre d'outils) ;
 *  3. plus aucun bouton sans effet : « Terminer » n'est plus affiché ;
 *  4. « Fermer » retire la carte.
 * En vidéo (« D1 en vidéo ») : même carte, « L'enregistrement s'est arrêté » ; elle dit que ce qui a été filmé est
 * gardé, ou, pendant le décompte, que rien n'a encore été filmé ; le décompte est retiré avec la barre.
 * Textes : docs/ux/specs/extension-echecs.md (D1).
 * Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1><p>Trois produits en stock.</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> ' +
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button></p></body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};
/** Ce que la personne voit de l'extension dans la page : textes affichés, hors feuilles de style. */
const vu = (page) =>
  page.evaluate(() => {
    const shown = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    };
    const roots = [...document.querySelectorAll('[data-fd-ui]')].map((h) => h.shadowRoot).filter(Boolean);
    const all = roots.flatMap((r) => [...r.querySelectorAll('*')]).filter((e) => e.tagName !== 'STYLE');
    return {
      text: all
        .filter((e) => shown(e) && !e.children.length)
        .map((e) => e.textContent.trim())
        .filter(Boolean)
        .join(' '),
      fin: all.some((e) => e.classList.contains('fin') && shown(e)),
      alert: all.some((e) => e.getAttribute('role') === 'alert' && shown(e)),
    };
  });

/** `mode` : 'clicks', 'html', 'video' (quelque chose est filmé) ou 'video-decompte' (rien encore). */
async function jouer(mode) {
  const video = mode.startsWith('video');
  const nom =
    mode === 'html'
      ? 'copie HTML'
      : mode === 'video'
        ? 'vidéo'
        : video
          ? 'vidéo, pendant le décompte'
          : 'captures d’écran';
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        ...(a.mode === 'html' ? { mode: 'html' } : {}),
        ...(a.video ? { mode: 'video', streamId: 'fd-e2e-faux-flux' } : {}),
      }),
    { WS, tabId, mode, video },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  if (video) {
    if (mode === 'video') {
      // Fin du décompte, puis quelques secondes d'enregistrement
      await until(async () => {
        const st = await status();
        return st.recording && !st.countdown;
      }, 15000);
      await page.waitForTimeout(3000);
    } else await page.waitForTimeout(700);
    const avant = await vu(page);
    const decompte = await page.evaluate(() => !!document.querySelector('[data-fd-countdown]'));
    ok(avant.fin && decompte === (mode !== 'video'), `${nom} : enregistrement lancé, barre affichée`);
    await popup.evaluate(() => chrome.runtime.reload()).catch(() => undefined);
    const dit = await until(async () => /L’enregistrement s’est arrêté/.test((await vu(page)).text), 5000);
    const apres = await vu(page);
    ok(
      dit && apres.alert,
      `${nom} : la barre dit « L’enregistrement s’est arrêté » (role=alert) — vu : « ${apres.text.slice(0, 200)} »`,
    );
    ok(
      mode === 'video'
        ? /TutoClick vient d’être mis à jour\. Ce qui a été filmé est gardé\s: pour le vérifier et l’envoyer, cliquez sur l’icône TutoClick dans la barre d’outils du navigateur\./.test(
            apres.text,
          )
        : /TutoClick vient d’être mis à jour\. Rien n’a encore été filmé\s: relancez l’enregistrement depuis l’icône TutoClick\./.test(
            apres.text,
          ),
      `${nom} : elle dit ce qu’il en est de la vidéo et quoi faire`,
    );
    ok(
      !apres.fin && !(await page.evaluate(() => !!document.querySelector('[data-fd-countdown]'))),
      `${nom} : la barre et le décompte, devenus sans effet, ne sont plus affichés`,
    );
    await page
      .evaluate(() => {
        for (const h of document.querySelectorAll('[data-fd-ui]'))
          for (const b of h.shadowRoot?.querySelectorAll('button') ?? [])
            if (b.textContent.trim() === 'Fermer' && b.getBoundingClientRect().width) b.click();
      })
      .catch(() => undefined);
    ok(
      dit && (await until(async () => (await vu(page)).text === '', 3000)),
      `${nom} : « Fermer » retire la carte, plus rien de l’extension dans la page`,
    );
    return ctx.close();
  }
  await page.waitForTimeout(800);
  if (mode !== 'html') {
    for (const id of ['#a', '#b']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await page.waitForTimeout(600);
    }
  }
  const pris = (await status()).steps;
  ok(
    pris === (mode === 'html' ? 1 : 2) && (await vu(page)).fin,
    `${nom} : capture en cours, ${pris} étape(s), barre affichée`,
  );

  // La mise à jour : Chrome recharge l'extension, la barre de la page perd son lien avec elle
  await popup.evaluate(() => chrome.runtime.reload()).catch(() => undefined);
  const dit = await until(async () => /La capture s’est arrêtée/.test((await vu(page)).text), 5000);
  const apres = await vu(page);
  ok(
    dit && apres.alert,
    `${nom} : la barre dit « La capture s’est arrêtée » (role=alert) — vu : « ${apres.text.slice(0, 160)} »`,
  );
  ok(
    new RegExp(pris === 1 ? 'Votre étape est gardée' : `Vos ${pris} étapes sont gardées`).test(apres.text) &&
      /icône TutoClick, dans la barre d’outils du navigateur/.test(apres.text),
    `${nom} : elle dit que les étapes sont gardées et où les retrouver`,
  );
  ok(!apres.fin, `${nom} : « Terminer », devenu sans effet, n’est plus affiché`);
  await page
    .evaluate(() => {
      for (const h of document.querySelectorAll('[data-fd-ui]'))
        for (const b of h.shadowRoot?.querySelectorAll('button') ?? [])
          if (b.textContent.trim() === 'Fermer' && b.getBoundingClientRect().width) b.click();
    })
    .catch(() => undefined);
  ok(
    dit && (await until(async () => (await vu(page)).text === '', 3000)),
    `${nom} : « Fermer » retire la carte, plus rien de l’extension dans la page`,
  );
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  try {
    for (const mode of process.env.MODE ? [process.env.MODE] : ['clicks', 'html', 'video', 'video-decompte'])
      await jouer(mode);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  site.close();
});
