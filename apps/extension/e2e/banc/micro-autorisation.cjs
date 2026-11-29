/**
 * P0 du client : vidéo avec micro ou webcam, « ni son ni caméra ». Le document hors écran ne peut pas
 * afficher la demande d'autorisation de Chrome. Extension construite (WXT_E2E=1) et chargée, faux
 * périphériques de Chrome ; les autorisations de l'origine de l'extension sont posées par CDP, comme les
 * réponses d'une personne. Plan de recette de l'UX (docs/ux/recettes/p0-micro-webcam-capture-video).
 *  1. autorisation non encore donnée : rien n'est enregistré, la page « Autoriser le micro » s'ouvre
 *     (focus sur « Autoriser ») ; demande fermée : « Le micro est bloqué », comment faire, « Continuer
 *     sans le micro », « Réessayer » ; une seule page à la fois ;
 *  2. accordée dans Chrome : la page le voit sans recharger, la capture démarre AVEC le micro, sans
 *     second clic, et la page se ferme ; déjà accordée : capture directe, sans page ;
 *  3. refusée : message clair dans la popup, et la page s'ouvre sur le refus ;
 *  4. webcam : « Autoriser la webcam » seulement (micro déjà accordé), capture avec la webcam ;
 *  5. refus partiel : micro accordé, webcam refusée : seule la webcam est signalée, « Continuer sans la
 *     webcam » enregistre avec le micro ;
 *  6. accès perdu pendant l'enregistrement : la barre le dit, avec « Autoriser », et l'enregistrement
 *     continue ; le lien ouvre la page ;
 *  7. page à 390 px : pas de défilement horizontal, boutons en pleine largeur, cibles de 44 px.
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
const sp = (t) => (t ?? '').replace(/\s+/g, ' ').trim();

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
  const permPages = () => ctx.pages().filter((p) => p.url().includes('/permissions.html'));
  const pageOpened = () =>
    ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/permissions.html'), timeout: 8000 });
  const failed = (p) => until(async () => !(await p.locator('#alert').isHidden()), 8000);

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
      sp(await perm1.locator('#intro').innerText()) ===
        'Chrome va vous demander l’accès. Il ne sert que pendant vos enregistrements vidéo : votre voix, et l’image de la webcam dans un coin.' &&
      (await perm1.locator('#devs li').count()) === 1 &&
      (await perm1.locator('#devs li svg[data-icon=mic]').count()) === 1,
    `page « Autoriser le micro » dans un onglet, une ligne Micro avec son icône (${perm1.url().replace(origin, '')})`,
  );
  await failed(perm1);
  const a1 = sp(await perm1.locator('#alert').innerText());
  ok(
    /^Le micro est bloqué Cliquez sur l’icône à gauche de l’adresse de cette page, mettez Micro sur « Autoriser », puis revenez ici\.$/.test(
      a1,
    ) &&
      (await perm1.getByRole('button', { name: 'Continuer sans le micro' }).isVisible()) &&
      (await perm1.getByRole('button', { name: 'Réessayer' }).isVisible()) &&
      (await perm1.getByRole('button', { name: 'Autoriser' }).isHidden()),
    `demande fermée : « Le micro est bloqué », comment faire, « Continuer sans le micro », « Réessayer » (${a1.slice(0, 60)})`,
  );
  if (SHOTS) await perm1.screenshot({ path: `${SHOTS}/autorisation-micro-bloque.png` });
  // Une seule page à la fois : un second Démarrer la ramène au premier plan
  await start({ mic: true, webcam: false });
  await popup.waitForTimeout(800);
  ok(permPages().length === 1, `un second Démarrer ne rouvre pas de page (${permPages().length} ouverte)`);
  const perm1b = permPages()[0];
  await failed(perm1b);

  // ===== 2. Accordée dans Chrome : la page le voit sans recharger, la capture démarre =====
  const closed = perm1b.waitForEvent('close', { timeout: 10000 });
  await perm('microphone', 'granted');
  ok(
    await until(async () => (await status()).recording === true),
    'accordée dans Chrome : la capture démarre sans second clic',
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
  let ouverte = false;
  const guet = (p) => p.url().includes('/permissions.html') && (ouverte = true);
  ctx.on('page', guet);
  await start({ mic: true, webcam: false });
  ok(
    (await until(async () => (await status()).recording === true)) &&
      (await status()).micOn === true &&
      !ouverte,
    'déjà accordée : capture directe avec le micro, sans page',
  );
  ctx.off('page', guet);

  // ===== 6. Accès perdu pendant l'enregistrement =====
  await page.bringToFront();
  // Autorisation retirée dans Chrome : le document hors écran voit la piste du micro finir et prévient le
  // service. Le faux micro ne s'arrête pas quand CDP retire l'autorisation : on envoie ce même message.
  await perm('microphone', 'denied');
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:media-lost', kind: 'mic' }));
  const bar = page.locator('[data-fd-ui]').first();
  const lost = await until(
    () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-fd-ui]')].some((h) => {
          const a = h.shadowRoot?.querySelector('.alert');
          return a && !a.hidden && /Le micro n’est pas autorisé/.test(a.textContent);
        }),
      ),
    8000,
  );
  const sLost = await status();
  ok(
    lost && sLost.recording === true,
    `accès perdu en cours de route : la barre le dit, l’enregistrement continue (${sLost.recording})`,
  );
  if (lost) {
    const p6 = pageOpened();
    await page.evaluate(() => {
      for (const h of document.querySelectorAll('[data-fd-ui]'))
        h.shadowRoot?.querySelector('.alert-allow')?.click();
    });
    const perm6 = await p6.catch(() => null);
    ok(!!perm6 && /later=1/.test(perm6.url()), 'lien « Autoriser » de la barre : la page s’ouvre');
    await perm6?.close();
  } else ok(false, 'lien « Autoriser » de la barre : la page s’ouvre');
  void bar;
  await cancel();

  // ===== 3. Refusée : message clair dans la popup, la page s'ouvre sur le refus =====
  const p3 = pageOpened();
  const r3 = await start({ mic: true, webcam: false });
  const perm3 = await p3;
  ok(
    !(await status()).recording &&
      /^Micro bloqué\s?: autorisez-le pour TutoClick dans Chrome\.$/.test(r3?.lastError ?? ''),
    `refusée : pas d’enregistrement muet, « ${r3?.lastError} » dans la popup`,
  );
  await failed(perm3);
  ok(
    /Le micro est bloqué/.test(await perm3.locator('#alert').innerText()),
    'refusée : la page dit ce qui est bloqué',
  );
  await perm3.close();

  // ===== 4. Webcam : même traitement =====
  await perm('microphone', 'granted');
  const p4 = pageOpened();
  const r4 = await start({ mic: true, webcam: true });
  const perm4 = await p4;
  await perm4.getByRole('heading').waitFor();
  ok(
    r4?.accessAsked === true &&
      /mic=0&camera=1/.test(perm4.url()) &&
      (await perm4.getByRole('heading').innerText()) === 'Autoriser la webcam' &&
      (await perm4.locator('#devs li svg[data-icon=video]').count()) === 1,
    'webcam non encore autorisée : « Autoriser la webcam » seulement (le micro est déjà accordé)',
  );
  await failed(perm4);
  ok(
    /La webcam est bloquée/.test(await perm4.locator('#alert').innerText()),
    'webcam : message clair sur la page',
  );
  await perm('camera', 'granted');
  ok(await until(async () => (await status()).recording === true), 'webcam accordée : la capture démarre');
  const s4 = await status();
  ok(s4.micOn === true && !s4.camDenied, `capture avec micro et webcam (camDenied ${s4.camDenied})`);
  await cancel();

  // ===== 5. Refus partiel : micro accordé, webcam refusée =====
  await perm('camera', 'denied');
  const p5 = pageOpened();
  const r5 = await start({ mic: true, webcam: true });
  const perm5 = await p5;
  await failed(perm5);
  ok(
    /^Webcam bloquée/.test(r5?.lastError ?? '') &&
      (await perm5.locator('#devs li').count()) === 1 &&
      /La webcam est bloquée/.test(await perm5.locator('#alert').innerText()) &&
      !/micro/i.test(await perm5.locator('#alert').innerText()),
    'refus partiel : seule la webcam est signalée',
  );
  if (SHOTS) await perm5.screenshot({ path: `${SHOTS}/autorisation-webcam-bloquee.png` });
  await perm5.getByRole('button', { name: 'Continuer sans la webcam' }).click();
  ok(
    await until(async () => (await status()).recording === true),
    '« Continuer sans la webcam » : la capture démarre',
  );
  const s5 = await status();
  const pref = await popup.evaluate(async () => (await chrome.storage.local.get('fd.webcam'))['fd.webcam']);
  ok(
    s5.micOn === true && pref === false,
    `avec le micro, sans la webcam ; le popup le retient (micOn ${s5.micOn})`,
  );
  await cancel();

  // ===== 7. Page à 390 px =====
  await perm('microphone', 'prompt');
  await perm('camera', 'prompt');
  const p7 = pageOpened();
  await start({ mic: true, webcam: true });
  const perm7 = await p7;
  await perm7.setViewportSize({ width: 390, height: 844 });
  await failed(perm7);
  const m7 = await perm7.evaluate(() => {
    const bs = [...document.querySelectorAll('.perm-acts .bt')].filter((b) => !b.hidden);
    const card = document.querySelector('.perm').getBoundingClientRect();
    return {
      over: document.documentElement.scrollWidth - window.innerWidth,
      full: bs.every(
        (b) => Math.abs(b.getBoundingClientRect().width - bs[0].getBoundingClientRect().width) < 1,
      ),
      h: Math.min(...bs.map((b) => b.getBoundingClientRect().height)),
      stacked: bs.length > 1 && bs[1].getBoundingClientRect().top > bs[0].getBoundingClientRect().bottom,
      w: Math.round(card.width),
    };
  });
  ok(
    m7.over <= 0 && m7.full && m7.stacked && m7.h >= 44,
    `390 px : pas de défilement, boutons empilés en pleine largeur, 44 px (${JSON.stringify(m7)})`,
  );
  ok(
    (await perm7.getByRole('heading').innerText()) === 'Autoriser le micro et la webcam' &&
      (await perm7.getByRole('button', { name: 'Continuer sans les deux' }).isVisible()),
    'micro et webcam : titre et « Continuer sans les deux »',
  );
  if (SHOTS) await perm7.screenshot({ path: `${SHOTS}/autorisation-390.png`, fullPage: true });

  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
