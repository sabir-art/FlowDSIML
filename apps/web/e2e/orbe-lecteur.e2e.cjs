/**
 * Orbe v4, lot 1 : 3e lecteur audio « Orbe » dans le lecteur publié (spec d'intégration
 * docs/ux/propositions/orbe-v4-integration/spec.md, §2, §4, §5 et §7).
 *  1. réglage player « orb » et orbLook : l'orbe s'affiche, avec l'affichage choisi en clair et l'orbe
 *     d'origine en sombre ; three.js n'est chargé que dans ce cas ;
 *  2. nom accessible qui suit l'état ; clavier : focus, Entrée, Espace ; pastille du temps au focus ;
 *  3. sans WebGL, ou three.js bloqué : globe CSS, bouton qui marche, aucune erreur ;
 *  4. mouvement réduit : déplacement et écrasement nuls (probe du moteur) ;
 *  5. un seul canvas WebGL par page ; aucune boucle onglet caché ;
 *  6. 390 px : l'orbe ne chevauche ni la barre ni les sous-titres ;
 *  7. la zone cliquable de l'étape passe sous l'orbe : il glisse seul en bas à gauche (Mouvement).
 * Données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/orbe-lecteur.e2e.cjs
 */
require('./_delai.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const { THEME, sfx } = require('./_theme.cjs');
const PID = '0b5c1f0e-0000-4000-8000-0000000000e1';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const png = fs.readFileSync(path.join(__dirname, 'fixture.png'));

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** WAV PCM 16 bits mono, 8 kHz : une tonalité de `sec` secondes (le niveau de la voix n’est pas nul). */
function wav(sec) {
  const n = 8000 * sec;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / 8000)), 44 + i * 2);
  return b;
}

const manifest = (voice, steps) => ({
  schemaVersion: 1,
  demoId: PID,
  versionId: '0b5c1f0e-0000-4000-8000-0000000000e9',
  workspaceId: 'w',
  title: 'Saisir un congé',
  locale: 'fr',
  publishedAt: '2026-11-30T10:00:00Z',
  theme: {},
  voice,
  steps: steps ?? [
    {
      id: 'a1',
      kind: 'text',
      title: 'Bienvenue',
      body: 'Ce module présente la demande de congé.',
      voice: {
        src: 'assets/voice-a1.wav',
        durationMs: 3000,
        transcript: 'Bienvenue. Ce module présente la demande de congé.',
        autoplay: false,
      },
    },
    { id: 'a2', kind: 'text', title: 'Fin', body: 'Merci.' },
  ],
});

async function open(b, m, o = {}) {
  const ctx = await b.newContext({
    viewport: o.viewport ?? { width: 1280, height: 800 },
    locale: 'fr-FR',
    // Thème des captures (THEME=dark) sauf quand le test fixe lui-même le thème
    colorScheme: (o.dark ?? THEME === 'dark') ? 'dark' : 'light',
    reducedMotion: o.reduced ? 'reduce' : 'no-preference',
  });
  if (o.sound) await ctx.addInitScript(() => sessionStorage.setItem('fd.voice.sound', '1'));
  if (o.init) await ctx.addInitScript(o.init);
  if (o.noWebgl)
    await ctx.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (k, ...a) {
        return /webgl/.test(k) ? null : get.call(this, k, ...a);
      };
    });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  const three = [];
  p.on(
    'request',
    (r) => /three\.module|\/three\/build\/|\/deps\/three\.js/.test(r.url()) && three.push(r.url()),
  );
  if (o.blockThree) await p.route(/three\.module|\/three\/build\/|\/deps\/three\.js/, (r) => r.abort());
  await p.route('**/functions/v1/open-demo', (r) =>
    r.fulfill({
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ status: 'ok', manifest: m }),
    }),
  );
  await p.route('**/assets/voice-a1.wav', (r) =>
    r.fulfill({ contentType: 'audio/wav', headers: cors, body: wav(3) }),
  );
  await p.route('**/assets/*.webp', (r) => r.fulfill({ contentType: 'image/png', headers: cors, body: png }));
  await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
  await p.goto(`${PLAYER}/#/d/${PID}`);
  await p.locator('.p-controls').waitFor();
  return { ctx, p, errors, three };
}
/**
 * Départ de la mesure : l'appui reçu par la page, et non l'envoi par le test. Témoin : une minuterie de 150 ms lancée au
 * même instant. Quand la machine est chargée, elle prend le même retard que celle du lecteur : la comparaison reste exacte.
 */
const temoin = (p) =>
  p.evaluate(() => {
    const sur = (e) => {
      if (e.key !== 'ArrowRight') return;
      removeEventListener('keydown', sur, true);
      window.__orbLog.push({ s: 'flèche droite', t: performance.now() });
      setTimeout(() => (window.__temoin = performance.now()), 150);
    };
    addEventListener('keydown', sur, true);
  });
