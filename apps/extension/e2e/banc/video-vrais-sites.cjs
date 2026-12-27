/**
 * Vidéo sur de VRAIS sites publics : images clés, webcam et incrustation des masques.
 * Pour chaque page : démarrage réel d'une vidéo avec la webcam (faux flux d'onglet et fausse webcam : un Chromium
 * sans écran n'a ni l'un ni l'autre), 12 s d'enregistrement avec un défilement, puis « Terminer ». Les données
 * suivies viennent de la vraie page. Mesures :
 *  - vidéo de l'onglet et webcam : nombre d'images clés et plus grand écart entre deux (lib/video.ts : 2 s) ;
 *  - données suivies sur la page, et masques à incruster ;
 *  - incrustation par le vrai code (lib/videoBurn.ts) : images clés de la vidéo incrustée, et chaque zone masquée
 *    relue dans l'image (ni blanche ni noire, dans le gris des masques, alors que la vidéo d'origine y est claire).
 *
 * HORS CI : ce banc dépend du réseau et de sites qui changent. Il produit des chiffres à lire. Rien de ces sites
 * n'est gardé : ni image, ni texte (le dépôt est public) ; l'image enregistrée est celle du faux flux.
 *
 * Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/video-vrais-sites.cjs [URLS=https://…,https://…] [RAPPORT=fichier.json hors dépôt]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { realpathSync } = require('node:fs');
// esbuild : celui de vite (dépendance de wxt), sans dépendance de plus
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(path.join(realpathSync(path.join(__dirname, '../../node_modules/wxt')), '../vite'))],
  }),
);
const bundle = (fichier, format, nom) =>
  buildSync({
    entryPoints: [path.join(__dirname, '../../lib', fichier)],
    bundle: true,
    write: false,
    format,
    ...(nom ? { globalName: nom } : {}),
    target: 'chrome120',
  }).outputFiles[0].text;
const webmModule = { exports: {} };
new Function('module', 'exports', bundle('webmJoin.ts', 'cjs'))(webmModule, webmModule.exports);
const { webmKeyframes } = webmModule.exports;

const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await fn().catch(() => false)) return true;
    await pause(200);
  }
  return false;
};
const URLS = (
  process.env.URLS ||
  [
    'https://fr.wikipedia.org/wiki/Navigateur_web',
    'https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Elements/input/email',
    'https://www.saucedemo.com/',
    'https://www.w3.org/contact/',
    'https://www.ietf.org/contact/',
    'https://www.python.org/about/help/',
  ].join(',')
)
  .split(',')
  .filter(Boolean);

/** Enregistre 12 s sur `url` ; rend la vidéo, la webcam et les données suivies (jamais leur texte). */
async function enregistrer(url) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-video-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}),
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  ctx.setDefaultTimeout(20000);
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const origin = `chrome-extension://${sw.url().split('/')[2]}`;
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await pause(2500);
    const popup = await ctx.newPage();
    await popup.goto(`${origin}/popup.html`);
    await popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
    if (await popup.locator('#login').isVisible()) {
      await popup
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
      await popup.fill('#email', 'a@b.c');
      await popup.fill('#password', 'x');
      await popup.click('button[form=login]');
    }
    await popup.waitForSelector('#setup:not([hidden])');
    const cdp = await ctx.newCDPSession(popup);
    await cdp.send('Browser.setPermission', { permission: { name: 'camera' }, setting: 'granted', origin });
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(u))?.id,
      new URL(page.url()).origin,
    );
    await page.bringToFront();
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Vidéo',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          webcam: true,
        }),
      { WS, tabId },
    );
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    const parti = await until(async () => {
      const s = await status();
      return s.recording && !s.countdown;
    });
    if (!parti) return { erreur: 'vidéo non démarrée' };
    await pause(5000);
    await page.evaluate(() => scrollBy(0, 300));
    await pause(7000);
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const lire = () =>
      popup.evaluate(
        () =>
          new Promise((res) => {
            const req = indexedDB.open('fd-video');
            req.onerror = () => res(null);
            req.onsuccess = () => {
              const db = req.result;
              if (!db.objectStoreNames.contains('video')) return (db.close(), res(null));
              const get = db.transaction('video').objectStore('video').get('current');
              get.onsuccess = async () => {
                db.close();
                const v = get.result;
                if (!v?.blob) return res(null);
                const b64 = async (blob) => {
                  const u8 = new Uint8Array(await blob.arrayBuffer());
                  let s = '';
                  for (let i = 0; i < u8.length; i += 0x8000)
                    s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
                  return btoa(s);
                };
                res({
                  video: await b64(v.blob),
                  webcam: v.webcam ? await b64(v.webcam) : null,
                  durationMs: v.durationMs,
                  // Positions et réglages seulement : l'extrait (déjà masqué) n'est pas emporté
                  masks: (v.masks ?? []).map((m) => ({
                    id: m.id,
                    type: m.type,
                    excerpt: '',
                    by: m.by,
                    live: m.live,
                    on: m.on,
                    frames: m.frames,
                  })),
                });
              };
            };
          }),
      );
    let v = null;
    await until(async () => !!(v = await lire()), 30000);
    return v ?? { erreur: 'vidéo introuvable après « Terminer »' };
  } catch (e) {
    return { erreur: String(e.message).split('\n')[0].slice(0, 120) };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

/** Incruste les masques par le vrai code, puis relit chaque zone masquée dans la vidéo incrustée et dans l'originale. */
async function incruster(navigateur, v) {
  const p = await navigateur.newPage();
  try {
    await p.setContent('<!doctype html><title>banc</title><body></body>');
    await p.addScriptTag({ content: bundle('videoBurn.ts', 'iife', 'Burn') });
    await p.addScriptTag({ content: bundle('videoMasks.ts', 'iife', 'Masks') });
    return await p.evaluate(async (v) => {
      const blobDe = (b64) => {
        const bin = atob(b64);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return new Blob([u8], { type: 'video/webm' });
      };
      const brut = blobDe(v.video);
      const aIncruster = window.Masks.toBurn(v.masks);
      if (!aIncruster.length) return { aIncruster: 0 };
      const grave = await window.Burn.burnVideo(brut, aIncruster, v.durationMs, () => {});
      const ouvrir = async (blob) => {
        const el = document.createElement('video');
        el.muted = true;
        el.src = URL.createObjectURL(blob);
        await new Promise((r) => el.addEventListener('loadedmetadata', r, { once: true }));
        return el;
      };
      const aller = (el, t) =>
        new Promise((r) => {
          el.addEventListener('seeked', () => r(), { once: true });
          el.currentTime = t;
        });
      const a = await ouvrir(brut);
      const b = await ouvrir(grave);
      const W = b.videoWidth;
      const H = b.videoHeight;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      const bornes = (el, box) => {
        g.drawImage(el, 0, 0, W, H);
        const d = g.getImageData(box.x, box.y, box.w, box.h).data;
        let clair = 0;
        let sombre = 255;
        for (let i = 0; i < d.length; i += 4)
          for (let k = 0; k < 3; k++) {
            clair = Math.max(clair, d[i + k]);
            sombre = Math.min(sombre, d[i + k]);
          }
        return { clair, sombre };
      };
      // Zones relues : pour chaque masque, au milieu d'un passage où il est à l'écran (12 zones au plus)
      const zones = [];
      for (const m of aIncruster) {
        const visibles = m.frames.filter((f) => f.rects.length);
        const f = visibles[Math.floor(visibles.length / 2)];
        if (!f) continue;
        const t = Math.min(f.t + 150, v.durationMs - 300);
        for (const r of window.Masks.rectsAt(m, t)) {
          const box = window.Masks.maskBox(r, W, H);
          // Au cœur de la zone (les bords suivent l'image à une image près)
          const coeur = { x: box.x + 3, y: box.y + 3, w: box.w - 6, h: box.h - 6 };
          if (coeur.w > 4 && coeur.h > 4 && zones.length < 12) zones.push({ t, coeur });
        }
      }
      let couvertes = 0;
      let clairesAvant = 0;
      const ecarts = [];
      for (const z of zones) {
        await aller(a, z.t / 1000);
        await aller(b, z.t / 1000);
        const avant = bornes(a, z.coeur);
        const apres = bornes(b, z.coeur);
        if (avant.clair > 205) clairesAvant++;
        if (apres.sombre >= 70 && apres.clair <= 205) couvertes++;
        else if (ecarts.length < 4) ecarts.push({ avant, apres });
      }
      const u8 = new Uint8Array(await grave.arrayBuffer());
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000)
        s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return {
        aIncruster: aIncruster.length,
        zones: zones.length,
        couvertes,
        clairesAvant,
        ecarts,
        grave: btoa(s),
      };
    }, v);
  } finally {
    await p.close();
  }
}

