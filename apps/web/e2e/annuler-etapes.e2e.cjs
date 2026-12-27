/**
 * Point 1 du parcours d'un auteur régulier (docs/ux/audit/passage-auteur-regulier-2026-12-25) : Ctrl Z défait la dernière
 * action, quelle qu'elle soit, dans l'ordre, et dit ce qu'il défait. Données fictives.
 *  1. suppression depuis le panneau : sans fenêtre, notification avec « Annuler », Ctrl Z ;
 *  2. texte, duplication, ajout, déplacement, hotspot : défaits puis refaits un par un, sans en sauter ;
 *  3. ce qui a été écrit dans une étape ajoutée revient avec elle ;
 *  4. « Annuler » d'une notification après une autre action ; refus du serveur : rien n'est perdu.
 * Usage : [SHOTS_DIR=…] node e2e/annuler-etapes.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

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
    await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    await page.getByRole('button', { name: 'Actions de l’étape 3' }).waitFor();
    /** Étapes à l'écran et en base, dans l'ordre. */
    const ecran = () => page.locator('.rail-name').allInnerTexts();
    const base = () =>
      [...s.tables.steps]
        .filter((x) => x.demo_id === s.tables.demos[0].id)
        .sort((x, y) => x.position - y.position)
        .map((x) => x.title);
    const vaut = async (attendu, label) => {
      const bon = async () =>
        (await ecran()).join('|') === attendu.join('|') && base().join('|') === attendu.join('|');
      await jusqua(bon);
      ok(await bon(), `${label} (${(await ecran()).join(' | ')} ; base : ${base().join(' | ')})`);
    };
    const dit = async (texte) => {
      const t = page.locator('.toast', { hasText: texte }).last();
      const vu = await t.waitFor({ timeout: 5000 }).then(
        () => true,
        () => false,
      );
      ok(vu, `annonce « ${texte} »`);
    };
    const annule = () => page.keyboard.press('Control+z');
    const refait = () => page.keyboard.press('Control+Shift+z');
    const menu = async (n, item) => {
      await page.getByRole('button', { name: `Actions de l’étape ${n}` }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    const etape = (nom) =>
      page.locator('.steplist, .rail').getByRole('button', { name: nom }).first().click();
    return { page, s, vaut, dit, annule, refait, menu, etape };
  };
  const DEPART = ['Écran 1', 'Écran 2', 'Merci !'];

  // ───────────────────────── 1. Suppression depuis le panneau ─────────────────────────
  {
    const { page, s, vaut, dit, annule, refait } = await ouvre();
    await page.getByRole('button', { name: 'Supprimer l’étape' }).click();
    await vaut(['Écran 2', 'Merci !'], 'panneau : l’étape part tout de suite');
    ok((await page.locator('dialog[open]').count()) === 0, 'aucune fenêtre de confirmation');
    await dit('Étape 1 supprimée');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/annuler-suppression.png` });
    await annule();
    await vaut(DEPART, 'Ctrl Z : l’étape revient à sa place');
    await dit('Annulé : suppression de l’étape 1');
    ok(
      s.tables.hotspots.some((h) => h.step_id === 's1') &&
        (await page.locator('.canvas-hotspot').count()) === 1,
      'son hotspot revient avec elle, et elle s’affiche',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/annuler-retour.png` });
    await refait();
    await vaut(['Écran 2', 'Merci !'], 'Ctrl Maj Z : supprimée de nouveau');
    await dit('Rétabli : suppression de l’étape 1');
    await annule();
    await vaut(DEPART, 'et Ctrl Z la remet encore');
    await page.context().close();
  }

  // ───────────────────────── 2. Dans l'ordre, sans rien sauter ─────────────────────────
  {
    const { page, s, vaut, dit, annule, refait, menu } = await ouvre();
    await page.getByLabel('Nom', { exact: true }).fill('Accueil');
    await page.keyboard.press('Tab');
    await vaut(['Accueil', 'Écran 2', 'Merci !'], 'texte : titre changé');
    await menu(1, /^Dupliquer/);
    await vaut(['Accueil', 'Accueil', 'Écran 2', 'Merci !'], 'duplication');
    await page.getByRole('button', { name: 'Ajouter une étape' }).click();
    await page.getByRole('menuitem', { name: 'Étape texte' }).click();
    await vaut(['Accueil', 'Accueil', 'Nouvelle étape', 'Écran 2', 'Merci !'], 'ajout d’une étape texte');
    await menu(3, /^Monter/);
    await vaut(['Accueil', 'Nouvelle étape', 'Accueil', 'Écran 2', 'Merci !'], 'déplacement');
    // Serveur lent : une autre étape choisie avant sa réponse le reste, pour un déplacement comme pour une suppression
    const lignes = page.locator('[data-step-index]');
    const choisie = () =>
      page.locator('[data-step-index][aria-current="step"]').getAttribute('data-step-index');
    const lent = async (url, methode, n, geste, clic, attendu, label) => {
      let repondu = 0;
      const retient = async (r) => {
        if (r.request().method() !== methode) return r.fallback();
        await new Promise((f) => setTimeout(f, 700));
        await r.fallback();
        repondu++;
      };
      // Départ : la première étape, pour que le clic d'ensuite soit bien un nouveau choix
      await lignes.nth(0).click();
      await page.route(url, retient);
      const parti = page.waitForRequest((r) => r.method() === methode && url.test(r.url()));
      await geste();
      await parti;
      await lignes.nth(clic).click();
      await jusqua(() => repondu >= n);
      await page.waitForTimeout(600);
      ok(
        (await choisie()) === attendu,
        `${label}, serveur lent : l’étape choisie entre-temps le reste (${await choisie()})`,
      );
      await page.unroute(url, retient);
    };
    const ordre = ['Accueil', 'Nouvelle étape', 'Accueil', 'Écran 2', 'Merci !'];
    // « Écran 2 », 4e : écrit rang par rang, deux requêtes
    await lent(/rest\/v1\/steps/, 'PATCH', 2, () => menu(2, /^Descendre/), 3, '3', 'déplacement');
    await annule();
    await vaut(ordre, 'déplacement défait');
    // Elle passe 3e quand la 2e part
    await lent(/rpc\/trash_steps/, 'POST', 1, () => menu(2, /^Supprimer/), 3, '2', 'suppression');
    // Annuler, serveur lent : l'étape rétablie s'affiche avant la fin ; une autre choisie entre-temps le reste aussi
    for (const [quand, clic] of [
      ['une fois l’étape revenue à l’écran', 3],
      ['avant qu’elle ne revienne (bouton « Annuler »)', 2],
    ]) {
      if (clic === 2) {
        await lignes.nth(0).click();
        await menu(2, /^Supprimer/);
        await vaut(['Accueil', 'Accueil', 'Écran 2', 'Merci !'], 'supprimée de nouveau');
      }
      let encore = 0;
      const retient = async (r) => {
        if (r.request().method() === 'GET') return r.fallback();
        encore++;
        await new Promise((f) => setTimeout(f, 700));
        await r.fallback();
        encore--;
      };
      await page.route(/rest\/v1\/(steps|rpc\/restore_steps)/, retient);
      await page.evaluate(() => document.activeElement?.blur());
      // Une fois par le bouton de la notification, une fois par Ctrl Z
      if (clic === 2)
        await page
          .locator('.toast', { hasText: 'Étape 2 supprimée' })
          .last()
          .getByRole('button', { name: 'Annuler' })
          .click();
      else await annule();
      if (clic === 3) await jusqua(async () => (await lignes.count()) === 5);
      else await jusqua(() => encore > 0);
      await lignes.nth(clic).click();
      await vaut(ordre, 'suppression défaite');
      await jusqua(() => encore === 0);
      if (clic === 3) await dit('Annulé : suppression de l’étape 2');
      await page.waitForTimeout(500);
      ok(
        (await choisie()) === '3',
        `annuler, serveur lent, clic ${quand} : « Écran 2 » reste choisie (${await choisie()})`,
      );
      await page.unroute(/rest\/v1\/(steps|rpc\/restore_steps)/, retient);
    }
    const spots = () => s.tables.hotspots.length;
    const avant = spots();
    await page.getByRole('button', { name: 'Actions de l’étape 4' }).locator('xpath=ancestor::li[1]').click();
    await page.locator('[data-tool="hotspots"]').click();
    // Serveur lent, Ctrl Z avant sa réponse : c'est l'ajout qui est défait, pas le déplacement d'avant
    await page.route('**/rest/v1/hotspots*', async (r) => {
      if (r.request().method() === 'POST') await new Promise((f) => setTimeout(f, 500));
      await r.fallback();
    });
    const ajouter = page.getByRole('button', { name: 'Ajouter un hotspot' }).last();
    const parti = page.waitForRequest((r) => r.method() === 'POST' && /\/hotspots/.test(r.url()));
    await ajouter.click();
    await parti;
    await page.evaluate(() => document.activeElement?.blur());
    await annule();
    await dit('Annulé : ajout du hotspot');
    ok(spots() === avant, 'Ctrl Z avant la réponse du serveur : le hotspot part');
    await vaut(['Accueil', 'Nouvelle étape', 'Accueil', 'Écran 2', 'Merci !'], 'et l’ordre reste');
    await page.unroute('**/rest/v1/hotspots*');
    await ajouter.click();
    await jusqua(() => spots() === avant + 1);
    ok(spots() === avant + 1, 'hotspot ajouté');
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.activeElement?.blur());

    await annule();
    await jusqua(() => spots() === avant);
    ok(spots() === avant, 'Ctrl Z 1 : le hotspot part');
    await dit('Annulé : ajout du hotspot');
    await annule();
    await vaut(['Accueil', 'Accueil', 'Nouvelle étape', 'Écran 2', 'Merci !'], 'Ctrl Z 2 : ordre remis');
    await dit('Annulé : déplacement de l’étape 3');
    await annule();
    await vaut(['Accueil', 'Accueil', 'Écran 2', 'Merci !'], 'Ctrl Z 3 : étape texte retirée');
    await dit('Annulé : ajout de l’étape 3');
    await annule();
    await vaut(['Accueil', 'Écran 2', 'Merci !'], 'Ctrl Z 4 : copie retirée');
    await dit('Annulé : duplication de l’étape 1');
    await annule();
    await vaut(DEPART, 'Ctrl Z 5 : titre remis');
    await dit('Annulé : titre de l’étape 1');
    ok(
      await page.getByRole('button', { name: 'Annuler', exact: true }).first().isDisabled(),
      'plus rien à annuler : bouton inactif',
    );
    // Cinq fois de suite, sans attendre : chaque action attend la précédente
    for (let i = 0; i < 5; i++) await refait();
    await vaut(
      ['Accueil', 'Nouvelle étape', 'Accueil', 'Écran 2', 'Merci !'],
      'Ctrl Maj Z cinq fois de suite : tout est refait, dans l’ordre',
    );
    await jusqua(() => spots() === avant + 1);
    ok(spots() === avant + 1, 'le hotspot aussi');
    await page.context().close();
  }

  // ───────────────────────── 3. Contenu écrit depuis l'ajout ─────────────────────────
  {
    const { page, vaut, annule, refait } = await ouvre();
    await page.getByRole('button', { name: 'Ajouter une étape' }).click();
    await page.getByRole('menuitem', { name: 'Étape texte' }).click();
    await vaut(['Écran 1', 'Nouvelle étape', 'Écran 2', 'Merci !'], 'étape texte ajoutée');
    await page.getByLabel('Titre', { exact: true }).fill('Bienvenue');
    await page.keyboard.press('Tab');
    await vaut(['Écran 1', 'Bienvenue', 'Écran 2', 'Merci !'], 'titre écrit');
    await annule();
    await annule();
    await vaut(DEPART, 'deux Ctrl Z : titre, puis étape');
    await refait();
    await refait();
    await vaut(['Écran 1', 'Bienvenue', 'Écran 2', 'Merci !'], 'deux Ctrl Maj Z : l’étape, puis son titre');
    await annule();
    await vaut(['Écran 1', 'Nouvelle étape', 'Écran 2', 'Merci !'], 'Ctrl Z ensuite : le titre d’abord');
    // Serveur lent : refaire demandé pendant que l'annulation s'écrit encore. Aucune touche n'est perdue
    await page.route('**/rpc/soft_delete_steps', async (r) => {
      await new Promise((f) => setTimeout(f, 600));
      await r.fallback();
    });
    const retrait = page.waitForRequest('**/rpc/soft_delete_steps');
    const retour = page.waitForRequest('**/rpc/restore_steps', { timeout: 10000 }).then(
      () => true,
      () => false,
    );
    await annule();
    await retrait;
    await refait();
    await refait();
    ok(await retour, 'Ctrl Maj Z pendant l’annulation : l’étape est redemandée');
    await vaut(['Écran 1', 'Bienvenue', 'Écran 2', 'Merci !'], 'l’étape et son titre reviennent');
    await page.context().close();
  }

  // ───────────────────────── 4. Notification après une autre action, refus du serveur ─────────────────────────
  {
    const { page, vaut, annule, menu, dit } = await ouvre();
    await menu(1, /^Supprimer/);
    await vaut(['Écran 2', 'Merci !'], 'menu : étape 1 supprimée');
    await page.getByLabel('Nom', { exact: true }).fill('Fiche');
    await page
      .locator('.toast', { hasText: 'Étape 1 supprimée' })
      .getByRole('button', { name: 'Annuler' })
      .click();
    await vaut(
      ['Écran 1', 'Fiche', 'Merci !'],
      '« Annuler » de la notification : le titre écrit depuis est gardé',
    );
    await page.evaluate(() => document.activeElement?.blur());
    await annule();
    await vaut(DEPART, 'Ctrl Z défait ensuite le titre');

    await menu(2, /^Supprimer/);
    await vaut(['Écran 1', 'Merci !'], 'étape 2 supprimée');
    await page.route('**/rpc/restore_steps', (r) =>
      r.fulfill({
        status: 500,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: '{"message":"indisponible"}',
      }),
    );
    await annule();
    await page.waitForTimeout(500);
    ok(
      await page.getByRole('button', { name: 'Annuler', exact: true }).first().isEnabled(),
      'refus du serveur : l’action reste à défaire',
    );
    await page.unroute('**/rpc/restore_steps');
    await annule();
    await vaut(DEPART, 'second essai : l’étape revient');
    await dit('Annulé : suppression de l’étape 2');
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
