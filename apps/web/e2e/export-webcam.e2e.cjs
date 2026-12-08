/**
 * VIDEO-ZOOM-01 §1d : bulle webcam incrustée dans les exports MP4 et GIF, aux 4 coins, taille Moyenne. Une image est
 * extraite de chaque fichier produit (ffmpeg), puis la bulle y est mesurée : disque violet de la webcam d'essai
 * (fixture-webcam-violet.webm, couleur unie), au coin choisi, diamètre de 22 % du petit côté de la vidéo et marge de
 * 3 % (16 px au moins), contour blanc ; rien aux trois autres coins. Webcam masquée : aucune bulle.
 * Données fictives, faux Supabase. Prérequis : ffmpeg. Usage : [SHOTS_DIR=…] node e2e/export-webcam.e2e.cjs
 */
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport, openExportFromShare } = require('./export-data.cjs');
const { pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const violet = fs.readFileSync(path.join(__dirname, 'fixture-webcam-violet.webm'));
const POS_FR = {
  tl: 'en haut à gauche',
  tr: 'en haut à droite',
  bl: 'en bas à gauche',
  br: 'en bas à droite',
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-export-webcam-'));

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/*
 * Délais (CI de main e30db866, 08/12 : le test est resté 18 min sans rien écrire et la part 4 a été annulée).
 * Chaque attente a sa limite et échoue en disant laquelle ; un délai global coupe le test au pire des cas.
 */
const GLOBAL_MS = 10 * 60_000;
const STEP_MS = 120_000;
const FFMPEG = { timeout: 60_000 };
setTimeout(() => {
  console.log(`NOT OK - délai global de ${GLOBAL_MS / 60_000} min dépassé : test arrêté`);
  process.exit(1);
}, GLOBAL_MS).unref();
/** Attente limitée : échoue avec son nom au lieu de pendre. */
function within(promise, label, ms = STEP_MS) {
  let t;
  return Promise.race([
    promise,
    new Promise((_, no) => {
      t = setTimeout(() => no(new Error(`délai dépassé (${ms / 1000} s) : ${label}`)), ms);
    }),
  ]).finally(() => clearTimeout(t));
}

/** Sert la webcam d'essai comme le stockage (requêtes partielles). */
const serveCam = (route) => {
  const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] || '');
  const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
  if (!m) return route.fulfill({ status: 200, contentType: 'video/webm', headers: cors, body: violet });
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : violet.length - 1;
  return route.fulfill({
    status: 206,
    contentType: 'video/webm',
    headers: { ...cors, 'content-range': `bytes ${a}-${b}/${violet.length}` },
    body: violet.subarray(a, b + 1),
  });
};

/** Image extraite (ffmpeg) puis lue en pixels RVB. */
function frameAt(file, seconds, name) {
  const png = path.join(tmp, `${name}.png`);
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-ss', String(seconds), '-i', file, '-frames:v', '1', png],
    FFMPEG,
  );
  if (SHOTS) fs.copyFileSync(png, path.join(SHOTS, `${name}.png`));
  const [w, h] = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', png],
    FFMPEG,
  )
    .toString()
    .trim()
    .split(',')
    .map(Number);
  const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
    ...FFMPEG,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { w, h, rgb };
}

/**
 * Disque violet (webcam) cherché dans une zone (`zone` : x, y, largeur, hauteur ; toute l'image sinon) : boîte
 * englobante, et contour blanc juste au-dessus et en dessous. La mire de la vidéo d'essai a d'autres teintes proches
 * (damier, petits carrés) : la recherche se limite au coin attendu.
 */
function bubble({ w, h, rgb }, zone = { x: 0, y: 0, w, h }) {
  const px = (x, y) => {
    const i = (Math.round(y) * w + Math.round(x)) * 3;
    return [rgb[i], rgb[i + 1], rgb[i + 2]];
  };
  const isViolet = ([r, g, b]) => Math.abs(r - 107) < 30 && Math.abs(g - 47) < 30 && Math.abs(b - 163) < 30;
  // Lignes et colonnes où le violet est dense (10 px au moins) : les pixels épars de la compression ne comptent pas
  const zx = Math.max(0, zone.x);
  const zy = Math.max(0, zone.y);
  const zw = Math.min(w, zone.x + zone.w) - zx;
  const zh = Math.min(h, zone.y + zone.h) - zy;
  const rows = new Array(zh).fill(0);
  const cols = new Array(zw).fill(0);
  for (let y = 0; y < zh; y++)
    for (let x = 0; x < zw; x++)
      if (isViolet(px(zx + x, zy + y))) {
        rows[y]++;
        cols[x]++;
      }
  const dense = (a) => a.map((c, k) => (c >= 10 ? k : -1)).filter((k) => k >= 0);
  const ry = dense(rows);
  const rx = dense(cols);
  if (ry.length < 10 || rx.length < 10) return null;
  const y0 = zy + ry[0];
  const y1 = zy + ry[ry.length - 1];
  const x0 = zx + rx[0];
  const x1 = zx + rx[rx.length - 1];
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isViolet(px(x, y))) n++;
  const cx = (x0 + x1) / 2;
  const white = ([r, g, b]) => r > 200 && g > 200 && b > 200;
  return {
    left: x0,
    top: y0,
    right: w - 1 - x1,
    bottom: h - 1 - y1,
    d: x1 - x0 + 1,
    dy: y1 - y0 + 1,
    // Disque plein : les pixels violets remplissent ~π/4 de la boîte
    fill: n / ((x1 - x0 + 1) * (y1 - y0 + 1)),
    // Contour blanc dans les 10 px au-dessus et au-dessous du disque (le bord flou de la compression est entre deux)
    ring:
      [...Array(10).keys()].some((k) => white(px(cx, Math.max(0, y0 - 1 - k)))) &&
      [...Array(10).keys()].some((k) => white(px(cx, Math.min(h - 1, y1 + 1 + k)))),
  };
}

