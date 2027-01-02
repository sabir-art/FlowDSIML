/**
 * « Bulle à placer » (docs/ux/specs/bulle-a-placer-0430.md, §3 et §4) : l'extension envoie une étape dont l'élément cliqué
 * était caché. Éditeur : pastille, ligne grise, outil de placement prêt, clic, clavier, annulation, « Ce n'est pas une
 * étape à clic », page HTML. Publier : ligne « bulle à placer ». Lecteur : bulle au centre, sans pastille.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/bulle-a-placer.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const HTML = '0b5c1f0e-0000-4000-8000-0000000000e1';
const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const LIGNE =
  'Bulle à placer : ce qui a été cliqué était caché à la capture. Cliquez sur la capture, à l’endroit où le visiteur doit cliquer. · Ce n’est pas une étape à clic';
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Rapports</title><style>body{margin:0;font:16px system-ui;padding:24px}button{padding:12px 20px}</style></head>
<body><h1>Rapports</h1><button id="export">Exporter</button><p>Contenu fictif</p></body></html>`;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ecoute = (p) =>
    p.on('pageerror', (e) => {
      // Script de thème du harnais, injecté aussi dans la page isolée : sans objet
      if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
    });
  const axe = async (p, zone, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .include(zone)
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    ok(!r.violations.length, `axe ${quoi} : ${r.violations.map((v) => v.id).join(', ') || '0 violation'}`);
  };
  const photo = async (p, nom) => SHOTS && p.screenshot({ path: `${SHOTS}/bulle-a-placer-${nom}${sfx}.png` });

  /** Étape 2 (capture) et dernière étape (page HTML) sans bulle placée, comme l'extension 0.4.30 les envoie. */
  const donnees = () => {
    const s = seed();
    const t = s.tables;
    const s2 = t.steps[1];
    Object.assign(s2, {
      options: { anchor: 'missing', anchorWhy: 'covered', address: 'site.example' },
      element_meta: { click: { x: 300, y: 150 }, viewport: { w: 1200, h: 750 } },
    });
    const h = t.hotspots.find((x) => x.demo_id === DEMO);
    t.hotspots = t.hotspots.filter((x) => x.step_id !== s2.id);
    const vide = { x: 0.5, y: 0.5, w: 0.02, h: 0.02, sel: null, position: 0 };
    t.hotspots.push({
      ...h,
      ...vide,
      id: 'h-cachee',
      step_id: s2.id,
      title: 'Cliquez sur « Exemples »',
      body: '',
    });
    const path = `${t.workspaces[0].id}/${DEMO}/${HTML}.html`;
    s.htmlPages = { [path]: PAGE };
    t.steps.push({
      ...t.steps[0],
      id: HTML,
      position: 90,
      kind: 'html',
      title: 'Rapports',
      image_path: null,
      options: { anchor: 'missing', anchorWhy: 'hidden' },
      html_path: path,
      html_ops: [],
      html_meta: { title: 'Rapports', url: 'https://site.example/r', viewport: { w: 1280, h: 720 } },
    });
    t.hotspots.push({
      ...h,
      ...vide,
      id: 'h-html',
      step_id: HTML,
      title: 'Cliquez sur « Exporter »',
      body: '',
    });
    return { s, t, s2, html: t.steps.at(-1), bulle: (id) => t.hotspots.find((x) => x.id === id) };
  };
  const ouvre = async (d, width = 1440) => {
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    ecoute(p);
    await install(p, d.s);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.locator('.canvas-frame img').first().waitFor();
    return p;
  };
  const carte = (p, i) => p.locator(`.step[data-step-index="${i}"]`);
  const ligne = (p) => p.locator('.hidstep-line');

  // ===== 1. Capture : pastille, ligne, clic, annulation =====
  {
    const d = donnees();
    const p = await ouvre(d);
    ok(
      plat(await carte(p, 1).locator('.hidstep-badge').innerText()) === 'À placer',
      'pastille sur la vignette',
    );
    ok(
      (await p.getByRole('button', { name: /^Étape 2, .+, bulle à placer/ }).count()) === 1,
      'nom de l’étape : « Étape 2, …, bulle à placer »',
    );
    ok(
      (await carte(p, 1).locator('.th-dot').count()) === 0,
      'vignette : pas de point à un endroit au hasard',
    );
    ok((await ligne(p).count()) === 0, 'étape 1, bulle placée : pas de ligne');
    await carte(p, 1).click();
    await ligne(p).waitFor();
    ok(plat(await ligne(p).innerText()) === LIGNE, `ligne grise : ${plat(await ligne(p).innerText())}`);
    ok(await p.locator('.canvas-frame.tool-hotspot').isVisible(), 'outil de placement déjà actif');
    ok(
      (await p.locator('.canvas-frame :is(.canvas-hotspot, .p-beacon, .p-tip)').count()) === 0,
      'la bulle n’est pas montrée tant qu’elle n’est pas placée',
    );
    ok(
      plat(await p.locator('.st-bubble-sec').innerText()).includes('Bulle') &&
        (await p.locator('.st-bubble-sec').innerHTML()).includes('Exemples'),
      'son texte reste dans le panneau « Bulle »',
    );
    const position = p.locator('.st-bubble-sec').getByRole('radiogroup', { name: 'Position' });
    const raison = () =>
      position.evaluate(
        (g) => document.getElementById(g.getAttribute('aria-describedby') ?? '')?.textContent,
      );
    await position.getByRole('radio').nth(1).click({ force: true });
    ok(
      (await position.getAttribute('aria-disabled')) === 'true' &&
        (await raison()) === 'Sans effet tant que la bulle est au centre.' &&
        (await position.getByRole('radio').first().getAttribute('aria-checked')) === 'true',
      `« Position » : sans effet, et la raison est dite (${await raison()})`,
    );
    const [av, ap] = await p.locator('.st-bubble-sec .st-bubble__off').evaluate((el) => {
      const r = (x) => x.getBoundingClientRect();
      return [r(el).top - r(el.previousElementSibling).bottom, r(el.nextElementSibling).top - r(el).bottom];
    });
    ok(av >= 0 && ap >= 8, `raison à ${av} px de sa ligne, à ${ap} px de la suivante`);
    const haut = (await carte(p, 1).locator('.hidstep-badge').boundingBox()).height;
    ok(haut < 22, `pastille sur une ligne (${haut} px)`);
    await axe(p, '.ed-body, main', 'éditeur');
    await photo(p, 'editeur');
    const c = await p.locator('.canvas-frame').boundingBox();
    const n = d.t.hotspots.length;
    await p.mouse.click(c.x + c.width * 0.25, c.y + c.height * 0.4);
    await jusqua(() => !d.s2.options.anchor && d.bulle('h-cachee').x < 0.4);
    const h = d.bulle('h-cachee');
    ok(
      Math.abs(h.x + h.w / 2 - 0.25) < 0.01 &&
        Math.abs(h.y + h.h / 2 - 0.4) < 0.01 &&
        d.t.hotspots.length === n,
      `clic : la bulle de l’étape est posée là, sans en créer une autre (${h.x}, ${h.y})`,
    );
    ok(
      JSON.stringify(d.s2.options) === '{"address":"site.example"}',
      `marqueur retiré (${JSON.stringify(d.s2.options)})`,
    );
    ok(
      (await ligne(p).count()) === 0 && (await carte(p, 1).locator('.hidstep-badge').count()) === 0,
      'ligne et pastille parties',
    );
    ok(await p.locator('.canvas-frame .canvas-hotspot').isVisible(), 'bulle visible sur l’écran');
    // Bulle posée : le panneau du hotspot s'ouvre, avec les mêmes réglages
    const ici = p.locator('.ed-tool').getByRole('radiogroup', { name: 'Position' });
    await ici.waitFor();
    ok(
      (await ici.getAttribute('aria-disabled')) === null &&
        (await p.getByText('Sans effet tant que la bulle est au centre.').count()) === 0,
      '« Position » redevient actif',
    );
    const avis = p.locator('.toast, .fd-toast').filter({ hasText: 'Bulle placée.' });
    await avis.waitFor();
    await photo(p, 'placee');
    await avis.getByRole('button', { name: 'Annuler' }).click();
    await ligne(p).waitFor();
    await jusqua(() => d.s2.options.anchor === 'missing' && d.bulle('h-cachee').x === 0.5);
    ok(
      d.s2.options.anchor === 'missing' &&
        d.s2.options.anchorWhy === 'covered' &&
        d.bulle('h-cachee').x === 0.5,
      '« Annuler » : de nouveau à placer',
    );
    await p.mouse.click(c.x + c.width * 0.6, c.y + c.height * 0.6);
    await jusqua(() => !d.s2.options.anchor);
    await p.evaluate(() => document.activeElement?.blur());
    await p.keyboard.press('Control+z');
    await ligne(p).waitFor();
    await jusqua(() => d.s2.options.anchor === 'missing' && d.bulle('h-cachee').x === 0.5);
    ok(d.bulle('h-cachee').x === 0.5, 'Ctrl Z, une fois : position et marqueur reviennent ensemble');
    await p.context().close();
  }

  // ===== 2. Clavier, puis « Ce n'est pas une étape à clic » =====
  {
    const d = donnees();
    const p = await ouvre(d);
    await carte(p, 1).click();
    await ligne(p).waitFor();
    await p
      .locator('.ed-rail, .rail-tools')
      .getByRole('button', { name: /Points d’intérêt|Hotspots?/ })
      .first()
      .click();
    const ajouter = p.locator('.ed-tool').getByRole('button', { name: 'Ajouter un hotspot' });
    await ajouter.focus();
    await p.keyboard.press('Enter');
    await jusqua(() => !d.s2.options.anchor);
    ok(
      Math.abs(d.bulle('h-cachee').x + 0.02 - 0.5) < 0.001,
      'clavier : « Ajouter un hotspot » la pose au centre',
    );
    await jusqua(() => p.evaluate(() => document.activeElement?.dataset.hotspot === 'h-cachee'));
    await p.keyboard.press('ArrowLeft');
    await jusqua(() => d.bulle('h-cachee').x < 0.475);
    ok(Math.abs(d.bulle('h-cachee').x - 0.47) < 0.001, 'puis les flèches la déplacent');
    await p.context().close();
  }
  {
    const d = donnees();
    const p = await ouvre(d);
    await carte(p, 1).click();
    await p.getByRole('button', { name: 'Ce n’est pas une étape à clic' }).click();
    await p.locator('.canvas-frame .p-tip-free').waitFor();
    await jusqua(() => d.s2.options.anchor === 'center');
    ok(
      JSON.stringify(d.s2.options) === '{"address":"site.example","anchor":"center"}',
      `« Ce n’est pas une étape à clic » : ${JSON.stringify(d.s2.options)}`,
    );
    ok(
      (await ligne(p).count()) === 0 &&
        (await p.locator('.canvas-frame :is(.canvas-hotspot, .p-beacon)').count()) === 0 &&
        plat(await p.locator('.canvas-frame .p-tip-free').innerText()).includes('Suivant'),
      'ligne partie, bulle au centre avec « Suivant »',
    );
    await photo(p, 'centree');
    await p.evaluate(() => document.activeElement?.blur());
    await p.keyboard.press('Control+z');
    await ligne(p).waitFor();
    ok(await p.locator('.canvas-frame.tool-hotspot').isVisible(), 'Ctrl Z : de nouveau à placer, outil prêt');

    // ===== 3. Page HTML : la bulle s'attache à l'élément cliqué =====
    await carte(p, d.t.steps.length - 1).click();
    const frame = p.frameLocator('.html-stage iframe');
    await frame.locator('#export').waitFor();
    await ligne(p).waitFor();
    await p.waitForTimeout(400);
    await frame.locator('#export').click();
    await jusqua(() => !d.html.options.anchor && !!d.bulle('h-html').sel);
    const h = d.bulle('h-html');
    ok(h.sel === '#export' && h.x < 0.1, `page HTML : posée sur l’élément cliqué (${h.sel}, ${h.x})`);
    await p.context().close();
  }

  // ===== 3 bis. Bulle supprimée avant d'être placée, puis une autre ajoutée =====
  {
    const d = donnees();
    d.t.hotspots = d.t.hotspots.filter((x) => x.id !== 'h-cachee');
    const p = await ouvre(d);
    await carte(p, 1).click();
    await p.getByRole('button', { name: 'Ajouter une bulle' }).click();
    await jusqua(() => !d.s2.options.anchor && d.t.hotspots.some((x) => x.step_id === d.s2.id));
    ok(
      !d.s2.options.anchor && (await p.locator('.canvas-frame .canvas-hotspot').count()) === 1,
      'bulle supprimée puis ajoutée : visible, marqueur retiré',
    );
    await p.evaluate(() => document.activeElement?.blur());
    await p.keyboard.press('Control+z');
    await jusqua(() => d.s2.options.anchor === 'missing' && !d.t.hotspots.some((x) => x.step_id === d.s2.id));
    ok(d.s2.options.anchor === 'missing', 'Ctrl Z, une fois : la bulle part et le marqueur revient');
    await p.context().close();
  }

  // ===== 4. Publier =====
  {
    const d = donnees();
    // Étape 2 masquée aussi, d'abord : elle ne compte pas
    d.s2.options.hidden = true;
    let p = await ouvre(d);
    ok(
      plat(await carte(p, 1).locator('.hidstep-badge').innerText()) === 'Masquée',
      'masquée et à placer : « Masquée » passe devant',
    );
    const publier = async () => {
      await p.locator('.publish-wrap button').first().click();
      const g = p.locator('dialog.gdpr-dialog[open]');
      await g.locator('.publish-todo').waitFor();
      return g;
    };
    const lignes = async (g) => (await g.locator('.publish-todo li').allInnerTexts()).map(plat);
    let g = await publier();
    ok(!(await lignes(g)).some((x) => x.startsWith('Étape 2 ')), 'étape masquée : rien à compléter');
    await p.context().close();
    delete d.s2.options.hidden;
    p = await ouvre(d);
    await carte(p, 1).click();
    await ligne(p).waitFor();
    g = await publier();
    const l = (await lignes(g)).filter((x) => x.includes('bulle à placer'));
    ok(
      l[0]?.startsWith('Étape 2 : bulle à placer.') && l.length === 2 && !l.join().includes('aucune bulle'),
      `À compléter : ${l.join(' | ')}`,
    );
    await axe(p, 'dialog.gdpr-dialog', 'fenêtre Publier');
    await photo(p, 'publier');
    await g.getByRole('button', { name: 'Voir l’étape 2' }).first().click();
    await g.waitFor({ state: 'hidden' });
    ok(
      await p.locator('.canvas-frame.tool-hotspot').isVisible(),
      '« Voir » : l’étape, avec l’outil de placement actif',
    );
    await p.context().close();
  }

  // ===== 5. Lecteur : bulle au centre, jamais pointée =====
  const bulle = {
    id: 'h1',
    x: 0.5,
    y: 0.5,
    w: 0.02,
    h: 0.02,
    title: 'Cliquez sur « Exemples »',
    body: 'Texte de la bulle',
  };
  const manifest = {
    schemaVersion: 1,
    demoId: DEMO,
    versionId: '0b5c1f0e-0000-4000-8000-0000000000cf',
    workspaceId: 'w',
    title: 'Démo fictive',
    locale: 'fr',
    publishedAt: '2026-12-27T10:00:00Z',
    theme: {},
    steps: [
      {
        id: 's1',
        kind: 'image',
        title: 'Un',
        image: { url: 'assets/a.png', width: 1200, height: 750 },
        options: { anchor: 'missing', anchorWhy: 'covered' },
        hotspots: [bulle],
      },
      {
        id: 's2',
        kind: 'html',
        title: 'Deux',
        html: { url: 'assets/p.html', title: 'Rapports', viewport: { w: 1280, h: 720 }, ops: [], links: [] },
        options: { anchor: 'center' },
        hotspots: [{ ...bulle, id: 'h2', title: 'Observez la page' }],
      },
      { id: 's3', kind: 'text', title: 'Fin', body: '' },
    ],
  };
  const PNG = require('fs').readFileSync(require('path').join(__dirname, 'fixture.png'));
  for (const width of [1280, 390]) {
    const ctx = await themedContext(b, { viewport: { width, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    ecoute(p);
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await p.route('**/functions/v1/**', (r) =>
      r.fulfill({ headers, json: r.request().url().includes('open-demo') ? { status: 'ok', manifest } : {} }),
    );
    await p.route('**/assets/a.png', (r) => r.fulfill({ headers, contentType: 'image/png', body: PNG }));
    await p.route('**/assets/p.html', (r) => r.fulfill({ headers, contentType: 'text/html', body: PAGE }));
    await p.goto(`${PLAYER}/#/d/${DEMO}`);
    const tip = p.locator('[role="dialog"]').filter({ hasText: 'Exemples' });
    await tip.waitFor();
    ok((await p.locator('.p-beacon, .p-spotlight').count()) === 0, `${width} px : aucune pastille`);
    if (width > 600) {
      await p.waitForTimeout(400);
      const [t, s] = [await tip.boundingBox(), await p.locator('.p-stage').boundingBox()];
      const ecart = [t.x + t.width / 2 - s.x - s.width / 2, t.y + t.height / 2 - s.y - s.height / 2].map(
        Math.round,
      );
      ok(
        ecart.every((x) => Math.abs(x) <= 1),
        `${width} px : bulle au centre de l’écran (écart ${ecart.join(', ')} px)`,
      );
      ok(
        await tip.evaluate((el) => getComputedStyle(el, '::after').content === 'none'),
        'sans flèche : elle ne montre rien',
      );
    }
    await axe(p, 'body', `lecteur ${width} px`);
    await photo(p, `lecteur-${width}`);
    await tip.getByRole('button', { name: 'Suivant' }).click();
    const tip2 = p.locator('[role="dialog"]').filter({ hasText: 'Observez la page' });
    await tip2.waitFor();
    ok((await p.locator('.p-gd-ring').count()) === 0, `${width} px, page HTML : rien n’est entouré`);
    await photo(p, `lecteur-html-${width}`);
    await tip2.getByRole('button', { name: 'Suivant' }).click();
    await p.getByText('Fin', { exact: true }).first().waitFor();
    ok(true, `${width} px : « Suivant » mène à la fin`);
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
