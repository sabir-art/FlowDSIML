/**
 * Masques sur du vrai texte : rien ne se relit, à tous les réglages et à toutes les hauteurs, et l'éditeur montre exactement
 * l'image publiée. Chaque zone couvre une ligne de texte noir sur blanc, haute des trois quarts de la zone (CORPS=1.3 : de toute la zone).
 * Mesure : part du dessin des lettres (détails plus fins que la moitié de la hauteur) qui reste dans l'image publiée. 1 sans
 * masque, 0 si rien ne reste. Pour les gros textes, ce sont les formes qui comptent, pas les traits fins : les deux images
 * sont d'abord ramenées à douze points par hauteur de zone.
 * Données fictives, faux Supabase. Usage : [SHOTS_DIR=…] node e2e/masques-texte.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const [W, H] = [1280, 720];
const HAUTEURS = [6, 12, 18, 24, 40, 80, 160];
const TEXTE = 'camille.martin@acme.example 0612345678';
/** Part du dessin des lettres admise. */
const MAX = 0.1;
/** Corps du texte, en part de la hauteur de la zone : 1.3 remplit la zone de haut en bas. */
const CORPS = Number(process.env.CORPS || 0.75);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const grille = (reglages) =>
  reglages.flatMap((r, i) => {
    let y = 20;
    return HAUTEURS.map((h) => {
      const z = { x: 30 + i * 205, y, w: 180, h, r };
      y += h + 30;
      return z;
    });
  });
