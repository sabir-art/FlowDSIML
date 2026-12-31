/**
 * P0 du client : vidéo avec micro ou webcam, « ni son ni caméra ». Le document hors écran ne peut pas
 * afficher la demande d'autorisation de Chrome. Extension construite (WXT_E2E=1) et chargée, faux
 * périphériques de Chrome ; les autorisations de l'origine de l'extension sont posées par CDP, comme les
 * réponses d'une personne. Plan de recette de l'UX (docs/ux/recettes/p0-micro-webcam-capture-video) et
 * textes de son rapport (d977a85).
 *  1. autorisation non encore donnée : rien n'est enregistré, la page « Autoriser le micro » s'ouvre
 *     (focus sur le titre) ; demande fermée sans réponse : ce n'est pas un refus, « Autoriser » la rouvre ;
 *     une seule page à la fois ;
 *  2. accordée dans Chrome (onchange) : la page le voit sans recharger, la capture démarre AVEC le micro,
 *     sans second clic, et la page se ferme ; déjà accordée : capture directe, sans page ;
 *  3. bloquée (0.4.25) : la vidéo part sans voix, sans page ; la barre le dit, avec « Débloquer », qui ouvre
 *     la page « Le micro est bloqué » : comment faire, « Ouvrir les réglages de Chrome », « Réessayer »,
 *     « Continuer sans le micro » ; débloquée dans Chrome : la page se ferme, la vidéo suivante a le micro ;
 *  4. webcam : « Autoriser la webcam » seulement (micro déjà accordé), capture avec la webcam ;
 *  5. refus partiel : micro accordé, webcam bloquée : seule la webcam est signalée, « Continuer sans la
 *     webcam » enregistre avec le micro ;
 *  6. accès perdu pendant l'enregistrement : la barre le dit, avec « Débloquer », et l'enregistrement
 *     continue ; le lien ouvre la page ;
 *  7. aucun micro, micro occupé : leur message, jamais « bloqué » ;
 *  8. page à 390 px et à 600 px : pas de défilement horizontal, boutons empilés en pleine largeur, 44 px.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/micro-autorisation.cjs [SHOTS_DIR=…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BANC = 'http://localhost:54410';
const SHOTS = process.env.SHOTS_DIR;
const SUFFIXE = process.env.THEME === 'dark' ? '-sombre' : '';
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
    // THEME=dark : les mêmes images en sombre (revue d'interface)
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
    // Faux micro et fausse caméra ; PAS de réponse automatique aux demandes d'autorisation
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--use-fake-device-for-media-stream',
    ],
  });
  // Demande fermée sans réponse : Chrome sans fenêtre transforme toute demande en refus (« denied »). Comme
  // une personne qui ferme la demande, getUserMedia échoue alors que Chrome dit toujours « à demander ».
  await ctx.addInitScript(() => {
    if (location.pathname !== '/permissions.html') return;
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (c) =>
      localStorage.getItem('e2e-fermee') === '1'
        ? Promise.reject(new DOMException('Permission dismissed', 'NotAllowedError'))
        : gum(c);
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
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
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
  const fermee = (on) => popup.evaluate((v) => localStorage.setItem('e2e-fermee', v ? '1' : '0'), on);
  const cancel = async () => {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await until(async () => !(await status()).recording, 8000);
  };
  const permPages = () => ctx.pages().filter((p) => p.url().includes('/permissions.html'));
  const pageOpened = () =>
    ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/permissions.html'), timeout: 8000 });
  /** La demande est terminée : refus, absence, occupé (alerte) ou demande fermée (message). */
  // Lu sur l'attribut que pose la page, pas sur le rendu : tant que les styles arrivent, l'alerte masquée paraît visible
  const alerte = async (p, ms) => {
    const dite = await until(() => p.locator('#alert').evaluate((e) => !e.hidden), ms);
    // Puis l'affichage réel, une fois les styles arrivés : une feuille de style ne doit pas cacher l'alerte
    await p.waitForLoadState('load');
    const vue = await p
      .locator('#alert')
      .evaluate((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible');
    ok(
      dite && vue,
      `page d’autorisation : l’alerte est posée et réellement affichée (posée : ${dite}, affichée : ${vue})`,
    );
    return dite && vue;
  };
  const failed = (p) => alerte(p, 8000);
  const dismissed = (p) =>
    until(async () => /La demande de Chrome a été fermée/.test(await p.locator('#status').innerText()), 8000);
  const visibles = (p) =>
    p.evaluate(() =>
      [...document.querySelectorAll('.perm-acts .bt')].filter((b) => !b.hidden).map((b) => b.textContent),
    );

  // ===== 1. Autorisation non encore donnée =====
  ok(
    (await state('microphone')) === 'prompt',
    `micro : autorisation non encore donnée (${await state('microphone')})`,
  );
  await fermee(true);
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
        'Chrome va vous demander si TutoClick peut utiliser votre micro. Il ne sert que pendant les vidéos que vous lancez.' &&
      (await perm1.locator('#devs li').count()) === 1 &&
      (await perm1.locator('#devs li svg[data-icon=mic]').count()) === 1 &&
      (await until(async () => (await perm1.evaluate(() => document.activeElement?.id)) === 'h1', 3000)),
    `page « Autoriser le micro » dans un onglet, une ligne Micro avec son icône, focus sur le titre (${perm1.url().replace(origin, '')})`,
  );
  // Sans fenêtre, Chrome ferme la demande sans réponse : l'état reste « à demander », jamais « bloqué »
  ok(
    await dismissed(perm1),
    'demande fermée : « La demande de Chrome a été fermée. Cliquez sur Autoriser pour la rouvrir. »',
  );
  const b1 = await visibles(perm1);
  ok(
    (await perm1.locator('#alert').isHidden()) &&
      (await perm1.getByRole('heading').innerText()) === 'Autoriser le micro' &&
      b1.join('|') === 'Autoriser|Continuer sans le micro',
    `demande fermée : pas « bloqué », « Autoriser » la rouvre, « Continuer sans le micro » (${b1.join(', ')})`,
  );
  if (SHOTS) await perm1.screenshot({ path: `${SHOTS}/autorisation-micro-fermee${SUFFIXE}.png` });
  // Une seule page à la fois : un second Démarrer la ramène au premier plan
  await start({ mic: true, webcam: false });
  await popup.waitForTimeout(800);
  ok(permPages().length === 1, `un second Démarrer ne rouvre pas de page (${permPages().length} ouverte)`);
  const perm1b = permPages()[0];
  await dismissed(perm1b);

  // ===== 2. Accordée dans Chrome : la page le voit sans recharger, la capture démarre =====
  const closed = perm1b.waitForEvent('close', { timeout: 10000 });
  await fermee(false);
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
  // Bouton Micro de la barre : coupe puis rétablit le micro (vrai clic ; après le compte à rebours)
  await until(async () => !(await status()).countdown, 6000);
  await page.bringToFront();
  const micBtn = page.locator('.bar .mic');
  await micBtn.waitFor();
  await micBtn.click();
  ok(
    await until(
      async () =>
        (await status()).micMuted === true && (await micBtn.getAttribute('aria-pressed')) === 'false',
      4000,
    ),
    'barre : Micro coupé (aria-pressed faux)',
  );
  await micBtn.click();
  ok(
    await until(
      async () =>
        (await status()).micMuted === false && (await micBtn.getAttribute('aria-pressed')) === 'true',
      4000,
    ),
    'barre : Micro rétabli',
  );
  // Le popup reprend le premier plan, comme avant ce contrôle (minuteries des sections suivantes)
  await popup.bringToFront();

  // ===== 6. Accès perdu pendant l'enregistrement =====
  await page.bringToFront();
  // Autorisation retirée dans Chrome : le document hors écran voit la piste du micro finir et prévient le
  // service. Le faux micro ne s'arrête pas quand CDP retire l'autorisation : on envoie ce même message.
  await perm('microphone', 'denied');
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:media-lost', kind: 'mic' }));
  const barre = () =>
    page.evaluate(() => {
      for (const h of document.querySelectorAll('[data-fd-ui]')) {
        const a = h.shadowRoot?.querySelector('.alert');
        if (a && !a.hidden)
          return {
            text: a.textContent,
            link: a.querySelector('.alert-allow')?.textContent,
            // Recette UX du lot 9 : la bulle d'erreur suit l'apparence et garde toujours son icône
            icon: !!a.querySelector(':scope > svg.lucide-circle-alert'),
            dark: matchMedia('(prefers-color-scheme: dark)').matches,
            bg: getComputedStyle(a).backgroundColor,
            fg: getComputedStyle(a).color,
            line: getComputedStyle(a).boxShadow,
          };
      }
      return null;
    });
  const lost = await until(
    async () => /Micro bloqué par Chrome\s?: la vidéo continue sans son\./.test((await barre())?.text),
    8000,
  );
  const sLost = await status();
  const b6 = await barre();
  ok(
    lost && sLost.recording === true && b6?.link === 'Débloquer',
    `accès perdu en cours de route : « ${sp(b6?.text)} », l’enregistrement continue (${sLost.recording})`,
  );
  ok(
    b6?.icon &&
      (b6.dark
        ? b6.bg === 'rgb(122, 31, 18)' && b6.fg === 'rgb(255, 255, 255)'
        : b6.bg === 'rgb(255, 255, 255)' &&
          b6.fg === 'rgb(29, 36, 51)' &&
          /rgb\(196, 43, 28\)/.test(b6.line)),
    `bulle d’erreur : icône circle-alert, et selon l’apparence fond blanc à contour rouge (clair) ou fond rouge (sombre) (${JSON.stringify({ icon: b6?.icon, dark: b6?.dark, bg: b6?.bg, fg: b6?.fg })})`,
  );
  // Même bulle en apparence sombre : fond rouge, texte blanc, l'icône reste
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(200);
  const b6d = await barre();
  await page.emulateMedia({ colorScheme: null });
  ok(
    b6d?.icon && b6d.dark && b6d.bg === 'rgb(122, 31, 18)' && b6d.fg === 'rgb(255, 255, 255)',
    `bulle d’erreur en sombre : fond rouge, texte blanc, icône (${JSON.stringify({ icon: b6d?.icon, dark: b6d?.dark, bg: b6d?.bg, fg: b6d?.fg })})`,
  );
  if (lost) {
    const p6 = pageOpened();
    await page.evaluate(() => {
      for (const h of document.querySelectorAll('[data-fd-ui]'))
        h.shadowRoot?.querySelector('.alert-allow')?.click();
    });
    const perm6 = await p6.catch(() => null);
    ok(!!perm6 && /later=1/.test(perm6.url()), 'lien « Débloquer » de la barre : la page s’ouvre');
    await perm6?.close();
  } else ok(false, 'lien « Débloquer » de la barre : la page s’ouvre');
  await cancel();

  // ===== 3. Bloquée : la vidéo part sans voix (0.4.25, spec extension-0425-nouvel-utilisateur, P1-1) =====
  // Aucune page d'autorisation au démarrage : Chrome ne redemanderait pas. La barre le dit, avec « Débloquer »,
  // qui ouvre la page « Le micro est bloqué » ; le réglage « Micro » de la personne ne change pas.
  const avant3 = permPages().length;
  const r3 = await start({ mic: true, webcam: false });
  const parti3 = await until(async () => (await status()).recording === true, 8000);
  const s3 = await status();
  ok(
    parti3 &&
      !r3?.lastError &&
      s3.micDenied === true &&
      s3.micOn === false &&
      permPages().length === avant3 &&
      (await popup.evaluate(() => chrome.storage.local.get('fd.mic').then((x) => x['fd.mic']))) !== false,
    `bloquée : la vidéo démarre sans voix, sans page d’autorisation, le réglage « Micro » est gardé (${JSON.stringify({ parti3, micDenied: s3.micDenied, micOn: s3.micOn, erreur: r3?.lastError ?? null })})`,
  );
  await page.bringToFront();
  const dit3 = await until(
    async () => /Micro bloqué par Chrome\s?: la vidéo continue sans son\./.test((await barre())?.text),
    8000,
  );
  ok(
    dit3 && (await barre())?.link === 'Débloquer',
    `bloquée : la barre le dit, avec « Débloquer » (${sp((await barre())?.text)})`,
  );
  const p3 = pageOpened();
  await page.evaluate(() => {
    for (const h of document.querySelectorAll('[data-fd-ui]'))
      h.shadowRoot?.querySelector('.alert-allow')?.click();
  });
  const perm3 = await p3;
  // Pendant un enregistrement, sur une machine chargée, Chrome met plus de 8 s à refuser la demande (CI du
  // 27/12 : la page était encore sur « Autoriser » quand le banc l'a lue) : on attend l'état « bloqué » lui-même
  await alerte(perm3, 30000);
  const b3 = await visibles(perm3);
  ok(
    (await perm3.getByRole('heading').innerText()) === 'Le micro est bloqué' &&
      sp(await perm3.locator('#intro').innerText()) ===
        'Chrome empêche TutoClick d’utiliser votre micro. Sans lui, la vidéo sera muette.' &&
      sp(await perm3.locator('#alert').innerText()) ===
        'Pour le débloquer : ouvrez les réglages, mettez Micro sur « Autoriser », puis revenez ici. La vidéo démarre dès que le micro est autorisé.' &&
      b3.join('|') === 'Ouvrir les réglages de Chrome|Réessayer|Continuer sans le micro' &&
      (await perm3.locator('#devs .st.is-ko').count()) === 1 &&
      // Revue du 31/12 (X3-04) : l'explication est sous son titre, pas dans une colonne à côté
      (await perm3.evaluate(
        () =>
          document.getElementById('alert-how').getBoundingClientRect().top >=
          document.getElementById('alert-t').getBoundingClientRect().bottom - 1,
      )) &&
      (await perm3.evaluate(() => document.activeElement?.id)) === 'h1',
    `« Débloquer » de la barre : page « Le micro est bloqué », comment faire, puis ${b3.join(', ')}`,
  );
  if (SHOTS) await perm3.screenshot({ path: `${SHOTS}/autorisation-micro-bloque${SUFFIXE}.png` });
  // « Ouvrir les réglages de Chrome » : la page des réglages de l'extension
  const reglages = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await perm3.getByRole('button', { name: 'Ouvrir les réglages de Chrome' }).click();
  const rg = await reglages;
  const rgUrl = rg
    ? await until(async () => rg.url().startsWith('chrome://settings'), 3000).then(() => rg.url())
    : '';
  ok(
    rgUrl === `chrome://settings/content/siteDetails?site=${encodeURIComponent(origin)}`,
    `« Ouvrir les réglages de Chrome » : réglages de TutoClick (${rgUrl})`,
  );
  await rg?.close().catch(() => {});
  // Débloqué dans Chrome : la page le voit (onchange) et se ferme ; la vidéo en cours continue
  await perm('microphone', 'granted');
  ok(
    (await until(async () => perm3.isClosed(), 8000)) && (await status()).recording === true,
    'débloqué dans Chrome : la page le voit et se ferme, l’enregistrement en cours continue',
  );
  await popup.bringToFront();
  await cancel();
  // La vidéo suivante a le micro, sans page
  const r3b = await start({ mic: true, webcam: false });
  ok(
    (await until(async () => (await status()).recording === true && (await status()).micOn === true)) &&
      !r3b?.accessAsked,
    'débloqué : la vidéo suivante démarre avec le micro, sans page',
  );
  await cancel();

  // ===== 4. Webcam : même traitement =====
  await fermee(true);
  const p4 = pageOpened();
  const r4 = await start({ mic: true, webcam: true });
  const perm4 = await p4;
  await perm4.getByRole('heading').waitFor();
  await dismissed(perm4);
  ok(
    r4?.accessAsked === true &&
      /mic=0&camera=1/.test(perm4.url()) &&
      (await perm4.getByRole('heading').innerText()) === 'Autoriser la webcam' &&
      (await perm4.locator('#devs li svg[data-icon=video]').count()) === 1 &&
      (await visibles(perm4)).join('|') === 'Autoriser|Continuer sans la webcam',
    'webcam non encore autorisée : « Autoriser la webcam » seulement (le micro est déjà accordé)',
  );
  await fermee(false);
  await perm('camera', 'granted');
  ok(await until(async () => (await status()).recording === true), 'webcam accordée : la capture démarre');
  const s4 = await status();
  ok(s4.micOn === true && !s4.camDenied, `capture avec micro et webcam (camDenied ${s4.camDenied})`);
  // Contre-recette de l'UX : le fichier enregistré avec la webcam n'est pas vide. VIDEO-ZOOM-01 §1 : la webcam
  // est un second fichier (image de la caméra, même durée), plus incrustée dans la vidéo de l'onglet.
  // 2,5 s d'enregistrement réel : après le compte à rebours de 3 s (enregistrement en pause jusque-là)
  await until(async () => !(await status()).countdown && !(await status()).pausedAt, 8000);
  await popup.waitForTimeout(2500);
  const revueP = ctx.waitForEvent('page', {
    predicate: (p) => p.url().includes('/video-review.html'),
    timeout: 30000,
  });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:video-stop' }).catch(() => undefined));
  const revue = await revueP;
  await revue.waitForLoadState('domcontentloaded');
  const f4 = await revue.evaluate(
    () =>
      new Promise((res) => {
        /** Durée (lue jusqu'au bout : un WebM enregistré n'annonce pas sa durée) et luminosité d'une zone. */
        const read = async (blob, zone) => {
          const v = document.createElement('video');
          v.muted = true;
          v.src = URL.createObjectURL(blob);
          await new Promise((ok) => (v.onloadedmetadata = ok));
          v.currentTime = 1e9;
          await new Promise((ok) => (v.onseeked = ok));
          const dur = v.duration;
          v.currentTime = 1.2;
          await new Promise((ok) => (v.onseeked = ok));
          const c = document.createElement('canvas');
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const x = c.getContext('2d');
          x.drawImage(v, 0, 0);
          const [zx, zy] = zone(c.width, c.height);
          const d = x.getImageData(zx, zy, 40, 40).data;
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
          return { w: c.width, h: c.height, dur, lum: Math.round(sum / (d.length / 4) / 3) };
        };
        const r = indexedDB.open('fd-video', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('video').objectStore('video').get('current');
          g.onsuccess = async () => {
            const x = g.result;
            if (!x?.blob?.size) return res({ octets: 0 });
            // Vidéo de l'onglet : à la place de l'ancien rond (centre à 84 px des bords), l'image de l'onglet
            const tab = await read(x.blob, (w, h) => [w - 84 - 20, h - 84 - 20]);
            const cam = x.webcam?.size ? await read(x.webcam, (w, h) => [w / 2 - 20, h / 2 - 20]) : null;
            res({ octets: x.blob.size, camOctets: x.webcam?.size ?? 0, tab, cam });
          };
        };
      }),
  );
  ok(
    f4.octets > 5000 && f4.tab.w > 0 && f4.camOctets > 1000 && !!f4.cam && f4.cam.w > 0 && f4.cam.lum > 16,
    `micro et webcam : vidéo de ${f4.octets} octets et webcam à part de ${f4.camOctets} octets, image de la caméra non noire (luminosité ${f4.cam?.lum}, ${f4.cam?.w}×${f4.cam?.h})`,
  );
  ok(
    f4.tab.lum > 200,
    `webcam non incrustée : l'onglet reste visible en bas à droite de la vidéo (luminosité ${f4.tab.lum})`,
  );
  ok(
    !!f4.cam && Math.abs(f4.cam.dur - f4.tab.dur) <= 0.5,
    `webcam et vidéo de même durée (${f4.cam?.dur?.toFixed(2)} s et ${f4.tab.dur.toFixed(2)} s)`,
  );
  if (SHOTS) await revue.screenshot({ path: `${SHOTS}/autorisation-video-webcam${SUFFIXE}.png` });
  await revue.close();
  // Vidéo non envoyée : la personne la supprime avant d'en commencer une autre (plus d'effacement silencieux)
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:unsent-discard' }));
  await until(async () => !(await status()).recording, 8000);

  // ===== 5. Refus partiel : micro accordé, webcam bloquée =====
  await perm('camera', 'denied');
  const p5 = pageOpened();
  const r5 = await start({ mic: true, webcam: true });
  const perm5 = await p5;
  await failed(perm5);
  ok(
    r5?.lastError === 'Webcam bloquée par Chrome.' &&
      (await perm5.locator('#devs li').count()) === 1 &&
      (await perm5.getByRole('heading').innerText()) === 'La webcam est bloquée' &&
      /mettez Caméra sur « Autoriser »/.test(sp(await perm5.locator('#alert').innerText())) &&
      !/micro/i.test(await perm5.locator('main').innerText()),
    'refus partiel : seule la webcam est signalée',
  );
  if (SHOTS) await perm5.screenshot({ path: `${SHOTS}/autorisation-webcam-bloquee${SUFFIXE}.png` });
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

  // ===== 7. Aucun micro, micro occupé : leur message, jamais « bloqué » =====
  await perm('microphone', 'prompt');
  await fermee(true);
  const p7 = pageOpened();
  await start({ mic: true, webcam: false });
  const perm7 = await p7;
  await dismissed(perm7);
  const panne = (name) =>
    perm7.evaluate((n) => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', n));
    }, name);
  await panne('NotFoundError');
  await perm7.getByRole('button', { name: 'Autoriser' }).click();
  await failed(perm7);
  const b7 = await visibles(perm7);
  ok(
    (await perm7.getByRole('heading').innerText()) === 'Aucun micro trouvé' &&
      sp(await perm7.locator('#intro').innerText()) === 'Sans micro, la vidéo sera muette.' &&
      sp(await perm7.locator('#alert').innerText()) ===
        'Aucun micro trouvé. Branchez-en un, ou continuez sans.' &&
      b7.join('|') === 'Réessayer|Continuer sans le micro' &&
      !/bloqué/.test(await perm7.locator('main').innerText()),
    `aucun micro : « Aucun micro trouvé… », ${b7.join(', ')}`,
  );
  if (SHOTS) await perm7.screenshot({ path: `${SHOTS}/autorisation-aucun-micro${SUFFIXE}.png` });
  await panne('NotReadableError');
  await perm7.getByRole('button', { name: 'Réessayer' }).click();
  ok(
    await until(
      async () =>
        sp(await perm7.locator('#alert').innerText()) ===
          'Le micro est utilisé par une autre application. Fermez-la, puis réessayez.' &&
        (await perm7.getByRole('heading').innerText()) === 'Le micro est déjà utilisé',
    ),
    'micro occupé : « Le micro est utilisé par une autre application… »',
  );
  await perm7.close();

  // ===== 8. Page à 390 px et à 600 px =====
  await perm('camera', 'prompt');
  const p8 = pageOpened();
  await start({ mic: true, webcam: true });
  const perm8 = await p8;
  await dismissed(perm8);
  for (const w of [390, 600]) {
    await perm8.setViewportSize({ width: w, height: 844 });
    const m8 = await perm8.evaluate(() => {
      const bs = [...document.querySelectorAll('.perm-acts .bt')].filter((b) => !b.hidden);
      return {
        over: document.documentElement.scrollWidth - window.innerWidth,
        full: bs.every(
          (b) => Math.abs(b.getBoundingClientRect().width - bs[0].getBoundingClientRect().width) < 1,
        ),
        h: Math.min(...bs.map((b) => b.getBoundingClientRect().height)),
        stacked: bs.length > 1 && bs[1].getBoundingClientRect().top > bs[0].getBoundingClientRect().bottom,
      };
    });
    ok(
      m8.over <= 0 && m8.full && m8.stacked && m8.h >= 44,
      `${w} px : pas de défilement, boutons empilés en pleine largeur, 44 px (${JSON.stringify(m8)})`,
    );
    if (SHOTS && w === 390)
      await perm8.screenshot({ path: `${SHOTS}/autorisation-390${SUFFIXE}.png`, fullPage: true });
  }
  ok(
    (await perm8.getByRole('heading').innerText()) === 'Autoriser le micro et la webcam' &&
      (await perm8.getByRole('button', { name: 'Continuer sans micro ni webcam' }).isVisible()),
    'micro et webcam : titre et « Continuer sans micro ni webcam »',
  );

  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
