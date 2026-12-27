/**
 * VIDEO-ZOOM-01 §4, option B : débit adaptatif de l'enregistrement vidéo, de bout en bout sur le banc (build
 * WXT_E2E=1, faux flux d'onglet en 1 920 × 1 080, son de l'onglet).
 *  1. Capture ordinaire (le faux flux habituel) : un seul morceau, à la base de 1,5 Mb/s, fichier lisible ; la
 *     taille rapportée à 10 min reste sous le budget.
 *  2. Pire cas, en accéléré : `rateScale` divise par 10 le temps et le budget (10 min → 60 s) et le faux flux est
 *     bruité (incompressible). Les paliers baissent en cours de route, les morceaux sont assemblés en un seul WebM
 *     (un en-tête, clusters dans l'ordre, sans trou), lisible jusqu'au bout, image et son. La taille n'est pas
 *     vérifiée ici : sur un contenu incompressible, l'encodeur VP9 de Chrome dépasse tout débit visé (mesuré :
 *     environ 3,3 Mb/s produits, que l'on vise 1,5 Mb/s ou 300 kb/s) ; elle est rapportée.
 *  3. Dette n°4 : contenu animé réaliste (dégradé qui tourne, grands disques en mouvement, texte qui défile vite),
 *     à 30 i/s, en accéléré. Mêmes contrôles de lecture ; la taille finale est rapportée au budget mis à l'échelle,
 *     sans être vérifiée : mesurée le 16/12 entre 98 et 105 % du budget, sans marge (décision du chef : pas de
 *     contrôle qui mettrait main au rouge sans correctif possible).
 *  4. DEBIT_REEL=1 (tests de nuit seulement, environ 11 min) : à la place des trois cas, 10 min réelles de contenu
 *     animé réaliste, sans accélération ; la taille finale doit tenir dans le budget (100 %). Mesuré le 16/12 :
 *     45,47 Mio, 96 % du budget, en 1 080 p, marches 20, 15 et 10 i/s (décision du chef, dette n°4).
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/debit-video.cjs (DEBIT_REEL=1 pour le cas 4)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { realpathSync } = require('node:fs');
// Lecteur de WebM de l'extension (lib/webmJoin.ts), chargé ici comme module Node. esbuild : celui de vite
// (dépendance de wxt), sans dépendance de plus.
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(path.join(realpathSync(path.join(__dirname, '../../node_modules/wxt')), '../vite'))],
  }),
);
const webmModule = { exports: {} };
new Function(
  'module',
  'exports',
  buildSync({
    entryPoints: [path.join(__dirname, '../../lib/webmJoin.ts')],
    bundle: true,
    write: false,
    format: 'cjs',
  }).outputFiles[0].text,
)(webmModule, webmModule.exports);
const { webmKeyframes } = webmModule.exports;
/** Plus grand écart admis entre deux images clés : KEYFRAME_MS de lib/video.ts (2 s), plus une marge. */
const KEY_GAP_MAX = 2500;
const BANC = 'http://localhost:54410';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const SCALE = 20;
/**
 * Accélération du pire cas. L'enregistreur livre ses octets par tranches de 1 s, que l'accélération ne raccourcit
 * pas : à ×20 (un contrôle toutes les 0,5 s, 3 s d'avance), une seule tranche de bruit pèse presque tout l'écart
 * entre la base et le plancher, et deux tranches livrées ensemble font sauter tous les paliers d'un coup
 * ([1500000,300000], CI du 27/12). À ×10, une tranche pèse la moitié de cet écart : la descente par paliers que ce
 * cas vérifie se voit toujours (5 à 6 débits mesurés). En temps réel l'écart vaut 9 Mo, une tranche 0,4 Mo.
 */
const SCALE_PIRE = 10;
/** Budget de lib/videoRate.ts (95 % de 50 Mio) et paliers en 1 080 p. */
const BUDGET = Math.floor(50 * 1024 * 1024 * 0.95);
const TIERS = [1_500_000, 1_200_000, 960_000, 768_000, 614_000, 491_000, 392_000, 313_000, 300_000];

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

