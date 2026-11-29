/**
 * P0 du client : vidéo avec micro ou webcam, « ni son ni caméra ». Le document hors écran ne peut pas
 * afficher la demande d'autorisation de Chrome. Extension construite (WXT_E2E=1) et chargée, faux
 * périphériques de Chrome ; les autorisations de l'origine de l'extension sont posées par CDP, comme les
 * réponses d'une personne.
 *  1. autorisation non encore donnée : rien n'est enregistré, la page « Autoriser le micro » s'ouvre ;
 *  2. accordée sur cette page : la capture attendue démarre, AVEC le micro, et la page se ferme ;
 *  3. refusée : message clair dans la popup (« Micro bloqué : autorisez-le pour TutoClick dans Chrome. »),
 *     et sur la page, avec comment faire et « Continuer sans micro ni caméra » ;
 *  4. webcam : même traitement (« Autoriser la caméra »), capture avec la webcam ;
 *  5. continuer sans : la capture démarre sans micro.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/micro-autorisation.cjs [SHOTS_DIR=…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BANC = 'http://localhost:54410';
const SHOTS = process.env.SHOTS_DIR;
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';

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

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-micro-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    // Faux micro et fausse caméra ; PAS de réponse automatique aux demandes d'autorisation
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--use-fake-device-for-media-stream',
    ],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const origin = `chrome-extension://${extId}`;
  const page = await ctx.newPage();
  await page.goto(`${BANC}/app`);
  await page.getByRole('heading', { name: 'Accueil' }).waitFor();
  const popup = await ctx.newPage();
  await popup.goto(`${origin}/popup.html`);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/*' }))[0].id, BANC);
  const cdp = await ctx.newCDPSession(popup);
  const perm = (name, setting) =>
    cdp.send('Browser.setPermission', { permission: { name }, setting, origin });
  const state = (name) =>
    popup.evaluate(async (n) => (await navigator.permissions.query({ name: n })).state, name);
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const start = (o) =>
    popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Banc, vidéo avec micro',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          mic: a.mic,
          webcam: a.webcam,
        }),
      { WS, tabId, ...o },
    );
  const cancel = async () => {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await until(async () => !(await status()).recording, 8000);
  };
  const pageOpened = () =>
    ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/permissions.html') });

  // ===== 1. Autorisation non encore donnée =====
  ok(
    (await state('microphone')) === 'prompt',
    `micro : autorisation non encore donnée (${await state('microphone')})`,
  );
  const p1 = pageOpened();
  const r1 = await start({ mic: true, webcam: false });
  const perm1 = await p1;
  await perm1.getByRole('heading').waitFor();
  ok(
    r1?.accessAsked === true && r1?.recording !== true && !(await status()).recording,
    'non encore donnée : rien n’est enregistré, la capture attend l’autorisation',
  );
  ok(
    /mic=1&camera=0/.test(perm1.url()) &&
      (await perm1.getByRole('heading').innerText()) === 'Autoriser le micro' &&
      /seulement pendant une capture vidéo que vous lancez/.test(await perm1.locator('#intro').innerText()),
    `page « Autoriser le micro » ouverte dans un onglet (${perm1.url().replace(origin, '')})`,
  );
  // Sans réponse automatique, la demande de Chrome est fermée : la page le dit, pas d'échec silencieux
  await until(async () => !(await perm1.locator('#alert').isHidden()), 6000);
  const alerte = (await perm1.locator('#alert').isVisible()) ? await perm1.locator('#alert').innerText() : '';
  ok(
    /Micro bloqué\s?: autorisez-le pour TutoClick dans Chrome\./.test(alerte) &&
      /Paramètres des sites/.test(alerte) &&
      (await perm1.getByRole('button', { name: 'Continuer sans micro ni caméra' }).isVisible()),
    `demande fermée ou refusée : message clair, comment faire, « Continuer sans » (${alerte.replace(/\s+/g, ' ').slice(0, 90)})`,
  );
  if (SHOTS) await perm1.screenshot({ path: `${SHOTS}/autorisation-micro-bloque.png` });

  // ===== 2. Accordée : la capture repart avec le micro, la page se ferme =====
  await perm('microphone', 'granted');
  const closed = perm1.waitForEvent('close');
  await perm1.getByRole('button', { name: 'Autoriser' }).click();
  ok(
    await until(async () => (await status()).recording === true),
    'autorisé sur la page : la capture attendue démarre',
  );
  const s2 = await status();
  ok(
    s2.micOn === true && !s2.micDenied,
    `l’enregistrement a le micro (micOn ${s2.micOn}, micDenied ${s2.micDenied})`,
  );
  ok(
    await closed.then(
      () => true,
      () => false,
    ),
    'la page d’autorisation se ferme',
  );
  await cancel();

  // Accordé dès le départ : aucune page, la capture démarre directement avec le micro
  let ouverte = false;
  const guet = (p) => p.url().includes('/permissions.html') && (ouverte = true);
  ctx.on('page', guet);
  await start({ mic: true, webcam: false });
  ok(
    (await until(async () => (await status()).recording === true)) &&
      (await status()).micOn === true &&
      !ouverte,
    'déjà accordé : capture directe avec le micro, sans page',
  );
  ctx.off('page', guet);
  await cancel();

  // ===== 3. Refusée : message clair dans la popup =====
  await perm('microphone', 'denied');
  const r3 = await start({ mic: true, webcam: false });
  ok(
    !(await status()).recording &&
      /^Micro bloqué\s?: autorisez-le pour TutoClick dans Chrome\.$/.test(r3?.lastError ?? ''),
    `refusée : pas d’enregistrement muet, « ${r3?.lastError} » dans la popup`,
  );

  // ===== 4. Webcam : même traitement =====
  await perm('microphone', 'granted');
  const p4 = pageOpened();
  const r4 = await start({ mic: true, webcam: true });
  const perm4 = await p4;
  await perm4.getByRole('heading').waitFor();
  ok(
    r4?.accessAsked === true &&
      /mic=0&camera=1/.test(perm4.url()) &&
      (await perm4.getByRole('heading').innerText()) === 'Autoriser la caméra',
    'webcam non encore autorisée : « Autoriser la caméra » seulement (le micro est déjà accordé)',
  );
  await until(async () => !(await perm4.locator('#alert').isHidden()), 6000);
  ok(
    /Caméra bloquée\s?: autorisez-la pour TutoClick dans Chrome\./.test(
      await perm4.locator('#alert').innerText(),
    ),
    'caméra : message clair sur la page',
  );
  await perm('camera', 'granted');
  await perm4.getByRole('button', { name: 'Autoriser' }).click();
  ok(await until(async () => (await status()).recording === true), 'caméra autorisée : la capture démarre');
  const s4 = await status();
  ok(s4.micOn === true && !s4.camDenied, `capture avec micro et webcam (camDenied ${s4.camDenied})`);
  await cancel();

  // ===== 5. Continuer sans micro ni caméra =====
  await perm('microphone', 'prompt');
  const p5 = pageOpened();
  await start({ mic: true, webcam: false });
  const perm5 = await p5;
  await perm5.getByRole('button', { name: 'Continuer sans micro ni caméra' }).waitFor({ timeout: 8000 });
  if (SHOTS) await perm5.screenshot({ path: `${SHOTS}/autorisation-continuer-sans.png` });
  await perm5.getByRole('button', { name: 'Continuer sans micro ni caméra' }).click();
  ok(await until(async () => (await status()).recording === true), '« Continuer sans » : la capture démarre');
  ok(!(await status()).micOn, 'sans micro, comme choisi');
  await cancel();

  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