/** Pastille ouverte au focus : elle et le bouton Sous-titres sont entièrement dans la fenêtre. */
async function pillInView(p) {
  await p.locator('.p-orb-btn').focus();
  await p.locator('.p-orb-pill').waitFor();
  return p.evaluate(() => {
    const inV = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    };
    const pill = document.querySelector('.p-orb-pill');
    const cc = pill.querySelector('.p-voice-cc-btn');
    const o = document.querySelector('.p-orb-btn').getBoundingClientRect();
    const r = pill.getBoundingClientRect();
    return {
      pill: inV(pill),
      cc: cc ? inV(cc) : null,
      side: r.left >= o.right ? 'droite' : 'gauche',
      x: [Math.round(r.left), Math.round(r.right)],
    };
  });
}
/** Attend que la place de l'orbe ne bouge plus (transition de left et top). */
async function settled(p) {
  await p.waitForFunction(
    () =>
      new Promise((res) => {
        const e = document.querySelector('.p-orb-btn');
        const a = e.getBoundingClientRect();
        setTimeout(() => {
          const b = e.getBoundingClientRect();
          res(Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5);
        }, 120);
      }),
    null,
    { timeout: 8000, polling: 50 },
  );
  return p.locator('.p-orb-btn').boundingBox();
}
const waitGl = (p, v) =>
  p.waitForFunction((x) => document.querySelector('.fd-orb')?.dataset.gl === x, v, { timeout: 15000 });

