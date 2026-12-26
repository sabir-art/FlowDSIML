/**
 * Masques incrustés à la publication : flou, pixels et aplat, à toutes les intensités, toutes les formes et toutes les
 * hauteurs de zone. Chaque zone est posée sur de fines barres rouges et cyan. On mesure :
 *  - dans l'image publiée, la trace des barres (écart moyen de rouge entre l'emplacement des unes et des autres),
 *    bords compris : nulle si rien ne reste ;
 *  - la place de chaque zone dans l'aperçu de l'éditeur, qui doit être celle de l'image publiée. La couleur de l'aperçu
 *    n'est pas comparée : l'éditeur ajoute un voile clair pour montrer la zone.
 * Données fictives, faux Supabase. Usage : [SHOTS_DIR=…] node e2e/masques-publies.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const [W, H] = [1280, 720];
const BARRE = 3;
const HAUTEURS = [6, 12, 18, 24, 40, 80, 160];

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Une colonne par réglage, une ligne par hauteur : zones en pixels de la capture. */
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
    { style: 'pixels', intensity: 24 },
    { style: 'solid' },
    { shape: 'rounded', intensity: 12 },
    { shape: 'ellipse', intensity: 12 },
  ]),
};
const nom = ({ r, h }) =>
  `${r.style ?? 'blur'}${r.shape ? ` ${r.shape}` : ''} ${r.intensity ?? 'sans réglage'}, ${h} px`;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1600, height: 1000 },
    locale: 'fr-FR',
    acceptDownloads: true,
  });
  const state = seed();
  const errors = [];
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);
  await p.goto(`${APP}/#/demos`);

  /** Trace des barres et couleur moyenne de chaque zone d'une image (en base64). */
  const mesure = (octets, type, zones) =>
    p.evaluate(
      async ({ b64, type, zones, BARRE }) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bin], { type }));
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(bmp, 0, 0);
        return zones.map((z) => {
          // Coins d'un arrondi ou d'une ellipse : hors du masque, donc hors de la mesure
          const mx = z.r.shape === 'ellipse' ? 48 : z.r.shape === 'rounded' ? 12 : 0;
          const my = z.r.shape === 'ellipse' ? Math.ceil(z.h * 0.25) : 0;
          const d = x.getImageData(z.x + mx, z.y + my, z.w - 2 * mx, z.h - 2 * my);
          const s = [0, 0];
          const moy = [0, 0, 0];
          for (let j = 0; j < d.height; j++)
            for (let i = 0; i < d.width; i++) {
              const o = (j * d.width + i) * 4;
              s[Math.floor(i / BARRE) % 2] += d.data[o];
              for (let v = 0; v < 3; v++) moy[v] += d.data[o + v];
            }
          const n = d.width * d.height;
          return {
            trace: Math.round((Math.abs(s[0] - s[1]) / (n / 2)) * 10) / 10,
            couleur: moy.map((v) => Math.round(v / n)),
          };
        });
      },
      { b64: octets.toString('base64'), type, zones, BARRE },
    );
  /** Une ligne par réglage : la pire hauteur. */
  const verdict = (quoi, zones, m) => {
    const parReglage = new Map();
    zones.forEach((z, i) => {
      const cle = nom(z).split(',')[0];
      const x = parReglage.get(cle);
      if (!x || m[i].trace > x.trace) parReglage.set(cle, { trace: m[i].trace, h: z.h });
    });
    for (const [cle, x] of parReglage)
      ok(
        x.trace < 4,
        `${quoi}, ${cle} : aucune trace du contenu, de 6 à 160 px de haut (au pire ${x.trace}, ${x.h} px)`,
      );
  };

  // ===== Capture fictive : barres sous toute l'image =====
  const capture = Buffer.from(
    await p.evaluate(
      ({ W, H, BARRE, ETAPES }) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d');
        x.fillStyle = '#2040a0';
        x.fillRect(0, 0, W, H);
        for (const z of ETAPES.s1)
          for (let i = 0; i < z.w; i += BARRE) {
            x.fillStyle = (i / BARRE) % 2 ? '#00ffff' : '#ff0000';
            x.fillRect(z.x + i, z.y, BARRE, z.h);
          }
        return c.toDataURL('image/png').split(',')[1];
      },
      { W, H, BARRE, ETAPES },
    ),
    'base64',
  );
  const brut = await mesure(capture, 'image/png', ETAPES.s1);
  ok(
    brut.every((m) => m.trace > 200),
    `le contrôle voit les barres dans la capture d’origine (${Math.min(...brut.map((m) => m.trace))} au moins)`,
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

  // ===== Aperçu de l'éditeur : place des zones =====
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  for (const [id, zones] of Object.entries(ETAPES)) {
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=${id}`);
    // Rechargée : l'étape de l'adresse n'est lue qu'à l'ouverture
    await p.reload();
    await p.waitForFunction(
      (n) =>
        document.querySelectorAll('.canvas-frame .canvas-blur').length === n &&
        document.querySelector('.canvas-frame img')?.naturalWidth > 0,
      zones.length,
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `masques-apercu-${id}.png`) });
    const ecart = await p.evaluate(
      ({ zones, W, H }) => {
        const f = document.querySelector('.canvas-frame img').getBoundingClientRect();
        const k = W / f.width;
        return Math.max(
          ...[...document.querySelectorAll('.canvas-frame .canvas-blur')].flatMap((el, i) => {
            const r = el.getBoundingClientRect();
            const z = zones[i];
            return [
              (r.left - f.left) * k - z.x,
              (r.top - f.top) * (H / f.height) - z.y,
              r.width * k - z.w,
              r.height * (H / f.height) - z.h,
            ].map(Math.abs);
          }),
        );
      },
      { zones, W, H },
    );
    ok(
      ecart < 1,
      `étape ${id} : l’aperçu montre chaque zone à la place publiée (écart ${ecart.toFixed(2)} px)`,
    );
  }

  // ===== Publication =====
  await p.getByRole('button', { name: 'Publier' }).click();
  const dlg = p.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  await p.waitForFunction(() => /share=lien&published=1/.test(location.hash), null, { timeout: 30000 });
  for (const [id, zones] of Object.entries(ETAPES)) {
    const f = state.storage[`published/${DEMO}/assets/${id}.webp`];
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, `masques-publies-${id}.webp`), f.data);
    const m = await mesure(f.data, 'image/webp', zones);
    verdict('image publiée', zones, m);
    // La zone garde la teinte moyenne du contenu (gris, ici), comme le flou de l'aperçu
    const loin = zones
      .map((z, i) => ({ z, e: Math.max(...m[i].couleur.map((v) => Math.abs(v - 127))) }))
      .filter(({ z, e }) => !z.r.style && z.h >= 24 && e > 25);
    ok(!loin.length, `étape ${id} : teinte moyenne gardée (${loin.map(({ z, e }) => `${nom(z)} : ${e}`)})`);
  }

  // ===== Republiée sans aucun changement : les images masquées d'une ancienne publication sont remplacées =====
  const { demos, steps } = state.tables;
  const demo = demos.find((d) => d.id === DEMO);
  const ancienne = `${demo.workspace_id}/${DEMO}/cover-s1-abc123.webp`;
  demo.cover_path = ancienne;
  const cles = ['s1.webp', 's2.webp', 'cover-s1-abc123.webp'].map((f) => `published/${DEMO}/assets/${f}`);
  for (const k of [...cles, `captures/${ancienne}`]) state.storage[k] = { data: capture, type: 'image/webp' };
  await p.goto(`${APP}/#/demos/${DEMO}/edit?publier=1`);
  await p.reload();
  await dlg.waitFor();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: /^(Publier|Republier)$/ }).click();
  await p.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 30000 });
  for (const [i, k] of cles.entries()) {
    const zones = i === 1 ? ETAPES.s2 : ETAPES.s1;
    const m = await mesure(state.storage[k].data, 'image/webp', zones);
    const pire = Math.max(...m.map((x) => x.trace));
    ok(pire < 4, `republiée sans changement, ${path.basename(k)} : rendu actuel des masques (${pire})`);
  }
  ok(steps.find((s) => s.id === 's1').blurs.length === ETAPES.s1.length, 'le brouillon garde ses masques');

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