/** Lecture EBML minimale : clusters du segment (Timecode et octets), nombre d'en-têtes. */
function clustersOf(b) {
  const vint = (p, keepMarker) => {
    let len = 1;
    while (len <= 8 && !(b[p] & (0x80 >> (len - 1)))) len++;
    let v = keepMarker ? b[p] : b[p] & (0xff >> len);
    let ones = v === 0xff >> len;
    for (let i = 1; i < len; i++) {
      if (b[p + i] !== 0xff) ones = false;
      v = v * 256 + b[p + i];
    }
    return { v, len, unknown: !keepMarker && ones };
  };
  const out = [];
  const count = (sig) => {
    let n = 0;
    for (let i = 0; i + sig.length <= b.length; i++) if (sig.every((x, j) => b[i + j] === x)) n++;
    return n;
  };
  // Segment : après l'en-tête EBML
  let p = 0;
  const ebmlId = vint(p, true);
  const ebmlSize = vint(p + ebmlId.len);
  p += ebmlId.len + ebmlSize.len + ebmlSize.v;
  const segId = vint(p, true);
  const segSize = vint(p + segId.len);
  p += segId.len + segSize.len;
  while (p < b.length) {
    const id = vint(p, true);
    const sz = vint(p + id.len);
    const data = p + id.len + sz.len;
    let end = sz.unknown ? b.length : data + sz.v;
    if (id.v === 0x1f43b675) {
      // Timecode : premier enfant (0xE7)
      let tc = 0;
      let q = data;
      const cid = vint(q, true);
      const csz = vint(q + cid.len);
      if (cid.v === 0xe7) for (let i = 0; i < csz.v; i++) tc = tc * 256 + b[q + cid.len + csz.len + i];
      if (sz.unknown) {
        // Fin : prochain cluster
        q = data;
        while (q < b.length) {
          const k = vint(q, true);
          if (k.v === 0x1f43b675) break;
          const ks = vint(q + k.len);
          q += k.len + ks.len + ks.v;
        }
        end = q;
      }
      out.push({ tc, bytes: end - p });
    }
    p = end;
  }
  return { clusters: out, ebml: count([0x1a, 0x45, 0xdf, 0xa3]), tracks: count([0x16, 0x54, 0xae, 0x6b]) };
}

/**
 * Un enregistrement de `ms` sur le faux flux ; `scale` : débit adaptatif accéléré ; `content` : image du flux
 * accéléré (bruit incompressible par défaut, ou contenu animé réaliste à 30 i/s).
 */
async function record(ms, scale, content) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-banc-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1920, height: 1080 },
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
    ([tabId, rateScale, fakeContent]) =>
      chrome.runtime
        .sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Banc, débit adaptatif',
          tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          tabAudio: true,
          ...(rateScale ? { rateScale } : {}),
          ...(fakeContent ? { fakeContent } : {}),
        })
        .catch(() => null),
    [tabId, scale, content],
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  ok(
    await until(async () => (await status())?.recording === true && !(await status())?.countdown, 15000),
    'l’enregistrement démarre',
  );
  await page.waitForTimeout(ms);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/video-review.html'), { timeout: 60000 });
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
            const buf = new Uint8Array(await x.blob.arrayBuffer());
            // Durée lue par le navigateur (pas d'élément Duration : on va à la fin) et image à la fin
            const el = document.createElement('video');
            el.muted = true;
            el.src = URL.createObjectURL(x.blob);
            await new Promise((ok2) => el.addEventListener('loadedmetadata', ok2, { once: true }));
            if (el.duration === Infinity) {
              el.currentTime = 1e7;
              await new Promise((ok2) => el.addEventListener('durationchange', ok2, { once: true }));
            }
            const duration = el.duration;
            el.currentTime = Math.max(0, duration - 1);
            await new Promise((ok2) => el.addEventListener('seeked', ok2, { once: true }));
            const lastFrame = el.readyState >= 2 && el.videoWidth > 0;
            // Taille lue ici, à la fin : les retours au quart, à la moitié et aux trois quarts la changent
            const endW = el.videoWidth;
            const endH = el.videoHeight;
            // Lot 5 : image lisible au quart, à la moitié et aux trois quarts (changements de taille compris)
            const mid = [];
            for (const f of [0.25, 0.5, 0.75]) {
              el.currentTime = duration * f;
              await new Promise((ok2) => el.addEventListener('seeked', ok2, { once: true }));
              mid.push(el.readyState >= 2 && el.videoWidth > 0 ? `${el.videoWidth}×${el.videoHeight}` : null);
            }
            let audioS = -1;
            try {
              const a = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await x.blob.arrayBuffer());
              audioS = a.duration;
            } catch {
              audioS = -1;
            }
            let bin = '';
            for (let i = 0; i < buf.length; i += 0x8000)
              bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            res({
              rates: x.rates,
              imageSteps: x.imageSteps ?? [],
              imageStepsAt: x.imageStepsAt ?? [],
              mid,
              octets: x.blob.size,
              durationMs: x.durationMs,
              duration,
              lastFrame,
              w: endW,
              h: endH,
              audioS,
              b64: btoa(bin),
            });
          };
        };
      }),
  );
  await ctx.close();
  return v;
}