(async () => {
  const navigateur = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const tout = [];
  const cles = (b64) => {
    const k = webmKeyframes(new Uint8Array(Buffer.from(b64, 'base64')));
    const e = k.keys.slice(1).map((t, i) => t - k.keys[i]);
    return { images: k.frames.length, cles: k.keys.length, ecartMax: e.length ? Math.max(...e) : 0 };
  };
  const dire = (k) => `${k.cles} images clés sur ${k.images} images, plus grand écart ${k.ecartMax} ms`;
  for (const url of URLS) {
    const hote = new URL(url).hostname;
    const v = await enregistrer(url);
    if (v.erreur) {
      console.log(`\n${hote} — ${v.erreur}`);
      tout.push({ hote, erreur: v.erreur });
      continue;
    }
    const r = { hote, duree: v.durationMs, video: cles(v.video), webcam: v.webcam ? cles(v.webcam) : null };
    r.suivies = v.masks.length;
    r.avecPositions = v.masks.filter((m) => m.frames.some((f) => f.rects.length)).length;
    r.enDirect = v.masks.filter((m) => m.live).length;
    const i = await incruster(navigateur, v).catch((e) => ({ erreur: String(e.message).split('\n')[0] }));
    const { grave, ...reste } = i;
    r.incrustation = { ...reste, ...(grave ? { cles: cles(grave) } : {}) };
    tout.push(r);
    console.log(`\n${hote} (${(r.duree / 1000).toFixed(1)} s)`);
    console.log(`  vidéo de l'onglet : ${dire(r.video)}`);
    console.log(`  webcam : ${r.webcam ? dire(r.webcam) : 'absente'}`);
    console.log(
      `  données suivies sur la page : ${r.suivies} (avec une position relevée : ${r.avecPositions}, masquées en direct : ${r.enDirect}) ; masques à incruster : ${i.aIncruster ?? 0}`,
    );
    if (i.erreur) console.log(`  incrustation : erreur ${i.erreur}`);
    else if (i.aIncruster)
      console.log(
        `  vidéo incrustée : ${dire(r.incrustation.cles)} ; zones relues ${i.zones}, claires dans l'originale ${i.clairesAvant}, ` +
          `dans le gris des masques après incrustation ${i.couvertes}` +
          (i.ecarts.length ? ` ; écarts : ${JSON.stringify(i.ecarts)}` : ''),
      );
  }
  await navigateur.close();
  if (process.env.RAPPORT) fs.writeFileSync(process.env.RAPPORT, JSON.stringify(tout, null, 1));
})();
