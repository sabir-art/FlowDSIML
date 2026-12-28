/**
 * DX-02 : ce que reçoit la personne finale respecte les masques. Une démo est publiée pour de vrai depuis l'éditeur, avec
 * une zone floutée et un recadrage sur l'étape 1, puis diffusée en PDF, GIF, MP4, SCORM et hors ligne.
 * La capture fictive code chaque zone par ses couleurs, pour les retrouver à toute échelle :
 *  - quart gauche, hors du cadre gardé : magenta ;
 *  - zone à flouter : barres rouges et cyan (floutées, elles se fondent en gris) ;
 *  - zone témoin, visible : barres vertes. Elle prouve que la capture est bien dans le fichier contrôlé.
 * Données fictives, faux Supabase. Prérequis : ffmpeg. Usage : [SHOTS_DIR=…] node e2e/exports-masques.e2e.cjs
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { unzipSync, strFromU8 } = require('fflate');
const { install, seed } = require('./fake-supabase.cjs');
const { openExportFromShare } = require('./export-data.cjs');
const { pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const [W, H] = [1000, 600];
const CADRE = { x: 0.25, y: 0, w: 0.75, h: 1 };
/** Zone à flouter dans la capture entière ; l'éditeur l'enregistre par rapport au cadre gardé (`FLOU_CADRE`). */
const FLOU = { x: 0.35, y: 0.2, w: 0.2, h: 0.2 };
const FLOU_CADRE = {
  x: (FLOU.x - CADRE.x) / CADRE.w,
  y: (FLOU.y - CADRE.y) / CADRE.h,
  w: FLOU.w / CADRE.w,
  h: FLOU.h / CADRE.h,
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-export-masques-'));

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Première image d'un fichier (image, GIF ou vidéo), lue par ffmpeg : part de chaque couleur, en millièmes. */
function couleurs(octets, nom) {
  const f = path.join(tmp, nom);
  fs.writeFileSync(f, octets);
  if (SHOTS)
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      f,
      '-frames:v',
      '1',
      path.join(SHOTS, `masques-${nom}.png`),
    ]);
  const rgb = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { timeout: 60_000, maxBuffer: 256 * 1024 * 1024 },
  );
  const n = { magenta: 0, rouge: 0, cyan: 0, vert: 0 };
  for (let i = 0; i < rgb.length; i += 3) {
    const [r, g, b] = [rgb[i], rgb[i + 1], rgb[i + 2]];
    if (r > 190 && g < 80 && b > 190) n.magenta++;
    else if (r > 190 && g < 80 && b < 80) n.rouge++;
    else if (r < 80 && g > 190 && b > 190) n.cyan++;
    else if (r < 80 && g > 140 && b < 80) n.vert++;
  }
  for (const k of Object.keys(n)) n[k] = Math.round((n[k] / (rgb.length / 3)) * 1e6) / 1e3;
  return n;
}

