/**
 * Statut « Modifiée » : une démo publiée dont le contenu change n'est plus « Publiée », dans l'éditeur tout de suite et
 * dans la liste des démos ; publier la remet à « Publiée » ; les notes d'une étape, jamais publiées, ne comptent pas.
 * Données fictives. Usage : node e2e/statut-modifiee.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const s = seed();
  const page = await (
    await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  ).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, s);
  const demo = s.tables.demos[0];
  const statut = page
    .locator('header')
    .getByText(/^(Brouillon|Publiée|Modifiée)$/)
    .first();
  const vaut = async (attendu, label) => {
    await jusqua(async () => (await statut.innerText()) === attendu);
    ok((await statut.innerText()) === attendu, `${label} : « ${await statut.innerText()} »`);
  };
  /** Démo publiée il y a une heure, sans changement depuis. */
  const vieillir = () => {
    const h = (n) => new Date(Date.now() - n * 60000).toISOString();
    s.tables.demo_versions.find((v) => v.id === demo.current_version_id).published_at = h(60);
    demo.updated_at = h(61);
  };
  const ouvrir = async (n) => {
    await page.calme();
    await page.goto(`${APP}/?n=${n}#/demos/${demo.id}/edit`);
    await page.locator('.canvas-frame img').waitFor();
  };
  const publier = async () => {
    await page.getByRole('button', { name: 'Publier', exact: true }).first().click();
    const d = page.getByRole('dialog', { name: /^Publier «/ });
    await d.waitFor();
    for (const c of await d.getByRole('checkbox').all()) await c.check();
    await d.getByRole('button', { name: 'Publier', exact: true }).click();
    await page.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 20000 });
  };

  /** VE-01 : la ligne « Brouillon » de « Versions publiées » dit la même chose que le statut. */
  const ligneBrouillon = async (attendue, label) => {
    await page.getByRole('button', { name: 'Plus d’options' }).click();
    await page.getByRole('menuitem', { name: 'Versions publiées' }).click();
    const panneau = page.locator('[data-tool-panel="versions"]');
    await panneau.locator('.vs-row').first().waitFor();
    await page.calme();
    const n = await panneau.getByRole('heading', { name: 'Brouillon · modifications non publiées' }).count();
    ok(
      n === (attendue ? 1 : 0),
      `Versions publiées, ${label} : ligne « Brouillon » ${n ? 'affichée' : 'absente'}`,
    );
  };
  /** Titres de la liste, triée par « Modifiées récemment » (tri par défaut). */
  const ordre = async (n) => {
    await page.calme();
    await page.goto(`${APP}/?n=${n}#/`);
    await page.getByText('Onboarding', { exact: true }).first().waitFor();
    const texte = await page.locator('main').innerText();
    return texte.indexOf(demo.title) < texte.indexOf('Onboarding') ? 'avant' : 'après';
  };
  const autre = s.tables.demos.find((d) => d.title === 'Onboarding');

  await ouvrir(1);
  await publier();
  vieillir();
  await ouvrir(2);
  await vaut('Publiée', 'publiée, sans changement');
  await ligneBrouillon(false, 'après la publication');
  await page.locator('.rail-name').first().click();
  await page.locator('[data-tool="step"]').click();

  await page.locator('#st-notes').fill('Dire bonjour');
  await jusqua(() => s.tables.steps.find((x) => x.id === 's1').presenter_notes === 'Dire bonjour');
  await vaut('Publiée', 'notes de l’étape seulement');

  await page.getByLabel('Nom', { exact: true }).fill('Accueil');
  await vaut('Modifiée', 'étape renommée, sans recharger');
  await jusqua(() => s.tables.steps.find((x) => x.id === 's1').title === 'Accueil');
  await page.calme();
  await page.goto(`${APP}/?n=3#/`);
  const carte = page.locator('article, li').filter({ hasText: demo.title }).first();
  await carte.waitFor();
  ok(/Modifiée/.test(await carte.innerText()), 'liste des démos : « Modifiée »');

  await ouvrir(4);
  await vaut('Modifiée', 'éditeur rechargé');
  await ligneBrouillon(true, 'après un changement');
  await publier();
  await ouvrir(5);
  await vaut('Publiée', 'publiée de nouveau');
  await ligneBrouillon(false, 'après la nouvelle publication');

  // Tri : l'autre démo, changée depuis, reste en tête quand celle-ci est publiée ; un changement la remonte
  const h = (n) => new Date(Date.now() - n * 60000).toISOString();
  demo.updated_at = h(30);
  autre.updated_at = h(20);
  ok((await ordre(6)) === 'après', 'tri : la démo changée en dernier est en tête');
  await ouvrir(7);
  await publier();
  ok((await ordre(8)) === 'après', 'tri : publier ne remonte pas la démo');
  await ouvrir(9);
  await page.getByLabel('Nom', { exact: true }).fill('Accueil bis');
  await jusqua(() => s.tables.steps.find((x) => x.id === 's1').title === 'Accueil bis');
  ok((await ordre(10)) === 'avant', 'tri : changer une étape la remonte');
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
