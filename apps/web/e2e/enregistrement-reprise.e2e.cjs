/**
 * Éditeur : aucune écriture perdue après une erreur réseau (file d'écriture, saveQueue.ts).
 *  1. le réseau coupe le PATCH du titre d'une étape : l'indicateur passe à « Erreur d'enregistrement » ;
 *  2. nouvelle frappe sur le même champ, réseau revenu : l'indicateur repasse à « Enregistré », et la base
 *     a la valeur la plus récente ;
 *  3. réseau coupé, puis événement `online` sans nouvelle frappe : reprise automatique.
 * Pas de changement visuel : on vérifie l'indicateur existant (.ed-state). Données fictives, faux Supabase.
 * Usage : node e2e/enregistrement-reprise.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const state = seed();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })).newPage();
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
  });
  await install(p, state);
  // Réseau coupé à la demande pour les PATCH des étapes ; chaque PATCH est compté
  let down = false;
  const patches = [];
  await p.route('**/rest/v1/steps**', (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback();
    patches.push({ down, body: r.request().postDataJSON() });
    return down ? r.abort('internetdisconnected') : r.fallback();
  });
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  const panel = await openTool(p, 'step');
  const title = panel.getByLabel('Titre de l’étape').or(panel.getByLabel("Titre de l'étape")).first();
  await title.waitFor();
  const state1 = () => p.locator('.ed-state').innerText();
  const current = () => state.tables.steps.filter((s) => s.demo_id === DEMO).map((s) => s.title);
  const before = current();

  // 1. Réseau coupé : erreur affichée, rien en base
  down = true;
  await title.fill('Titre envoyé pendant la coupure');
  await p.waitForFunction(() => /Erreur/.test(document.querySelector('.ed-state')?.textContent ?? ''), null, {
    timeout: 5000,
  });
  ok(
    /Erreur d.enregistrement/.test(await state1()),
    `coupure : « Erreur d'enregistrement » (${await state1()})`,
  );
  ok(
    !current().includes('Titre envoyé pendant la coupure'),
    'coupure : le titre n’est pas en base (PATCH refusé)',
  );

  // 2. Nouvelle frappe sur le même champ, réseau revenu : la valeur la plus récente gagne
  down = false;
  const n = patches.length;
  await title.fill('Titre final après la reprise');
  await p.waitForFunction(
    () => /Enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
  ok(/Enregistré/.test(await state1()), `reprise : « Enregistré » (${await state1()})`);
  ok(current().includes('Titre final après la reprise'), 'reprise : la valeur la plus récente est en base');
  ok(
    !current().includes('Titre envoyé pendant la coupure'),
    'reprise : l’ancienne valeur n’écrase pas la récente',
  );
  const after = patches.slice(n);
  ok(
    after.length === 1 && after[0].body?.title === 'Titre final après la reprise',
    `reprise : un seul PATCH, avec la valeur récente, sans doublon (${JSON.stringify(after.map((x) => x.body))})`,
  );
  ok(before.length === current().length, 'aucune étape ajoutée ni perdue');

  // 3. Coupure puis retour du réseau (événement online), sans nouvelle frappe
  down = true;
  await title.fill('Titre repris au retour du réseau');
  await p.waitForFunction(() => /Erreur/.test(document.querySelector('.ed-state')?.textContent ?? ''), null, {
    timeout: 5000,
  });
  down = false;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(
    () => /Enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
  ok(
    current().includes('Titre repris au retour du réseau'),
    'retour du réseau : écriture reprise sans frappe',
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