/** Le témoin est là, la partie coupée et la zone floutée ne sont pas lisibles. */
function controle(quoi, n) {
  const vu = JSON.stringify(n);
  ok(n.vert > 5, `${quoi} : la capture est dans le fichier (${vu})`);
  ok(n.magenta < 0.05, `${quoi} : la partie coupée est absente`);
  ok(n.rouge < 0.05 && n.cyan < 0.05, `${quoi} : la zone floutée est illisible`);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    acceptDownloads: true,
  });
  const state = seed();
  const t = state.tables;
  const errors = [];
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);
  await p.goto(`${APP}/#/demos`);

  // ===== Capture fictive : partie coupée, zone à flouter, témoin =====
  const capture = Buffer.from(
    await p.evaluate(
      ({ W, H, CADRE, FLOU }) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d');
        x.fillStyle = '#2040a0';
        x.fillRect(0, 0, W, H);
        x.fillStyle = '#ff00ff';
        x.fillRect(0, 0, CADRE.x * W, H);
        for (let i = 0; i < 20; i++) {
          x.fillStyle = i % 2 ? '#00ffff' : '#ff0000';
          x.fillRect(FLOU.x * W + i * 10, FLOU.y * H, 10, FLOU.h * H);
          x.fillStyle = i % 2 ? '#2040a0' : '#00c000';
          x.fillRect(0.7 * W + i * 10, 0.2 * H, 10, 0.2 * H);
        }
        return c.toDataURL('image/png').split(',')[1];
      },
      { W, H, CADRE, FLOU },
    ),
    'base64',
  );
  const brut = couleurs(capture, 'capture.png');
  ok(
    brut.magenta > 200 && brut.rouge > 15 && brut.cyan > 15 && brut.vert > 15,
    `le contrôle voit bien les trois zones dans la capture d’origine (${JSON.stringify(brut)})`,
  );
  const s1 = t.steps.find((s) => s.id === 's1');
  Object.assign(s1, { image_width: W, image_height: H, options: { crop: CADRE }, blurs: [FLOU_CADRE] });
  // Les bulles pourraient couvrir une zone : aucune sur l'étape contrôlée
  t.hotspots = t.hotspots.filter((h) => h.step_id !== 's1');
  state.storage[`captures/${s1.image_path}`] = { data: capture, type: 'image/png' };

  // ===== Publication réelle =====
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  await p.getByRole('button', { name: 'Publier' }).click();
  const dlg = p.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  await p.waitForFunction(() => /share=lien&published=1/.test(location.hash), null, { timeout: 30000 });
  const cle = Object.keys(state.storage).find((k) => /^published\/.*\/assets\/s1[^/]*-m3\.webp$/.test(k));
  const enLigne = cle && state.storage[cle].data;
  ok(!!enLigne, `publication terminée, image découpée et masquée en ligne (${cle?.split('/').pop()})`);
  controle('image publiée', couleurs(enLigne, 'publiee.webp'));

  // ===== Exports du navigateur : PDF, GIF, MP4 =====
  const x = p.locator('dialog.x15-dialog');
  const exporte = async (choix, bouton, ext, regle) => {
    await p.goto(`${APP}/#/`);
    await openExportFromShare(p);
    await p.waitForFunction(() =>
      /\d+ pages/.test(document.querySelector('.x15-foot .fd-help')?.textContent || ''),
    );
    await x.getByRole('radio', { name: choix }).first().click();
    await regle?.();
    const [d] = await Promise.all([
      p.waitForEvent('download', { predicate: (f) => f.suggestedFilename().endsWith(ext), timeout: 120000 }),
      x.getByRole('button', { name: bouton }).click(),
    ]);
    const octets = fs.readFileSync(await d.path());
    await p.getByText(/^(PDF prêt|GIF prêt|Vidéo prête)/).waitFor({ timeout: 120000 });
    return octets;
  };

  const pdf = await exporte(/PDF/, 'Exporter en PDF', '.pdf');
  // Images JPEG du PDF, dans l'ordre ; toutes sont contrôlées, la capture de l'étape 1 est celle qui a le témoin
  const texte = pdf.toString('latin1');
  const images = [...texte.matchAll(/\/DCTDecode[\s\S]{0,400}?stream\r?\n/g)].map((m) => {
    const debut = m.index + m[0].length;
    return pdf.subarray(debut, texte.indexOf('endstream', debut));
  });
  const lues = images.map((o, i) => couleurs(o, `pdf-${i + 1}.jpg`));
  ok(images.length >= 2, `PDF : ${images.length} images lues dans le fichier`);
  controle('PDF, étape 1', lues.find((n) => n.vert > 5) ?? { magenta: 0, rouge: 0, cyan: 0, vert: 0 });
  ok(
    lues.every((n) => n.magenta < 0.05),
    'PDF : aucune image, couverture comprise, ne montre la partie coupée',
  );

  controle(
    'GIF, première image',
    couleurs(await exporte(/GIF animé/, 'Exporter en GIF', '.gif'), 'export.gif'),
  );

  const mp4 = await exporte(/Vidéo MP4/, 'Exporter en MP4', '.mp4', async () => {
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    await pick(x.getByLabel('Format de l’image'), 'orig720');
  });
  controle('MP4, première image', couleurs(mp4, 'export.mp4'));

  // ===== Archives de Diffuser : SCORM et hors ligne =====
  const diffuser = p.locator('dialog.dif-dialog[open]');
  const archive = (quoi, octets) => {
    const files = unzipSync(octets);
    const noms = Object.keys(files);
    const s1Noms = noms.filter((n) => /assets\/s1[^/]*\.\w+$/.test(n));
    ok(
      s1Noms.length === 1 && Buffer.from(files[s1Noms[0]]).equals(Buffer.from(enLigne)),
      `${quoi} : une seule image de l’étape 1, identique à l’image publiée (${s1Noms.join(', ')})`,
    );
    if (s1Noms[0]) controle(quoi, couleurs(Buffer.from(files[s1Noms[0]]), `${quoi.replace(/\W/g, '')}.webp`));
    ok(!/"crop"/.test(strFromU8(files['package.js'])), `${quoi} : aucun recadrage laissé au lecteur`);
  };
  await p.goto(`${APP}/#/demos/${DEMO}/distribute`);
  await diffuser.waitFor();
  await diffuser.getByRole('tab', { name: 'SCORM' }).click();
  await diffuser.getByRole('button', { name: 'Générer le paquet' }).click();
  const [zip] = await Promise.all([
    p.waitForEvent('download'),
    diffuser.getByRole('button', { name: /^Télécharger/ }).click(),
  ]);
  archive('SCORM', fs.readFileSync(await zip.path()));

  await diffuser.getByRole('tab', { name: 'Hors ligne' }).click();
  const [off] = await Promise.all([
    p.waitForEvent('download'),
    diffuser.getByRole('button', { name: 'Télécharger l’archive' }).click(),
  ]);
  archive('Hors ligne', fs.readFileSync(await off.path()));

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
