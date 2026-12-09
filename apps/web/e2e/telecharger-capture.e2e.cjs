/**
 * Éditeur P1-1 « Télécharger la capture » (docs/ux/specs/editeur-densite-p1.md §2.2, maquettes menu-etape-*) :
 *  - menu ⋯ d'une étape image : « Télécharger la capture » (icône download), après « Dupliquer » et « Remplacer… » ;
 *  - le fichier, « demo-crm-etape-1.png », est un PNG aux dimensions de la capture, avec les zones et les images
 *    ajoutées gravées dans les pixels : dans une zone de flou, un aplat et un calque, les pixels diffèrent de la capture
 *    d'origine ; hors de ces zones, ils sont identiques ;
 *  - jamais de capture brute ; pas d'entrée sur une étape sans capture.
 * Faux Supabase, capture fictive (fixture.png). Usage : node e2e/telecharger-capture.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  const steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
  // Zones fictives : un flou à gauche, un aplat à droite (positions relatives à la capture, sans recadrage)
  const BLUR = { x: 0.05, y: 0.2, w: 0.3, h: 0.2 };
  const SOLID = { x: 0.6, y: 0.5, w: 0.25, h: 0.15 };
  steps[0].blurs = [
    { id: 'z1', ...BLUR, style: 'blur' },
    { id: 'z2', ...SOLID, style: 'solid', color: '#2A2F3A', text: '' },
  ];
  // Image ajoutée (calque) en haut à droite : une image fictive carrée, servie depuis le faux stockage
  const LAYER = { x: 0.7, y: 0.05, w: 0.15, h: 0.2 };
  const layerPath = `ws-1/${DEMO}/calque.png`;
  state.storage[`captures/${layerPath}`] = {
    data: fs.readFileSync(path.join(__dirname, 'fixture-carre.png')),
    type: 'image/png',
  };
  steps[0].options = { images: [{ id: 'l1', path: layerPath, ...LAYER }] };
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');

  // ===== 1. Entrée du menu ⋯ =====
  await page.getByRole('button', { name: 'Actions de l’étape 1' }).click();
  const names = (await page.getByRole('menuitem').allInnerTexts()).map((x) => x.split('\n')[0].trim());
  const at = names.indexOf('Télécharger la capture');
  ok(
    at > 0 && names[at - 1] === 'Remplacer la capture…' && names[at - 2] === 'Dupliquer',
    `menu : « Télécharger la capture » après « Dupliquer » et « Remplacer la capture… » (${names.join(' | ')})`,
  );

  // ===== 2. Le fichier : PNG, dimensions de la capture, zones gravées =====
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Télécharger la capture' }).click(),
  ]);
  const file = await dl.path();
  const png = fs.readFileSync(file);
  ok(
    dl.suggestedFilename() === 'demo-crm-etape-1.png' && png.subarray(1, 4).toString() === 'PNG',
    `PNG nommé « ${dl.suggestedFilename()} »`,
  );
  const orig = fs.readFileSync(path.join(__dirname, 'fixture.png'));
  const diff = await page.evaluate(
    async ({ a, b, zones }) => {
      const load = async (b64) =>
        createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const [x, y] = [await load(a), await load(b)];
      const px = (bmp) => {
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const g = c.getContext('2d');
        g.drawImage(bmp, 0, 0);
        return g.getImageData(0, 0, bmp.width, bmp.height).data;
      };
      const [da, db] = [px(x), px(y)];
      const W = x.width;
      const H = x.height;
      /** Écart moyen (0 à 255) sur un rectangle relatif, rétréci de 4 px pour ignorer les bords lissés. */
      const mean = (r) => {
        let s = 0;
        let n = 0;
        for (let j = Math.ceil(r.y * H) + 4; j < Math.floor((r.y + r.h) * H) - 4; j++)
          for (let i = Math.ceil(r.x * W) + 4; i < Math.floor((r.x + r.w) * W) - 4; i++) {
            const k = (j * W + i) * 4;
            s += Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]);
            n += 3;
          }
        return s / n;
      };
      return {
        size: [x.width, x.height, y.width, y.height],
        blur: mean(zones.blur),
        solid: mean(zones.solid),
        layer: mean(zones.layer),
        outside: mean({ x: 0.45, y: 0.05, w: 0.1, h: 0.1 }),
      };
    },
    {
      a: orig.toString('base64'),
      b: png.toString('base64'),
      zones: { blur: BLUR, solid: SOLID, layer: LAYER },
    },
  );
  ok(
    diff.size[0] === diff.size[2] && diff.size[1] === diff.size[3],
    `dimensions de la capture (${diff.size.join(' × ')})`,
  );
  ok(diff.blur > 4, `zone de flou : pixels différents de l’original (écart moyen ${diff.blur.toFixed(1)})`);
  ok(diff.solid > 20, `aplat : pixels recouverts (écart moyen ${diff.solid.toFixed(1)})`);
  ok(diff.layer > 4, `image ajoutée gravée dans le fichier (écart moyen ${diff.layer.toFixed(1)})`);
  ok(diff.outside < 1, `hors des zones : pixels identiques (écart moyen ${diff.outside.toFixed(2)})`);

  // ===== 3. Étape sans capture : pas d'entrée =====
  await page.keyboard.press('Escape');
  const textIdx = steps.findIndex((s) => !s.image_path);
  await page.getByRole('button', { name: `Actions de l’étape ${textIdx + 1}` }).click();
  ok(
    (await page.getByRole('menuitem', { name: 'Télécharger la capture' }).count()) === 0,
    'étape sans capture : pas d’entrée « Télécharger la capture »',
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
