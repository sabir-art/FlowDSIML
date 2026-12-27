/**
 * Zone de masque très basse (P3 UX du 26/12) : une poignée par côté, hors de la zone, pour voir ce qui dépasse aux bouts.
 * Elles redimensionnent sans à-coup ; une zone plus haute garde ses 4 coins.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/poignees-zone-basse.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  const s1 = s.tables.steps.find((x) => x.id === 's1');
  s1.blurs = [
    { x: 0.3, y: 0.3, w: 0.2, h: 0.014, shape: 'ellipse', intensity: 12 },
    { x: 0.6, y: 0.5, w: 0.2, h: 0.2, intensity: 12 },
    { x: 0.8, y: 0.9, w: 0.2, h: 0.014, intensity: 12 },
  ];
  await install(p, s);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  const zone = (i) => p.locator('.stage .canvas-blur').nth(i);
  /** Poignées visibles : place par rapport à la zone, et ce qu'on touche en leur centre. */
  const poignees = (i) =>
    zone(i).evaluate((el) => {
      const z = el.getBoundingClientRect();
      return [...el.querySelectorAll('.canvas-blur-handle')]
        .filter((h) => getComputedStyle(h).opacity !== '0')
        .map((h) => {
          const r = h.getBoundingClientRect();
          return {
            dehors: r.right <= z.left || r.left >= z.right,
            touche: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === h,
            x: r.x + r.width / 2,
            y: r.y + r.height / 2,
          };
        });
    });
  const choisir = async (i) => {
    await zone(i).focus();
    await p.keyboard.press('Enter');
    await jusqua(async () => (await poignees(i)).length > 0);
  };

  await choisir(0);
  const basse = await poignees(0);
  const h = (await zone(0).boundingBox()).height;
  ok(
    h <= 12 && basse.length === 2 && basse.every((x) => x.dehors && x.touche),
    `zone de ${h.toFixed(1)} px : une poignée par côté, hors de la zone, saisissable (${basse.length})`,
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/zone-basse${sfx}.png` });

  // Tirer à droite de 60 px et vers le bas de 0 px : la largeur suit, la hauteur ne saute pas
  const avant = { ...s1.blurs[0] };
  const cadre = await p.locator('.stage .canvas-frame').boundingBox();
  const tire = async (i, k, dx, dy) => {
    const m = (await poignees(i))[k];
    await p.mouse.move(m.x, m.y);
    await p.mouse.down();
    await p.mouse.move(m.x + dx, m.y + dy, { steps: 6 });
    await p.mouse.up();
  };
  await tire(0, 1, 60, 0);
  const z = () => s1.blurs[0];
  ok(
    (await jusqua(() => Math.abs(z().w - avant.w - 60 / cadre.width) < 0.003)) &&
      Math.abs(z().h - avant.h) < 0.001 &&
      z().x === avant.x &&
      z().y === avant.y,
    `poignée droite : +60 px de large, hauteur gardée (${JSON.stringify(z())})`,
  );
  await tire(0, 1, 0, 40);
  ok(
    (await jusqua(() => Math.abs(z().h - avant.h - 40 / cadre.height) < 0.003)) &&
      (await poignees(0)).length === 4,
    'tirée vers le bas : la zone s’agrandit et retrouve ses 4 poignées',
  );

  await choisir(1);
  ok((await poignees(1)).length === 4, 'zone haute : 4 poignées');
  await choisir(2);
  const bord = await poignees(2);
  ok(
    bord.length === 2 && bord.every((x) => x.touche),
    'zone basse contre le bord de la capture : les deux poignées restent saisissables',
  );
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
