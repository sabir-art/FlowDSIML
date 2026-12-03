/**
 * VIDEO-ZOOM-01 §1 (§1c) : bulle webcam composée par-dessus la vidéo, dans le lecteur et sur le canevas de l'éditeur.
 * Diamètre = 16, 22 ou 30 % du petit côté de la vidéo affichée (± 1 px), 56 px au moins ; coin choisi, marge de 3 %
 * (16 px au moins) ; cercle à contour de 3 px ; calée sur la vidéo (lecture, déplacement, pause) ; masquée si
 * « afficher » est faux ; aucune bulle sans fichier webcam. Vidéo d'essai 1 440 × 900 et webcam 320 × 320 (motif de
 * test), faux Supabase, données fictives.
 * Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/video-webcam.e2e.cjs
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
const CAM_ID = '0b5c1f0e-0000-4000-8000-0000000000c9';
const files = {
  video: fs.readFileSync(path.join(__dirname, 'fixture-video-1440x900.webm')),
  cam: fs.readFileSync(path.join(__dirname, 'fixture-webcam.webm')),
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const PCT = { s: 0.16, m: 0.22, l: 0.3 };
const POS_FR = {
  tl: 'en haut à gauche',
  tr: 'en haut à droite',
  bl: 'en bas à gauche',
  br: 'en bas à droite',
};
const SIZE_FR = { s: 'Petite', m: 'Moyenne', l: 'Grande' };

/** Sert la vidéo (ou la webcam, d'après le nom du fichier) comme le stockage, requêtes partielles comprises. */
const serve = (r) => {
  const body = /-w-|0000000000c9|w\.webm/.test(r.request().url()) ? files.cam : files.video;
  const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers()['range'] || '');
  if (!m)
    return r.fulfill({ contentType: 'video/webm', headers: { ...cors, 'accept-ranges': 'bytes' }, body });
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : body.length - 1;
  return r.fulfill({
    status: 206,
    contentType: 'video/webm',
    headers: { ...cors, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${body.length}` },
    body: body.subarray(a, b + 1),
  });
};

/** Bulle et cadre de la vidéo, dans la page. */
function measure(stageSel) {
  const stage = document.querySelector(stageSel);
  const cam = stage.querySelector('.p-cam');
  if (!cam) return null;
  const s = stage.getBoundingClientRect();
  const c = cam.getBoundingClientRect();
  const cs = getComputedStyle(cam);
  return {
    sw: s.width,
    sh: s.height,
    d: c.width,
    h: c.height,
    left: c.left - s.left,
    top: c.top - s.top,
    right: s.right - c.right,
    bottom: s.bottom - c.bottom,
    border: cs.borderTopWidth,
    round: cs.borderTopLeftRadius === '50%' || parseFloat(cs.borderTopLeftRadius) >= c.width / 2 - 0.5,
    shadow: cs.boxShadow !== 'none',
  };
}

/** Diamètre, coin et marge attendus (règle de la spec, recalculée ici). */
function check(m, pos, size, tag) {
  if (!m) return ok(false, `${tag} : bulle absente`);
  const short = Math.min(m.sw, m.sh);
  const d = Math.max(56, PCT[size] * short);
  const mg = Math.max(16, 0.03 * short);
  const x = pos === 'tl' || pos === 'bl' ? m.left : m.right;
  const y = pos === 'tl' || pos === 'tr' ? m.top : m.bottom;
  ok(
    Math.abs(m.d - d) <= 1 && Math.abs(m.h - m.d) <= 0.5,
    `${tag} : diamètre ${m.d.toFixed(1)} px pour ${d.toFixed(1)} attendus (${PCT[size] * 100} % de ${Math.round(short)} px)`,
  );
  ok(
    Math.abs(x - mg) <= 1 && Math.abs(y - mg) <= 1,
    `${tag} : ${POS_FR[pos]}, marge de ${x.toFixed(1)} et ${y.toFixed(1)} px (${mg.toFixed(1)} attendus)`,
  );
  ok(m.border === '3px' && m.round && m.shadow, `${tag} : cercle à contour de 3 px, avec ombre`);
}

/** Lecture, déplacement et pause : la webcam suit la vidéo. */
async function sync(p, sel, tag) {
  const t = (s) =>
    p.evaluate((q) => {
      const st = document.querySelector(q);
      const v = st.querySelector(':scope > video');
      const c = st.querySelector('.p-cam video');
      return { v: v.currentTime, c: c.currentTime, vp: v.paused, cp: c.paused };
    }, s);
  await p.evaluate((q) => document.querySelector(q).querySelector(':scope > video').play(), sel);
  await p.waitForTimeout(1000);
  const a = await t(sel);
  ok(
    !a.cp && Math.abs(a.v - a.c) < 0.3,
    `${tag} : la webcam joue avec la vidéo (${a.v.toFixed(2)} s et ${a.c.toFixed(2)} s)`,
  );
  await p.evaluate((q) => {
    const v = document.querySelector(q).querySelector(':scope > video');
    v.pause();
    v.currentTime = 2.2;
  }, sel);
  await p.waitForTimeout(500);
  const b = await t(sel);
  ok(
    b.cp && Math.abs(b.c - 2.2) < 0.2,
    `${tag} : pause et déplacement suivis (webcam à ${b.c.toFixed(2)} s pour 2,20 s)`,
  );
}

const manifest = (webcam) => ({
  schemaVersion: 1,
  demoId: PUB,
  versionId: '0b5c1f0e-0000-4000-8000-0000000000c6',
  workspaceId: 'w',
  title: 'Saisir une fiche',
  locale: 'fr',
  publishedAt: '2026-12-03T10:00:00Z',
  theme: {},
  steps: [
    {
      id: 'v1',
      kind: 'video',
      title: 'Saisie de la fiche',
      video: { url: 'assets/v.webm', durationMs: 3000, hasSound: false, autoplayMuted: false, webcam },
    },
  ],
});

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== Lecteur =====
  const player = async (webcam, viewport) => {
    const ctx = await themedContext(b, { viewport, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest: manifest(webcam) }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route(/assets\/[vw]\.webm/, serve);
    await p.goto(`${PLAYER}/#/d/${PUB}`);
    await p.waitForFunction(() => document.querySelector('.p-video__stage > video')?.videoWidth > 0, null, {
      timeout: 15000,
    });
    if (webcam?.show !== false && webcam)
      await p.waitForFunction(() => document.querySelector('.p-cam video')?.readyState >= 2, null, {
        timeout: 15000,
      });
    await p.waitForTimeout(300);
    return { ctx, p };
  };
  const combos = [
    ['tl', 'm'],
    ['tr', 'm'],
    ['bl', 'm'],
    ['br', 'm'],
    ['br', 's'],
    ['br', 'l'],
  ];
  for (const [pos, size] of combos) {
    const { ctx, p } = await player(
      { url: 'assets/w.webm', show: true, pos, size },
      { width: 1280, height: 900 },
    );
    const tag = `lecteur 1280 px, ${POS_FR[pos]}, ${SIZE_FR[size]}`;
    check(await p.evaluate(measure, '.p-video__stage'), pos, size, tag);
    if (pos === 'br' && size === 'm') await sync(p, '.p-video__stage', 'lecteur');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `lecteur-${pos}-${size}${sfx}.png`) });
    await ctx.close();
  }
  // Plancher de 56 px : lecteur à 390 px, taille Petite
  {
    const { ctx, p } = await player(
      { url: 'assets/w.webm', show: true, pos: 'br', size: 's' },
      { width: 390, height: 844 },
    );
    const m = await p.evaluate(measure, '.p-video__stage');
    check(m, 'br', 's', 'lecteur 390 px, Petite');
    ok(!!m && Math.abs(m.d - 56) <= 1, `lecteur 390 px : plancher de 56 px (${m?.d.toFixed(1)} px)`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `lecteur-plancher-390${sfx}.png`) });
    await ctx.close();
  }
  // Masquée, ou sans fichier webcam (ancienne vidéo) : pas de bulle
  for (const [webcam, label] of [
    [{ url: 'assets/w.webm', show: false, pos: 'br', size: 'm' }, 'bulle masquée'],
    [null, 'ancienne vidéo, sans webcam à part'],
  ]) {
    const { ctx, p } = await player(webcam, { width: 1280, height: 900 });
    ok((await p.locator('.p-cam').count()) === 0, `lecteur : ${label}, aucune bulle`);
    await ctx.close();
  }

  // ===== Canevas de l'éditeur =====
  for (const [pos, size] of combos) {
    const ctx = await themedContext(b, { viewport: { width: 1920, height: 1200 }, locale: 'fr-FR' });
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
      webcam_path: `${ws}/${DEMO}/${CAM_ID}.webm`,
      video_duration_ms: 3000,
      video: { pauses: [], captions: [], hasVoice: false, frames: {}, webcam: { show: true, pos, size } },
    });
    state.tables.steps
      .filter((s) => s.id !== 'vid-1' && s.demo_id === DEMO)
      .forEach((s) => (s.position += 1));
    await install(p, state);
    await p.route(/\/storage\/v1\/object\/sign\/videos\//, serve);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForFunction(() => document.querySelector('.vd-stage .p-cam video')?.readyState >= 2, null, {
      timeout: 15000,
    });
    await p.waitForTimeout(300);
    const tag = `canevas 1920 px, ${POS_FR[pos]}, ${SIZE_FR[size]}`;
    check(await p.evaluate(measure, '.vd-stage'), pos, size, tag);
    if (pos === 'br' && size === 'm') await sync(p, '.vd-stage', 'canevas');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `canevas-${pos}-${size}${sfx}.png`) });
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
