/**
 * VE-02 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : « Revenir à cette version ».
 *  - confirmation : titre, texte, bouton plein non rouge ; « Annuler » ne change rien ;
 *  - le brouillon devient celui de la version ; la version en ligne et le nombre de publications ne changent pas ;
 *  - « Annuler » de la notification, Ctrl Z et Ctrl Maj Z, avec leurs annonces ; les actions d'avant se défont ensuite ;
 *  - fichier disparu : refusé et dit ; voix off disparue : dite ; version ancienne sans copie : bouton indisponible ;
 *  - un lecteur ne voit pas le bouton.
 * Données fictives. Usage : [THEME=dark] [WIDTH=1024] [SHOTS_DIR=…] node e2e/revenir-version.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
/** Publication de la version 1. */
const V1 = '2026-01-20T09:00:00Z';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const s = seed();
  const page = await (
    await themedContext(b, {
      viewport: { width: Number(process.env.WIDTH) || 1440, height: 900 },
      locale: 'fr-FR',
    })
  ).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, s);
  const demo = s.tables.demos[0];
  let chargements = 0;
  const panneau = page.locator('[data-tool-panel="versions"]');
  const ouvrir = async () => {
    await page.calme();
    await page.goto(`${APP}/?n=${++chargements}#/demos/${demo.id}/edit`);
    await page.locator('.canvas-frame img').waitFor();
    await page.getByRole('button', { name: 'Plus d’options' }).click();
    await page.getByRole('menuitem', { name: 'Versions publiées' }).click();
    await panneau.waitFor();
  };
  const bulle = () => s.tables.hotspots.find((x) => x.step_id === 's1');
  const vignettes = () => page.locator('.rail-name').count();
  const annonce = (texte) => page.getByText(texte).attendreBrut();

  // Version 1 publiée, puis brouillon changé : une bulle, et une étape de moins
  await page.goto(`${APP}/#/demos/${demo.id}/edit`);
  await page.locator('.canvas-frame img').waitFor();
  await page.getByRole('button', { name: 'Publier', exact: true }).first().click();
  const publier = page.getByRole('dialog', { name: /^Publier «/ });
  await publier.waitFor();
  for (const c of await publier.getByRole('checkbox').all()) await c.check();
  await publier.getByRole('button', { name: 'Publier', exact: true }).click();
  await page.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 20000 });
  const v1 = s.tables.demo_versions[0];
  v1.published_at = V1;
  const avant = bulle().title;
  const etapes = () => s.tables.steps.filter((x) => x.demo_id === demo.id).length;
  const n1 = etapes();
  bulle().title = 'Titre du brouillon';
  s.tables.steps = s.tables.steps.filter((x) => x.id !== 's3');

  await ouvrir();
  const bouton = panneau.getByRole('button', { name: 'Revenir à la version 1' });
  const fenetre = page.getByRole('dialog', { name: /^Revenir à la version 1/ });
  await bouton.click();
  await fenetre.waitFor();
  await jusqua(() => fenetre.evaluate((e) => getComputedStyle(e).opacity === '1'));
  const texte = (await fenetre.innerText()).replace(/\s+/g, ' ');
  ok(
    texte.includes(
      // « 20 janv. » finit déjà par un point : un seul, avec ou sans l'année
      `Le brouillon actuel sera remplacé par la version 1 du ${jour(V1).replace(/\.$/, '')}. La version en ligne ne change pas avant votre prochaine publication.`,
    ),
    'confirmation : ce qui est remplacé, ce qui ne change pas',
  );
  const plein = fenetre.getByRole('button', { name: 'Remplacer le brouillon' });
  ok(
    await plein.evaluate((e) => e.matches('.fd-btn--primary') && !e.matches('.fd-btn--danger')),
    '« Remplacer le brouillon » : bouton plein, pas rouge',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/revenir-fenetre${sfx}.png` });
  const axe = await new AxeBuilder({ page })
    .include('[role="dialog"], dialog[open]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);
  await fenetre.getByRole('button', { name: 'Annuler' }).click();
  await fenetre.waitFor({ state: 'hidden' });
  ok(
    bulle().title === 'Titre du brouillon' && etapes() === n1 - 1,
    '« Annuler » : le brouillon n’a pas bougé',
  );
  await jusqua(() => bouton.evaluate((e) => e === document.activeElement));
  ok(
    await bouton.evaluate((e) => e === document.activeElement),
    'fenêtre fermée : le focus revient au bouton',
  );

  // Remplacer, puis « Annuler » de la notification
  const enLigne = JSON.stringify([demo.current_version_id, demo.status, v1.manifest]);
  const revenir = async () => {
    await bouton.click();
    await fenetre.getByRole('button', { name: 'Remplacer le brouillon' }).click();
  };
  const vues = await vignettes();
  const noms = (await page.locator('.rail-name').allInnerTexts()).join('|');
  await revenir();
  await annonce('Brouillon remplacé par la version 1');
  await jusqua(async () => (await vignettes()) === vues + 1);
  ok(
    bulle().title === avant && etapes() === n1 && (await vignettes()) === vues + 1,
    'le brouillon est celui de la version 1, étape supprimée comprise',
  );
  ok(
    JSON.stringify([demo.current_version_id, demo.status, v1.manifest]) === enLigne &&
      s.tables.demo_versions.length === 1,
    'version en ligne inchangée, rien n’est publié',
  );
  ok(await panneau.isVisible(), 'le panneau reste ouvert');
  await jusqua(async () => (await bouton.getAttribute('aria-disabled')) === 'true');
  ok(
    /déjà identique à cette version/.test((await bouton.getAttribute('title')) ?? ''),
    'version identique au brouillon : bouton inactif, avec la raison',
  );
  const statut = page
    .locator('header')
    .getByText(/^(Publiée|Modifiée)$/)
    .first();
  ok(
    (await statut.innerText()) === 'Publiée',
    `retour à la version en ligne : « ${await statut.innerText()} »`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/revenir-fait${sfx}.png` });
  await page
    .locator('.toast', { hasText: 'Brouillon remplacé' })
    .getByRole('button', { name: 'Annuler' })
    .click();
  await jusqua(async () => (await vignettes()) === vues);
  ok(
    bulle().title === 'Titre du brouillon' && etapes() === n1 - 1,
    'notification, « Annuler » : le brouillon revient',
  );
  await jusqua(async () => (await bouton.getAttribute('aria-disabled')) !== 'true');
  ok(
    (await bouton.getAttribute('aria-disabled')) !== 'true' && (await statut.innerText()) === 'Modifiée',
    'brouillon différent : bouton actif de nouveau, « Modifiée »',
  );

  // Ctrl Z, Ctrl Maj Z
  await revenir();
  await annonce('Brouillon remplacé par la version 1');
  await jusqua(async () => (await vignettes()) === vues + 1);
  await page.locator('.canvas-frame').hover();
  await page.keyboard.press('Control+z');
  await annonce('Annulé : retour à la version 1');
  await jusqua(async () => (await vignettes()) === vues);
  ok(bulle().title === 'Titre du brouillon', 'Ctrl Z : le brouillon revient, avec son annonce');
  await page.keyboard.press('Control+Shift+Z');
  await annonce('Rétabli : retour à la version 1');
  await jusqua(async () => (await vignettes()) === vues + 1);
  ok(bulle().title === avant, 'Ctrl Maj Z : la version 1 de nouveau');
  await page.keyboard.press('Control+z');
  await jusqua(async () => (await vignettes()) === vues);
  ok(bulle().title === 'Titre du brouillon', 'Ctrl Z encore : le brouillon de nouveau');

  // Une étape supprimée juste après : « Annuler » de la première notification remet quand même le brouillon entier
  await revenir();
  await annonce('Brouillon remplacé par la version 1');
  await jusqua(async () => (await vignettes()) === vues + 1);
  await page.getByRole('button', { name: 'Actions de l’étape 2' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await jusqua(async () => (await vignettes()) === vues);
  await page
    .locator('.toast', { hasText: 'Brouillon remplacé' })
    .getByRole('button', { name: 'Annuler' })
    .click();
  await jusqua(() => bulle().title === 'Titre du brouillon');
  await jusqua(async () => (await page.locator('.rail-name').allInnerTexts()).join('|') === noms);
  ok(
    bulle().title === 'Titre du brouillon' &&
      (await page.locator('.rail-name').allInnerTexts()).join('|') === noms,
    'action faite depuis : « Annuler » rend le brouillon d’avant, en entier',
  );

  // Refus, voix disparue
  s.versionFail = 2;
  await revenir();
  await annonce('Un fichier de l’étape 2 de cette version n’existe plus. Votre brouillon n’a pas changé.');
  ok(bulle().title === 'Titre du brouillon', 'fichier disparu : refusé, dit, rien n’a changé');
  s.versionFail = 0;
  s.versionVoices = 2;
  await revenir();
  await annonce(/^Les voix off de 2\s+étapes n’existent plus/);
  ok(true, 'voix off disparues : la notification le dit');

  // Version publiée avant la fonction
  delete s.drafts[v1.id];
  await ouvrir();
  ok(
    (await bouton.getAttribute('aria-disabled')) === 'true' &&
      /seul l’aperçu est possible/.test((await bouton.getAttribute('title')) ?? ''),
    'version sans copie du brouillon : bouton indisponible, avec sa raison',
  );
  await bouton.click({ force: true });
  ok(!(await fenetre.isVisible()), 'et aucune fenêtre');

  // Lecteur
  s.tables.members.find((m) => m.user_id === s.user.id).role = 'viewer';
  await ouvrir();
  await panneau.getByRole('button', { name: 'Voir la version 1' }).waitFor();
  ok((await bouton.count()) === 0, 'lecteur : « Voir » seulement');
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
