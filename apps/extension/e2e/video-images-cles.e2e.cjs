/**
 * Images clés de la vidéo dont les masques sont incrustés à l'envoi (lib/videoBurn.ts) : une toutes les 2 s
 * (KEYFRAME_MS, lib/video.ts), pour que l'app puisse couper un passage sans réencoder. Le parcours
 * d'enregistrement lui-même est contrôlé par le banc du débit (e2e/banc/debit-video.cjs).
 * Banc : une vidéo de 9 s est fabriquée dans la page, incrustée avec un masque, puis ses images clés sont lues
 * avec le lecteur de WebM de l'extension (lib/webmJoin.ts).
 * Usage : node e2e/video-images-cles.e2e.cjs
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { realpathSync } = require('node:fs');
// esbuild : celui de vite (dépendance de wxt), sans dépendance de plus
const { buildSync } = require(
  require.resolve('esbuild', {
    paths: [realpathSync(join(realpathSync(join(__dirname, '../node_modules/wxt')), '../vite'))],
  }),
);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const lib = (fichier, nom) =>
  buildSync({
    entryPoints: [join(__dirname, '../lib', fichier)],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: nom,
    target: 'chrome120',
  }).outputFiles[0].text;
/** Écart visé (KEYFRAME_MS) et plus grand écart admis, en ms. */
const VISE = 2000;
const MAX = 2500;

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.setContent('<!doctype html><title>banc</title><body></body>');
  await p.addScriptTag({ content: lib('videoBurn.ts', 'Burn') });
  await p.addScriptTag({ content: lib('webmJoin.ts', 'Webm') });
  const r = await p.evaluate(async () => {
    // Source : 9 s d'une page presque fixe (un bloc qui glisse), sans réglage d'images clés
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const g = c.getContext('2d');
    let n = 0;
    const dessiner = () => {
      g.fillStyle = '#f6f3ee';
      g.fillRect(0, 0, 640, 360);
      g.fillStyle = '#17324d';
      g.fillRect((n++ * 4) % 600, 150, 40, 40);
    };
    dessiner();
    const tic = setInterval(dessiner, 66);
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: 'video/webm;codecs=vp9' });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const fini = new Promise((res) => (rec.onstop = res));
    rec.start(1000);
    await new Promise((res) => setTimeout(res, 9000));
    rec.stop();
    await fini;
    clearInterval(tic);
    const source = new Blob(parts, { type: 'video/webm' });
    const cles = async (blob) => window.Webm.webmKeyframes(new Uint8Array(await blob.arrayBuffer()));
    const masque = {
      id: 'm1',
      type: 'manual',
      excerpt: '',
      by: 'manual',
      live: false,
      on: true,
      frames: [{ t: 0, rects: [{ x: 0.1, y: 0.1, w: 0.3, h: 0.2 }] }],
    };
    const grave = await window.Burn.burnVideo(source, [masque], 9000, () => {});
    return { source: await cles(source), grave: await cles(grave), octets: grave.size };
  });
  await b.close();

  const ecarts = (k) => k.slice(1).map((t, i) => t - k[i]);
  const duree = r.grave.frames.at(-1) ?? 0;
  const e = ecarts(r.grave.keys);
  ok(
    r.grave.frames.length > 60 && duree > 7000,
    `vidéo incrustée produite (${r.octets} octets, ${r.grave.frames.length} images, ${Math.round(duree)} ms)`,
  );
  ok(
    r.grave.keys.length >= Math.floor(duree / VISE) && e.every((x) => x <= MAX),
    `vidéo incrustée : une image clé toutes les 2 s environ (${r.grave.keys.length} images clés, plus grand écart ${Math.max(0, ...e)} ms)`,
  );
  // Pour mémoire : la source, enregistrée sans réglage, n'a qu'une image clé de loin en loin
  console.log(
    `# source sans réglage : ${r.source.keys.length} image(s) clé(s) sur ${Math.round(r.source.frames.at(-1) ?? 0)} ms`,
  );
})();
