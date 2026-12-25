/**
 * Parcours d'un nouvel utilisateur : le focus suit l'action et ne tombe ni sur la page ni sur « Annuler ».
 *  1. « Nouvelle démo » : à l'étape 2, focus sur la première source (deux appuis sur Entrée ne referment pas la fenêtre) ;
 *     images choisies puis retirées, focus sur le bouton de choix ; « Retour », focus sur le type gardé ;
 *  2. inscription : focus sur le message « Vérifiez votre boîte mail », puis gardé après « Renvoyer l'e-mail » ;
 *  3. 390 px : pas de raccourci clavier affiché dans la recherche des Paramètres.
 * Faux Supabase, données fictives. Usage : APP_URL=… [THEME=dark] node e2e/parcours-focus.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` (${extra})` : ''}`);
  if (!c) process.exitCode = 1;
};
const focus = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a === document.body
      ? 'BODY'
      : (a.getAttribute('aria-label') || a.textContent || a.value || a.tagName).replace(/\s+/g, ' ').trim();
  });
/** Le focus arrive juste après le rendu : attendu, puis lu. */
const focusSur = async (page, re, libelle) => {
  const vu = await jusqua(async () => re.test(await focus(page)), 3000);
  ok(vu, libelle, await focus(page));
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (state, width = 1440) => {
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    // Écoute posée dès l'ouverture : Playwright l'active sans l'attendre, et Entrée pouvait partir avant elle
    page.on('filechooser', () => undefined);
    await install(page, state);
    return page;
  };

  // ───────────────────────── 1. Nouvelle démo ─────────────────────────
  {
    const page = await ouvre(seed());
    await page.goto(`${APP}/#/`);
    await page.locator('.fd-page-header').getByRole('button', { name: 'Nouvelle démo' }).click();
    const dlg = page.locator('dialog.new-demo-dialog[open]');
    await dlg.waitFor();
    await dlg.getByRole('button', { name: 'Continuer', exact: true }).focus();
    await page.keyboard.press('Enter');
    await focusSur(page, /^Choisir des images/, 'étape 2 : focus sur la première source');
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 120 } });
    const choix = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    await (await choix).setFiles({ name: 'ecran-1.png', mimeType: 'image/png', buffer: png });
    await dlg.getByRole('button', { name: 'Créer la démo' }).waitFor();
    ok((await dlg.count()) === 1, 'Entrée une seconde fois : le choix des images s’ouvre, la fenêtre reste');
    await dlg.locator('.fd-dz__rm').click();
    await focusSur(page, /^Choisir des images/, 'images retirées : focus sur le bouton de choix');
    await dlg.getByRole('button', { name: 'Retour' }).click();
    await focusSur(page, /^captures$/, '« Retour » : focus sur le type gardé');
    await page.context().close();
  }

  // ───────────────────────── 2. Inscription ─────────────────────────
  {
    const page = await ouvre(Object.assign(seed(), { signedOut: true }));
    await page.goto(`${APP}/#/signup`);
    await page.fill('#name', 'Camille Exemple');
    await page.fill('#email', 'camille@agence.example');
    await page.fill('#password', 'Tournesol-Bleu-47!');
    await page.getByRole('checkbox').check();
    await page.locator('form button[type=submit]').click();
    await page.locator('.auth-sent').waitFor();
    await focusSur(page, /^Vérifiez votre boîte mail/, 'inscription envoyée : focus sur le message');
    await page.getByRole('button', { name: 'Renvoyer l’e‑mail' }).click();
    await page.getByText('E‑mail renvoyé.').waitFor();
    await focusSur(page, /^Renvoyer l’e‑mail$/, 'e‑mail renvoyé : le focus reste sur le bouton');
    // Lot F : l'adresse se corrige sans tout retaper
    await page.getByRole('button', { name: 'Modifier l’adresse' }).click();
    await page.locator('#email').waitFor();
    ok(
      (await page.evaluate(() => document.activeElement?.id)) === 'email',
      '« Modifier l’adresse » : focus sur l’adresse',
    );
    ok(
      (await page.inputValue('#email')) === 'camille@agence.example' &&
        (await page.inputValue('#name')) === 'Camille Exemple' &&
        (await page.getByRole('checkbox').isChecked()),
      '« Modifier l’adresse » : formulaire déjà rempli',
    );
    await page.fill('#email', 'camille.b@agence.example');
    await page.locator('form button[type=submit]').click();
    await page.locator('.auth-sent').waitFor();
    ok(
      (await page.locator('.auth-sent').innerText()).includes('camille.b@agence.example'),
      'adresse corrigée : le message nomme la nouvelle adresse',
    );
    await page.context().close();
  }

  // ───────────────────────── 3. Recherche à 390 px ─────────────────────────
  for (const [width, attendu] of [
    [1440, true],
    [390, false],
  ]) {
    const page = await ouvre(seed(), width);
    await page.goto(`${APP}/#/settings/members`);
    await page.locator('.stg-search').waitFor();
    ok(
      (await page.locator('.stg-search kbd').isVisible()) === attendu,
      `Équipe à ${width} px : raccourci de recherche ${attendu ? 'affiché' : 'absent'}`,
    );
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
