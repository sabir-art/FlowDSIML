/**
 * Dette du 16/12, bandeau « Vos recadrages ne sont pas encore en ligne » (docs/ux/specs/bandeau-republier-recadrage.md
 * §4) : démo publiée avant le découpage au cadre (version en ligne avec options.crop) ; textes, role="status", place
 * au-dessus de la barre « Étape n · … », axe ; « Plus tard » (revient à la réouverture) ; « Republier la démo » ouvre
 * la publication, puis le bandeau disparaît pour de bon ; démo sans étape recadrée, brouillon, démo republiée :
 * pas de bandeau ; Lecteur : bandeau sans boutons ; 390 px : texte au-dessus des boutons, sans débordement.
 * Faux Supabase, données fictives. Usage : [THEME=dark] node e2e/bandeau-recadrage.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;
const T = {
  title: 'Vos recadrages ne sont pas encore en ligne',
  body: 'La version publiée contient encore les captures entières, parties coupées comprises\u00a0: republiez la démo pour n’y laisser que les zones gardées.',
  bodyNoPublish:
    'La version publiée contient encore les captures entières, parties coupées comprises\u00a0: demandez à une personne qui peut publier de republier la démo.',
};

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Démo publiée avant le découpage : la version en ligne garde le recadrage d'une étape. */
function oldPublication(
  state,
  steps = [{ options: { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } } }, { options: {} }],
) {
  const t = state.tables;
  const d = t.demos.find((x) => x.id === DEMO);
  t.demo_versions = t.demo_versions.filter((v) => v.demo_id !== DEMO);
  t.demo_versions.push({
    id: 'v-ancienne',
    demo_id: DEMO,
    workspace_id: d.workspace_id,
    number: 1,
    manifest: { steps },
    published_at: '2026-12-10T10:00:00Z',
  });
  d.status = 'published';
  d.current_version_id = 'v-ancienne';
  // Démo à jour : aucune modification depuis cette publication
  d.updated_at = '2026-12-10T09:00:00Z';
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function open(state, viewport = { width: 1440, height: 900 }) {
    const ctx = await themedContext(b, { viewport });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector(viewport.width < 600 ? '.editor-narrow__title' : '.canvas-frame img');
    return page;
  }
  const banner = (page) => page.locator('.publish-crop');

  // 1. Démo publiée avant le correctif, une étape recadrée : bandeau, textes, place, axe
  const state = seed();
  oldPublication(state);
  let page = await open(state);
  await banner(page).waitFor();
  ok(
    (await banner(page).getAttribute('role')) === 'status' &&
      (await banner(page).locator('.publish-crop__title').innerText()) === T.title &&
      (await banner(page).locator('.publish-crop__body').innerText()) === T.body,
    'bandeau : titre, phrase et role="status"',
  );
  ok(
    (await banner(page).getByRole('button', { name: 'Republier la démo' }).count()) === 1 &&
      (await banner(page).getByRole('button', { name: 'Plus tard' }).count()) === 1,
    'boutons « Republier la démo » et « Plus tard »',
  );
  const place = await page.evaluate(() => {
    const bn = document.querySelector('.publish-crop');
    const head = document.querySelector('.stage-head');
    return (
      bn.closest('.stage') !== null &&
      !!(bn.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      bn.getBoundingClientRect().bottom <= head.getBoundingClientRect().top + 0.5
    );
  });
  ok(place, 'au-dessus de la barre « Étape n · … », dans la colonne du canevas, sans la recouvrir');
  const axe = await new AxeBuilder({ page }).include('.publish-crop').analyze();
  const bad = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(bad.length === 0, `axe du bandeau (${bad.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bandeau-recadrage${sfx}.png` });

  // 3. « Plus tard » : masqué, puis revient à la réouverture
  await banner(page).getByRole('button', { name: 'Plus tard' }).click();
  ok((await banner(page).count()) === 0, '« Plus tard » masque le bandeau');
  await page.reload();
  await page.waitForSelector('.canvas-frame img');
  await banner(page).waitFor();
  ok(true, 'à la réouverture de l’éditeur, le bandeau revient');

  // 2. « Republier la démo » ouvre la publication ; après, le bandeau disparaît et ne revient pas
  await banner(page).getByRole('button', { name: 'Republier la démo' }).click();
  const dlg = page.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  ok(true, '« Republier la démo » ouvre la fenêtre de publication');
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  await page.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 15000 });
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.waitForTimeout(800);
  ok((await banner(page).count()) === 0, 'après la republication, plus de bandeau (réouverture comprise)');
  await page.context().close();

  // 4. Pas de bandeau : publiée sans étape recadrée, brouillon
  const plain = seed();
  oldPublication(plain, [{ options: {} }]);
  page = await open(plain);
  await page.waitForTimeout(800);
  ok((await banner(page).count()) === 0, 'démo publiée sans étape recadrée : pas de bandeau');
  await page.context().close();
  const draft = seed();
  oldPublication(draft);
  draft.tables.demos.find((x) => x.id === DEMO).status = 'draft';
  page = await open(draft);
  await page.waitForTimeout(800);
  ok((await banner(page).count()) === 0, 'démo en brouillon : pas de bandeau');
  await page.context().close();

  // Masquage d'avant la mise à jour, seul puis avec un recadrage
  for (const [options, titre, phrase] of [
    [
      {},
      'Le masquage de cette démo n’est pas à jour en ligne',
      'Republiez la démo pour appliquer le masquage actuel à ses images publiées.',
    ],
    [
      { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } },
      'Vos recadrages et votre masquage ne sont pas à jour en ligne',
      'Republiez la démo pour les appliquer à ses images publiées.',
    ],
  ]) {
    const st = seed();
    oldPublication(st, [
      { image: { url: 'assets/a.webp' }, blurs: [{ x: 0, y: 0, w: 0.1, h: 0.1 }], options },
    ]);
    page = await open(st);
    await banner(page).waitFor();
    ok(
      (await banner(page).locator('.publish-crop__title').innerText()) === titre &&
        (await banner(page).locator('.publish-crop__body').innerText()) === phrase,
      `« ${titre} »`,
    );
    await page.context().close();
  }

  // Contenu publié à mettre à jour, avec puis sans le droit de publier
  for (const [role, phrase, boutons] of [
    ['owner', 'Republiez la démo pour mettre à jour son contenu publié.', 2],
    ['viewer', 'Demandez à une personne qui peut publier de republier la démo.', 0],
  ]) {
    const st = seed();
    oldPublication(st, [{ options: {} }]);
    st.tables.demo_versions.at(-1).manifest.variables = [
      { key: 'inutile', label: 'Inutile', default: 'Valeur fictive' },
    ];
    st.tables.members[0].role = role;
    page = await open(st);
    await banner(page).waitFor();
    ok(
      (await banner(page).locator('.publish-crop__title').innerText()) ===
        'Données publiées à mettre à jour' &&
        (await banner(page).locator('.publish-crop__body').innerText()) === phrase &&
        (await banner(page).getByRole('button').count()) === boutons,
      `« Données publiées à mettre à jour » (${role})`,
    );
    await page.context().close();
  }

  // 5. Lecteur : bandeau sans boutons, autre phrase
  const viewer = seed();
  oldPublication(viewer);
  viewer.tables.members[0].role = 'viewer';
  page = await open(viewer);
  await banner(page).waitFor();
  ok(
    (await banner(page).locator('.publish-crop__body').innerText()) === T.bodyNoPublish &&
      (await banner(page).getByRole('button').count()) === 0,
    'Lecteur : bandeau sans boutons, « demandez à une personne qui peut publier… »',
  );
  await page.context().close();

  // 6. 390 px : texte au-dessus des boutons, sans débordement ; « Republier » ouvre la publication
  const narrow = seed();
  oldPublication(narrow);
  page = await open(narrow, { width: 390, height: 844 });
  await banner(page).waitFor();
  const geo = await page.evaluate(() => {
    const tx = document.querySelector('.publish-crop__tx').getBoundingClientRect();
    const acts = document.querySelector('.publish-crop__acts').getBoundingClientRect();
    return {
      below: acts.top >= tx.bottom - 0.5,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  ok(
    geo.below && !geo.overflow,
    `390 px : texte au-dessus des boutons, sans débordement (${JSON.stringify(geo)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bandeau-recadrage-390${sfx}.png` });
  // Recette 38845fc0 (P2) : une seule action ; démo à jour, pas de « Publier les modifications »
  ok(
    (await page.getByRole('button', { name: /Publier les modifications|^Publier$/ }).count()) === 0,
    '390 px, démo à jour : pas de « Publier les modifications » (seul le bandeau propose de republier)',
  );
  await banner(page).getByRole('button', { name: 'Republier la démo' }).click();
  await page.locator('dialog.gdpr-dialog[open]').waitFor();
  ok(true, '390 px : « Republier la démo » ouvre lui-même la fenêtre de publication');
  await page.context().close();

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
