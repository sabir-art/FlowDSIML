/**
 * 0.4.25 : la première vidéo d'un nouveau profil est enregistrée AVEC la voix (la carte du mode dit « L'onglet
 * filmé, avec votre voix »), sans que la personne ait touché à un réglage.
 *  1. Nouveau profil : l'interrupteur « Micro » de la vue Vidéo est activé.
 *  2. « Démarrer l'enregistrement » (vrai bouton du popup) : la page d'autorisation demande le micro ; accordé,
 *     la vidéo démarre seule ; à la fin, « Vérifier la vidéo » ne dit pas « Sans voix ».
 *  3. Micro bloqué par Chrome : la vue Vidéo le dit AVANT le départ ; la vidéo part quand même, sans page
 *     d'autorisation ni erreur, et « Vérifier la vidéo » dit « Sans voix ».
 * Le flux de l'onglet est le faux flux des tests (un Chromium sans écran ne filme pas d'onglet) : seul
 * `tabCapture.getMediaStreamId` est remplacé dans le popup ; le micro est le faux micro de Chromium.
 * Usage : node e2e/video-voix-par-defaut.e2e.cjs   (build WXT_E2E=1, faux Supabase lancé)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const MOCK = 'http://localhost:54400';
const ext = path.resolve(__dirname, '../.output/chrome-mv3');
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const until = async (fn, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};
/** Texte comparé sans tenir compte du type d'espace (insécable, fine). */
const sp = (t) => (t ?? '').replace(/\s+/g, ' ').trim();

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-voix-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    // Faux micro de Chromium ; l'accord ou le refus de Chrome est posé par l'outil de test
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const origin = `chrome-extension://${extId}`;
  const page = await ctx.newPage();
  await page.goto(`${MOCK}/page`);
  const popup = await ctx.newPage();
  const cdp = await ctx.newCDPSession(popup);
  const perm = (setting) =>
    cdp.send('Browser.setPermission', { permission: { name: 'microphone' }, setting, origin });
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  /** Popup ouvert sur l'onglet du site, vue Vidéo ; le flux de l'onglet est celui des tests. */
  const vueVideo = async () => {
    await page.bringToFront();
    await popup.goto(`${origin}/popup.html`);
    if (await popup.locator('#login:not([hidden])').count()) {
      await popup.fill('#email', 'a@b.c');
      await popup.fill('#password', 'x');
      await popup.click('button[form=login]');
    }
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForSelector('#modes .mode');
    await popup.evaluate(() => {
      chrome.tabCapture.getMediaStreamId = async () => 'fd-e2e-faux-flux';
    });
    await popup.click('#modes [data-mode="video"]');
    await popup.waitForSelector('#mv-start', { state: 'visible' });
  };
  /** Enregistre 3 s puis termine ; rend la page « Vérifier la vidéo ». */
  const filmer = async () => {
    const parti = await until(
      async () => (await status())?.recording === true && !(await status())?.countdown,
      20000,
    );
    if (!parti) console.log(`# pas d’enregistrement : ${JSON.stringify(await status()).slice(0, 300)}`);
    await page.bringToFront();
    await page.waitForTimeout(3000);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/video-review.html'), {
      timeout: 30000,
    });
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:video-stop' }).catch(() => undefined));
    const vr = await reviewP;
    await vr.waitForSelector('#send:not([disabled])', { timeout: 30000 });
    return vr;
  };
  const voix = (vr) =>
    vr.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open('fd-video', 1);
          r.onsuccess = () => {
            const g = r.result.transaction('video').objectStore('video').get('current');
            g.onsuccess = () =>
              res(g.result ? { hasVoice: g.result.hasVoice, micDenied: g.result.micDenied } : null);
          };
        }),
    );
  const jeter = async (vr) => {
    await vr.click('#delete');
    await vr.click('#confirm-yes');
    await vr.waitForEvent('close', { timeout: 10000 }).catch(() => undefined);
  };

  // ----- 1. Nouveau profil : micro activé sans rien toucher -----
  // Nouveau profil : Chrome n'a encore rien accordé à l'extension (« à demander »)
  await perm('prompt');
  await vueVideo();
  ok(
    (await popup.locator('#mic').getAttribute('aria-checked')) === 'true' &&
      (await popup.evaluate(() => chrome.storage.local.get('fd.mic').then((r) => r['fd.mic']))) === undefined,
    'nouveau profil : « Micro » est activé dans la vue Vidéo, sans réglage enregistré',
  );
  ok(
    sp(await popup.locator('#mic-h').innerText()) === 'Se coupe aussi dans la barre.' &&
      !(await popup.locator('#mic-h.is-warn').count()),
    `micro pas encore demandé : aide habituelle (${sp(await popup.locator('#mic-h').innerText())})`,
  );

  // ----- 2. Première vidéo : le micro est demandé, accordé, la vidéo a la voix -----
  const accesP = ctx.waitForEvent('page', (p) => p.url().includes('/permissions.html'), { timeout: 15000 });
  await popup.click('#mv-start');
  const acces = await accesP.catch(() => null);
  ok(
    !!acces && /mic=1/.test(acces.url()) && /camera=0/.test(acces.url()),
    `premier démarrage : la page d’autorisation demande le micro, et lui seul (${acces ? acces.url().split('/').pop() : 'aucune page'})`,
  );
  // La personne répond « Autoriser » à la demande de Chrome (ici : accord donné par l'outil de test, un Chromium
  // sans écran n'affiche pas la demande) ; la page le voit, la vidéo repart seule et la page se ferme
  if (acces) {
    await acces.waitForSelector('#allow:not([hidden])');
    await perm('granted');
    if (!acces.isClosed()) await acces.waitForEvent('close', { timeout: 15000 }).catch(() => undefined);
    ok(acces.isClosed(), 'micro accordé : la page d’autorisation se ferme seule');
  }
  const vr1 = await filmer();
  const v1 = await voix(vr1);
  ok(
    v1?.hasVoice === true && v1?.micDenied === false,
    `micro autorisé : la vidéo démarre seule et la voix est enregistrée (${JSON.stringify(v1)})`,
  );
  ok(
    (await vr1.locator('#facts').isHidden()) && !/Sans voix/.test(await vr1.locator('main').innerText()),
    '« Vérifier la vidéo » : aucune mention « Sans voix »',
  );
  await jeter(vr1);

  // ----- 3. Micro bloqué par Chrome : dit avant le départ, la vidéo part sans voix -----
  await perm('denied');
  await vueVideo();
  ok(
    (await popup.locator('#mic').getAttribute('aria-checked')) === 'true' &&
      sp(await popup.locator('#mic-h').innerText()) ===
        'Micro bloqué par Chrome : la vidéo sera enregistrée sans votre voix.' &&
      (await popup.locator('#mic-h.is-warn').count()) === 1,
    `micro bloqué : la vue Vidéo le dit avant le départ (${sp(await popup.locator('#mic-h').innerText())})`,
  );
  const pages = ctx.pages().length;
  await popup.click('#mv-start');
  const vr2 = await filmer();
  const v2 = await voix(vr2);
  ok(
    v2?.hasVoice === false &&
      !ctx.pages().some((p) => p.url().includes('/permissions.html')) &&
      ctx.pages().length === pages + 1,
    `micro bloqué : la vidéo part quand même, sans page d’autorisation (${JSON.stringify(v2)})`,
  );
  ok(
    (await vr2.locator('#facts').isVisible()) &&
      sp(await vr2.locator('#facts').innerText()) === 'Sans voix : le micro n’a pas été enregistré.',
    `« Vérifier la vidéo » dit « Sans voix » (${sp(await vr2.locator('#facts').innerText())})`,
  );
  await jeter(vr2);
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
