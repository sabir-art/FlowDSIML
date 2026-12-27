/**
 * Images clés des vidéos enregistrées (lib/video.ts, KEYFRAME_MS) : mesure « avant » (choix de l'encodeur) et
 * « après » (une image clé par seconde), sur le vrai parcours d'enregistrement (faux flux d'onglet).
 * Pour chaque contenu (ordinaire : page presque fixe ; animé : image très chargée) et chaque durée :
 *  - poids du fichier ;
 *  - nombre d'images clés, écart moyen et plus grand écart entre deux images clés ;
 *  - qualité : écart entre des images de la vidéo et leur image d'origine redessinée (PSNR, en dB : plus c'est
 *    haut, plus l'image est fidèle ; 3 dB de moins = deux fois plus d'erreur) ;
 *  - charge du processeur : temps de calcul de tous les processus du navigateur pendant l'enregistrement,
 *    rapporté à sa durée (1 = un cœur occupé en permanence).
 *
 * HORS CI : le banc enregistre en temps réel (environ 8 minutes avec les réglages par défaut).
 * Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/images-cles.cjs [DUREES=30,180] [CONTENUS=ordinaire,anime] [ECARTS=1000,2000]
 *   [RAPPORT=fichier.json hors dépôt]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { join } = require('node:path');
const { realpathSync } = require('node:fs');
// esbuild : celui de vite (dépendance de wxt), sans dépendance de plus
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(join(realpathSync(join(__dirname, '../../node_modules/wxt')), '../vite'))],
  }),
);
const bundle = (fichier, format, nom) =>
  buildSync({
    entryPoints: [join(__dirname, '../../lib', fichier)],
    bundle: true,
    write: false,
    format,
    ...(nom ? { globalName: nom } : {}),
    target: 'chrome120',
  }).outputFiles[0].text;
// Lecteur de WebM de l'extension, chargé ici comme module Node
const webmModule = { exports: {} };
new Function('module', 'exports', bundle('webmJoin.ts', 'cjs'))(webmModule, webmModule.exports);
const webm = webmModule.exports;

const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const DUREES = (process.env.DUREES || '30,180').split(',').map(Number);
const CONTENUS = (process.env.CONTENUS || 'ordinaire,anime').split(',');
/** Réglages comparés : « avant » (0 : choix de l'encodeur), puis un ou plusieurs écarts en ms (ECARTS=1000,2000). */
const REGLAGES = [
  ['avant', 0],
  ...(process.env.ECARTS || '1000').split(',').map((ms) => [`${Number(ms) / 1000} s`, Number(ms)]),
];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await fn().catch(() => false)) return true;
    await pause(200);
  }
  return false;
};

/** Temps de calcul (s) de tous les processus du navigateur lancé sur `profil` (Linux, /proc). */
function cpu(profil) {
  let tics = 0;
  for (const pid of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      if (!fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(profil)) continue;
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const f = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      tics += Number(f[11]) + Number(f[12]);
    } catch {
      /* processus fini entre-temps */
    }
  }
  return tics / 100;
}

/** Un enregistrement de `secondes` ; `keyframeMs` : 0 = choix de l'encodeur. Rend les octets et les mesures. */
async function enregistrer(contenu, secondes, keyframeMs) {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-cles-'));
  const ctx = await chromium.launchPersistentContext(profil, {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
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
    const tabId = await popup.evaluate(
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    await page.bringToFront();
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Images clés',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          keyframeMs: a.keyframeMs,
          // Contenu animé : celui du banc du débit, en temps réel (échelle 1)
          ...(a.anime ? { rateScale: 1, fakeContent: 'motion' } : {}),
        }),
      { WS, tabId, keyframeMs, anime: contenu === 'anime' },
    );
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    await until(async () => {
      const s = await status();
      return s.recording && !s.countdown;
    });
    const c0 = cpu(profil);
    const t0 = Date.now();
    await pause(secondes * 1000);
    const charge = (cpu(profil) - c0) / ((Date.now() - t0) / 1000);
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
                const u8 = new Uint8Array(await v.blob.arrayBuffer());
                let s = '';
                for (let i = 0; i < u8.length; i += 0x8000)
                  s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
                res({ b64: btoa(s), mime: v.mime, rates: v.rates });
              };
            };
          }),
      );
    let v = null;
    await until(async () => !!(v = await lire()), 30000);
    if (!v) throw new Error('vidéo introuvable après « Terminer »');
    return { octets: Buffer.from(v.b64, 'base64'), mime: v.mime, paliers: v.rates, charge };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

