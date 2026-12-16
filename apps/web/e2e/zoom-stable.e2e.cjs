/**
 * r088 (retours du propriétaire du 16/12) : sur une étape HTML, le zoom « Ajuster » oscillait seul (41 %, 42 %,
 * 20 %…) quand on redimensionnait le panneau Commentaires, et l'image clignotait. Faux Supabase, données fictives.
 *  - page HTML longue (fenêtre capturée 1512 × 823), panneau Commentaires ouvert ;
 *  - cinq hauteurs du panneau, tirées à la poignée : après chaque relâchement, le zoom reste le même pendant 2 s ;
 *  - le cadre ne change plus de largeur pendant ces 2 s ;
 *  - en clair et en sombre.
 * Usage : node e2e/zoom-stable.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const STEP = '0b5c1f0e-0000-4000-8000-0000000003f1';
const U = 'https://app.exemple.test';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` ${JSON.stringify(extra)}` : ''}`);
  if (!c) process.exitCode = 1;
};

/** Page longue et chargée, comme /app/developers d'ElevenLabs. */
const FIXED =
  '<!doctype html><html><body style="margin:0;font-family:sans-serif"><nav style="height:56px;background:#222"></nav>' +
  Array.from(
    { length: 60 },
    (_, i) =>
      `<section style="padding:16px;border-bottom:1px solid #ddd"><h2>Clé API ${i}</h2><p>Serveur MCP, journal des appels, quotas de la semaine.</p></section>`,
  ).join('') +
  '</body></html>';

function prepare(state) {
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const path = `${ws}/${DEMO}/${STEP}.html`;
  state.htmlPages = { [path]: FIXED };
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO);
  state.tables.steps.push({
    ...base,
    id: STEP,
    position: 0,
    kind: 'html',
    title: 'Developers',
    image_path: null,
    html_path: path,
    html_live_path: null,
    html_ops: [],
    html_meta: { title: 'Developers', url: `${U}/app/developers`, viewport: { w: 1512, h: 823 }, links: [] },
  });
}

(async () => {
  const b = await chromium.launch();
  for (const theme of ['light', 'dark']) {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: theme,
      locale: 'fr-FR',
    });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('fd.theme', t);
      } catch {}
    }, theme);
    const p = await ctx.newPage();
    const st = seed();
    prepare(st);
    await install(p, st);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.frameLocator('.html-stage iframe').locator('h2').first().waitFor();
    await p.locator('.cm-dock__toggle').click();
    const handle = p.locator('.cm-dock__handle');
    await handle.waitFor();
    const zoom = () => p.locator('.cz button').nth(1).innerText();
    const width = () =>
      p.evaluate(() => document.querySelector('.stage-inner > .frame, .frame')?.offsetWidth ?? 0);
    for (const dy of [-120, -60, 90, 140, -200]) {
      const box = await handle.boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + dy, { steps: 6 });
      await p.mouse.up();
      await p.waitForTimeout(400);
      const zs = new Set();
      const ws = new Set();
      for (let i = 0; i < 20; i++) {
        zs.add((await zoom()).split('\n')[0]);
        ws.add(await width());
        await p.waitForTimeout(100);
      }
      ok(
        zs.size === 1 && ws.size === 1 && !/· 0 %/.test([...zs][0]),
        `${theme} : panneau déplacé de ${dy} px, zoom fixe pendant 2 s (${[...zs].join(' | ')}, ${[...ws].join(' | ')} px)`,
      );
    }
    await ctx.close();
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
