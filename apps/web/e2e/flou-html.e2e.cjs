/**
 * Test e2e r087 (b) (retours éditeur du 16/12) : Flou d'une étape HTML, en mode éléments. Le Flou est actif ;
 * un clic floute l'élément (règle blur) ; le panneau liste les éléments, règle l'effet (Flouter, Masquer) et la
 * portée (Cette étape, Toutes), en une seule annulation ; Échap dans la page termine le mode.
 * Données fictives (faux Supabase). Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/flou-html.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const S = [
  '0b5c1f0e-0000-4000-8000-0000000000e1',
  '0b5c1f0e-0000-4000-8000-0000000000e2',
  '0b5c1f0e-0000-4000-8000-0000000000e3',
];
const page = (h1) => `<!doctype html><html><head><meta charset="utf-8"><title>${h1}</title><style>
  body{margin:0;font:16px system-ui,sans-serif;color:#1c1917;background:#fafaf9}
  nav{display:flex;gap:18px;padding:14px 24px;background:#fff;border-bottom:1px solid #e7e5e4}
  main{padding:24px}.kpi{display:inline-block;margin:0 16px 16px 0;padding:16px 20px;border-radius:12px;background:#fff;border:1px solid #e7e5e4}
  .value{display:block;font-size:28px}</style></head><body>
  <nav id="menu"><b>Acme Analytics</b><a href="https://app.acme.example/">Accueil</a><a href="https://app.acme.example/rapports">Rapports</a><a href="https://app.acme.example/facturation">Facturation</a></nav>
  <main><h1>${h1}</h1>
  <div class="kpi"><span>Rapports publiés</span><b class="value">312</b></div><div class="kpi"><span>Vues cette semaine</span><b class="value">86</b></div>
  <dl><dt>Responsable</dt><dd class="resp">Camille Fictive</dd></dl>
  <img data-fd-canvas alt="Graphique" width="300" height="120" src="data:image/webp;base64,UklGRhYAAABXRUJQVlA4TAoAAAAvAAAAAAfQ//73v/+BiOh/AAA=">
  </main></body></html>`;

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    // Script de thème du harnais (addInitScript) injecté aussi dans la page sandbox : sans objet
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
    if (process.env.DEBUG) console.log('# stack', e.stack);
  });
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  state.htmlPages = {};
  const titles = ['Tableau de bord', 'Rapports', 'Équipe'];
  S.forEach((id, i) => {
    const path = `${ws}/${DEMO}/${id}.html`;
    state.htmlPages[path] = page(titles[i]);
    state.tables.steps.unshift({
      ...base,
      id,
      position: -3 + i,
      kind: 'html',
      title: titles[i],
      image_path: null,
      html_path: path,
      html_ops:
        i === 0
          ? [{ id: 'nf1', sel: 'a.export-disparu', op: 'hide', before: 'Exporter', scope: 'step' }]
          : [],
      html_meta: { title: titles[i], url: `https://app.acme.example/${i}`, viewport: { w: 1280, h: 720 } },
    });
  });
  state.tables.steps.sort((a, b) => a.position - b.position);
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  const frame = p.frameLocator('.html-stage iframe');
  await frame.locator('h1').waitFor();
  await p.waitForTimeout(500);
  const ops = (i = 0) => state.tables.steps.find((s) => s.id === S[i]).html_ops;
  const has = (i, op, sel) => ops(i).some((o) => o.op === op && o.sel.includes(sel));
  const panel = p.locator('.flo');
  const crumbs = p.locator('.html-crumbs');
  // Les modifications sont enregistrées par lots (environ 1 s)
  const settle = () => p.waitForTimeout(1300);

  // Ouverture : le Flou est actif sur une étape HTML et ouvre le panneau en mode éléments
  await p.locator('.ed-rail [data-tool="blur"]').click();
  await panel.waitFor();
  ok(
    (await panel
      .getByText('Cliquez un élément de la page pour le flouter ou le masquer.', { exact: false })
      .count()) === 1,
    'aide du mode éléments',
  );
  ok(
    (await panel.locator('#flo-els').innerText()).includes('1'),
    '« Éléments de cette étape » : 1 (masquage déjà posé)',
  );
  ok(
    (await crumbs.innerText()).includes(
      'Flou\u00a0: cliquez sur un élément pour le flouter. Échap pour terminer.',
    ),
    'consigne dans la barre « Page capturée »',
  );
  ok((await p.locator('.flo-pill').count()) === 0, 'pas de pastille de tracé sur une étape HTML');

  // Un clic floute l'élément, sans barre d'actions
  await frame.locator('dd.resp').click();
  await settle();
  ok(
    has(0, 'blur', 'dd') && ops(0).find((o) => o.op === 'blur').before === 'Camille Fictive',
    'clic : élément flouté (règle blur, texte gardé)',
  );
  ok((await p.locator('.eltb').count()) === 0, 'pas de barre d’actions en mode Flou');
  ok(
    (await panel.getByText('«\u202fCamille Fictive\u202f»').count()) === 1,
    'élément listé entre guillemets',
  );
  ok(
    (await panel.getByRole('heading', { name: 'Élément choisi' }).count()) === 1,
    '« Élément choisi » affiché',
  );
  await frame.locator('.kpi .value').first().click();
  await settle();
  ok(ops(0).filter((o) => o.op === 'blur').length === 2, 'second clic : second élément flouté');
  ok((await panel.locator('#flo-els').innerText()).includes('3'), 'compteur à 3');
  await frame.locator('.kpi .value').first().click();
  await settle();
  ok(ops(0).filter((o) => o.op === 'blur').length === 2, 'reclic sur un élément flouté : rien de plus');

  // Effet : Masquer, en une seule annulation
  await panel.locator('.flo-row', { hasText: 'Camille' }).locator('.flo-pick').click();
  await p.waitForTimeout(300);
  await panel.getByRole('radio', { name: 'Masquer' }).click();
  await settle();
  ok(has(0, 'hide', 'dd') && !has(0, 'blur', 'dd'), 'Effet « Masquer » : flou remplacé par le masquage');
  ok(
    (await panel
      .locator('.flo-row', { hasText: 'Camille' })
      .getByRole('button', { name: 'Retirer le masquage' })
      .count()) === 1,
    'corbeille « Retirer le masquage »',
  );
  await p.locator('.ed-rail [data-tool="blur"]').focus();
  await p.keyboard.press('Control+z');
  await settle();
  ok(has(0, 'blur', 'dd') && !has(0, 'hide', 'dd'), 'Ctrl + Z : le flou revient en une annulation');

  // Appliquer à : Toutes
  await panel.locator('.flo-row', { hasText: 'Camille' }).locator('.flo-pick').click();
  await p.waitForTimeout(300);
  await panel.getByRole('radio', { name: 'Toutes' }).click();
  await settle();
  ok(has(1, 'blur', 'dd') && has(2, 'blur', 'dd'), '« Toutes » : flou posé sur les autres étapes HTML');
  await panel.getByRole('radio', { name: 'Cette étape' }).click();
  await settle();
  ok(
    !has(1, 'blur', 'dd') && !has(2, 'blur', 'dd') && has(0, 'blur', 'dd'),
    '« Cette étape » : retiré des autres étapes',
  );

  // Corbeille
  await panel.getByRole('button', { name: 'Retirer le flou' }).first().click();
  await settle();
  ok(ops(0).filter((o) => o.op === 'blur').length === 1, 'corbeille : flou retiré');

  // Échap dans la page : fin du mode Flou, le panneau reste ouvert
  await frame.locator('h1').click();
  await settle();
  const before = ops(0).length;
  ok(before === 3 && has(0, 'blur', 'h1'), 'clic sur le titre : flouté');
  await frame.locator('body').press('Escape');
  await p.waitForTimeout(300);
  ok(!(await crumbs.innerText()).includes('Échap pour terminer'), 'Échap : consigne retirée');
  ok((await panel.count()) === 1, 'Échap : le panneau reste ouvert');
  await frame.locator('dt').click();
  await settle();
  ok(ops(0).length === before, 'après Échap, un clic sélectionne sans flouter');
  ok((await p.locator('.eltb').count()) === 1, 'barre d’actions revenue');

  if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/flou-html${sfx}.png` });
  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
