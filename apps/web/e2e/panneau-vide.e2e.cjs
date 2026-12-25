/**
 * LOT3-01, P1-4 (spec editeur-densite-p1 §4, maquette lot3-editeur cta-vide) : état vide des panneaux
 * de l'éditeur, en clair et en sombre. Faux Supabase, données fictives.
 *  - Bouton d'action sans bouton : pastille 48 px et icône 24 px, titre 14 px en 600, phrase de 13 px,
 *    « Ajouter un bouton » ; plus d'interrupteur seul. Le bouton ajouté montre ses réglages, l'interrupteur
 *    le retire et l'état vide revient ;
 *  - dernière étape sans bouton : « C'est la dernière étape », « Ajouter une pop-up de fin » ajoute une
 *    pop-up après elle et l'ouvre ;
 *  - Hotspots, étape sans hotspot : « Aucun hotspot », « Ajouter un hotspot » le pose au centre ;
 *  - ED-01, démo sans étape : « Ajouter une étape » en bouton principal au centre, avec le même menu que la colonne de
 *    gauche ; le panneau de droite ne répète pas la phrase ; en lecture seule, aucun bouton ;
 *  - aucune violation axe dans le panneau.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` ${JSON.stringify(extra)}` : ''}`);
  if (!c) process.exitCode = 1;
};

/** Mesures de l'état vide, selon la spec §4. */
const measure = (panel) =>
  panel.locator('.fd-pe').evaluate((el) => {
    const r = (x) => x.getBoundingClientRect();
    const icon = el.querySelector('.fd-pe__icon');
    const svg = icon.querySelector('svg');
    const h = el.querySelector('.fd-pe__title');
    const p = el.querySelector('.fd-pe__body');
    const act = el.querySelector('.fd-pe__actions');
    const cs = getComputedStyle(el);
    return {
      pad: [cs.paddingTop, cs.paddingLeft],
      pill: [Math.round(r(icon).width), Math.round(r(icon).height)],
      svg: Math.round(r(svg).width),
      title: [getComputedStyle(h).fontSize, getComputedStyle(h).fontWeight],
      body: getComputedStyle(p).fontSize,
      gaps: [
        Math.round(r(h).top - r(icon).bottom),
        Math.round(r(p).top - r(h).bottom),
        Math.round(r(act).top - r(p).bottom),
      ],
      lines: Math.round(r(p).height / parseFloat(getComputedStyle(p).lineHeight)),
      // Recette UX du 16/12 : la phrase entière, jamais coupée par « … »
      cut: p.scrollHeight > p.clientHeight + 1,
      primary: !!act.querySelector('.btn-primary.btn-sm svg'),
    };
  });

async function open(b, theme, st) {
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
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await install(p, st);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.ed-rail');
  await p.waitForTimeout(400);
  return p;
}
const step = async (p, i) => {
  await p.locator('.rail-list .step').nth(i).click();
  await p.waitForTimeout(300);
};
const axe = async (p, sel, label) => {
  const r = await new AxeBuilder({ page: p })
    .include(sel)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  ok(
    r.violations.length === 0,
    `${label} : aucune violation axe`,
    r.violations.map((v) => v.id),
  );
};

