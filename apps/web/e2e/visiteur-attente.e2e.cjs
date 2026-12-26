/**
 * VT-02 (docs/ux/audit/passage-visiteur-telephone-2026-12-26) : connexion lente, données fictives.
 *  - avant tout script : la forme du lecteur, au thème du visiteur ; sans mouvement s'il en demande moins ;
 *  - après 8 s, une ligne sous le squelette ;   - capture lente : cadre grisé, la bulle, ni point ni contour avant l'image ;
 *  - Centre et page publique : le fond seul.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/visiteur-attente.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('node:fs');
const path = require('node:path');
const { THEME, themedContext, sfx } = require('./_theme.cjs');
const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ID = '0b5c1f0e-0000-4000-8000-0000000000c5';
const sombre = THEME === 'dark';
const LENTE = 'La connexion est lente. La démo arrive.';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const spot = (n, style) => ({
  id: `h${n}`,
  x: 0.4,
  y: 0.4,
  w: 0.1,
  h: 0.06,
  title: 'Touchez ici',
  body: 'Pour continuer.',
  placement: 'auto',
  style,
  action: { type: 'next' },
});
const step = (n, style) => ({
  id: `s${n}`,
  kind: 'image',
  title: `Étape ${n}`,
  image: { url: `assets/${n}.webp`, width: 1100, height: 750 },
  hotspots: [spot(n, style)],
});
const manifest = {
  schemaVersion: 1,
  demoId: ID,
  versionId: '0b5c1f0e-0000-4000-8000-0000000000c6',
  workspaceId: 'w',
  title: 'Créer une fiche',
  locale: 'fr',
  publishedAt: '2026-12-26T10:00:00Z',
  theme: {},
  variables: [],
  steps: [step(1, 'beacon'), step(2, 'spotlight')],
};
/** Une porte : la réponse attend qu'on l'ouvre. */
const porte = () => {
  let ouvrir;
  const attente = new Promise((r) => (ouvrir = r));
  return { attente, ouvrir };
};
/** Luminosité moyenne (0 à 255) de l'image de l'écran, dans un coin sans contenu. */
const coin = async (p) => {
  const png = (await p.screenshot({ clip: { x: 1, y: 300, width: 4, height: 4 } })).toString('base64');
  return p.evaluate(async (b64) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b64}`;
    await i.decode();
    const c = document.createElement('canvas').getContext('2d');
    c.drawImage(i, 0, 0);
    const [r, g, b] = c.getImageData(1, 1, 1, 1).data;
    return Math.round((r + g + b) / 3);
  }, png);
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function page(viewport, options = {}) {
    const ctx = await themedContext(b, { viewport, locale: 'fr-FR', ...options });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    return p;
  }
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/attente-${nom}${sfx}.png` });
  };
  const png = fs.readFileSync(path.join(__dirname, 'fixture.png'));

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    const w = viewport.width;
    const p = await page(viewport);
    const script = porte();
    const demo = porte();
    const images = { 1: porte(), 2: porte() };
    await p.route('**/src/main.tsx*', async (r) => {
      await script.attente;
      await r.continue();
    });
    await p.route('**/functions/v1/open-demo', async (r) => {
      await demo.attente;
      await r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      });
    });
    await p.route('**/assets/*.webp', async (r) => {
      await images[/(\d)\.webp/.exec(r.request().url())[1]].attente;
      await r.fulfill({ contentType: 'image/png', body: png });
    });
    await p.goto(`${PLAYER}/#/d/${ID}`, { waitUntil: 'commit' });
    // Avant tout script
    await p.locator('.sk-stage').waitFor();
    const n = await coin(p);
    ok(sombre ? n < 40 : n > 220, `${w} px, avant tout script : fond ${sombre ? 'sombre' : 'clair'} (${n})`);
    const formes = await p.evaluate(() =>
      ['.sk-top', '.sk-stage', '.sk-tip'].map((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return r.width > 100 && r.height > 20 && r.right <= innerWidth && r.bottom <= innerHeight;
      }),
    );
    ok(formes.every(Boolean), `${w} px : en-tête, cadre et bulle grisés, dans l’écran (${formes})`);
    await photo(p, `${w}-squelette`);
    const place = () =>
      p.evaluate(() => {
        const r = document.querySelector('.sk-stage').getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(Math.round).join();
      });
    const avant = await place();
    script.ouvrir();
    await p.locator('.sk [role=status]').waitFor({ state: 'attached' });
    ok((await place()) === avant, `${w} px : le squelette ne bouge pas quand le script arrive (${avant})`);
    ok(!(await p.getByText(LENTE).isVisible()), `${w} px : pas de message tout de suite`);
    if (w === 390) {
      await p.getByText(LENTE).waitFor({ timeout: 12000 });
      const t = await p.evaluate(() => performance.now());
      ok(t >= 8000, `la ligne « connexion lente » arrive après 8 s (${Math.round(t)} ms)`);
      const sous = await p.evaluate(() => {
        const l = document.querySelector('.sk p').getBoundingClientRect();
        return (
          l.top >= document.querySelector('.sk-stage').getBoundingClientRect().bottom &&
          l.bottom <= innerHeight
        );
      });
      ok(sous, 'la ligne est sous le squelette, dans l’écran');
      await photo(p, `${w}-lente`);
      const r = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      ok(r.violations.length === 0, `axe à 0 (${r.violations.map((v) => v.id)})`);
    }
    demo.ouvrir();
    // Capture lente : la bulle tout de suite, le point avec l'image
    await p
      .locator(w === 390 ? '.p-sheet' : '.p-tip')
      .first()
      .waitFor();
    const point = p.locator('.p-beacon');
    await point.waitFor({ state: 'attached' });
    const cadre = () =>
      p.locator('.p-stage').evaluate((e) => {
        const [r, g, b] = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number);
        return Math.round((r + g + b) / 3);
      });
    const gris = await cadre();
    ok(
      !(await point.isVisible()) && (sombre ? gris < 60 : gris > 200 && gris < 240),
      `${w} px, capture en route : cadre grisé (${gris}), aucun point`,
    );
    await photo(p, `${w}-capture`);
    images[1].ouvrir();
    await point.waitFor();
    ok(
      await p.locator('.p-img').evaluate((i) => i.complete && i.naturalWidth > 0),
      `${w} px : le point arrive avec l’image`,
    );
    // Étape suivante : contour d'un projecteur
    await p.keyboard.press('ArrowRight');
    const contour = p.locator('.p-spotlight');
    await contour.waitFor({ state: 'attached' });
    ok(!(await contour.isVisible()), `${w} px, étape 2 : pas de contour sur l’image d’avant`);
    images[2].ouvrir();
    await contour.waitFor();
    ok(true, `${w} px, étape 2 : le contour arrive avec l’image`);
    await p.context().close();
  }

  // Mouvement réduit
  {
    const p = await page({ width: 390, height: 844 }, { reducedMotion: 'reduce' });
    await p.route('**/functions/v1/open-demo', () => undefined);
    await p.goto(`${PLAYER}/#/d/${ID}`);
    await p.locator('.sk-stage').waitFor();
    const n = await p.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    );
    ok(n === 0, `mouvement réduit : squelette immobile (${n})`);
    await p.context().close();
  }
  // Centre de formation, page publique : fond seul
  for (const route of ['#/c/centre-acme', `#/p/${ID}`]) {
    const p = await page({ width: 390, height: 844 });
    await p.route('**/src/main.tsx*', () => undefined);
    await p.goto(`${PLAYER}/${route}`, { waitUntil: 'commit' });
    await p.locator('.sk').waitFor();
    ok(
      !(await p.locator('.sk-stage').isVisible()),
      `${route.slice(0, 4)} : le fond seul, pas la forme du lecteur`,
    );
    await p.context().close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
