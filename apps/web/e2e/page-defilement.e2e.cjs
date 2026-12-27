/**
 * Page capturée après avoir défilé : elle s'ouvre à la même hauteur (steps.html_meta.scroll, extension 0.4.31), dans l'éditeur,
 * le lecteur (copie fixe et page vivante). La bulle qui vise un élément hors de l'écran l'emporte ; sans la valeur, ou si elle
 * est mal formée, la page s'ouvre en haut. Une bulle posée après un défilement garde sa place sur l'écran capturé.
 * Données fictives. Usage : SHOTS_DIR=… [THEME=dark] node e2e/page-defilement.e2e.cjs (serveurs 5173 et 5174)
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const { ouvre: ouvreVivante } = require('./vivant-demo.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const blocs = Array.from(
  { length: 30 },
  (_, i) =>
    `<section id="b${i}"><h2>Rubrique ${i}</h2><a href="#" id="l${i}">Ouvrir la rubrique ${i}</a></section>`,
).join('');
const CORPS = `<style>*{scroll-behavior:smooth}body{margin:0;font:16px system-ui,sans-serif;color:#1c1917;background:#fff}
  section{height:100px;box-sizing:border-box;padding:8px 24px;border-bottom:1px solid #d6d3d1}h2{margin:0;font-size:18px}</style>`;
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier</title>${CORPS}</head><body>${blocs}</body></html>`;
const AT = { x: 0, y: 900 };

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const haut = (frame) =>
  frame.locator('body').evaluate((b) => Math.round(b.ownerDocument.defaultView.scrollY));
/** Hauteur atteinte (à 1 px près), ou la dernière lue. */
const attend = async (frame, y) => {
  let lu = -1;
  await jusqua(async () => Math.abs((lu = await haut(frame)) - y) <= 1);
  return lu;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const watch = (p) =>
    p.on('pageerror', (e) => {
      // Script de thème du harnais, injecté aussi dans la page sandbox : sans objet
      if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
    });

  // ===== Éditeur =====
  const editeur = async (scroll, aPlacer = false) => {
    const p = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
    watch(p);
    const s = seed();
    const base = s.tables.steps.find((x) => x.demo_id === DEMO);
    const path = `${s.tables.workspaces[0].id}/${DEMO}/${STEP}.html`;
    s.htmlPages = { [path]: PAGE };
    s.tables.steps.unshift({
      ...base,
      id: STEP,
      position: -1,
      kind: 'html',
      title: 'Dossier',
      image_path: null,
      html_path: path,
      html_ops: [],
      options: aPlacer ? { anchor: 'missing', anchorWhy: 'hidden' } : {},
      html_meta: { title: 'Dossier', viewport: { w: 1280, h: 720 }, ...(scroll ? { scroll } : {}) },
    });
    if (aPlacer)
      s.tables.hotspots.push({
        ...s.tables.hotspots[0],
        id: 'h-defile',
        step_id: STEP,
        demo_id: DEMO,
        x: 0.5,
        y: 0.5,
        w: 0.02,
        h: 0.02,
        sel: null,
        title: 'Ouvrez la rubrique',
      });
    await install(p, s);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    const frame = p.frameLocator('.html-stage iframe');
    await frame.locator('#l12').waitFor({ state: 'attached' });
    return { p, frame, s };
  };
  {
    const { p, frame, s } = await editeur(AT, true);
    const y = await attend(frame, 900);
    ok(y === 900, `éditeur : page ouverte à la hauteur de la capture (${y})`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/page-defilement-editeur${sfx}.png` });
    // Bulle à placer, après avoir défilé de 100 px de plus : sa zone reste mesurée sur l'écran capturé
    await frame
      .locator('body')
      .evaluate((c) => c.ownerDocument.defaultView.scrollTo({ top: 1000, behavior: 'instant' }));
    await frame.locator('#l12').click();
    const h = () => s.tables.hotspots.find((x) => x.id === 'h-defile');
    await jusqua(() => h().sel);
    const dans = await frame
      .locator('#l12')
      .evaluate((e) => (e.getBoundingClientRect().top + scrollY - 900) / 720);
    ok(
      !!h().sel && Math.abs(h().y - dans) < 0.002,
      `éditeur : bulle posée après un défilement, à sa place sur l’écran capturé (${h().y}, attendu ${dans.toFixed(4)})`,
    );
    await p.context().close();
  }
  {
    const { p, frame } = await editeur(AT);
    await attend(frame, 900);
    // Une modification rejoue la page : elle ne remonte pas
    const avant = await haut(frame);
    await frame.locator('#l13').click();
    const champ = p.locator('#html-text');
    await champ.waitFor();
    await champ.fill('Ouvrir le dossier');
    await p.keyboard.press('Enter');
    await frame.locator('#l13', { hasText: 'Ouvrir le dossier' }).waitFor();
    await p.waitForTimeout(300);
    ok(
      Math.abs((await haut(frame)) - avant) <= 1,
      `éditeur : après une modification, la page reste où elle était (${avant}, ${await haut(frame)})`,
    );
    await p.context().close();
  }
  for (const [scroll, quoi] of [
    [null, 'sans la valeur'],
    [{ x: 'a', y: -5 }, 'valeur mal formée'],
  ]) {
    const { p, frame } = await editeur(scroll);
    await p.waitForTimeout(500);
    ok((await haut(frame)) === 0, `éditeur, ${quoi} : page ouverte en haut`);
    await p.context().close();
  }

  // ===== Lecteur, copie fixe =====
  const lecteur = async (scroll, hotspot, viewport = { width: 1440, height: 900 }) => {
    const p = await (await themedContext(b, { viewport })).newPage();
    watch(p);
    const manifest = {
      schemaVersion: 1,
      demoId: DEMO,
      versionId: '0b5c1f0e-0000-4000-8000-0000000000cf',
      workspaceId: 'w',
      title: 'Dossier',
      locale: 'fr',
      publishedAt: '2026-12-28T10:00:00Z',
      theme: {},
      variables: [],
      steps: [
        {
          id: STEP,
          kind: 'html',
          title: 'Dossier',
          html: {
            url: 'assets/p.html',
            title: '',
            viewport: { w: 1280, h: 720 },
            ops: [],
            links: [],
            ...(scroll ? { scroll } : {}),
          },
          hotspots: [
            {
              id: 'h1',
              x: 0.1,
              y: 0.2,
              w: 0.1,
              h: 0.05,
              title: 'Ouvrez la rubrique',
              body: '',
              placement: 'auto',
              action: { type: 'next' },
              cta: null,
              pulse: true,
              style: 'beacon',
              ...hotspot,
            },
          ],
        },
      ],
    };
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      }),
    );
    await p.route('**/assets/p.html', (r) =>
      r.fulfill({ contentType: 'text/html', headers: cors, body: PAGE }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.goto(`${PLAYER}/#/d/${DEMO}`);
    const frame = p.frameLocator('.p-html-frame iframe:not([data-fd-probe])');
    await frame.locator('#l12').waitFor({ state: 'attached' });
    await p.locator('.p-gd-ring').waitFor();
    await p.waitForTimeout(500);
    return { p, frame };
  };
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const w = `lecteur ${viewport.width} px`;
    {
      const { p, frame } = await lecteur(AT, { sel: '#l12' }, viewport);
      const y = await haut(frame);
      ok(Math.abs(y - 900) <= 1, `${w} : page ouverte à la hauteur de la capture (${y})`);
      const [anneau, el] = [
        await p.locator('.p-gd-ring').boundingBox(),
        await frame.locator('#l12').boundingBox(),
      ];
      ok(Math.abs(anneau.y - el.y) < 8, `${w} : la bulle vise son élément`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/page-defilement-lecteur-${viewport.width}${sfx}.png` });
      await p.context().close();
    }
    {
      const { p, frame } = await lecteur(AT, { sel: '#l25' }, viewport);
      const y = await haut(frame);
      ok(
        y > 1500 && (await p.locator('.p-gd-ring').isVisible()),
        `${w} : élément visé hors de l’écran capturé, la page va jusqu’à lui (${y})`,
      );
      const place = await frame.locator('#l25').evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (r.top + r.height / 2) / innerHeight;
      });
      ok(Math.abs(place - 0.5) < 0.05, `${w} : cet élément est au milieu de l’écran (${place.toFixed(2)})`);
      await p.context().close();
    }
    {
      // Sélecteur introuvable : zone de secours, mesurée sur l'écran capturé (144 px sous le haut, soit la rubrique 10)
      const { p, frame } = await lecteur(AT, { sel: '#absent' }, viewport);
      const [anneau, el] = [
        await p.locator('.p-gd-ring').boundingBox(),
        await frame.locator('#b10').boundingBox(),
      ];
      ok(
        anneau.y + anneau.height / 2 > el.y && anneau.y + anneau.height / 2 < el.y + el.height,
        `${w} : zone de secours à sa place sur l’écran capturé`,
      );
      await p.context().close();
    }
    {
      // Page plus courte que la hauteur gardée : au plus bas possible
      const { p, frame } = await lecteur({ x: 0, y: 9000 }, { sel: '#l28' }, viewport);
      const [y, max] = await frame
        .locator('body')
        .evaluate(() => [
          Math.round(scrollY),
          Math.round(document.documentElement.scrollHeight - document.documentElement.clientHeight),
        ]);
      ok(max > 0 && Math.abs(y - max) <= 1, `${w}, page plus courte : au plus bas (${y} sur ${max})`);
      await p.context().close();
    }
    {
      const { p, frame } = await lecteur(null, { sel: '#l2' }, viewport);
      ok((await haut(frame)) === 0, `${w}, sans la valeur : page ouverte en haut`);
      await p.context().close();
    }
  }

  // ===== Lecteur, page vivante dessinée après coup =====
  {
    const dessin = `setTimeout(function () { document.getElementById('racine').innerHTML = ${JSON.stringify(blocs)}; }, 200);`;
    const vide = {
      html: `<!doctype html><html lang="fr"><head><title>Dossier</title>${CORPS}</head><body><div id="racine"></div><script data-fd-script="s1"></script></body></html>`,
    };
    const { p, ctx } = await ouvreVivante(b, 'http://127.0.0.1:9', dessin, vide, {}, PAGE, false, {
      scroll: AT,
    });
    await p.waitForFunction(() => document.querySelectorAll('.p-html-frame iframe').length === 1, null, {
      timeout: 6000,
    });
    let f = null;
    for (const x of p.frames()) if (await x.locator('#racine').count()) f = x;
    ok(!!f, 'page vivante montrée à la place de la copie fixe');
    const y = f ? await f.evaluate(() => Math.round(scrollY)) : -1;
    ok(Math.abs(y - 900) <= 1, `page vivante : ouverte à la hauteur de la capture (${y})`);
    if (f) {
      await f.locator('#l12').hover();
      await p.mouse.wheel(0, 300);
      await p.waitForTimeout(700);
      const apres = await f.evaluate(() => Math.round(scrollY));
      ok(apres > 1000, `page vivante : le visiteur défile, sa position est gardée (${apres})`);
    }
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
