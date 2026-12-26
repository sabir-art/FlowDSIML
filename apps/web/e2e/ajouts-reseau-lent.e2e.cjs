/**
 * Éditeur sur un réseau lent (chaque réponse attend 800 ms) : ajouter des étapes coup sur coup. Données fictives.
 *  1. deux ajouts qui se chevauchent : les deux étapes restent à l'écran, chacune avec son rang en base ;
 *  2. une étape ajoutée juste après « Dupliquer » se place après la copie, choisie dès qu'elle s'affiche ;
 *  3. un choix fait pendant l'écriture n'est pas repris ;
 *  4. Ctrl Z retire ces ajouts un par un ;
 *  5. un titre écrit dans l'étape à peine affichée : Ctrl Z défait le titre, puis l'ajout.
 */
process.env.FAKE_LATENCY_MS = process.env.FAKE_LATENCY_MS || '800';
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
  const ouvre = async () => {
    const s = seed();
    const page = await (
      await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    const demo = s.tables.demos[0].id;
    await page.goto(`${APP}/#/demos/${demo}/edit`);
    await page.getByRole('button', { name: 'Actions de l’étape 3' }).waitFor();
    const ecran = () => page.locator('.rail-name').allInnerTexts();
    const base = () => s.tables.steps.filter((x) => x.demo_id === demo && !x.deleted_at);
    /** À l'écran et en base, dans cet ordre, avec des rangs 0, 1, 2… sans doublon. */
    const vaut = async (attendu, label) => {
      const bon = async () => {
        const l = base().sort((x, y) => x.position - y.position);
        return (
          (await ecran()).join('|') === attendu.join('|') &&
          l.map((x) => x.title).join('|') === attendu.join('|') &&
          l.every((x, i) => x.position === i)
        );
      };
      await jusqua(bon);
      const enBase = base()
        .sort((x, y) => x.position - y.position)
        .map((x) => `${x.position} ${x.title}`);
      ok(await bon(), `${label} (${(await ecran()).join(' | ')} ; base : ${enBase.join(' | ')})`);
    };
    const ajoute = async (type) => {
      await page.getByRole('button', { name: 'Ajouter une étape' }).click();
      await page.getByRole('menuitem', { name: type, exact: true }).click();
    };
    return { page, vaut, ajoute, ecran };
  };

  // ───────────────────────── 1. Deux ajouts qui se chevauchent ─────────────────────────
  {
    const { page, vaut, ajoute } = await ouvre();
    await ajoute('Étape texte');
    await ajoute('Fenêtre');
    // Les deux partent de l'étape 1 : la dernière ajoutée est juste après elle
    await vaut(
      ['Écran 1', 'Fenêtre', 'Nouvelle étape', 'Écran 2', 'Merci !'],
      'deux ajouts : aucun ne manque',
    );
    await page.reload();
    await page.getByRole('button', { name: 'Actions de l’étape 5' }).waitFor();
    await vaut(
      ['Écran 1', 'Fenêtre', 'Nouvelle étape', 'Écran 2', 'Merci !'],
      'même liste après rechargement',
    );
    await page.context().close();
  }

  // ───────────────────────── 2 à 4. Ajouter juste après « Dupliquer » ─────────────────────────
  {
    const { page, vaut, ajoute, ecran } = await ouvre();
    await page.getByRole('button', { name: 'Actions de l’étape 1' }).click();
    await page.getByRole('menuitem', { name: /^Dupliquer/ }).click();
    // Dès que la copie est à l'écran, sans attendre la fin de l'écriture
    await page.brut.waitForFunction(() => document.querySelectorAll('.rail-name').length === 4);
    await ajoute('Étape texte');
    await vaut(
      ['Écran 1', 'Écran 1', 'Nouvelle étape', 'Écran 2', 'Merci !'],
      'l’étape ajoutée suit la copie',
    );

    await ajoute('Étape texte');
    await page.brut.waitForFunction(() => document.querySelectorAll('.rail-name').length === 6);
    await page.getByRole('button', { name: /^1 Écran 1/ }).click();
    await vaut(
      ['Écran 1', 'Écran 1', 'Nouvelle étape', 'Nouvelle étape', 'Écran 2', 'Merci !'],
      'un ajout de plus, l’étape 1 choisie pendant l’écriture',
    );
    await page.calme();
    ok(
      (await page.getByRole('complementary', { name: 'Étape 1', exact: true }).count()) === 1,
      'le choix fait pendant l’écriture est gardé',
    );

    for (const reste of [5, 4, 3]) {
      await page.keyboard.press('Control+z');
      await jusqua(async () => (await ecran()).length === reste);
    }
    await vaut(['Écran 1', 'Écran 2', 'Merci !'], 'Ctrl Z trois fois : tout est défait, dans l’ordre');
    await page.context().close();
  }

  // ───────────────────────── 5. Écrire dans l'étape à peine affichée ─────────────────────────
  {
    const { page, vaut, ajoute } = await ouvre();
    await ajoute('Étape texte');
    await page.brut.waitForFunction(() => document.querySelectorAll('.rail-name').length === 4);
    await page.getByLabel('Titre', { exact: true }).fill('Bienvenue');
    await page.keyboard.press('Tab');
    await vaut(['Écran 1', 'Bienvenue', 'Écran 2', 'Merci !'], 'titre écrit avant la fin de l’ajout');
    await page.keyboard.press('Control+z');
    await vaut(['Écran 1', 'Nouvelle étape', 'Écran 2', 'Merci !'], 'Ctrl Z : le titre d’abord');
    await page.keyboard.press('Control+z');
    await vaut(['Écran 1', 'Écran 2', 'Merci !'], 'Ctrl Z : puis l’étape');
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur JavaScript (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.log(`NOT OK - ${e.message.split('\n')[0]}`);
  process.exit(1);
});