/** Qualité : PSNR (dB) entre des images de la vidéo et leur image d'origine redessinée. */
async function qualite(navigateur, octets, contenu, cles) {
  const p = await navigateur.newPage();
  try {
    await p.setContent('<!doctype html><title>banc</title><body></body>');
    await p.addScriptTag({ content: bundle('fakeTab.ts', 'iife', 'Faux') });
    return await p.evaluate(
      async ([b64, contenu, cles]) => {
        const bin = atob(b64);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const video = document.createElement('video');
        video.muted = true;
        video.src = URL.createObjectURL(new Blob([u8], { type: 'video/webm' }));
        await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
        const aller = (t) =>
          new Promise((r) => {
            video.addEventListener('seeked', () => r(), { once: true });
            video.currentTime = t;
          });
        // Durée d'un fichier d'enregistreur : connue après un saut à la fin
        if (!Number.isFinite(video.duration)) await aller(1e7);
        const duree = video.duration;
        const W = video.videoWidth;
        const H = video.videoHeight;
        const toile = (w, h) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          return { c, g: c.getContext('2d', { willReadFrequently: true }) };
        };
        const dessiner = contenu === 'anime' ? window.Faux.drawMotion : window.Faux.drawPlain;
        const ips = contenu === 'anime' ? 30 : 10;
        const luma = (g, w, h) => {
          const d = g.getImageData(0, 0, w, h).data;
          const o = new Float32Array(w * h);
          for (let i = 0; i < o.length; i++)
            o[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
          return o;
        };
        const erreur = (a, b) => {
          let s = 0;
          for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
          return s / a.length;
        };
        // Recherche du rang de l'image d'origine en petit (160 × 90), puis mesure en taille réelle
        const petit = toile(160, 90);
        const ref = toile(1280, 720);
        const refPetit = toile(160, 90);
        const vue = toile(W, H);
        const refVue = toile(W, H);
        const psnrA = async (t) => {
          await aller(Math.min(Math.max(0, t), duree - 0.05));
          vue.g.drawImage(video, 0, 0, W, H);
          petit.g.drawImage(video, 0, 0, 160, 90);
          const vp = luma(petit.g, 160, 90);
          let best = 0;
          let bestE = Infinity;
          const centre = Math.round(video.currentTime * ips);
          // Le faux flux tourne depuis le décompte : le rang de l'image est en avance de quelques secondes
          const marge = Math.max(8 * ips, Math.round(centre * 0.12));
          for (let n = Math.max(0, centre - marge); n <= centre + marge; n++) {
            dessiner(ref.g, 1280, 720, n);
            refPetit.g.drawImage(ref.c, 0, 0, 160, 90);
            const e = erreur(vp, luma(refPetit.g, 160, 90));
            if (e < bestE) {
              bestE = e;
              best = n;
            }
          }
          // Affinage en taille réelle autour du rang trouvé : en petit, deux images voisines se confondent
          const lv = luma(vue.g, W, H);
          let e = Infinity;
          for (let n = Math.max(0, best - 4); n <= best + 4; n++) {
            dessiner(ref.g, 1280, 720, n);
            refVue.g.drawImage(ref.c, 0, 0, W, H);
            e = Math.min(e, erreur(lv, luma(refVue.g, W, H)));
          }
          return 10 * Math.log10((255 * 255) / Math.max(e, 1e-6));
        };
        // Instants : juste après une image clé, et juste avant la suivante (là où l'image a le plus dérivé)
        const milieu = cles.filter((k) => k > 2000 && k < duree * 1000 - 2000);
        const choisies = [];
        for (let i = 0; i < 8 && milieu.length; i++)
          choisies.push(milieu[Math.floor((i / 8) * milieu.length)]);
        const apres = [];
        const avant = [];
        for (const k of choisies) {
          apres.push(await psnrA(k / 1000 + 0.02));
          avant.push(await psnrA(k / 1000 - 0.08));
        }
        const moy = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
        return {
          largeur: W,
          hauteur: H,
          duree,
          apresCle: moy(apres),
          avantCle: moy(avant),
          pire: Math.min(...apres, ...avant),
        };
      },
      [octets.toString('base64'), contenu, cles],
    );
  } finally {
    await p.close();
  }
}

(async () => {
  const navigateur = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const tout = [];
  const r1 = (x) => (x === null || x === undefined ? '—' : (Math.round(x * 10) / 10).toFixed(1));
  for (const contenu of CONTENUS)
    for (const secondes of DUREES) {
      const paire = {};
      for (const [nom, ms] of REGLAGES) {
        const e = await enregistrer(contenu, secondes, ms);
        const k = webm.webmKeyframes(new Uint8Array(e.octets));
        const ecarts = k.keys.slice(1).map((t, i) => t - k.keys[i]);
        const q = await qualite(navigateur, e.octets, contenu, k.keys);
        paire[nom] = {
          contenu,
          secondes,
          reglage: nom,
          codec: e.mime,
          octets: e.octets.length,
          images: k.frames.length,
          cles: k.keys.length,
          ecartMoyen: ecarts.length ? ecarts.reduce((a, b) => a + b, 0) / ecarts.length : null,
          ecartMax: ecarts.length ? Math.max(...ecarts) : null,
          charge: e.charge,
          paliers: e.paliers?.length ?? 1,
          ...q,
        };
        tout.push(paire[nom]);
        const m = paire[nom];
        console.log(
          `${contenu}, ${secondes} s, ${nom} : ${(m.octets / 1e6).toFixed(2)} Mo, ${m.images} images, ${m.cles} images clés ` +
            `(écart moyen ${r1((m.ecartMoyen ?? 0) / 1000)} s, max ${r1((m.ecartMax ?? 0) / 1000)} s), ` +
            `qualité ${r1(m.apresCle)} dB après une image clé, ${r1(m.avantCle)} dB avant la suivante (pire ${r1(m.pire)}), ` +
            `processeur ${r1(m.charge)} cœur, ${m.largeur} × ${m.hauteur}, ${m.paliers} palier(s), ${m.codec}`,
        );
      }
      for (const [nom] of REGLAGES.slice(1)) {
        const d = (paire[nom].octets / paire.avant.octets - 1) * 100;
        console.log(
          `  → ${nom} : poids ${d >= 0 ? '+' : ''}${r1(d)} %, processeur ${r1(paire.avant.charge)} → ${r1(paire[nom].charge)} cœur, ` +
            `qualité avant la clé suivante ${r1(paire.avant.avantCle)} → ${r1(paire[nom].avantCle)} dB`,
        );
      }
    }
  await navigateur.close();
  if (process.env.RAPPORT) fs.writeFileSync(process.env.RAPPORT, JSON.stringify(tout, null, 1));
})();