/**
 * Contrôle d'une image : `area` = zone de la vidéo dans l'image (x, y, largeur, hauteur), `k` = pixels de l'image
 * par pixel de la vidéo. Diamètre de la bulle 22 % du petit côté de la vidéo, marge 3 % (16 px au moins), contour de
 * 3 px de vidéo (la partie violette est le diamètre moins deux contours).
 */
/** Bande : une colonne ou une ligne de bord d'une seule couleur (la mire d'essai est variée jusqu'aux bords). */
function noBand({ w, h, rgb }) {
  const px = (x, y) => {
    const i = (y * w + x) * 3;
    return [rgb[i], rgb[i + 1], rgb[i + 2]];
  };
  const uniform = (pts) => {
    const [r0, g0, b0] = pts[0];
    return pts.every(([r, g, b]) => Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) < 24);
  };
  const col = (x) => Array.from({ length: h }, (_, y) => px(x, y));
  const row = (y) => Array.from({ length: w }, (_, x) => px(x, y));
  return ![col(0), col(w - 1), row(0), row(h - 1)].some(uniform);
}

/** Zone d'un coin de la vidéo : 40 % de sa largeur et de sa hauteur. */
function zoneOf(pos, area) {
  const zw = Math.round(area.w * 0.4);
  const zh = Math.round(area.h * 0.4);
  return {
    x: pos[1] === 'l' ? area.x : area.x + area.w - zw,
    y: pos[0] === 't' ? area.y : area.y + area.h - zh,
    w: zw,
    h: zh,
  };
}

function check(frame, pos, area, k, tag) {
  const others = ['tl', 'tr', 'bl', 'br'].filter((x) => x !== pos);
  ok(
    others.every((x) => !bubble(frame, zoneOf(x, area))),
    `${tag} : aucune bulle aux trois autres coins`,
  );
  const b = bubble(frame, zoneOf(pos, area));
  if (!b) return ok(false, `${tag} : bulle introuvable`);
  const short = 400;
  const d = Math.max(56, 0.22 * short) * k;
  const m = Math.max(16, 0.03 * short) * k;
  const line = 3 * k;
  const inner = d - 2 * line;
  ok(
    Math.abs(b.d - inner) <= 4 && Math.abs(b.dy - inner) <= 4 && b.fill > 0.7 && b.fill < 0.85,
    `${tag} : disque de ${b.d} × ${b.dy} px (${inner.toFixed(1)} attendus, 22 % du petit côté), rempli à ${Math.round(b.fill * 100)} %`,
  );
  const left = b.left - area.x;
  const right = area.x + area.w - (b.left + b.d);
  const top = b.top - area.y;
  const bottom = area.y + area.h - (b.top + b.dy);
  const x = pos[1] === 'l' ? left : right;
  const y = pos[0] === 't' ? top : bottom;
  ok(
    Math.abs(x - (m + line)) <= 4 && Math.abs(y - (m + line)) <= 4,
    `${tag} : ${POS_FR[pos]}, à ${x.toFixed(1)} et ${y.toFixed(1)} px des bords (${(m + line).toFixed(1)} attendus)`,
  );
  ok(b.ring, `${tag} : contour blanc autour de la bulle`);
}

