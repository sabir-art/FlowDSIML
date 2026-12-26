/**
 * Dette 1 : recadrage réel à la publication. Une capture recadrée est publiée découpée au cadre ;
 * lecteur, version accessible et SCORM (logique réelle du serveur) montrent la même image, sans second
 * recadrage. Capture fictive 200 × 100 : moitié gauche rouge (hors cadre), moitié droite bleue (gardée).
 * Usage : app web sur :5173 et player sur :5174 (e2e/README.md).
 */
const { chromium } = require('playwright');
const { unzipSync, strFromU8 } = require('fflate');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const API = 'https://api.tutoclick.example';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const state = seed();
  const t = state.tables;
  const errors = [];
  const ok = (cond, label) => {
    console.log(`${cond ? 'ok' : 'NOT OK'} - ${label}`);
    if (!cond) process.exitCode = 1;
  };

  const app = await ctx.newPage();
  app.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  await install(app, state);
  await app.goto(`${APP}/#/demos`);

  // ===== Capture fictive et recadrage de l'étape 1 (moitié droite gardée) =====
  const capture = await app.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 100;
    const x = c.getContext('2d');
    x.fillStyle = '#ff0000';
    x.fillRect(0, 0, 100, 100);
    x.fillStyle = '#0000ff';
    x.fillRect(100, 0, 100, 100);
    return c.toDataURL('image/png').split(',')[1];
  });
  const s1 = t.steps.find((s) => s.id === 's1');
  Object.assign(s1, {
    image_width: 200,
    image_height: 100,
    options: { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } },
  });
  state.storage[`captures/${s1.image_path}`] = { data: Buffer.from(capture, 'base64'), type: 'image/png' };

  // ===== Publication =====
  await app.goto(`${APP}/#/demos/${DEMO}/edit`);
  await app.waitForSelector('.canvas-frame img');
  await app.getByRole('button', { name: 'Publier' }).click();
  const dlg = app.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  await app.waitForFunction(() => /share=lien&published=1/.test(location.hash), null, { timeout: 15000 });
  ok(true, 'publication terminée');

  // ===== Image publiée : taille du cadre, zone hors cadre absente =====
  const cut = state.storage[`published/${DEMO}/assets/s1-r.webp`];
  ok(!!cut && cut.type === 'image/webp', 'copie découpée publiée sous son nom à part (s1-r.webp)');
  ok(
    !state.storage[`published/${DEMO}/assets/s1.webp`],
    'l’image entière de l’étape recadrée n’est pas publiée',
  );
  const pixels = async (b64) =>
    app.evaluate(async (data) => {
      const bin = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin], { type: 'image/webp' }));
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const x = c.getContext('2d');
      x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let red = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 128 && d[i + 2] < 128) red++;
      const at = (px, py) => Array.from(x.getImageData(px, py, 1, 1).data.slice(0, 3));
      return { width: bmp.width, height: bmp.height, red, first: at(0, 50), mid: at(50, 50) };
    }, b64);
  const img = await pixels(cut.data.toString('base64'));
  ok(
    img.width === 100 && img.height === 100,
    `image publiée à la taille du cadre (${img.width} × ${img.height})`,
  );
  ok(img.red === 0, 'aucun pixel de la zone hors cadre (rouge) dans l’image publiée');
  ok(
    img.first[2] > 200 && img.first[0] < 60,
    `pixel connu : le bord gauche de l’image publiée est la zone gardée (bleu ${img.first.join(',')})`,
  );

  // ===== Manifestes : fichier publié et manifeste enregistré identiques, sans recadrage =====
  const published = JSON.parse(state.storage[`published/${DEMO}/latest.json`].data.toString());
  const p1 = published.steps.find((s) => s.id === 's1');
  ok(
    p1.image.url === 'assets/s1-r.webp' && p1.image.width === 100 && p1.image.height === 100,
    'manifeste publié : copie découpée, taille du cadre',
  );
  ok(!p1.options?.crop, 'manifeste publié : plus de recadrage');
  const demo = t.demos.find((d) => d.id === DEMO);
  const saved = t.demo_versions
    .find((v) => v.id === demo.current_version_id)
    .manifest.steps.find((s) => s.id === 's1');
  ok(
    JSON.stringify(saved.image) === JSON.stringify(p1.image) && !saved.options?.crop,
    'manifeste enregistré (lu par les exports) : même image, sans recadrage',
  );
  const s2 = published.steps.find((s) => s.id === 's2');
  ok(
    s2.image.url === 'assets/s2-m3.webp' && !s2.options?.crop,
    'étape masquée, sans recadrage : seul le nom de son image masquée change',
  );
  ok(s1.options?.crop?.x === 0.5, 'le brouillon garde l’original et son recadrage');

  // ===== Lecteur : image affichée entière dans le cadre, sans décalage =====
  const player = await ctx.newPage();
  player.on('pageerror', (e) => errors.push(`player: ${e.message}`));
  await install(player, state);
  await player.goto(`${PLAYER}/#/d/${DEMO}`);
  await player.waitForSelector('.p-img');
  await player.waitForFunction(() => document.querySelector('.p-img')?.complete);
  const shown = await player.locator('.p-img').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const f = el.parentElement.getBoundingClientRect();
    return {
      src: el.getAttribute('src'),
      natural: [el.naturalWidth, el.naturalHeight],
      style: el.getAttribute('style') || '',
      dx: Math.abs(r.left - f.left),
      dy: Math.abs(r.top - f.top),
      dw: Math.abs(r.width - f.width),
    };
  });
  ok(/s1-r\.webp/.test(shown.src), 'lecteur : il affiche la copie découpée');
  ok(shown.natural[0] === 100 && shown.natural[1] === 100, 'lecteur : image de la taille du cadre');
  ok(
    !/left|top|position/.test(shown.style) && shown.dx < 1 && shown.dy < 1 && shown.dw < 1,
    `lecteur : aucun décalage ni agrandissement (écarts ${shown.dx}, ${shown.dy}, ${shown.dw})`,
  );

  // ===== Version accessible et SCORM du serveur : même image, pas de second recadrage =====
  const call = (body) =>
    app.evaluate(
      async ({ api, body }) => {
        const r = await fetch(`${api}/functions/v1/exports`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        const bytes = new Uint8Array(await r.arrayBuffer());
        let bin = '';
        for (const x of bytes) bin += String.fromCharCode(x);
        return { status: r.status, b64: btoa(bin) };
      },
      { api: API, body },
    );
  const keys = ['skip', 'toc', 'step', 'altCapture', 'altTarget', 'altVideo', 'transcript', 'quiz'];
  const texts = Object.fromEntries([...keys, 'noChapter', 'allSteps', 'generated'].map((k) => [k, k]));
  const html = await call({ demo: DEMO, format: 'html', texts });
  const page = Buffer.from(html.b64, 'base64').toString();
  ok(html.status === 200, 'version accessible fabriquée par le serveur');
  ok(!/class="crop"/.test(page), 'version accessible : aucun recadrage CSS');
  const inline = /<img src="data:image\/webp;base64,([^"]+)"/.exec(page)?.[1];
  ok(inline === cut.data.toString('base64'), 'version accessible : exactement l’image publiée découpée');

  const scorm = await call({
    demo: DEMO,
    format: 'scorm',
    options: { version: '1.2', pass: { kind: 'steps' }, stats: false },
  });
  ok(scorm.status === 200, 'paquet SCORM fabriqué par le serveur');
  const files = unzipSync(Buffer.from(scorm.b64, 'base64'));
  const inZip = Object.keys(files).find((n) => /s1-r\.webp$/.test(n));
  ok(
    !!inZip && Buffer.from(files[inZip]).equals(cut.data),
    'SCORM : la capture du paquet est l’image publiée découpée',
  );
  ok(
    !Object.keys(files).some((n) => /s1\.webp$/.test(n)),
    'SCORM : aucune image entière de l’étape recadrée',
  );
  const pkg = files['package.js'] ? strFromU8(files['package.js']) : '';
  ok(
    /s1-r\.webp/.test(pkg) && !/"crop"/.test(pkg),
    'SCORM : le manifeste embarqué pointe vers la copie découpée, sans second recadrage',
  );

  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
