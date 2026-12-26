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

  // ===== Panneau (section Webcam) et frise (ligne Webcam) =====
  const editor = async (webcam) => {
    const ctx = await themedContext(b, { viewport: { width: 1920, height: 1200 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    const base = state.tables.steps.find((x) => x.demo_id === DEMO);
    const ws = state.tables.workspaces[0].id;
    state.tables.steps.unshift({
      ...base,
      id: 'vid-1',
      position: 0,
      kind: 'video',
      title: 'Saisie de la fiche',
      image_path: null,
      video_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000c1.webm`,
      webcam_path: webcam ? `${ws}/${DEMO}/${CAM_ID}.webm` : null,
      video_duration_ms: 3000,
      // Une coupe : grisée sur la ligne Pauses et sur la barre Webcam, aux mêmes endroits
      video: {
        pauses: [],
        captions: [],
        cuts: [{ from: 1000, to: 1500 }],
        hasVoice: false,
        frames: {},
        ...(webcam ? { webcam } : {}),
      },
    });
    state.tables.steps
      .filter((x) => x.id !== 'vid-1' && x.demo_id === DEMO)
      .forEach((x) => (x.position += 1));
    await install(p, state);
    await p.route(/\/storage\/v1\/object\/sign\/videos\//, serve);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForFunction(() => document.querySelector('.vd-stage > video')?.readyState >= 2, null, {
      timeout: 15000,
    });
    await p.waitForTimeout(400);
    return { ctx, p, state };
  };
  const panel = (p) =>
    p.evaluate(() => {
      const sec = document.querySelector('.vd-cam');
      const titles = [...document.querySelectorAll('.ed-tool .sec > .sec-title')].map((x) =>
        x.textContent.trim(),
      );
      const rows = sec ? [...sec.querySelectorAll('.vd-cam__row')] : [];
      const lane = document.querySelector('.vd-camlane');
      const bar = document.querySelector('.vd-cambar');
      const lbl = document.querySelector('.vd-lbl--webcam');
      return {
        titles,
        has: !!sec,
        sw: sec?.querySelector('input[role=switch]')?.checked ?? null,
        swName: sec?.querySelector('input[role=switch]')?.getAttribute('aria-label') ?? null,
        pos: sec
          ? [...sec.querySelectorAll('[role=radiogroup]')[0].querySelectorAll('[role=radio]')].map(
              (x) => `${x.getAttribute('aria-label')}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`,
            )
          : [],
        size: sec
          ? [...sec.querySelectorAll('[role=radiogroup]')[1].querySelectorAll('[role=radio]')].map(
              (x) => `${x.textContent}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`,
            )
          : [],
        dis: rows.map((r) => `${r.getAttribute('aria-disabled')}:${getComputedStyle(r).opacity}`),
        note: sec?.querySelector('.vd-cam__note')?.textContent ?? null,
        lane: lane ? Math.round(lane.getBoundingClientRect().height) : null,
        bar: bar ? { text: bar.textContent, off: bar.classList.contains('is-off') } : null,
        lbl: lbl?.textContent ?? null,
        bubble: !!document.querySelector('.vd-stage .p-cam'),
        // Recette UX : segmenté Position (4 icônes, aligné à droite), barre centrée, coupes grisées
        seg: (() => {
          const g = sec?.querySelector('.vd-cam__row--pos [role=radiogroup]');
          const f = g?.closest('.field');
          if (!g || !f) return null;
          const a = g.getBoundingClientRect();
          const b = f.getBoundingClientRect();
          const btns = [...g.querySelectorAll('[role=radio]')].map((x) =>
            Math.round(x.getBoundingClientRect().width),
          );
          return { w: Math.round(a.width), right: Math.round(b.right - a.right), btns };
        })(),
        barBox: (() => {
          if (!bar || !lane) return null;
          const a = bar.getBoundingClientRect();
          const l = lane.getBoundingClientRect();
          return { h: Math.round(a.height), mid: Math.round(a.top + a.height / 2 - (l.top + l.height / 2)) };
        })(),
        // Recette UX : passage coupé = une bande pleine sur toute la hauteur des lignes, sous les contenus
        cuts: (() => {
          const cols = [...document.querySelectorAll('.vd-cutcol')];
          const c = cols[0];
          if (!c) return { n: 0 };
          const r = c.getBoundingClientRect();
          const lanes = document.querySelector('.vd-lanes').getBoundingClientRect();
          const first = document.querySelector('.vd-track').getBoundingClientRect();
          const last = (
            document.querySelector('.vd-camlane') ?? document.querySelector('.vd-subtrack')
          ).getBoundingClientRect();
          const cs = getComputedStyle(c);
          // Couleur d'un fond calculé (rgb, rgba ou color(srgb …)) en [r, g, b, a] de 0 à 1
          const rgba = (v) => {
            const n = (v.match(/[\d.]+/g) || []).map(Number);
            return v.startsWith('color(')
              ? [n[0], n[1], n[2], n[3] ?? 1]
              : [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1];
          };
          const empty = document.querySelector('.vd-track .vd-empty');
          const lane = rgba(getComputedStyle(document.querySelector('.vd-track')).backgroundColor);
          const band = rgba(cs.backgroundColor);
          const under = lane.slice(0, 3).map((x, k) => band[k] * band[3] + x * (1 - band[3]));
          const text = rgba(getComputedStyle(empty).color);
          const lum = (c3) =>
            c3
              .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
              .reduce((a, x, k) => a + x * [0.2126, 0.7152, 0.0722][k], 0);
          const [L1, L2] = [lum(text.slice(0, 3)), lum(under)].sort((a, b) => b - a);
          const er = empty.getBoundingClientRect();
          return {
            n: cols.length,
            top: Math.round(r.top - first.top),
            bottom: Math.round(r.bottom - last.bottom),
            left: Math.round(r.left - lanes.left - lanes.width / 3),
            width: Math.round(r.width - lanes.width / 6),
            plain: cs.backgroundImage === 'none' && band[3] > 0.05 && band[3] < 0.2,
            // Recette UX : ni filet ni bordure, le fond plein marque les bords
            noBorder:
              cs.boxShadow === 'none' &&
              ['Top', 'Right', 'Bottom', 'Left'].every((k) => cs[`border${k}Width`] === '0px') &&
              cs.outlineStyle === 'none',
            over: er.left < r.right && er.right > r.left,
            // Recette UX : chaque texte, pastille ou onde que croise un bord de la bande est au-dessus d'elle :
            // z-index plus grand, dans le même plan (la ligne ne crée pas son propre plan)
            linesUnder: (() => {
              const zc = Number(cs.zIndex);
              // La barre Webcam est un fond (dessous) ; son icône et son texte comptent comme des textes
              const els = [...document.querySelectorAll('.vd-lane > :not(.vd-cambar), .vd-cambar > *')];
              const hits = els.filter((e) => {
                const b = e.getBoundingClientRect();
                return [r.left, r.right].some((x) => b.left < x && b.right > x) && b.width > 0;
              });
              // Aucun parent jusqu'aux lignes ne crée de plan : le z-index se compare bien à celui de la bande
              const flat = (e) => {
                for (let l = e.parentElement; l && !l.classList.contains('vd-lanes'); l = l.parentElement) {
                  const k = getComputedStyle(l);
                  if (
                    k.zIndex !== 'auto' ||
                    k.opacity !== '1' ||
                    k.transform !== 'none' ||
                    k.isolation !== 'auto'
                  )
                    return false;
                }
                return true;
              };
              const bad = hits
                .filter((e) => !(Number(getComputedStyle(e).zIndex) > zc && flat(e)))
                .map((e) => `${e.className?.baseVal ?? e.className}:${getComputedStyle(e).zIndex}`);
              return { n: hits.length, bad };
            })(),
            // La bande se voit aussi sur la ligne Webcam (la barre est dessous)
            onCam: (() => {
              const b = document.querySelector('.vd-cambar');
              if (!b) return true;
              const x = r.left + r.width / 2;
              const y = b.getBoundingClientRect().top + b.getBoundingClientRect().height / 2;
              return (
                document.elementsFromPoint(x, y).indexOf(c) < document.elementsFromPoint(x, y).indexOf(b)
              );
            })(),
            contrast: Math.round(((L1 + 0.05) / (L2 + 0.05)) * 100) / 100,
          };
        })(),
        focus: document.activeElement?.getAttribute('aria-label') ?? null,
      };
    });
  {
    const { ctx, p, state } = await editor({ show: true, pos: 'br', size: 'm' });
    let m = await panel(p);
    const order = m.titles.map((x) => x.replace(/\s*\(\d+\)$/, ''));
    const iC = order.findIndex((x) => /^Sous-titres/.test(x));
    const iW = order.indexOf('Webcam');
    const iL = order.indexOf('Lecture');
    ok(
      m.has && iC >= 0 && iW === iC + 1 && iL === iW + 1,
      `panneau : section Webcam après Sous-titres, avant Lecture (${order.join(' | ')})`,
    );
    ok(
      m.sw === true &&
        m.swName === 'Afficher la webcam' &&
        m.pos.join('|') === 'En haut à gauche|En haut à droite|En bas à gauche|En bas à droite*' &&
        m.size.join('|') === 'Petite|Moyenne*|Grande',
      `panneau : Afficher, Position (4 coins), Taille ; valeurs de départ (${m.pos.join(', ')} ; ${m.size.join(', ')})`,
    );
    ok(
      m.lane === 20 &&
        m.bar &&
        !m.bar.off &&
        m.bar.text === 'Webcam · en bas à droite, moyenne' &&
        m.lbl === 'Webcam',
      `frise : ligne Webcam de 20 px, « ${m.bar?.text} »`,
    );
    ok(
      !!m.seg &&
        m.seg.btns.length === 4 &&
        m.seg.btns.every((w) => w === 32) &&
        m.seg.w <= 4 * 32 + 3 * 2 + 4 &&
        m.seg.right === 0,
      `panneau : segmenté Position de ${m.seg?.w} px (4 × 32 px), aligné à droite (${JSON.stringify(m.seg)})`,
    );
    ok(
      m.cuts.n === 1 &&
        Math.abs(m.cuts.top) <= 1 &&
        Math.abs(m.cuts.bottom) <= 1 &&
        Math.abs(m.cuts.left) <= 1 &&
        Math.abs(m.cuts.width) <= 1 &&
        m.cuts.plain &&
        m.cuts.onCam,
      `frise : passage coupé, une seule bande pleine de Pauses à Webcam, à sa place (${JSON.stringify(m.cuts)})`,
    );
    ok(m.cuts.noBorder, 'frise : la bande n’a pas de bordure');
    ok(
      m.cuts.linesUnder.n > 0 && m.cuts.linesUnder.bad.length === 0,
      `frise : textes, pastilles et onde au-dessus de la bande (${m.cuts.linesUnder.n} éléments croisés, au-dessous : ${m.cuts.linesUnder.bad.join(', ') || 'aucun'})`,
    );
    ok(
      m.cuts.over && m.cuts.contrast >= 4.5,
      `frise : « Aucune pause · P pour en ajouter » lisible sur la bande (contraste ${m.cuts.contrast})`,
    );
    if (SHOTS) {
      await p.locator('.vd-cam').screenshot({ path: path.join(SHOTS, `panneau-webcam${sfx}.png`) });
      await p.locator('.vd-tracks').screenshot({ path: path.join(SHOTS, `frise-webcam${sfx}.png`) });
    }
    // Position et taille : effet immédiat sur le canevas, enregistré dans l'étape
    await p.locator('.vd-cam [role=radio][aria-label="En haut à gauche"]').click();
    await p.locator('.vd-cam [role=radio]', { hasText: 'Grande' }).click();
    await p.waitForTimeout(300);
    check(await p.evaluate(measure, '.vd-stage'), 'tl', 'l', 'panneau → canevas, en haut à gauche, Grande');
    await p.waitForTimeout(1000);
    const saved = state.tables.steps.find((x) => x.id === 'vid-1').video.webcam;
    ok(
      JSON.stringify(saved) === JSON.stringify({ show: true, pos: 'tl', size: 'l' }),
      `panneau : réglages enregistrés dans l'étape (${JSON.stringify(saved)})`,
    );
    m = await panel(p);
    ok(m.bar?.text === 'Webcam · en haut à gauche, grande', `frise : texte à jour (« ${m.bar?.text} »)`);
    // Flèches du clavier dans le groupe Position
    await p.locator('.vd-cam [role=radio][aria-label="En haut à gauche"]').focus();
    await p.keyboard.press('ArrowRight');
    m = await panel(p);
    ok(m.pos[1] === 'En haut à droite*', `panneau : flèche à droite, en haut à droite (${m.pos.join(', ')})`);
    // Masquer : plus de bulle, Position et Taille inactives, note ; frise hachurée, « Masquée »
    await p.locator('.vd-cam input[role=switch]').click();
    await p.waitForTimeout(300);
    m = await panel(p);
    ok(
      !m.bubble &&
        m.sw === false &&
        m.dis.every((x) => x === 'true:0.45') &&
        m.note ===
          'Masquée\u00a0: elle n’est pas publiée. L’enregistrement reste dans votre espace\u00a0: réactivez «\u202fAfficher\u202f» pour la retrouver.',
      `masquée : plus de bulle, Position et Taille inactives à 45 %, note (${m.dis.join(', ')})`,
    );
    ok(
      m.bar?.off && m.bar.text === 'Webcam masquée' && m.lbl === 'WebcamMasquée',
      `frise masquée : barre hachurée « ${m.bar?.text} », « Masquée » sous l’étiquette`,
    );
    const lblFit = await p.evaluate(() => {
      const l = document.querySelector('.vd-lbl--webcam').getBoundingClientRect();
      const t = document.querySelector('.vd-lbl--webcam .vd-lbl__muted').getBoundingClientRect();
      return Math.round(l.bottom - t.bottom);
    });
    ok(
      m.lane === 28 && m.barBox?.h === 20 && Math.abs(m.barBox.mid) <= 1 && lblFit >= 0,
      `frise masquée : ligne de 28 px, barre de 20 px centrée, « Masquée » dans la ligne (${m.lane} px, ${JSON.stringify(m.barBox)}, ${lblFit} px de marge)`,
    );
    if (SHOTS) {
      await p.locator('.vd-cam').screenshot({ path: path.join(SHOTS, `panneau-webcam-masquee${sfx}.png`) });
      await p.locator('.vd-tracks').screenshot({ path: path.join(SHOTS, `frise-webcam-masquee${sfx}.png`) });
    }
    // Un clic sur la barre de la frise : focus sur « Afficher » dans le panneau
    await p
      .locator('input[role=switch]')
      .first()
      .evaluate((x) => x.blur());
    await p.locator('.vd-cambar').click();
    await p.waitForTimeout(300);
    m = await panel(p);
    ok(
      m.focus === 'Afficher la webcam',
      `frise : un clic sur la barre Webcam donne le focus à « Afficher » (${m.focus})`,
    );
    await ctx.close();
  }
  // Sans webcam à part : ni section, ni ligne
  {
    const { ctx, p } = await editor(null);
    const m = await panel(p);
    ok(
      !m.has && m.lane === null && m.lbl === null,
      'sans webcam à part : ni section Webcam, ni ligne de frise',
    );
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
