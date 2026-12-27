/**
 * L60, lot B : enregistrement VIDÉO de bout en bout sur le banc, sans écran. Le flux de l'onglet est
 * remplacé par un faux flux (image animée, build WXT_E2E=1 seulement) : l'enregistrement, les repères
 * posés à chaque clic, l'arrêt et l'écran de revue sont réellement exécutés.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/etat-video.cjs [SHOTS_DIR=…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BANC = 'http://localhost:54410';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');

(async () => {
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-banc-')), {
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
  await page.goto(`${BANC}/app`);
  await page.getByRole('heading', { name: 'Accueil' }).waitFor();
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
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/*' }))[0].id, BANC);
  const started = await popup.evaluate(
    (tabId) =>
      chrome.runtime
        .sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Banc, vidéo',
          tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
        })
        .then((r) => JSON.stringify(r ?? null))
        .catch((e) => `erreur : ${e.message}`),
    tabId,
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const until = async (fn, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn()) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  };
  ok(
    await until(async () => (await status())?.recording === true || (await status())?.mode === 'video'),
    `l’enregistrement démarre sur le faux flux (${started.slice(0, 120)})`,
  );
  await page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
  // L60 §2 : compte à rebours de 3 s, fond assombri à 55 %, Échap pour annuler ; puis l'enregistrement
  const cd = await until(
    () =>
      page.evaluate(() => {
        const h = document.querySelector('[data-fd-countdown]');
        const d = h?.shadowRoot?.querySelector('.cd');
        return !!d && /^[123]$/.test(d.querySelector('.n').textContent);
      }),
    3000,
  );
  const cdInfo = await page.evaluate(() => {
    const d = document.querySelector('[data-fd-countdown]')?.shadowRoot?.querySelector('.cd');
    return d ? { text: d.querySelector('p').textContent, bg: getComputedStyle(d).backgroundColor } : null;
  });
  ok(
    cd &&
      cdInfo?.text === 'L’enregistrement commence. Échap pour annuler' &&
      cdInfo.bg === 'rgba(0, 0, 0, 0.55)',
    `compte à rebours : chiffre, « L’enregistrement commence. Échap pour annuler », fond à 55 % (${JSON.stringify(cdInfo)})`,
  );
  if (process.env.SHOTS_DIR)
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/video-compte-a-rebours.png` });
  ok(
    await until(
      async () =>
        !(await page.evaluate(() => !!document.querySelector('[data-fd-countdown]'))) &&
        !(await status())?.countdown &&
        !(await status())?.pausedAt,
      5000,
    ),
    'compte à rebours terminé en 3 s : l’enregistrement commence',
  );
  // Trois gestes d'utilisateur : chacun pose un repère avec un libellé lisible
  // (le service compte les repères : chaque geste attend que le précédent soit compté, comme une
  // personne qui regarde l'écran avant de cliquer de nouveau)
  // et que la fenêtre anti-double-clic de la barre (400 ms) soit passée
  let dernier = 0;
  const reperes = async (n) => {
    const fait = await until(async () => ((await status())?.steps ?? 0) >= n, 8000);
    await until(() => Date.now() - dernier > 450, 2000);
    return fait;
  };
  const clic = async (cible) => {
    await until(() => Date.now() - dernier > 450, 2000);
    await cible.click();
    dernier = Date.now();
  };
  await clic(page.getByRole('link', { name: 'Clients' }));
  await page.getByRole('link', { name: 'Atelier Durand' }).waitFor();
  await reperes(1);
  await clic(page.getByRole('link', { name: 'Atelier Durand' }));
  await page.getByRole('button', { name: 'Ajouter une note' }).waitFor();
  await reperes(2);
  await clic(page.getByRole('button', { name: 'Ajouter une note' }));
  await page.getByText('Note ajoutée').waitFor();
  await reperes(3);
  // L60 §2 : barre vidéo commune (« Vidéo », chronomètre, « 3 clics », 48 px, contrôles de 36 px)
  const vbar = await page.evaluate(() => {
    const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
      e.shadowRoot?.querySelector('.bar'),
    );
    const b = host.shadowRoot.querySelector('.bar');
    const r = b.getBoundingClientRect();
    const ctl = [...b.querySelectorAll(':scope > button, .mid > button')].filter(
      (e) => e.getClientRects().length,
    );
    return {
      name: b.querySelector('.nm').textContent,
      pill: b.querySelector('.pill').textContent,
      clicks: b.querySelector('.clk').textContent,
      clicksName: b.querySelector('.clk').getAttribute('aria-label'),
      clicksTip: b.querySelector('.clk').title,
      h: Math.round(r.height),
      hs: ctl.map((e) => Math.round(e.getBoundingClientRect().height)),
    };
  });
  ok(
    vbar.name === 'Vidéo' &&
      /^\d\d:\d\d$/.test(vbar.pill) &&
      vbar.clicks === '3 clics' &&
      vbar.clicksName.replace(/\s/g, ' ') ===
        '3 clics enregistrés : ils serviront de repères dans la vidéo' &&
      vbar.clicksTip === vbar.clicksName &&
      vbar.h === 48 &&
      vbar.hs.every((h) => h === 36),
    `barre vidéo : ${JSON.stringify(vbar)}`,
  );
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/video-barre.png` });
  // L'enregistrement a une durée réelle : on attend que l'état du service l'affiche
  await until(async () => ((await status())?.elapsedMs ?? (await status())?.seconds ?? 2) >= 2, 4000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/video-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:video-stop' }).catch(() => undefined));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }).catch(() => undefined));
  const review = await reviewP;
  await review.waitForLoadState('domcontentloaded');
  const v = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-video', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('video').objectStore('video').get('current');
          g.onsuccess = () => {
            const x = g.result;
            if (!x) return res(null);
            const blob = Object.values(x).find((b) => b instanceof Blob && /video/.test(b.type));
            res({
              cles: Object.keys(x),
              octets: blob?.size ?? 0,
              type: blob?.type ?? '',
              dureeMs: x.durationMs ?? x.duration ?? null,
              reperes: (x.marks ?? []).map((m) => ({ label: m.label, manuel: !!m.manual })),
            });
          };
        };
      }),
  );
  if (process.env.DEBUG) console.log('#', JSON.stringify(v));
  ok(
    !!v && v.octets > 5000 && /video\//.test(v.type),
    `une vidéo est enregistrée (${v?.octets} octets, ${v?.type})`,
  );
  ok(!!v && (v.dureeMs ?? 0) >= 500, `elle a une durée réelle (${v?.dureeMs} ms)`);
  const labels = (v?.reperes ?? []).map((r) => r.label);
  ok(
    labels.length >= 3 &&
      labels.includes('Clients') &&
      labels.includes('Atelier Durand') &&
      labels.includes('Ajouter une note') &&
      labels.every((l) => !/[#>{}]|:has\(/.test(l)),
    `un repère par clic, aux libellés lisibles (${JSON.stringify(labels)})`,
  );
  // L'écran de revue lit la vidéo enregistrée
  const played = await review
    .locator('video')
    .first()
    .evaluate(
      (el) =>
        new Promise((res) => {
          const done = () => res({ w: el.videoWidth, h: el.videoHeight, d: el.duration });
          if (el.readyState >= 1) return done();
          el.addEventListener('loadedmetadata', done, { once: true });
          el.addEventListener('error', () => res(null), { once: true });
        }),
    )
    .catch(() => null);
  // VIDEO-ZOOM-01 §4 : la vidéo a la taille de l'onglet (fenêtre de 1 280 × 800), sans bande
  ok(
    !!played && played.w === 1280 && played.h === 800,
    `la revue affiche la vidéo, à la taille de l’onglet (${JSON.stringify(played)})`,
  );
  if (process.env.SHOTS_DIR)
    await review.screenshot({ path: `${process.env.SHOTS_DIR}/banc-video-revue.png` });
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