/**
 * Hauteur attendue sur l'image lue « à la fin » (une seconde avant la fin) : celle de la dernière marche de
 * résolution appliquée au moins 1,5 s avant la fin. Une marche plus tardive ne peut pas encore se voir sur cette image
 * (rouge de main 748e2cb4 : ×0,5 décidé dans les dernières secondes, sur une CI plus lente).
 */
function heightAtEnd(v) {
  let scale = 1;
  v.imageSteps.forEach((x, i) => {
    if (x.startsWith('×') && (v.imageStepsAt[i] ?? Infinity) <= v.durationMs - 1500)
      scale = Number(x.slice(1));
  });
  return Math.round(1080 * scale);
}

/** Contrôles communs : un seul WebM, clusters dans l'ordre, image et son lisibles jusqu'au bout. */
function playable(tag, v, height = 1080) {
  const { b64, ...shown } = v;
  const parsed = clustersOf(Buffer.from(b64, 'base64'));
  const tcs = parsed.clusters.map((c) => c.tc);
  const gaps = tcs.slice(1).map((t, i) => t - tcs[i]);
  // Octets par seconde au début et à la fin (clusters des 6 premières et des 6 dernières secondes)
  const last = tcs.at(-1) ?? 0;
  const rate = (from, to) =>
    parsed.clusters.filter((c) => c.tc >= from && c.tc < to).reduce((n, c) => n + c.bytes, 0) /
    ((to - from) / 1000);
  const first6 = rate(0, 6000);
  const last6 = rate(last - 6000, last);
  console.log(
    `# ${tag} : ${(shown.octets / 1024 / 1024).toFixed(2)} Mio pour ${(shown.durationMs / 1000).toFixed(1)} s, produit ${Math.round((first6 * 8) / 1000)} kb/s au début et ${Math.round((last6 * 8) / 1000)} à la fin ; débits visés ${JSON.stringify(shown.rates)}`,
  );
  ok(
    parsed.ebml === 1 && parsed.tracks === 1 && tcs.length > 5,
    `${tag} : un seul fichier : 1 en-tête EBML, 1 en-tête de pistes, ${tcs.length} clusters`,
  );
  // 0.4.23 : une image clé toutes les 2 s, pour que l'app coupe un passage sans réencoder
  const { keys, frames } = webmKeyframes(new Uint8Array(Buffer.from(b64, 'base64')));
  const keyGaps = keys.slice(1).map((t, i) => t - keys[i]);
  ok(
    keys.length >= 3 && keyGaps.every((g) => g <= KEY_GAP_MAX),
    `${tag} : une image clé toutes les 2 s environ (${keys.length} images clés, plus grand écart ${Math.max(0, ...keyGaps)} ms)`,
  );
  // Ordre : ni les clusters ni les images de la vidéo ne reviennent en arrière (aucune image inversée à la
  // jonction de deux morceaux). Deux images, donc deux clusters, peuvent porter la même milliseconde : sur une
  // machine saturée, le flux livre deux images coup sur coup (écarts de 3 à 20 ms mesurés pour 33 à 200 ms
  // attendus, 0 vu 2 fois sur une vingtaine de passages sous charge, 27/12), et un WebM l'admet.
  const frameGaps = frames.slice(1).map((t, i) => t - frames[i]);
  ok(
    gaps.every((g) => g >= 0 && g <= 1500) && frames.length > 5 && frameGaps.every((g) => g >= 0),
    `${tag} : clusters et images dans l’ordre, sans trou de plus de 1,5 s (écarts entre clusters ${Math.min(...gaps)} à ${Math.max(...gaps)} ms ; ${frames.length} images, écarts ${Math.min(...frameGaps)} à ${Math.max(...frameGaps)} ms)`,
  );
  ok(
    Math.abs(shown.duration * 1000 - shown.durationMs) <= 1500 &&
      shown.lastFrame &&
      shown.h === height &&
      shown.mid.every(Boolean),
    `${tag} : durée lisible jusqu’au bout : ${shown.duration.toFixed(1)} s pour ${(shown.durationMs / 1000).toFixed(1)} s enregistrées, image au quart, à la moitié, aux trois quarts (${shown.mid.join(', ')}) et à la fin, ${shown.w} × ${shown.h} (${height} attendu)`,
  );
  ok(
    Math.abs(shown.audioS * 1000 - shown.durationMs) <= 1500,
    `${tag} : piste son lisible jusqu’au bout : ${shown.audioS.toFixed(1)} s`,
  );
}