(async () => {
  const b = await within(chromium.launch(), 'lancement du navigateur');
  const errors = [];
  async function open(webcam) {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      acceptDownloads: true,
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    // Une étape capture puis l'étape vidéo, gardée de 0 à 3 s
    seedExport(s, { steps: 1, video: { cuts: [{ from: 3000, to: 12008 }] } });
    for (const v of s.tables.demo_versions)
      for (const st of v.manifest?.steps ?? []) if (st.id === 'st-video') st.video.webcam = webcam;
    await install(p, s);
    await p.route(/\/storage\/v1\/object\/sign\/published\/.+st-cam\.webm/, serveCam);
    await p.goto(`${APP}/#/`);
    await p.waitForTimeout(900);
    await openExportFromShare(p);
    await p.waitForFunction(() =>
      /\d+ pages/.test(document.querySelector('.x15-foot .fd-help')?.textContent || ''),
    );
    return p;
  }
  const dlg = (p) => p.locator('dialog.x15-dialog');
  async function mp4(p, name) {
    await dlg(p)
      .getByRole('radio', { name: /Vidéo MP4/ })
      .click();
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    // L'étape vidéo seule (valeurs à partir de 0), taille d'origine 720p : la vidéo de 640 × 400 garde sa taille
    await pick(dlg(p).getByLabel('Étapes', { exact: true }), 'range');
    await pick(dlg(p).getByLabel(/^De l.étape/), '1');
    await pick(dlg(p).getByLabel(/^À l.étape/), '1');
    await pick(dlg(p).getByLabel("Format de l'image"), 'orig720');
    // L'aide dit la vraie taille, lue dans la vidéo
    await p.waitForFunction(() =>
      /640 × 400/.test(document.querySelector('[id$="-vfmt-h"]')?.textContent ?? ''),
    );
    const [d] = await Promise.all([
      p.waitForEvent('download', { timeout: 120000 }),
      dlg(p).getByRole('button', { name: 'Exporter en MP4' }).click(),
    ]);
    await p.waitForSelector('text=Vidéo prête', { timeout: 120000 });
    const file = path.join(tmp, `${name}.mp4`);
    fs.copyFileSync(await within(d.path(), `${name} : fin du téléchargement MP4`), file);
    // La vidéo seule : image prise à 1,5 s
    return frameAt(file, 1.5, name);
  }
  async function gif(p, name) {
    await dlg(p).getByRole('button', { name: 'Exporter dans un autre format' }).click();
    await dlg(p)
      .getByRole('radio', { name: /GIF animé/ })
      .click();
    // L'étape vidéo seule
    await pick(dlg(p).getByLabel('Étapes', { exact: true }), 'range');
    // Valeurs à partir de 0 : la deuxième étape (la vidéo)
    await pick(dlg(p).getByLabel(/^De l.étape/), '1');
    await pick(dlg(p).getByLabel(/^À l.étape/), '1');
    await pick(dlg(p).getByLabel('Taille'), '640');
    const [g] = await Promise.all([
      p.waitForEvent('download', { timeout: 60000 }),
      dlg(p).getByRole('button', { name: 'Exporter en GIF' }).click(),
    ]);
    const file = path.join(tmp, `${name}.gif`);
    fs.copyFileSync(await within(g.path(), `${name} : fin du téléchargement GIF`), file);
    return frameAt(file, 0, name);
  }

  for (const pos of ['tl', 'tr', 'bl', 'br']) {
    const p = await open({ url: 'assets/st-cam.webm', show: true, pos, size: 'm' });
    // MP4 en taille d'origine : 640 × 400 (rapport de la source, sans bande), 1 px par pixel de la vidéo
    const f = await mp4(p, `mp4-${pos}-m`);
    if (pos === 'tl') {
      ok(
        Math.abs(f.w / f.h - 1.6) <= 0.01 && f.w === 640 && f.h === 400,
        `MP4, taille d’origine : ${f.w} × ${f.h}, rapport de la source (1,6 ± 0,01)`,
      );
      ok(noBand(f), 'MP4, taille d’origine : aucune colonne ni ligne de bord unie (pas de bande)');
    }
    check(f, pos, { x: 0, y: 0, w: 640, h: 400 }, 1, `MP4, ${POS_FR[pos]}`);
    // GIF de 640 px : première image de la vidéo, 1 px par pixel de la vidéo
    const g = await gif(p, `gif-${pos}-m`);
    check(g, pos, { x: 0, y: 0, w: 640, h: 400 }, 1, `GIF, ${POS_FR[pos]}`);
    await within(p.context().close(), 'fermeture de la page');
  }
  // Webcam masquée : aucune bulle dans le MP4
  {
    const p = await open({ url: 'assets/st-cam.webm', show: false, pos: 'br', size: 'm' });
    const f = await mp4(p, 'mp4-masquee');
    const area = { x: 0, y: 0, w: 640, h: 400 };
    ok(
      ['tl', 'tr', 'bl', 'br'].every((x) => !bubble(f, zoneOf(x, area))),
      'MP4, webcam masquée : aucune bulle',
    );
    await within(p.context().close(), 'fermeture de la page');
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await within(b.close(), 'fermeture du navigateur');
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => {
  console.log(`NOT OK - ${e.message}`);
  console.error(e);
  process.exit(1);
});
