/**
 * Publication : plusieurs fichiers copiés à la fois (lib/parallel.ts). Données fictives.
 *  1. quatre copies en même temps au plus ;
 *  2. un fichier refusé au milieu : l'erreur est dite, la version en ligne ne change pas, rien ne part ensuite ;
 *  3. « Publier » de nouveau : la version passe en ligne, les fichiers déjà déposés ne sont pas renvoyés.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const AJOUTS = 9;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const s = seed();
  const demo = s.tables.demos[0].id;
  const page = await (
    await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  ).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, s);

  // Dépôts dans le bucket public : lents, comptés, et refusés à la demande
  let enCours = 0;
  let plusFort = 0;
  let refuser = null;
  const deposes = [];
  let refus = 0;
  await page.route('**/storage/v1/object/published/**', async (r) => {
    const req = r.request();
    if (!['POST', 'PUT'].includes(req.method())) return r.fallback();
    const nom = decodeURIComponent(new URL(req.url()).pathname).split(`${demo}/`)[1];
    plusFort = Math.max(plusFort, ++enCours);
    await new Promise((f) => setTimeout(f, 150));
    enCours--;
    if (refuser?.(nom)) {
      refus++;
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ statusCode: '500', error: 'Internal', message: 'refus fictif' }),
      });
    }
    deposes.push(nom);
    return r.fallback();
  });

  const enLigne = () => s.storage[`published/${demo}/latest.json`]?.data.toString('utf8') ?? '';
  const version = () => s.tables.demos[0].current_version_id;
  const ouvre = async () => {
    await page.goto(`${APP}/#/demos/${demo}/edit`);
    await page.reload();
    await page.locator('.stage .canvas-frame:not(.canvas-frame--sk)').waitFor();
  };
  const publie = async () => {
    await page.locator('.publish-wrap').getByRole('button', { name: 'Publier' }).click();
    const dlg = page.locator('dialog.gdpr-dialog[open]');
    await dlg.waitFor();
    await dlg.getByLabel(/J’ai relu/).check();
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
  };

  // ───────────────────────── Première version, en ligne ─────────────────────────
  await ouvre();
  await publie();
  await page.waitForURL(/published=1/);
  const avant = { latest: enLigne(), version: version() };
  ok(!!avant.latest && !!avant.version, 'première version en ligne');

  // Neuf captures de plus, un titre changé
  const modele = s.tables.steps.find((x) => x.demo_id === demo && x.image_path);
  for (let i = 0; i < AJOUTS; i++)
    s.tables.steps.push({
      ...modele,
      id: `00000000-0000-4000-8000-0000000000${10 + i}`,
      title: `Ajout ${i + 1}`,
      position: 10 + i,
      image_path: modele.image_path.replace(/[^/]+$/, `ajout-${i + 1}.webp`),
    });
  s.tables.demos[0].updated_at = new Date().toISOString();

  // ───────────────────────── 1 et 2. Un fichier refusé au milieu ─────────────────────────
  deposes.length = 0;
  plusFort = 0;
  let images = 0;
  refuser = (nom) => /^assets\//.test(nom) && ++images === 5;
  await ouvre();
  await publie();
  await jusqua(() => refus === 1);
  await page.calme();
  const apresRefus = deposes.length;
  ok(plusFort > 1 && plusFort <= 4, `quatre copies en même temps au plus (${plusFort})`);
  const erreur = page.locator('.publish-error[role="alert"]');
  await jusqua(async () => (await erreur.count()) === 1);
  const dit = (await erreur.count()) ? (await erreur.innerText()).trim() : '';
  ok(dit.length > 0, `l’erreur est dite (${dit})`);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/publier-echec.png` });
  ok(enLigne() === avant.latest && version() === avant.version, 'la version en ligne n’a pas changé');
  ok(!deposes.some((n) => /\.json$/.test(n)), 'aucun manifeste déposé');
  ok(apresRefus < AJOUTS, `les copies suivantes ne partent pas (${apresRefus} sur ${AJOUTS})`);
  await page.waitForTimeout(600);
  ok(deposes.length === apresRefus, 'rien ne part après l’échec');

  // ───────────────────────── 3. Publier de nouveau ─────────────────────────
  refuser = null;
  const deja = deposes.filter((n) => /^assets\//.test(n));
  deposes.length = 0;
  await ouvre();
  await publie();
  await page.waitForURL(/published=1/);
  await jusqua(() => version() !== avant.version);
  const m = JSON.parse(enLigne());
  ok(version() !== avant.version && m.steps.length >= AJOUTS, 'publiée au second essai');
  ok(
    m.steps.filter((x) => x.image).every((x) => s.storage[`published/${demo}/${x.image.url}`]),
    'chaque image du manifeste en ligne est déposée',
  );
  ok(
    deja.length > 0 && !deposes.some((n) => deja.includes(n)),
    `les ${deja.length} fichiers déjà déposés ne sont pas renvoyés`,
  );

  ok(errors.length === 0, `aucune erreur JavaScript (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.log(`NOT OK - ${e.message.split('\n')[0]}`);
  process.exit(1);
});