(async () => {
  const b = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
  });

  // ===== 0. Lecteur « Bulle » : ni orbe ni three.js =====
  {
    const { ctx, p, three } = await open(b, manifest({ captions: true, player: 'bubble' }));
    await p.locator('.p-voice-line').waitFor();
    await p.waitForTimeout(800);
    ok(
      (await p.locator('.p-orb').count()) === 0 && three.length === 0,
      'lecteur Bulle : pas d’orbe, three.js jamais chargé',
    );
    await ctx.close();
  }

  // ===== 1. Orbe, Aura par défaut en clair =====
  const { ctx, p, errors, three } = await open(b, manifest({ captions: true, player: 'orb' }), {
    dark: false,
  });
  const btn = p.getByRole('button', { name: 'Écouter la voix off' });
  await btn.waitFor({ timeout: 10000 });
  await waitGl(p, 'on');
  ok(
    (await p.locator('.fd-orb').getAttribute('data-look')) === 'C' && three.length > 0,
    `orbe affichée, Aura en clair, three.js chargé à la demande (${three.length} requête)`,
  );
  ok(
    (await p.locator('.p-voice-toggle, .p-sound-btn, .p-cc').count()) === 0 &&
      (await p.locator('.p-voice-line').count()) === 0,
    'les boutons de voix de la barre et la ligne de la bulle laissent la place à l’orbe',
  );
  // Place : bord du globe à 24 px du bord droit, centré sur la hauteur de la barre
  const place = await p.evaluate(() => {
    const o = document.querySelector('.p-orb-btn').getBoundingClientRect();
    const c = document.querySelector('.p-controls').getBoundingClientRect();
    const st = document.querySelector('.fd-orb__stage').getBoundingClientRect();
    return {
      w: o.width,
      right: innerWidth - o.right,
      dy: Math.round(o.top + o.height / 2 - (c.top + c.height / 2)),
      halo: Math.round(innerHeight - st.bottom),
    };
  });
  ok(
    place.w === 72 && Math.abs(place.right - 24) <= 1 && place.dy <= 0 && place.dy >= -10 && place.halo >= 0,
    `72 px, à 24 px du bord droit, sur la barre, halo entier au-dessus du bas (${JSON.stringify(place)})`,
  );
  const pr = await pillInView(p);
  // Bouton Sous-titres rond, à 4 px du bout de la gélule (recette UX, variante A)
  const forme = await p.evaluate(() => {
    const pill = document.querySelector('.p-orb-pill').getBoundingClientRect();
    const b = document.querySelector('.p-orb-pill .p-voice-cc-btn');
    const r = b.getBoundingClientRect();
    return {
      rayon: getComputedStyle(b).borderRadius,
      w: Math.round(r.width),
      bout: Math.round(pill.right - r.right),
      haut: Math.round(r.top - pill.top),
    };
  });
  ok(
    forme.w === 28 && parseFloat(forme.rayon) >= 14 && forme.bout === 4 && forme.haut === 4,
    `Sous-titres : bouton rond de 28 px, concentrique à la gélule (${JSON.stringify(forme)})`,
  );
  ok(
    pr.pill && pr.cc && pr.side === 'gauche',
    `orbe à droite : pastille à sa gauche, entière (${JSON.stringify(pr)})`,
  );
  await p.locator('body').click({ position: { x: 10, y: 400 } });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/orbe-lecteur-arret.png` });

  // ===== 2. Clavier et nom accessible =====
  await btn.focus();
  const pill = p.locator('.p-orb-pill');
  ok(
    (await pill.isVisible()) && /0:00 \/ 0:03/.test(await pill.innerText()),
    `focus : pastille du temps à gauche (${(await pill.innerText()).trim()})`,
  );
  await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'La voix off parle — mettre en pause' }).waitFor({ timeout: 8000 });
  ok(
    (await p.locator('.p-orb').getAttribute('data-state')) === 'speaking' &&
      (await p.locator('.p-orb-btn').getAttribute('aria-pressed')) === 'true' &&
      !(await p.locator('audio').evaluate((a) => a.paused)),
    'Entrée : la voix parle, « La voix off parle — mettre en pause », aria-pressed',
  );
  await p.waitForTimeout(600);
  const lvl = await p.locator('.p-orb').evaluate((e) => e.orb?.engine?.probe().voice ?? -1);
  ok(lvl > 0, `Parole : niveau de la voix lu par l’analyseur (${lvl.toFixed?.(3)})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/orbe-lecteur-parole.png` });
  await p.keyboard.press(' ');
  await p
    .getByRole('button', { name: 'Voix off en pause — reprendre la lecture' })
    .waitFor({ timeout: 5000 });
  ok(
    (await p.locator('.p-orb').getAttribute('data-state')) === 'paused' &&
      (await p.locator('audio').evaluate((a) => a.paused)),
    'Espace : pause, « Voix off en pause — reprendre la lecture », icône Pause',
  );
  // Sous-titres depuis la pastille ; touche C du lecteur
  const cc = p.locator('.p-voice-cc');
  const before = await cc.count();
  await p.locator('body').press('c');
  ok(before === 1 && (await cc.count()) === 0, 'touche C : sous-titres masqués');
  await p.locator('body').press('c');

  // ===== 5. Un seul canvas WebGL ; aucune boucle onglet caché =====
  ok((await p.locator('.fd-orb[data-gl="on"]').count()) === 1, 'un seul canvas WebGL vivant');
  const loop = await p.evaluate(async () => {
    const e = document.querySelector('.p-orb').orb.engine;
    const vis = e.running;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const hid = e.running;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    return { vis, hid, back: e.running };
  });
  ok(
    loop.vis && !loop.hid && loop.back,
    `boucle arrêtée onglet caché, reprise au retour (${JSON.stringify(loop)})`,
  );
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await ctx.close();

  // ===== 1 bis. Affichages : Nacre en clair, orbe d'origine en sombre =====
  {
    const x = await open(b, manifest({ captions: true, player: 'orb', orbLook: 'pearl' }), { dark: false });
    await x.p.locator('.p-orb-btn').waitFor();
    const y = await open(b, manifest({ captions: true, player: 'orb', orbLook: 'pearl' }), { dark: true });
    await y.p.locator('.p-orb-btn').waitFor();
    ok(
      (await x.p.locator('.fd-orb').getAttribute('data-look')) === 'D' &&
        (await y.p.locator('.fd-orb').getAttribute('data-look')) === 'dark',
      'Nacre en clair ; orbe d’origine en sombre',
    );
    if (SHOTS) {
      await waitGl(y.p, 'on');
      await y.p.screenshot({ path: `${SHOTS}/orbe-lecteur-sombre.png` });
    }
    await x.ctx.close();
    await y.ctx.close();
  }

  // ===== 3. Sans WebGL, three.js bloqué : globe CSS =====
  for (const [o, nom] of [
    [{ noWebgl: true }, 'sans WebGL'],
    [{ blockThree: true }, 'three.js bloqué'],
  ]) {
    const x = await open(b, manifest({ captions: true, player: 'orb' }), o);
    const bt = x.p.getByRole('button', { name: 'Écouter la voix off' });
    await bt.waitFor();
    await waitGl(x.p, 'off');
    const fb = await x.p.locator('.fd-orb__fallback').evaluate((e) => getComputedStyle(e).opacity);
    await bt.click();
    const parle = await x.p
      .getByRole('button', { name: 'La voix off parle — mettre en pause' })
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false,
      );
    const errs = x.errors.filter((e) => !/three|Failed to load resource/.test(e) || nom === 'sans WebGL');
    ok(
      fb === '1' && parle && errs.length === 0,
      `${nom} : globe CSS, le bouton marche, aucune erreur (${errs.join(' | ')})`,
    );
    if (SHOTS && nom === 'sans WebGL') await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-sans-webgl.png` });
    await x.ctx.close();
  }

  // ===== 4. Mouvement réduit =====
  {
    const x = await open(b, manifest({ captions: true, player: 'orb' }), { reduced: true });
    await waitGl(x.p, 'on');
    const pr = await x.p.locator('.p-orb').evaluate((e) => {
      const g = e.orb.engine;
      g.manual(true);
      e.orb.update({ state: 'moving' });
      g.advance(3);
      return g.probe();
    });
    ok(
      pr.reduced === true && Math.abs(pr.x) < 1e-3 && Math.abs(pr.y) < 0.02 && Math.abs(pr.sx - pr.sy) < 1e-3,
      `mouvement réduit : déplacement et écrasement nuls (x ${pr.x.toFixed(4)}, y ${pr.y.toFixed(4)}, sx-sy ${(pr.sx - pr.sy).toFixed(4)})`,
    );
    await x.ctx.close();
  }

  // ===== 6. 390 px =====
  {
    const x = await open(b, manifest({ captions: true, player: 'orb' }), {
      viewport: { width: 390, height: 844 },
    });
    await x.p.locator('.p-orb-btn').waitFor();
    // Lu une fois l'orbe immobile
    await x.p.waitForTimeout(500);
    await x.p.waitForFunction(() => document.querySelector('.p-orb').getAnimations().length === 0);
    const r = await x.p.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect();
      const o = box('.p-orb-btn');
      const hit = (a, b) =>
        !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const cc = box('.p-voice-cc');
      return {
        w: o.width,
        right: innerWidth - o.right,
        controls: hit(o, box('.p-controls')),
        cc: hit(o, cc),
        center: cc ? Math.abs(o.top + o.height / 2 - (cc.top + cc.height / 2)) : null,
        over: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(
      r.w === 48 && Math.abs(r.right - 16) <= 1 && !r.controls && !r.cc && r.center <= 1 && r.over <= 0,
      `390 px : 48 px à 16 px du bord, sur la ligne des sous-titres, sans chevauchement (${JSON.stringify(r)})`,
    );
    const p390 = await pillInView(x.p);
    ok(
      p390.pill && p390.cc,
      `390 px : pastille et Sous-titres entiers dans la fenêtre (${JSON.stringify(p390)})`,
    );
    if (SHOTS) await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-390.png` });
    // Glissé tout à gauche à 390 px : la pastille passe à droite et reste entière
    const o = await settled(x.p);
    await x.p.mouse.move(o.x + o.width / 2, o.y + o.height / 2);
    await x.p.mouse.down();
    for (let k = 1; k <= 8; k++)
      await x.p.mouse.move(o.x + o.width / 2 - (k * (o.x - 10)) / 8, o.y + o.height / 2);
    await x.p.mouse.up();
    await settled(x.p);
    const g390 = await pillInView(x.p);
    ok(
      g390.pill && g390.cc && g390.side === 'droite',
      `390 px, orbe glissé à gauche : pastille à sa droite, entière (${JSON.stringify(g390)})`,
    );
    await x.ctx.close();
  }

  // ===== 8. Clignotement (WCAG 2.3.1) : 10 états enchaînés, transitions comprises, 60 images/s =====
  for (const dark of [false, true]) {
    const x = await open(b, manifest({ captions: true, player: 'orb' }), { dark });
    await waitGl(x.p, 'on');
    const f = await x.p.locator('.p-orb').evaluate(async (e) => {
      const g = e.orb.engine;
      g.manual(true);
      const cv = e.querySelector('.fd-orb canvas');
      const c2 = document.createElement('canvas');
      c2.width = cv.width;
      c2.height = cv.height;
      const cx = c2.getContext('2d', { willReadFrequently: true });
      const bg = getComputedStyle(document.querySelector('.p-root'))
        .backgroundColor.match(/\d+/g)
        .map(Number);
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      // Luminance relative moyenne d'un carré (canvas composé sur le fond du lecteur)
      const lum = (x0, y0, w) => {
        const d = cx.getImageData(x0, y0, w, w).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3] / 255;
          const px = [0, 1, 2].map((k) => d[i + k] + (1 - a) * bg[k]);
          s += 0.2126 * lin(px[0]) + 0.7152 * lin(px[1]) + 0.0722 * lin(px[2]);
        }
        return s / (d.length / 4);
      };
      const W = c2.width;
      const globe = Math.round(W * 0.56);
      const o = Math.round((W - globe) / 2);
      const blk = Math.max(4, Math.round((38 / 72) * globe * 0.5));
      const series = { globe: [], block: [] };
      const states = [
        'stopped',
        'connecting',
        'listening',
        'moving',
        'receiving',
        'thinking',
        'searching',
        'speaking',
        'paused',
        'error',
      ];
      for (const st of states) {
        e.orb.update({ state: st });
        for (let k = 0; k < 120; k++) {
          g.advance(1 / 60);
          cx.clearRect(0, 0, W, W);
          cx.drawImage(cv, 0, 0);
          series.globe.push(lum(o, o, globe));
          series.block.push(lum(Math.round((W - blk) / 2), Math.round((W - blk) / 2), blk));
        }
        await new Promise((r) => setTimeout(r));
      }
      // Flash : deux variations opposées de 10 % ou plus de la luminance, la plus sombre sous 0,80
      const flashes = (L) => {
        let ext = L[0],
          dir = 0,
          rev = [],
          maxStep = 0;
        for (let i = 1; i < L.length; i++) {
          maxStep = Math.max(maxStep, Math.abs(L[i] - L[i - 1]));
          const d = L[i] - ext;
          if (dir >= 0 && d <= -0.1 && Math.min(L[i], ext) < 0.8) {
            rev.push(i);
            dir = -1;
            ext = L[i];
          } else if (dir <= 0 && d >= 0.1 && Math.min(L[i], ext) < 0.8) {
            rev.push(i);
            dir = 1;
            ext = L[i];
          } else if ((dir >= 0 && L[i] > ext) || (dir <= 0 && L[i] < ext)) ext = L[i];
        }
        let worst = 0;
        for (let i = 0; i < rev.length; i++) {
          const n = rev.filter((r) => r >= rev[i] && r < rev[i] + 60).length;
          worst = Math.max(worst, Math.floor(n / 2));
        }
        return { perSecond: worst, maxStep: Math.round(maxStep * 1000) / 1000 };
      };
      return { globe: flashes(series.globe), block: flashes(series.block), frames: series.globe.length };
    });
    ok(
      f.globe.perSecond <= 3 && f.block.perSecond <= 3,
      `${dark ? 'sombre' : 'clair'} : au plus 3 flashs par seconde (${JSON.stringify(f)})`,
    );
    await x.ctx.close();
  }

  // ===== 9. Changement d'écran : Mouvement le temps de la transition (0,6 à 4 s), puis l'état d'avant =====
  for (const reduced of [false, true]) {
    const v = (id, t) => ({
      id,
      kind: 'text',
      title: t,
      body: 'Texte.',
      voice: { src: 'assets/voice-a1.wav', durationMs: 3000, transcript: t, autoplay: false },
    });
    const x = await open(
      b,
      manifest({ captions: true, player: 'orb' }, [v('m1', 'Un'), v('m2', 'Deux'), v('m3', 'Trois')]),
      {
        reduced,
      },
    );
    await x.p.locator('.p-orb-btn').waitFor();
    // Globe prêt dans les deux modes : la mesure du seuil ne compte pas le chargement de three.js
    await waitGl(x.p, 'on');
    // Journal des états de l'orbe, horodatés dans la page
    await x.p.evaluate(() => {
      const o = document.querySelector('.p-orb');
      window.__orbLog = [{ s: o.dataset.state, t: performance.now() }];
      new MutationObserver(() => window.__orbLog.push({ s: o.dataset.state, t: performance.now() })).observe(
        o,
        {
          attributes: true,
          attributeFilter: ['data-state'],
        },
      );
    });
    await temoin(x.p);
    await x.p.locator('body').press('ArrowRight');
    await x.p.waitForFunction(() => window.__orbLog.some((e) => e.s === 'moving'), null, { timeout: 3000 });
    if (!reduced) {
      // Arbitrage du chef : `move` réservé au glissement ; changement d'écran = icône neutre
      const ic = await x.p.locator('.p-orb-badge svg').getAttribute('class');
      if (SHOTS)
        await x.p.locator('.p-orb').screenshot({ path: `${SHOTS}/orbe-lecteur-ecran-icone${sfx}.png` });
      ok(
        /lucide-arrow-right-left/.test(ic) && !/lucide-move\b/.test(ic),
        `changement d’écran : icône neutre arrow-right-left dans la pastille (${ic})`,
      );
    }
    const pos = [];
    if (reduced) {
      for (let k = 0; k < 5; k++) {
        await x.p.waitForTimeout(100);
        const pr = await x.p.locator('.p-orb').evaluate((e) => e.orb?.engine?.probe() ?? null);
        if (pr) pos.push(Math.hypot(pr.x, pr.y));
      }
    }
    await x.p.waitForFunction(
      () => {
        const l = window.__orbLog;
        const i = l.findIndex((e) => e.s === 'moving');
        return i >= 0 && l.slice(i + 1).some((e) => e.s !== 'moving');
      },
      null,
      { timeout: 6000 },
    );
    const log = await x.p.evaluate(() => window.__orbLog);
    const t150 = await x.p.evaluate(() => window.__temoin);
    const i = log.findIndex((e) => e.s === 'moving');
    const j = log.findIndex((e, k) => k > i && e.s !== 'moving');
    const ms = Math.round(log[j].t - log[i].t);
    // Règle UX 3073e0f4 : sans voix, Mouvement après 150 ms, puis 0,6 s au moins
    const delay = Math.round(log[i].t - log.find((e) => e.s === 'flèche droite').t);
    ok(
      delay >= 150 &&
        log[i].t - t150 < 100 &&
        ms >= 600 &&
        ms <= 4000 &&
        log[j].s === 'stopped' &&
        log[0].s === 'stopped',
      `${reduced ? 'mouvement réduit · ' : ''}étape suivante sans voix : Mouvement après ${delay} ms (150 au moins, moins de 100 après le témoin : ${Math.round(log[i].t - t150)}), pendant ${ms} ms (0,6 s au moins), puis l’état d’avant (${log.map((e) => e.s).join(' > ')})`,
    );
    if (!reduced) {
      // Plan de recette, point 4 : pause, reprise, sous-titres (C), survol : aucun Mouvement
      await x.p.evaluate(() => (window.__orbLog = []));
      const btn = x.p.locator('.p-orb-btn');
      await btn.focus();
      await x.p.keyboard.press('Enter');
      await x.p.waitForTimeout(500);
      await x.p.keyboard.press('Enter');
      await x.p.locator('body').press('c');
      await x.p.locator('body').press('c');
      await btn.hover();
      await x.p.waitForTimeout(700);
      const l4 = await x.p.evaluate(() => window.__orbLog.map((e) => e.s));
      ok(
        !l4.includes('moving'),
        `pause, reprise, sous-titres, survol : aucun Mouvement (${l4.join(' > ') || 'aucun changement'})`,
      );
      // Point 14 : 5 changements d'étape en 2 s : un seul Mouvement, sans empilement, un seul canvas
      await x.p.evaluate(() => (window.__orbLog = []));
      for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight']) {
        await x.p.locator('body').press(k);
        await x.p.waitForTimeout(400);
      }
      await x.p.waitForFunction(() => document.querySelector('.p-orb')?.dataset.state !== 'moving', null, {
        timeout: 6000,
      });
      const l14 = await x.p.evaluate(() => window.__orbLog.map((e) => e.s));
      ok(
        l14.filter((st) => st === 'moving').length === 1 &&
          (await x.p.locator('.fd-orb canvas').count()) === 1,
        `5 changements d’étape en 2 s : un seul Mouvement, un seul canvas (${l14.join(' > ')})`,
      );
    }
    if (reduced)
      ok(
        pos.length > 0 && pos.every((d) => d < 0.02),
        `mouvement réduit : l’orbe ne se déplace pas, seul l’éclairage change (${pos.map((d) => d.toFixed(3)).join(', ')})`,
      );
    await x.ctx.close();
  }

  // ===== 9 bis. Étape à voix automatique : la voix démarre avant 150 ms, Parole sans Mouvement (UX 3073e0f4) =====
  {
    const v = (id, t, auto) => ({
      id,
      kind: 'text',
      title: t,
      body: 'Texte.',
      voice: { src: 'assets/voice-a1.wav', durationMs: 3000, transcript: t, autoplay: auto },
    });
    const x = await open(
      b,
      manifest({ captions: false, player: 'orb' }, [v('a1', 'Un', false), v('a2', 'Deux', true)]),
      { sound: true },
    );
    await x.p.locator('.p-orb-btn').waitFor();
    await waitGl(x.p, 'on');
    await x.p.evaluate(() => {
      const o = document.querySelector('.p-orb');
      const a = document.querySelector('audio');
      window.__orbLog = [{ s: o.dataset.state, t: performance.now() }];
      new MutationObserver(() => window.__orbLog.push({ s: o.dataset.state, t: performance.now() })).observe(
        o,
        { attributes: true, attributeFilter: ['data-state'] },
      );
      a?.addEventListener('playing', () =>
        window.__orbLog.push({ s: 'audio:playing', t: performance.now() }),
      );
    });
    await temoin(x.p);
    await x.p.locator('body').press('ArrowRight');
    await x.p.waitForFunction(() => window.__orbLog.some((e) => e.s === 'audio:playing'), null, {
      timeout: 5000,
    });
    await x.p.waitForTimeout(600);
    const log = await x.p.evaluate(() => window.__orbLog);
    const t150 = await x.p.evaluate(() => window.__temoin);
    const ip = log.findIndex((e) => e.s === 'audio:playing');
    const st = await x.p.locator('.p-orb').getAttribute('data-state');
    if (SHOTS) {
      // Recette UX de 605b2908 : journal des états, en ms depuis l'appui sur la flèche (négatif : état de départ)
      const t0 = log.find((e) => e.s === 'flèche droite').t;
      fs.writeFileSync(
        `${SHOTS}/orbe-lecteur-journal-voix${sfx}.txt`,
        log.map((e) => `${String(Math.round(e.t - t0)).padStart(6)} ms  ${e.s}`).join('\n') + '\n',
      );
      await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-voix-parole${sfx}.png` });
    }
    // Règle UX 3073e0f4 : la voix démarre avant 150 ms, l'orbe passe directement en Parole, sans Mouvement
    const voiceMs = Math.round(log[ip].t - log.find((e) => e.s === 'flèche droite').t);
    ok(
      log[ip].t < t150 && !log.some((e) => e.s === 'moving') && st === 'speaking',
      `étape à voix automatique (voix à ${voiceMs} ms) : aucun Mouvement, directement la Parole (${log
        .map((e) => e.s)
        .join(' > ')})`,
    );
    await x.ctx.close();
  }

  // ===== 7. Zone cliquable sous l'orbe : il s'écarte en bas à gauche =====
  {
    const steps = [
      {
        id: 'i1',
        kind: 'image',
        image: { url: 'assets/a.webp', width: 1100, height: 750 },
        voice: {
          src: 'assets/voice-a1.wav',
          durationMs: 3000,
          transcript: 'Cliquez sur Valider.',
          autoplay: false,
        },
        hotspots: [
          { id: 'h1', x: 0.9, y: 0.86, w: 0.09, h: 0.12, title: 'Valider', body: '', placement: 'auto' },
        ],
      },
      { id: 'i2', kind: 'text', title: 'Fin', body: 'Merci.' },
    ];
    const x = await open(b, manifest({ captions: false, player: 'orb' }, steps));
    await x.p.locator('.p-orb-btn').waitFor();
    const hs = x.p.locator('.p-beacon').first();
    await hs.waitFor();
    // Le visiteur glisse l'orbe (état Mouvement) et la lâche sur la zone cliquable de l'étape
    // Place stable (l'orbe se place sur la barre avec une transition) avant de le saisir
    const o0 = await settled(x.p);
    const z0 = await hs.boundingBox();
    await x.p.mouse.move(o0.x + o0.width / 2, o0.y + o0.height / 2);
    await x.p.mouse.down();
    for (let k = 1; k <= 10; k++)
      await x.p.mouse.move(
        o0.x + o0.width / 2 + ((z0.x + z0.width / 2 - o0.x - o0.width / 2) * k) / 10,
        o0.y + o0.height / 2 + ((z0.y + z0.height / 2 - o0.y - o0.height / 2) * k) / 10,
      );
    const enMouvement = await x.p
      .waitForFunction(() => document.querySelector('.p-orb').dataset.state === 'moving', null, {
        timeout: 3000,
      })
      .then(
        () => true,
        () => false,
      );
    const icDrag = await x.p.locator('.p-orb-badge svg').getAttribute('class');
    if (SHOTS)
      await x.p.locator('.p-orb').screenshot({ path: `${SHOTS}/orbe-lecteur-glisse-icone${sfx}.png` });
    await x.p.mouse.up();
    ok(enMouvement, 'glisser l’orbe : état Mouvement');
    ok(/lucide-move\b/.test(icDrag), `glissement : icône move (${icDrag})`);
    const moved = await x.p
      .waitForFunction(
        () => document.querySelector('.p-orb-btn').getBoundingClientRect().left < innerWidth / 2,
        null,
        {
          timeout: 5000,
        },
      )
      .then(
        () => true,
        () => false,
      );
    await settled(x.p);
    await x.p.waitForFunction(() => document.querySelector('.p-orb').dataset.state !== 'moving', null, {
      timeout: 3000,
    });
    const r = await x.p.evaluate(() => {
      const o = document.querySelector('.p-orb-btn').getBoundingClientRect();
      const z = document.querySelector('.p-beacon').getBoundingClientRect();
      const c = document.querySelector('.p-controls').getBoundingClientRect();
      return {
        left: Math.round(o.left),
        bottom:
          o.top + o.height / 2 - (c.top + c.height / 2) <= 0 &&
          o.top + o.height / 2 - (c.top + c.height / 2) >= -10,
        hit: o.left < z.right && o.right > z.left && o.top < z.bottom && o.bottom > z.top,
      };
    });
    ok(
      moved && !r.hit && Math.abs(r.left - 24) <= 1 && r.bottom,
      `zone cliquable sous l’orbe : il glisse seul en bas à gauche (${JSON.stringify(r)})`,
    );
    const pl = await pillInView(x.p);
    ok(
      pl.pill && pl.side === 'droite',
      `orbe à gauche : pastille à sa droite, entière (${JSON.stringify(pl)})`,
    );
    if (SHOTS) await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-ecart.png` });
    await x.ctx.close();
  }

  // ===== L62 (recette UX du 02/12) : coin choisi, à 16 px des bords de la zone du lecteur, hors de la carte ;
  // Automatique et les coins ne recouvrent jamais le contenu ni le bouton de l'étape =====
  for (const place of ['auto', 'top-left', 'bottom-right']) {
    const x = await open(b, manifest({ captions: true, player: 'orb', orbPlace: place }));
    await x.p.locator('.p-orb-btn').waitFor();
    // Lu une fois l'orbe immobile
    await x.p.waitForTimeout(500);
    await x.p.waitForFunction(() => document.querySelector('.p-orb').getAnimations().length === 0);
    const r = await x.p.evaluate(() => {
      // Les 16 px se comptent depuis l'élément le plus à l'extérieur (globe et badge d'état)
      const g = document.querySelector('.p-orb-btn').getBoundingClientRect();
      const bd = document.querySelector('.p-orb-badge').getBoundingClientRect();
      const o = {
        left: Math.min(g.left, bd.left),
        top: Math.min(g.top, bd.top),
        right: Math.max(g.right, bd.right),
        bottom: Math.max(g.bottom, bd.bottom),
      };
      const z = document.querySelector('.p-stage-wrap').getBoundingClientRect();
      const hit = (e) => {
        const c = e.getBoundingClientRect();
        return o.left < c.right && o.right > c.left && o.top < c.bottom && o.bottom > c.top;
      };
      return {
        l: Math.round(o.left - z.left),
        t: Math.round(o.top - z.top),
        r: Math.round(z.right - o.right),
        b: Math.round(z.bottom - o.bottom),
        surContenu: [...document.querySelectorAll('.p-text-step, .p-text-step button, .p-controls')].some(
          hit,
        ),
      };
    });
    const near =
      place === 'auto' ? true : place === 'top-left' ? r.l === 16 && r.t === 16 : r.r === 16 && r.b === 16;
    ok(
      near && !r.surContenu,
      `orbe « ${place} » : ${place === 'auto' ? 'place automatique' : 'au coin de la zone du lecteur, à 16 px'}, ni sur la carte, ni sur son bouton, ni sur la barre (${JSON.stringify(r)})`,
    );
    if (place === 'bottom-right' && SHOTS) await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-coin.png` });
    if (place === 'top-left') {
      // Le visiteur garde la main : il peut toujours glisser l'orbe
      const o = await x.p.locator('.p-orb-btn').boundingBox();
      await x.p.mouse.move(o.x + o.width / 2, o.y + o.height / 2);
      await x.p.mouse.down();
      await x.p.mouse.move(o.x + o.width / 2 + 200, o.y + o.height / 2 + 160, { steps: 8 });
      await x.p.mouse.up();
      await x.p.waitForTimeout(400);
      const o2 = await x.p.locator('.p-orb-btn').boundingBox();
      ok(
        Math.abs(o2.x - o.x - 200) <= 2 && Math.abs(o2.y - o.y - 160) <= 2,
        `coin choisi : le visiteur peut toujours glisser l'orbe (${Math.round(o2.x - o.x)}, ${Math.round(o2.y - o.y)})`,
      );
      // L62 §3 : sans bouton muet dans la pastille (Orbe v4), la touche M coupe et rétablit le son
      await x.p.locator('body').click({ position: { x: 5, y: 5 } });
      await x.p.keyboard.press('m');
      const mu1 = await x.p.evaluate(() => [...document.querySelectorAll('audio')].some((a) => a.muted));
      await x.p.keyboard.press('m');
      const mu2 = await x.p.evaluate(() => [...document.querySelectorAll('audio')].some((a) => a.muted));
      ok(mu1 && !mu2, `orbe : la touche M coupe puis rétablit le son (${mu1}, ${mu2})`);
    }
    await x.ctx.close();
  }

  // ===== Ouverture : l'orbe s'affiche à sa place, sans traverser l'écran depuis le coin haut gauche =====
  {
    const x = await open(b, manifest({ captions: true, player: 'orb', orbPlace: 'bottom-right' }), {
      init: () => {
        window.__glisse = [];
        document.addEventListener('transitionrun', (e) => {
          if (e.target.matches?.('.p-orb') && e.propertyName === 'transform')
            window.__glisse.push(Math.round(performance.now()));
        });
      },
    });
    await waitGl(x.p, 'on');
    await x.p.waitForTimeout(800);
    const g = await x.p.evaluate(() => window.__glisse);
    ok(
      g.length === 0,
      `ouverture : l’orbe est à sa place d’emblée, sans glissement (${g.length} glissement)`,
    );
    await x.ctx.close();
  }

  // ===== L62 §3 (recette UX du 02/12) : bouton muet après le filet, puis plein écran (r118 : plus de globe), quel que soit le lecteur,
  // synchronisé avec la touche M =====
  for (const player of ['orb', 'bubble', 'bar']) {
    const x = await open(b, manifest({ captions: true, player }), { sound: true });
    const bar = x.p.locator('.p-controls');
    const mute = bar.getByRole('button', { name: 'Couper le son' });
    await mute.waitFor();
    // Après le filet, en premier dans le groupe des outils : muet, plein écran (r118, D23 : plus de globe)
    const left = await x.p.evaluate(() => {
      const kids = [...document.querySelector('.p-controls').children];
      const i = (sel) => kids.findIndex((e) => e.matches(sel));
      const fs = i('.p-fs');
      return i('.p-sep') + 1 === i('.p-mute') && i('.p-lang') === -1 && (fs < 0 || i('.p-mute') + 1 === fs);
    });
    const st = async () => ({
      pressed: await mute.getAttribute('aria-pressed'),
      // Infobulle du lecteur : le title est repris dans data-tip-title
      tip: (await mute.getAttribute('data-tip-title')) ?? (await mute.getAttribute('title')),
      muted: await x.p.evaluate(() => [...document.querySelectorAll('audio')].some((a) => a.muted)),
    });
    const s0 = await st();
    await mute.click();
    const s1 = await st();
    await x.p.locator('body').click({ position: { x: 5, y: 5 } });
    await x.p.keyboard.press('m');
    const s2 = await st();
    ok(
      left &&
        s0.pressed === 'false' &&
        s0.tip === 'Couper le son' &&
        !s0.muted &&
        s1.pressed === 'true' &&
        s1.tip === 'Activer le son' &&
        s1.muted &&
        s2.pressed === 'false' &&
        !s2.muted,
      `lecteur « ${player} » : bouton muet après le filet, puis plein écran (plus de globe, r118), aria-pressed et touche M synchronisés (${JSON.stringify([s0, s1, s2])})`,
    );
    if (player === 'orb' && SHOTS) {
      await mute.click();
      await mute.hover();
      await x.p.waitForTimeout(400);
      await x.p.screenshot({ path: `${SHOTS}/orbe-lecteur-muet.png` });
    }
    await x.ctx.close();
  }

  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
