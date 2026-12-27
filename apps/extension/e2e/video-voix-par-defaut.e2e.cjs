/**
 * 0.4.25 : la première vidéo d'un nouveau profil est enregistrée AVEC la voix (la carte du mode dit « L'onglet
 * filmé, avec votre voix »), sans que la personne ait touché à un réglage.
 * Spec docs/ux/specs/extension-0425-nouvel-utilisateur.md, P1-1.
 *  1. Nouveau profil : l'interrupteur « Micro » de la vue Vidéo est activé ; au-dessus du bouton, une ligne
 *     prévient que Chrome va demander le micro. Micro coupé par la personne : plus de ligne, choix mémorisé.
 *  2. « Démarrer l'enregistrement » (vrai bouton du popup) : la page d'autorisation demande le micro ; accordé,
 *     la vidéo démarre seule ; à la fin, « Vérifier la vidéo » ne dit pas « Sans voix ».
 *  3. Chrome refuse à la demande : la vidéo démarre quand même, sans voix ; le popup le dit pendant la capture.
 *  4. Micro bloqué par Chrome : la vue Vidéo le dit AVANT le départ, avec « Autoriser le micro » ; la vidéo part
 *     sans page d'autorisation ; « Vérifier la vidéo » montre la pastille « Sans voix » et sa phrase. Le réglage
 *     « Micro » reste allumé.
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
      await popup
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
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

  const ligne = async () => ({
    vue: await popup.locator('#mv-mic').isVisible(),
    texte: sp(
      await popup
        .locator('#mv-mic-t')
        .innerText()
        .catch(() => ''),
    ),
    lien: await popup.locator('#mv-mic-allow').isVisible(),
  });
  const reglage = () => popup.evaluate(() => chrome.storage.local.get('fd.mic').then((r) => r['fd.mic']));
  const ASK = 'Au démarrage, Chrome va vous demander l’accès au micro. Acceptez pour enregistrer votre voix.';
  const BLOQUE = 'Chrome bloque le micro pour TutoClick : la vidéo sera sans voix.';

  // ----- 1. Nouveau profil : micro activé sans rien toucher, et Chrome va le demander -----
  // Nouveau profil : Chrome n'a encore rien accordé à l'extension (« à demander »)
  await perm('prompt');
  await vueVideo();
  ok(
    (await popup.locator('#mic').getAttribute('aria-checked')) === 'true' && (await reglage()) === undefined,
    'nouveau profil : « Micro » est activé dans la vue Vidéo, sans réglage enregistré',
  );
  const l1 = await ligne();
  ok(
    l1.vue && l1.texte === ASK && !l1.lien,
    `avant la première demande : la ligne au-dessus du bouton prévient (${JSON.stringify(l1)})`,
  );
  await popup.click('#mic');
  const l1b = await ligne();
  ok(
    !l1b.vue && (await reglage()) === false,
    `micro coupé par la personne : plus de ligne, choix mémorisé (${JSON.stringify(l1b)})`,
  );
  await vueVideo();
  ok(
    (await popup.locator('#mic').getAttribute('aria-checked')) === 'false' && !(await ligne()).vue,
    'popup rouvert : le micro reste coupé',
  );
  await popup.click('#mic');
  ok((await reglage()) === true && (await ligne()).vue, 'micro rallumé : la ligne revient, choix mémorisé');

  // ----- 2. Première vidéo : le micro est demandé, accordé, la vidéo a la voix -----
  let accesP = ctx.waitForEvent('page', (p) => p.url().includes('/permissions.html'), { timeout: 15000 });
  await popup.click('#mv-start');
  let acces = await accesP.catch(() => null);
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
    (await vr1.locator('#novoice').isHidden()) &&
      (await vr1.locator('#novoice-text').isHidden()) &&
      !/Sans voix|pas de voix/.test(await vr1.locator('main').innerText()),
    '« Vérifier la vidéo » : aucune mention « Sans voix »',
  );
  await jeter(vr1);
  await vueVideo();
  ok(!(await ligne()).vue, 'micro déjà accordé : plus aucune ligne au-dessus du bouton');

  // ----- 3. Chrome refuse à la demande : la vidéo démarre quand même, sans voix -----
  await perm('prompt');
  await vueVideo();
  accesP = ctx.waitForEvent('page', (p) => p.url().includes('/permissions.html'), { timeout: 15000 });
  await popup.click('#mv-start');
  acces = await accesP.catch(() => null);
  if (acces) {
    await acces.waitForSelector('#allow:not([hidden])');
    // La personne répond « Bloquer » : Chrome refuse, et la page redemande au clic sur « Autoriser »
    await perm('denied');
    await acces.click('#allow').catch(() => undefined);
    if (!acces.isClosed()) await acces.waitForEvent('close', { timeout: 15000 }).catch(() => undefined);
  }
  const parti = await until(async () => (await status())?.recording === true, 15000);
  const st3 = await status();
  ok(
    !!acces && acces.isClosed() && parti && st3?.micDenied === true && st3?.micOn === false,
    `refus de Chrome : la page se ferme et la vidéo démarre sans voix (${JSON.stringify({ parti, micDenied: st3?.micDenied, micOn: st3?.micOn })})`,
  );
  await popup.goto(`${origin}/popup.html`);
  await popup.waitForSelector('#recording:not([hidden])');
  ok(
    (await popup.locator('#rec-mic').isVisible()) &&
      sp(await popup.locator('#rec-mic').innerText()) ===
        'Chrome n’a pas donné l’accès au micro : la vidéo est enregistrée sans voix.',
    `popup, capture en cours : la ligne dit que la vidéo est sans voix (${sp(
      await popup
        .locator('#rec-mic')
        .innerText()
        .catch(() => ''),
    )})`,
  );
  const vr3 = await filmer();
  const v3 = await voix(vr3);
  ok(
    v3?.hasVoice === false && (await reglage()) === true,
    `refus de Chrome : vidéo sans voix, le réglage « Micro » reste allumé (${JSON.stringify(v3)}, réglage ${await reglage()})`,
  );
  await jeter(vr3);

  // ----- 4. Micro bloqué par Chrome : dit avant le départ, la vidéo part sans voix -----
  await vueVideo();
  const l4 = await ligne();
  ok(
    (await popup.locator('#mic').getAttribute('aria-checked')) === 'true' &&
      l4.vue &&
      l4.texte === BLOQUE &&
      l4.lien &&
      sp(await popup.locator('#mv-mic-allow').innerText()) === 'Autoriser le micro',
    `micro bloqué : la vue Vidéo le dit avant le départ, avec « Autoriser le micro » (${JSON.stringify(l4)})`,
  );
  const pages = ctx.pages().length;
  await popup.click('#mv-start');
  const vr4 = await filmer();
  const v4 = await voix(vr4);
  ok(
    v4?.hasVoice === false &&
      !ctx.pages().some((p) => p.url().includes('/permissions.html')) &&
      ctx.pages().length === pages + 1,
    `micro bloqué : la vidéo part quand même, sans page d’autorisation (${JSON.stringify(v4)})`,
  );
  ok(
    (await vr4.locator('#novoice').isVisible()) &&
      sp(await vr4.locator('#novoice').innerText()) === 'Sans voix' &&
      (await vr4.locator('#novoice svg').count()) === 1 &&
      sp(await vr4.locator('#novoice-text').innerText()) ===
        'Cette vidéo n’a pas de voix. Vous pourrez ajouter une voix off dans l’éditeur.' &&
      (await vr4.locator('#send').isEnabled()),
    `« Vérifier la vidéo » : pastille « Sans voix » et sa phrase, l’envoi reste possible (${sp(await vr4.locator('#novoice-text').innerText())})`,
  );
  await jeter(vr4);
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