const ETAPES = {
  s1: grille([
    {},
    { intensity: 2 },
    { intensity: 6 },
    { intensity: 12 },
    { intensity: 18 },
    { intensity: 24 },
  ]),
  s2: grille([
    { style: 'pixels' },
    { style: 'pixels', intensity: 2 },
    { style: 'pixels', intensity: 12 },
    { style: 'pixels', intensity: 24 },
    { style: 'solid' },
    { shape: 'rounded', intensity: 2 },
  ]),
};
const nom = ({ r }) => `${r.style ?? 'blur'}${r.shape ? ` ${r.shape}` : ''} ${r.intensity ?? 'sans réglage'}`;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'fr-FR' });
  const state = seed();
  const errors = [];
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);
  await p.goto(`${APP}/#/demos`);

  const capture = Buffer.from(
    await p.evaluate(
      ({ W, H, ETAPES, TEXTE, CORPS }) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, W, H);
        x.fillStyle = '#111';
        x.textBaseline = 'middle';
        for (const z of ETAPES.s1) {
          x.save();
          x.beginPath();
          x.rect(z.x, z.y, z.w, z.h);
          x.clip();
          x.font = `600 ${z.h * CORPS}px sans-serif`;
          x.fillText(TEXTE, z.x + 4, z.y + z.h / 2);
          x.restore();
        }
        return c.toDataURL('image/png').split(',')[1];
      },
      { W, H, ETAPES, TEXTE, CORPS },
    ),
    'base64',
  );

  /** Part du dessin d'origine qui reste dans chaque zone. */
  const reste = (octets, type, zones) =>
    p.evaluate(
      async ({ a, o, type, zones }) => {
        const lire = async (b64, t) => {
          const bmp = await createImageBitmap(
            new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: t }),
          );
          return (z) => {
            const c = document.createElement('canvas');
            const pas = Math.max(1, z.h / 12);
            c.width = Math.round(z.w / pas);
            c.height = Math.round(z.h / pas);
            const x = c.getContext('2d');
            x.imageSmoothingQuality = 'high';
            x.drawImage(bmp, z.x, z.y, z.w, z.h, 0, 0, c.width, c.height);
            const d = x.getImageData(0, 0, c.width, c.height).data;
            const g = Array.from({ length: c.width * c.height }, (_, i) => d[i * 4 + 1]);
            // Moyenne locale retirée, sur la moitié de la hauteur : ne restent que les formes plus fines
            const r = Math.max(1, Math.floor(c.height / 4));
            return g.map((v, i) => {
              const [cx, cy] = [i % c.width, Math.floor(i / c.width)];
              let s = 0;
              let n = 0;
              for (let y = Math.max(0, cy - r); y <= Math.min(c.height - 1, cy + r); y++)
                for (let q = Math.max(0, cx - r); q <= Math.min(c.width - 1, cx + r); q++) {
                  s += g[y * c.width + q];
                  n++;
                }
              return v - s / n;
            });
          };
        };
        const [orig, publie] = [await lire(a, 'image/png'), await lire(o, type)];
        return zones.map((z) => {
          const [u, v] = [orig(z), publie(z)];
          const uu = u.reduce((s, x) => s + x * x, 0);
          return Math.round((u.reduce((s, x, i) => s + x * v[i], 0) / (uu || 1)) * 1000) / 1000;
        });
      },
      { a: capture.toString('base64'), o: octets.toString('base64'), type, zones },
    );
  ok(
    (await reste(capture, 'image/png', ETAPES.s1)).every((v) => v > 0.99),
    'le contrôle retrouve tout le texte dans la capture d’origine',
  );

  for (const [id, zones] of Object.entries(ETAPES)) {
    const s = state.tables.steps.find((x) => x.id === id);
    Object.assign(s, {
      image_width: W,
      image_height: H,
      options: {},
      blurs: zones.map((z) => ({ x: z.x / W, y: z.y / H, w: z.w / W, h: z.h / H, ...z.r })),
    });
    state.storage[`captures/${s.image_path}`] = { data: capture, type: 'image/png' };
  }
  state.tables.hotspots = state.tables.hotspots.filter((h) => !ETAPES[h.step_id]);
  const signe = (r) => r.fulfill({ contentType: 'image/png', body: capture });
  for (const id of Object.keys(ETAPES))
    await p.route(new RegExp(`/object/sign/captures/.*${id}\\.png`), signe);

  // ===== Aperçu de l'éditeur, zones sans leur contour =====
  const apercu = {};
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  for (const [id, zones] of Object.entries(ETAPES)) {
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=${id}`);
    await p.reload();
    await p.waitForFunction(
      (n) => document.querySelectorAll('.canvas-frame .canvas-blur.is-drawn').length === n,
      zones.length,
    );
    // À l'arrivée du contenu, une copie du squelette s'efface par-dessus (Skeleton.tsx) : elle a son propre `.canvas-frame`
    // et couvrirait la capture d'écran
    await p.locator('.sk-ghost').waitFor({ state: 'detached' });
    await p.addStyleTag({
      content: '.canvas-blur{box-shadow:none!important;border-color:transparent!important}',
    });
    const r = await p.locator('.canvas-frame').boundingBox();
    apercu[id] = { png: await p.screenshot(), r };
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, `texte-apercu-${id}.png`), apercu[id].png);
  }

  // ===== Image publiée =====
  await p.goto(`${APP}/#/demos/${DEMO}/edit?publier=1`);
  await p.reload();
  const dlg = p.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  await p.waitForFunction(() => /share=lien&published=1/.test(location.hash), null, { timeout: 30000 });
  for (const [id, zones] of Object.entries(ETAPES)) {
    const f = state.storage[`published/${DEMO}/assets/${id}-m3.webp`].data;
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, `texte-publie-${id}.webp`), f);
    const v = await reste(f, 'image/webp', zones);
    const pires = new Map();
    zones.forEach((z, i) => {
      const x = pires.get(nom(z));
      if (!x || Math.abs(v[i]) > Math.abs(x.v)) pires.set(nom(z), { v: v[i], h: z.h });
    });
    for (const [n, x] of pires)
      ok(Math.abs(x.v) < MAX, `${n} : texte illisible de 6 à 160 px (au pire ${x.v}, ${x.h} px)`);

    // L'aperçu est l'image publiée, réduite à la taille du canevas
    const { png, r } = apercu[id];
    const ecarts = await p.evaluate(
      async ({ png, f, r, zones, W }) => {
        const lire = async (b64, type, k) => {
          const bmp = await createImageBitmap(
            new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type }),
          );
          const c = document.createElement('canvas');
          c.width = Math.round(r.width);
          c.height = Math.round(r.height);
          const x = c.getContext('2d');
          x.imageSmoothingQuality = 'high';
          x.drawImage(
            bmp,
            k?.x ?? 0,
            k?.y ?? 0,
            k?.width ?? bmp.width,
            k?.height ?? bmp.height,
            0,
            0,
            c.width,
            c.height,
          );
          return x;
        };
        const [a, b] = [await lire(png, 'image/png', r), await lire(f, 'image/webp')];
        const k = Math.round(r.width) / W;
        return zones.map((z) => {
          const [x, y, w, h] = [z.x * k + 2, z.y * k + 1, z.w * k - 4, Math.max(1, z.h * k - 2)].map(
            Math.round,
          );
          const [u, v] = [a.getImageData(x, y, w, h).data, b.getImageData(x, y, w, h).data];
          let s = 0;
          for (let i = 0; i < u.length; i += 4) s += Math.abs(u[i + 1] - v[i + 1]);
          return Math.round(s / (u.length / 4));
        });
      },
      { png: png.toString('base64'), f: f.toString('base64'), r, zones, W },
    );
    const pire = ecarts.indexOf(Math.max(...ecarts));
    ok(
      ecarts[pire] <= 8,
      `étape ${id} : l’aperçu de l’éditeur est l’image publiée (écart ${ecarts[pire]} sur 255 au pire, ${nom(zones[pire])}, ${zones[pire].h} px)`,
    );
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
