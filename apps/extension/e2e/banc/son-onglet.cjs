/**
 * VIDEO-ZOOM-01 §2 : son de l'onglet, de bout en bout sur le banc, sans écran. Le faux flux d'onglet (build
 * WXT_E2E=1) porte une note continue : l'enregistrement, le mixage, le bouton « Son de l'onglet » de la barre et
 * l'enregistrement local (hasSound, piste son lisible) sont réellement exécutés. Deux enregistrements : son de
 * l'onglet activé, puis désactivé.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/son-onglet.cjs [SHOTS_DIR=…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BANC = 'http://localhost:54410';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const until = async (fn, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

/** Un enregistrement sur le faux flux, son de l'onglet activé ou non ; rend la barre et l'enregistrement local. */
async function record(tabAudio) {
  const tag = tabAudio ? 'son de l’onglet activé' : 'son de l’onglet désactivé';
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-banc-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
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
  await popup.evaluate(
    ([tabId, tabAudio]) =>
      chrome.runtime
        .sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Banc, son de l’onglet',
          tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          tabAudio,
        })
        .catch(() => null),
    [tabId, tabAudio],
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  ok(
    await until(async () => (await status())?.recording === true && !(await status())?.countdown, 15000),
    `${tag} : l’enregistrement démarre (après le compte à rebours)`,
  );
  const bar = () =>
    page.evaluate(() => {
      const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
        e.shadowRoot?.querySelector('.bar'),
      );
      const b = host?.shadowRoot?.querySelector('.tab-audio');
      return b
        ? {
            shown: b.getClientRects().length > 0,
            text: b.textContent.trim(),
            pressed: b.getAttribute('aria-pressed'),
            icon: b.querySelector('svg')?.getAttribute('class') ?? '',
            h: Math.round(b.getBoundingClientRect().height),
          }
        : null;
    });
  await until(async () => (await bar()) !== null, 5000);
  let btn = await bar();
  if (tabAudio) {
    ok(
      !!btn && btn.shown && btn.text === 'Son de l’onglet' && btn.pressed === 'true' && btn.h === 36,
      `barre : « Son de l’onglet » enfoncé, 36 px (${JSON.stringify(btn)})`,
    );
    if (process.env.SHOTS_DIR)
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/barre-son-onglet.png` });
    // Coupé puis rétabli depuis la barre (vrai clic : la barre se déplace au glisser)
    const click = () => page.locator('.tab-audio').click();
    await click();
    ok(
      await until(
        async () => (await bar())?.pressed === 'false' && (await status())?.tabAudioMuted === true,
        4000,
      ),
      'barre : « Son de l’onglet » coupé (aria-pressed faux)',
    );
    await click();
    ok(
      await until(async () => (await bar())?.pressed === 'true', 4000),
      'barre : « Son de l’onglet » rétabli',
    );
  } else {
    ok(!btn || !btn.shown, 'son de l’onglet désactivé : pas de bouton dans la barre');
  }
  // Deux secondes de son, puis fin
  await page.waitForTimeout(2500);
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
          g.onsuccess = async () => {
            const x = g.result;
            if (!x) return res(null);
            // La piste son se décode-t-elle, et sonne-t-elle ?
            let peak = -1;
            try {
              const a = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await x.blob.arrayBuffer());
              peak = Math.max(...a.getChannelData(0).map(Math.abs));
            } catch {
              peak = -1;
            }
            res({ hasSound: x.hasSound, hasVoice: x.hasVoice, octets: x.blob.size, peak });
          };
        };
      }),
  );
  await ctx.close();
  return v;
}

(async () => {
  const on = await record(true);
  ok(
    !!on && on.hasSound === true && on.hasVoice === false,
    `son de l’onglet : vidéo marquée avec son, sans voix (${JSON.stringify(on)})`,
  );
  ok(
    !!on && on.peak > 0.05,
    `son de l’onglet : piste son enregistrée et audible (crête ${on?.peak?.toFixed(3)})`,
  );
  const off = await record(false);
  ok(!!off && off.hasSound === false, `son de l’onglet désactivé : vidéo sans son (${JSON.stringify(off)})`);
  ok(!!off && off.peak <= 0, `son de l’onglet désactivé : aucune piste son (crête ${off?.peak})`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