(async () => {
  const b = await chromium.launch();
  for (const theme of ['light', 'dark']) {
    // ---- Bouton d'action d'une étape du milieu (étape 2, sans bouton) ----
    const st = seed();
    let p = await open(b, theme, st);
    await step(p, 1);
    let panel = await openTool(p, 'cta');
    await panel.locator('.fd-pe').waitFor();
    ok(
      (await panel.locator('.fd-pe__title').innerText()) === 'Aucun bouton sur cette étape' &&
        (await panel.locator('.fd-pe__body').innerText()) ===
          'Envoyez le visiteur vers une page ou vers l’étape suivante.',
      `${theme} Bouton d’action : titre et phrase de la spec`,
    );
    ok(
      (await panel.locator('#st-cta-on').count()) === 0,
      `${theme} Bouton d’action : plus d’interrupteur seul`,
    );
    const m = await measure(panel);
    ok(
      m.pad[0] === '32px' &&
        m.pad[1] === '24px' &&
        m.pill.join() === '48,48' &&
        m.svg === 24 &&
        m.title.join() === '14px,600' &&
        m.body === '13px' &&
        m.gaps.join() === '12,4,16' &&
        m.lines <= 2 &&
        !m.cut &&
        m.primary,
      `${theme} Bouton d’action : mesures de la spec (32 × 24, 48/24, 14/600, 13, 12/4/16, bouton primaire)`,
      m,
    );
    await axe(p, '[data-tool-panel="cta"]', `${theme} Bouton d’action vide`);
    await panel.getByRole('button', { name: 'Ajouter un bouton' }).click();
    await p.locator('#st-cta-on').waitFor();
    await p.waitForTimeout(900);
    ok(
      (await p.locator('#st-cta-on').isChecked()) &&
        (await p.evaluate(() => document.activeElement?.id)) === 'st-cta-on' &&
        st.calls.some((c) => c.method === 'PATCH' && c.path.endsWith('/steps') && c.body?.cta?.label),
      `${theme} « Ajouter un bouton » : bouton enregistré, réglages affichés, focus sur l’interrupteur`,
    );
    await p.locator('#st-cta-on').click();
    await panel.locator('.fd-pe').waitFor();
    ok(true, `${theme} interrupteur coupé : l’état vide revient`);

    // ---- Hotspots de l'étape 2 (aucun point) ----
    panel = await openTool(p, 'hotspots');
    await panel.locator('.fd-pe').waitFor();
    ok(
      (await panel.locator('.fd-pe__title').innerText()) === 'Aucun hotspot' &&
        (await panel.locator('.fd-pe__body').innerText()) ===
          'Cliquez sur la capture pour poser un hotspot, ou ajoutez-en un au centre.' &&
        // Arbitrage UX du 25/12 (point 8) : « hotspot » partout, « point d'intérêt » disparaît
        (await panel.getByText(/point/i).count()) === 0,
      `${theme} Hotspots : titre et phrase de la spec, un seul mot`,
    );
    const mp = await measure(panel);
    ok(
      mp.gaps.join() === '12,4,16' && mp.primary && !mp.cut,
      `${theme} Hotspots : mêmes mesures, phrase entière`,
      mp,
    );
    await axe(p, '[data-tool-panel="hotspots"]', `${theme} Hotspots vide`);
    const before = (await p.locator('.stage .canvas-hotspot').count()) || 0;
    await panel.getByRole('button', { name: 'Ajouter un hotspot' }).click();
    await p.waitForTimeout(700);
    const post = st.calls.find((c) => c.method === 'POST' && c.path.endsWith('/hotspots'));
    const body = Array.isArray(post?.body) ? post.body[0] : post?.body;
    ok(
      !!body &&
        Math.abs(body.x - 0.48) < 0.001 &&
        Math.abs(body.y - 0.48) < 0.001 &&
        (await p.locator('.stage .canvas-hotspot').count()) === before + 1 &&
        (await panel.locator('.fd-pe').count()) === 0,
      `${theme} « Ajouter un hotspot » : point posé au centre, ses réglages s’ouvrent`,
      body,
    );
    ok(p.errors.length === 0, `${theme} aucune erreur de page`, p.errors);
    await p.context().close();

    // ---- Dernière étape sans bouton (démo sans écran de fin) ----
    const st2 = seed();
    st2.tables.steps = st2.tables.steps.filter((s) => s.id !== 's3');
    p = await open(b, theme, st2);
    await step(p, 1);
    panel = await openTool(p, 'cta');
    await panel.locator('.fd-pe').waitFor();
    ok(
      (await panel.locator('.fd-pe__title').innerText()) === 'C’est la dernière étape' &&
        (await panel.locator('.fd-pe__body').innerText()) ===
          'Terminez par une pop-up qui invite à prendre rendez-vous.' &&
        (await panel.locator('.fd-pe__actions .btn').allInnerTexts()).join('|') ===
          'Ajouter une pop-up de fin|Ajouter un bouton',
      `${theme} dernière étape : titre, phrase, pop-up de fin puis « Ajouter un bouton » en secondaire`,
    );
    const ml = await measure(panel);
    ok(!ml.cut && ml.lines <= 2, `${theme} dernière étape : phrase entière, 2 lignes au plus`, ml);
    await axe(p, '[data-tool-panel="cta"]', `${theme} dernière étape vide`);
    await panel.getByRole('button', { name: 'Ajouter une pop-up de fin' }).click();
    await p.waitForTimeout(900);
    const add = st2.calls.find((c) => c.method === 'POST' && c.path.endsWith('/steps'));
    const row = Array.isArray(add?.body) ? add.body[0] : add?.body;
    ok(
      row?.kind === 'text' &&
        row?.position === 2 &&
        row?.options?.display === 'popup' &&
        /^Étape 3\b/.test(await p.locator('.stage-head .t-caption').first().innerText()),
      `${theme} « Ajouter une pop-up de fin » : pop-up ajoutée après la dernière étape et ouverte`,
      row,
    );
    ok(p.errors.length === 0, `${theme} dernière étape : aucune erreur de page`, p.errors);
    await p.context().close();

    // ---- ED-01 : démo sans étape ----
    const st3 = seed();
    st3.tables.steps = [];
    p = await open(b, theme, st3);
    const vide = p.locator('.stage .fd-es');
    await vide.getByRole('button', { name: 'Ajouter une étape' }).waitFor();
    ok(
      (await vide.locator('.fd-es__title').innerText()) === 'Aucune étape' &&
        (await vide.locator('.fd-es__body').innerText()) ===
          'Capturez un parcours avec l’extension ou ajoutez une image.' &&
        (await vide.locator('.fd-btn--primary').count()) === 1,
      `${theme} sans étape : titre, phrase et bouton principal au centre`,
    );
    const droite = await p.locator('.ed-tool').innerText();
    ok(
      droite.includes('Les réglages de l’étape s’affichent ici.') && !droite.includes('Capturez un parcours'),
      `${theme} sans étape : le panneau de droite ne répète pas la phrase`,
      droite,
    );
    const menu = async (bouton) => {
      await bouton.click();
      const items = await p.getByRole('menuitem').allInnerTexts();
      await p.keyboard.press('Escape');
      await p.getByRole('menu').waitFor({ state: 'detached' });
      return items.join('|');
    };
    const centre = await menu(vide.getByRole('button', { name: 'Ajouter une étape' }));
    const gauche = await menu(p.locator('.rail-foot').getByRole('button', { name: 'Ajouter une étape' }));
    ok(!!centre && centre === gauche, `${theme} sans étape : le même menu au centre et à gauche`, {
      centre,
      gauche,
    });
    await axe(p, '.stage', `${theme} sans étape`);
    await vide.getByRole('button', { name: 'Ajouter une étape' }).click();
    await p.getByRole('menuitem', { name: 'Étape texte' }).click();
    await p.locator('.rail-list .step').first().waitFor();
    ok((await vide.count()) === 0, `${theme} étape ajoutée depuis le centre : l’état vide disparaît`);
    ok(p.errors.length === 0, `${theme} sans étape : aucune erreur de page`, p.errors);
    await p.context().close();

    const st4 = seed();
    st4.tables.steps = [];
    st4.role = 'viewer';
    for (const x of st4.tables.members) x.role = 'viewer';
    p = await open(b, theme, st4);
    await p.locator('.stage .fd-es').waitFor();
    ok(
      (await p.locator('.stage .fd-es button').count()) === 0 &&
        (await p.locator('.stage .fd-es').innerText()).trim() === 'Aucune étape',
      `${theme} sans étape, lecture seule : ni bouton ni consigne`,
    );
    await p.context().close();
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
