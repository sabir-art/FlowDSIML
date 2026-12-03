/**
 * VIDEO-ZOOM-01 §4 : rapport réel de la vidéo. Dans l'éditeur et le lecteur, le cadre de la vidéo prend le rapport
 * de la vidéo (± 0,01), jamais un 16:9 imposé, et aucune bande noire n'apparaît (vidéo d'essai de 1 440 × 900).
 * Bande noire = écart entre la boîte de l'élément <video> et l'image dessinée dedans (object-fit: contain).
 * Faux Supabase, données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/video-rapport.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const PUB = '0b5c1f0e-0000-4000-8000-0000000000c5';
const webm = fs.readFileSync(path.join(__dirname, 'fixture-video-1440x900.webm'));
const RATIO = 1440 / 900;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Sert la vidéo d'essai comme le stockage (requêtes partielles). */
const serve = (r) => {
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers()['range'] || '');
  if (!m)
    return r.fulfill({
      contentType: 'video/webm',
      headers: { ...cors, 'accept-ranges': 'bytes' },
      body: webm,
    });
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : webm.length - 1;
  return r.fulfill({
    status: 206,
    contentType: 'video/webm',
    headers: { ...cors, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${webm.length}` },
    body: webm.subarray(a, b + 1),
  });
};

/** Cadre de la vidéo et bandes noires, dans la page. */
function measure(stageSel) {
  const stage = document.querySelector(stageSel);
  const v = stage.querySelector('video');
  const s = stage.getBoundingClientRect();
  const e = v.getBoundingClientRect();
  const vr = v.videoWidth / v.videoHeight;
  // Image dessinée dans la boîte (contain) : bandes sur les côtés ou en haut et en bas
  const drawnW = Math.min(e.width, e.height * vr);
  const drawnH = Math.min(e.height, e.width / vr);
  return {
    video: [v.videoWidth, v.videoHeight],
    stage: s.width / s.height,
    bandX: e.width - drawnW,
    bandY: e.height - drawnH,
    fill: [Math.abs(e.width - s.width), Math.abs(e.height - s.height)],
    w: Math.round(s.width),
    h: Math.round(s.height),
  };
}
/**
 * Pixels noirs sur les bords du cadre : capture d'écran de la zone, décodée dans la page (canvas). La vidéo d'essai a
 * un fond clair jusqu'aux bords : un pixel noir y est une bande (ou le fond noir du cadre qui dépasse).
 */
async function blackEdges(page, sel) {
  const box = await page.locator(sel).boundingBox();
  // Strictement à l'intérieur du cadre (1 px en retrait) : le fond de la page, sombre en thème sombre, n'y entre pas
  const png = await page.screenshot({
    clip: {
      x: Math.ceil(box.x) + 1,
      y: Math.ceil(box.y) + 1,
      width: Math.floor(box.width) - 2,
      height: Math.floor(box.height) - 2,
    },
  });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const black = (x, y) => {
      const i = (y * c.width + x) * 4;
      return d[i] < 30 && d[i + 1] < 30 && d[i + 2] < 30;
    };
    let n = 0;
    // Deux premières et deux dernières lignes et colonnes, hors coins arrondis
    const m = 16;
    for (let y = m; y < c.height - m; y++)
      n += black(0, y) + black(1, y) + black(c.width - 1, y) + black(c.width - 2, y);
    for (let x = m; x < c.width - m; x++)
      n += black(x, 0) + black(x, 1) + black(x, c.height - 1) + black(x, c.height - 2);
    return n;
  }, png.toString('base64'));
}
const check = (m, tag) => {
  ok(
    m.video[0] === 1440 && m.video[1] === 900 && Math.abs(m.stage - RATIO) <= 0.01,
    `${tag} : cadre au rapport de la vidéo (${m.stage.toFixed(3)} pour ${RATIO.toFixed(3)}, ${m.w}×${m.h})`,
  );
  ok(
    m.bandX < 1 && m.bandY < 1 && m.fill[0] < 1 && m.fill[1] < 1,
    `${tag} : aucune bande noire (${m.bandX.toFixed(1)} px × ${m.bandY.toFixed(1)} px)`,
  );
};

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== Éditeur =====
  for (const [w, h] of [
    [1280, 800],
    [1920, 1100],
  ]) {
    const ctx = await themedContext(b, { viewport: { width: w, height: h }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    const base = state.tables.steps.find((s) => s.demo_id === DEMO);
    const ws = state.tables.workspaces[0].id;
    state.tables.steps.unshift({
      ...base,
      id: 'vid-1',
      position: 0,
      kind: 'video',
      title: 'Saisie de la fiche',
      image_path: null,
      video_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000c1.webm`,
      video_duration_ms: 3000,
      video: { pauses: [], captions: [], hasVoice: false, frames: {} },
    });
    state.tables.steps
      .filter((s) => s.id !== 'vid-1' && s.demo_id === DEMO)
      .forEach((s) => (s.position += 1));
    await install(p, state);
    // Après le faux Supabase : cette vidéo passe en premier
    await p.route(/\/storage\/v1\/object\/sign\/videos\//, serve);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForFunction(() => document.querySelector('.vd-stage video')?.videoWidth > 0, null, {
      timeout: 15000,
    });
    await p.waitForTimeout(400);
    check(await p.evaluate(measure, '.vd-stage'), `éditeur ${w} px`);
    // Règle des temps d'une vidéo de 3 s : une graduation par seconde, aucun libellé en double
    const ticks = await p.locator('.vd-scale span').allTextContents();
    ok(
      ticks.join(' ') === '00:00 00:01 00:02 00:03' && new Set(ticks).size === ticks.length,
      `éditeur ${w} px : règle des temps de 3 s, libellés uniques (${ticks.join(' ')})`,
    );
    const be = await blackEdges(p, '.vd-stage');
    ok(be === 0, `éditeur ${w} px : aucun pixel noir sur les bords du cadre (${be})`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `editeur-rapport-${w}${sfx}.png`) });
    await ctx.close();
  }

  // ===== Lecteur : largeur pleine, puis hauteur limitée (le cadre se rétrécit, sans bande) =====
  const manifest = {
    schemaVersion: 1,
    demoId: PUB,
    versionId: '0b5c1f0e-0000-4000-8000-0000000000c6',
    workspaceId: 'w',
    title: 'Saisir une fiche',
    locale: 'fr',
    publishedAt: '2026-12-02T10:00:00Z',
    theme: {},
    steps: [
      {
        id: 'v1',
        kind: 'video',
        title: 'Saisie de la fiche',
        video: { url: 'assets/v.webm', durationMs: 3000, hasSound: false, autoplayMuted: true },
      },
    ],
  };
  for (const [w, h] of [
    [1280, 900],
    [1440, 640],
    // Vidéo de moins de 480 px de large : la barre garde 480 px, centrée
    [1440, 380],
    // Sous le plancher de 120 px de vidéo : la vidéo garde 120 px et la page défile
    [1440, 320],
  ]) {
    const ctx = await themedContext(b, { viewport: { width: w, height: h }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route('**/assets/v.webm', serve);
    await p.goto(`${PLAYER}/#/d/${PUB}`);
    await p.waitForFunction(() => document.querySelector('.p-video__stage video')?.videoWidth > 0, null, {
      timeout: 15000,
    });
    await p.waitForTimeout(300);
    const m = await p.evaluate(measure, '.p-video__stage');
    check(m, `lecteur ${w}×${h}`);
    const be = await blackEdges(p, '.p-video__stage');
    ok(be === 0, `lecteur ${w}×${h} : aucun pixel noir sur les bords du cadre (${be})`);
    if (h < 700)
      ok(
        m.h <= Math.round(0.72 * h) + 1,
        `lecteur ${w}×${h} : hauteur limitée à 72 % de l’écran (${m.h} px)`,
      );
    // Retouche UX : la barre prend la largeur de la vidéo (480 px au moins, centrée) ; « Pas de son » au bord gauche
    const bar = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const st = r('.p-video__stage');
      const b = r('.p-video__bar');
      const ns = r('.p-video__nosound');
      return {
        vw: st.width,
        vl: st.left,
        bw: b.width,
        bc: b.left + b.width / 2,
        vc: st.left + st.width / 2,
        nl: ns.left,
      };
    });
    const want = Math.max(480, bar.vw);
    ok(
      Math.abs(bar.bw - want) <= 1 && Math.abs(bar.bc - bar.vc) <= 1,
      `lecteur ${w}×${h} : barre de ${Math.round(bar.bw)} px pour une vidéo de ${Math.round(bar.vw)} px (${Math.round(want)} attendus), centrée`,
    );
    ok(Math.abs(bar.nl - bar.vl) <= 1, `lecteur ${w}×${h} : « Pas de son » au bord gauche de la vidéo`);
    // Retouche UX (écran bas) : de haut en bas, titre, vidéo, barre, « Pas de son », navigation et pied ne se
    // touchent jamais ; vidéo de 120 px au moins (la page défile en dessous)
    const fit = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const order = [
        '.p-top',
        '.p-video__stage',
        '.p-video__bar',
        '.p-video__nosound',
        '.p-controls',
        '.p-branding',
      ];
      const boxes = order.map(r);
      const gaps = boxes.slice(1).map((b, i) => Math.round((b.top - boxes[i].bottom) * 10) / 10);
      const root = document.querySelector('.p-root');
      return {
        gaps,
        video: Math.round(r('.p-video__stage').height),
        scroll: root.scrollHeight > root.clientHeight,
      };
    });
    ok(
      fit.gaps.every((g) => g >= 0),
      `lecteur ${w}×${h} : titre, vidéo, barre, « Pas de son », navigation et pied sans chevauchement (écarts ${fit.gaps.join(', ')} px)`,
    );
    ok(fit.video >= 120, `lecteur ${w}×${h} : vidéo de ${fit.video} px de haut (120 au moins)`);
    if (h === 320)
      ok(
        fit.scroll && fit.video === 120,
        `lecteur ${w}×${h} : sous le plancher, vidéo de 120 px et page qui défile`,
      );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `lecteur-rapport-${w}x${h}${sfx}.png`) });
    // Écran sous le plancher : la même page défilée jusqu'en bas (navigation et pied)
    if (SHOTS && h === 320) {
      await p.evaluate(() => document.querySelector('.p-root').scrollTo(0, 1e6));
      await p.screenshot({ path: path.join(SHOTS, `lecteur-rapport-${w}x${h}-bas${sfx}.png`) });
    }
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
