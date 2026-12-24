/**
 * Test e2e L21 : dans une copie HTML, les zones internes défilées à la capture (agenda, tableur) s'ouvrent à la même
 * place, dans l'éditeur et dans le lecteur. L'extension pose data-fd-scroll="haut,gauche" ; le script du cadre le
 * repose après le rendu, d'un coup même si la page est en défilement doux. Une valeur invalide est ignorée. Une
 * modification de l'auteur garde la position en cours ; la bulle suit son élément quand la zone défile.
 * Données fictives. Usage : SHOTS_DIR=… [THEME=dark] node e2e/html-defilement.e2e.cjs (serveurs 5173 et 5174)
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const hours = Array.from(
  { length: 24 },
  (_, h) => `<div class="h" id="h${h}">${h} h${h === 9 ? ' <b id="rdv">Atelier CV</b>' : ''}</div>`,
).join('');
const rows = Array.from(
  { length: 40 },
  (_, r) => `<tr>${Array.from({ length: 20 }, (_, c) => `<td>L${r + 1}C${c + 1}</td>`).join('')}</tr>`,
).join('');
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Agenda</title><style>
  *{scroll-behavior:smooth}body{margin:0;font:16px system-ui,sans-serif;color:#1c1917;background:#fff}
  h1{margin:16px 24px}.z{margin:0 24px 16px;overflow:auto;border:1px solid #d6d3d1}
  #agenda{height:240px}.h{height:60px;border-bottom:1px solid #e7e5e4;padding:4px 8px;box-sizing:border-box}
  #tableur{height:160px;width:600px}td{min-width:90px;height:28px}#mauvais{height:60px}</style></head><body>
  <h1>Agenda</h1><div class="z" id="agenda" data-fd-scroll="480,0">${hours}</div>
  <div class="z" id="tableur" data-fd-scroll="300,450"><table>${rows}</table></div>
  <div class="z" id="mauvais" data-fd-scroll="40;0">${hours.replace(/ id="[^"]+"/g, '')}</div></body></html>`;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Positions des trois zones, dans le cadre. */
const positions = (frame) =>
  frame.locator('body').evaluate((b) =>
    ['agenda', 'tableur', 'mauvais'].map((id) => {
      const z = b.ownerDocument.getElementById(id);
      return [Math.round(z.scrollTop), Math.round(z.scrollLeft)];
    }),
  );
const EXPECTED = JSON.stringify([
  [480, 0],
  [300, 450],
  [0, 0],
]);

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const watch = (p) =>
    p.on('pageerror', (e) => {
      // Script de thème du harnais, injecté aussi dans la page sandbox : sans objet
      if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
    });

  // ===== Éditeur : canevas =====
  {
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
      title: 'Agenda',
      image_path: null,
      html_path: path,
      html_ops: [],
      html_meta: { title: 'Agenda', url: 'https://app.acme.example/', viewport: { w: 1280, h: 720 } },
    });
    await install(p, s);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    const frame = p.frameLocator('.html-stage iframe');
    await frame.locator('#rdv').waitFor();
    await p.waitForTimeout(600);
    const open = JSON.stringify(await positions(frame));
    ok(open === EXPECTED, `éditeur : zones à leur place à l'ouverture, valeur invalide ignorée (${open})`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/l21-editeur${sfx}.png` });
    // Une modification remplace le corps de la page : la position en cours est gardée
    await frame.locator('#agenda').evaluate((z) => z.scrollTo({ top: 520, behavior: 'instant' }));
    await frame.locator('#rdv').click();
    const field = p.locator('#html-text');
    await field.waitFor();
    await field.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.type('Atelier entretien');
    await p.keyboard.press('Enter');
    await frame.locator('#rdv', { hasText: 'Atelier entretien' }).waitFor();
    await p.waitForTimeout(300);
    const after = await positions(frame);
    ok(
      after[0][0] === 520 && after[1].join() === '300,450',
      `éditeur : après une modification, chaque zone reste où elle était (${JSON.stringify(after)})`,
    );
    await p.context().close();
  }

  // ===== Lecteur =====
  {
    const p = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
    watch(p);
    const manifest = {
      schemaVersion: 1,
      demoId: DEMO,
      versionId: '0b5c1f0e-0000-4000-8000-0000000000cf',
      workspaceId: 'w',
      title: 'Agenda',
      locale: 'fr',
      publishedAt: '2026-12-24T10:00:00Z',
      theme: {},
      variables: [],
      steps: [
        {
          id: STEP,
          kind: 'html',
          title: 'Agenda',
          html: { url: 'assets/p.html', title: 'Agenda', viewport: { w: 1280, h: 720 }, ops: [], links: [] },
          hotspots: [
            {
              id: 'h1',
              x: 0.1,
              y: 0.2,
              w: 0.1,
              h: 0.05,
              title: 'Ouvrez l’atelier',
              body: '',
              placement: 'auto',
              action: { type: 'next' },
              cta: null,
              pulse: true,
              style: 'beacon',
              sel: '#rdv',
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
    await frame.locator('#rdv').waitFor();
    await p.locator('.p-gd-ring').waitFor();
    await p.waitForTimeout(600);
    const open = JSON.stringify(await positions(frame));
    ok(open === EXPECTED, `lecteur : zones à leur place à l'ouverture, valeur invalide ignorée (${open})`);
    const gap = async () => {
      const ring = await p.locator('.p-gd-ring').boundingBox();
      const el = await frame.locator('#rdv').boundingBox();
      return ring && el ? Math.max(Math.abs(ring.x - el.x), Math.abs(ring.y - el.y)) : 999;
    };
    const g1 = await gap();
    ok(g1 < 6, `lecteur : la bulle vise l'élément de la zone défilée (écart ${g1.toFixed(1)} px)`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/l21-lecteur${sfx}.png` });
    await frame.locator('#agenda').evaluate((z) => z.scrollTo({ top: 440, behavior: 'instant' }));
    await p.waitForTimeout(400);
    const g2 = await gap();
    ok(g2 < 6, `lecteur : la bulle suit l'élément quand la zone défile (écart ${g2.toFixed(1)} px)`);
    await p.context().close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
