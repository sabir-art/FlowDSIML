/**
 * Champ de mot de passe commun (docs/ux/composants.md §20.3) : l'œil sur chaque champ de l'inventaire,
 * dans l'app et le lecteur (la popup de l'extension est vérifiée par apps/extension/e2e/popup.e2e.cjs).
 * Pour chaque champ :
 *  - il est rendu par le composant commun (cadre `.fd-pw`, bouton `.fd-pw__eye`) ;
 *  - aucun œil avant la frappe ; après une frappe, l'œil (sauf `noEye`) ; nom fixe « Afficher… »,
 *    seul aria-pressed change (infobulle « Masquer… ») ; quitter le champ remasque ;
 *  - une valeur arrivée sans frappe (remplissage automatique) reste masquée et sans œil.
 * Usage : [SHOTS_DIR=…] node e2e/mot-de-passe-partout.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
let n = 0;

/** Contrat de l'œil sur un champ. `kind` : 'eye' (œil après frappe), 'noEye', 'secret'. */
async function contract(page, input, name, kind = 'eye') {
  n++;
  await input.waitFor();
  const eye = input.locator('xpath=..').locator('.fd-pw__eye');
  const shown = () => eye.isVisible();
  const st = async () => ({
    type: await input.getAttribute('type'),
    label: (await eye.count()) ? await eye.getAttribute('aria-label') : null,
    tip: (await eye.count()) ? await eye.getAttribute('data-tip') : null,
    pressed: (await eye.count()) ? await eye.getAttribute('aria-pressed') : null,
  });
  ok(
    (await input.evaluate((e) => !!e.closest('.fd-pw') && e.classList.contains('fd-pw__input'))) &&
      (await eye.count()) === 1 &&
      !(await shown()) &&
      (await input.getAttribute('type')) === 'password',
    `${n}. ${name} : composant commun, masqué, aucun œil avant la frappe`,
  );
  await input.click();
  await input.pressSequentially('Abcd-1234');
  const what = kind === 'secret' ? 'la clé' : 'le mot de passe';
  if (kind === 'noEye') {
    ok(!(await shown()), `${n}. ${name} : mot de passe actuel, jamais d’œil (même après une frappe)`);
  } else {
    const a = await st();
    ok(
      (await shown()) && a.label === `Afficher ${what}` && a.pressed === 'false',
      `${n}. ${name} : œil après la frappe, « Afficher ${what} » (${JSON.stringify(a)})`,
    );
    await eye.click();
    const b = await st();
    ok(
      b.type === 'text' &&
        b.label === `Afficher ${what}` &&
        b.tip === `Masquer ${what}` &&
        b.pressed === 'true' &&
        (await page.evaluate(() => document.activeElement?.classList.contains('fd-pw__input'))),
      `${n}. ${name} : affiché, nom fixe « Afficher ${what} », aria-pressed, infobulle « Masquer ${what} », focus gardé dans le champ (${JSON.stringify(b)})`,
    );
    // Tab jusqu'à sortir du champ (l'œil et les actions comme Copier en font partie)
    for (let k = 0; k < 5; k++) {
      await page.keyboard.press('Tab');
      if (!(await page.evaluate(() => !!document.activeElement?.closest('.fd-pw')))) break;
    }
    ok((await input.getAttribute('type')) === 'password', `${n}. ${name} : quitter le champ remasque`);
  }
  if (kind === 'secret')
    ok(
      (await input.getAttribute('autocomplete')) === 'off' &&
        (await input.getAttribute('spellcheck')) === 'false',
      `${n}. ${name} : variante « secret » (pas de remplissage automatique, pas de correcteur)`,
    );
  // Remplissage automatique : la valeur arrive sans frappe
  await input.fill('');
  await input.evaluate((e) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(e, 'Rempli-par-le-navigateur');
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(50);
  ok(
    !(await shown()) && (await input.getAttribute('type')) === 'password',
    `${n}. ${name} : valeur remplie automatiquement, masquée et sans œil`,
  );
  await input.fill('');
}

async function ctxPage(b, s, viewport = { width: 1280, height: 900 }) {
  const ctx = await b.newContext({ viewport, locale: 'fr-FR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${e.message}`));
  if (s) await install(page, s);
  return { ctx, page };
}
const errors = [];

(async () => {
  const b = await chromium.launch();

  // 1 à 4 : Connexion, Inscription, Nouveau mot de passe et sa confirmation
  for (const [route, ids, title] of [
    ['login', ['#password'], 'Connexion'],
    ['signup', ['#password'], 'Inscription'],
    ['reset-password', ['#password', '#confirm'], 'Nouveau mot de passe'],
  ]) {
    const s = seed();
    if (route !== 'reset-password') s.signedOut = true;
    const { ctx, page } = await ctxPage(b, s);
    await page.goto(`${APP}/#/${route}`);
    for (const id of ids) await contract(page, page.locator(id), `${title} ${id}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mdp-${route}.png` });
    await ctx.close();
  }

  // 5 à 7 : Profil (actuel sans œil ; nouveau et confirmation)
  {
    const s = seed();
    const { ctx, page } = await ctxPage(b, s);
    await page.goto(`${APP}/#/settings/profile`);
    await page.getByRole('button', { name: 'Mettre à jour le mot de passe' }).click();
    await contract(page, page.locator('#cp'), 'Profil, mot de passe actuel', 'noEye');
    await contract(page, page.locator('#np'), 'Profil, nouveau');
    await contract(page, page.locator('#np2'), 'Profil, confirmation');
    await ctx.close();
  }

  // 8 : Mes données, confirmer la suppression avec son mot de passe actuel
  {
    const s = seed();
    s.hasPassword = true;
    s.recentAuth = true;
    const t = s.tables;
    if (t.members) {
      const others = t.members.filter((m) => m.user_id !== s.user?.id);
      for (const m of others) t.members.splice(t.members.indexOf(m), 1);
    }
    const { ctx, page } = await ctxPage(b, s);
    await page.goto(`${APP}/#/settings/profile`);
    await page.locator('.stg-danger').getByRole('button', { name: 'Supprimer mon compte' }).click();
    const dlg = page.getByRole('dialog', { name: 'Supprimer votre compte ?' });
    await dlg.waitFor({ timeout: 8000 }).catch(() => {});
    if (await dlg.isVisible()) await contract(page, page.locator('#md-pwd'), 'Mes données', 'noEye');
    else ok(false, `8. Mes données : fenêtre de confirmation introuvable`);
    await ctx.close();
  }

  // 9 : Centre, mot de passe d'accès de la page
  {
    const s = seed();
    seedCenterTables(s);
    const { ctx, page } = await ctxPage(b, s, { width: 1440, height: 900 });
    await page.goto(`${APP}/#/`);
    await page.getByRole('link', { name: 'Centre de formation', exact: true }).click();
    await page.waitForSelector('.cfg14');
    await contract(page, page.getByLabel('Mot de passe de la page'), 'Centre');
    await ctx.close();
  }

  // 10 : Partager, accès protégé (exception : la valeur générée par TutoClick peut être affichée)
  {
    const { seedExport } = require('./export-data.cjs');
    const s = seed();
    seedExport(s, { steps: 3 });
    const { ctx, page } = await ctxPage(b, s, { width: 1440, height: 900 });
    await page.goto(`${APP}/#/demos/${DEMO}/share?tab=access`);
    await page.getByRole('radio', { name: /Avec un mot de passe/ }).check();
    const field = page.locator('#acc-pw');
    await field.waitFor();
    // Suggestion ouverte au focus d'un champ vide : on la ferme avant le contrat
    await field.click();
    await page.keyboard.press('Escape');
    await contract(page, field, 'Partager, accès protégé');
    // Valeur générée et choisie : l'œil est proposé sans frappe
    await field.click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const eye = field.locator('xpath=..').locator('.fd-pw__eye');
    ok(
      (await eye.isVisible()) && (await field.inputValue()).length >= 16,
      '10. Partager : suggestion choisie, l’œil est proposé (valeur générée par TutoClick)',
    );
    await ctx.close();
  }

  // 11 : Console, clé d'un fournisseur d'IA (variante « secret »)
  {
    const s = seed();
    s.platformRole = 'admin';
    const { ctx, page } = await ctxPage(b, s);
    await page.goto(`${APP}/#/console/modeles`);
    await page.getByRole('button', { name: 'Ajouter la clé OpenAI' }).click();
    const dlg = page.getByRole('dialog', { name: 'Ajouter la clé OpenAI' });
    await dlg.waitFor();
    await contract(page, dlg.getByLabel('Clé d’API'), 'Console, clé d’IA', 'secret');
    await ctx.close();
  }

  // 12 et 13 : Lecteur, démo protégée et centre protégé (même composant Preact)
  for (const [route, fn, title] of [
    [`#/d/${DEMO}`, 'open-demo', 'Lecteur, démo protégée'],
    ['#/c/ml-exemple', 'open-center', 'Lecteur, centre protégé'],
  ]) {
    const { ctx, page } = await ctxPage(b, null, { width: 1280, height: 800 });
    await page.route(`**/functions/v1/${fn}`, (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      return r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          status: 'password_required',
          title: 'Démo',
          workspace: 'Exemple',
          remaining: 5,
        }),
      });
    });
    await page.goto(`${PLAYER}/${route}`);
    await contract(page, page.locator('#p-gate-pw'), title);
    const h = await page.locator('.p-gate .fd-pw').boundingBox();
    ok(
      Math.round(h?.height ?? 0) === 44,
      `${title} : champ de 44 px, aux couleurs du lecteur (${h?.height})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mdp-${fn}.png` });
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