/** 4. Tests de nuit : 10 min réelles de contenu animé réaliste, taille dans le budget. */
async function reel() {
  const d = await record(600_000, 1, 'motion');
  ok(!!d, 'temps réel : vidéo enregistrée localement');
  if (!d) return;
  playable('temps réel', d, heightAtEnd(d));
  ok(
    d.octets <= BUDGET,
    `temps réel : 10 min de contenu animé en ${(d.octets / 1024 / 1024).toFixed(2)} Mio, dans le budget de ${(BUDGET / 1024 / 1024).toFixed(2)} Mio (${Math.round((d.octets / BUDGET) * 100)} %) ; débits visés ${JSON.stringify(d.rates)} ; marches d'image ${JSON.stringify(d.imageSteps)}`,
  );
}

(async () => {
  if (process.env.DEBIT_REEL === '1') return reel();
  // 1. Capture ordinaire : la base suffit, un seul morceau
  const a = await record(8000, 0);
  ok(!!a, 'capture ordinaire : vidéo enregistrée localement');
  if (a) {
    ok(
      JSON.stringify(a.rates) === JSON.stringify([1_500_000]),
      `capture ordinaire : un seul morceau, à la base de 1,5 Mb/s en 1 080 p (${JSON.stringify(a.rates)})`,
    );
    const tenMin = (a.octets / a.durationMs) * 600_000;
    ok(
      tenMin <= BUDGET,
      `capture ordinaire : rapportée à 10 min, ${(tenMin / 1024 / 1024).toFixed(1)} Mio, sous le budget de ${(BUDGET / 1024 / 1024).toFixed(1)}`,
    );
    playable('capture ordinaire', a);
  }
  // 2. Pire cas en accéléré (10 min → 60 s) : paliers et assemblage
  const b = await record(600_000 / SCALE_PIRE, SCALE_PIRE);
  ok(!!b, 'pire cas : vidéo enregistrée localement');
  if (b) {
    const r = b.rates ?? [];
    ok(
      r.length >= 3 &&
        r[0] === 1_500_000 &&
        r.every((x, i) => TIERS.includes(x) && (i === 0 || x < r[i - 1])),
      `pire cas : le débit visé baisse par paliers, sans remonter (${JSON.stringify(r)})`,
    );
    // Lot 5 : l'encodeur dépasse le débit visé de plus de 25 % ; i/s d'abord (le faux flux est à 10 i/s : 5 i/s),
    // puis la résolution en dernier recours, jamais sous 540 px
    const st = b.imageSteps;
    const firstScale = st.findIndex((x) => x.startsWith('×'));
    ok(
      r.at(-1) === 300_000 &&
        st[0] === '5 i/s' &&
        firstScale > 0 &&
        st.slice(0, firstScale).every((x) => / i\/s$/.test(x)) &&
        st.slice(firstScale).every((x) => x.startsWith('×')) &&
        st.length === new Set(st).size,
      `pire cas : images par seconde d’abord (dès un dépassement de 25 %), résolution en dernier, au plancher (${JSON.stringify(st)})`,
    );
    const scale = Number((st.filter((x) => x.startsWith('×')).at(-1) ?? '×1').slice(1));
    playable('pire cas', b, heightAtEnd(b));
    ok(
      Math.round(1080 * scale) >= 540,
      `pire cas : jamais sous 540 px de haut (${Math.round(1080 * scale)})`,
    );
  }
  // 3. Dette n°4 : contenu animé réaliste (vidéo plein écran, page qui défile), 30 i/s, en accéléré. Taille finale
  // rapportée au budget mis à l'échelle (vérifiée seulement si elle tient, décision du chef du 16/12)
  const c = await record(30_000, SCALE, 'motion');
  ok(!!c, 'contenu animé : vidéo enregistrée localement');
  if (c) {
    playable('contenu animé', c, heightAtEnd(c));
    const budget = BUDGET / SCALE;
    console.log(
      `# contenu animé : ${(c.octets / 1024 / 1024).toFixed(2)} Mio pour un budget de ${(budget / 1024 / 1024).toFixed(2)} Mio (${Math.round((c.octets / budget) * 100)} %) ; débits visés ${JSON.stringify(c.rates)} ; marches d'image ${JSON.stringify(c.imageSteps)} à ${JSON.stringify(c.imageStepsAt)} ms sur ${c.durationMs} ms`,
    );
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
