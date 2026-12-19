/**
 * Test e2e AGENT-01 §4.2, partie (b) du « + » : commandes `/`. Tapé en début de message, « / » ouvre une liste en
 * combobox (le focus reste dans le champ, la saisie filtre, le nombre est annoncé, Entrée insère « /quiz » sans
 * envoyer, Échap ferme) ; « + » › « Commandes » et Ctrl+/ ouvrent la même liste en menu ; un « / » au milieu d'une
 * phrase n'ouvre rien ; une commande inconnue part comme du texte.
 * Faux Supabase et fausse tâche agent (SSE scripté), aucun fournisseur. Usage : [THEME=dark] node e2e/assistant-commandes.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  state.ai = {
    enabled: true,
    features: {
      write: true,
      translate: true,
      suggest: true,
      generate: true,
      dataset: true,
      chart: true,
      assistant: true,
    },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  // D23 (r105) : une seule langue, « /traduire » n'est plus proposée (vérifiée absente ci-dessous)
  const ALL = ['/quiz', '/voix-off', '/chapitres', '/verifier', '/aide'];

  // « / » en début de message : combobox, le focus reste dans le champ
  await field.click();
  await page.keyboard.type('/');
  const box = page.getByRole('listbox', { name: 'Commandes' });
  await box.waitFor();
  const names = await box.getByRole('option').locator('b').allInnerTexts();
  ok(
    (await field.evaluate((el) => el === document.activeElement)) &&
      (await page.getByRole('menu').count()) === 0 &&
      JSON.stringify(names) === JSON.stringify(ALL) &&
      !names.includes('/traduire'),
    `« / » ouvre les 5 commandes en combobox (sans « /traduire », D23), le focus reste dans le champ (${names.join(' ')})`,
  );
  const listId = await box.getAttribute('id');
  ok(
    (await field.getAttribute('aria-controls')) === listId &&
      (await field.getAttribute('aria-activedescendant')) === `${listId}-0` &&
      (await field.getAttribute('aria-autocomplete')) === 'list',
    'champ relié à la liste : aria-controls, aria-activedescendant, aria-autocomplete',
  );
  ok(
    (await box.getByRole('option').first().innerText()).includes('Créer un quiz à partir des étapes'),
    'chaque commande a son libellé',
  );
  const axe = await new AxeBuilder({ page })
    .include('[data-tool-panel="assistant"]')
    .include('.ai-ctx-menu')
    .analyze();
  const bad = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(bad.length === 0, `axe : champ et liste ouverte (${bad.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/commandes-liste${sfx}.png` });

  // La saisie filtre ; le nombre est annoncé
  await page.keyboard.type('v');
  const status = page.locator('.ai-ctx-menu [role="status"]');
  ok(
    JSON.stringify(await box.getByRole('option').locator('b').allInnerTexts()) ===
      JSON.stringify(['/voix-off', '/verifier']) && (await status.innerText()) === '2 commandes',
    '« /v » filtre : /voix-off et /verifier ; « 2 commandes » est annoncé',
  );
  await page.keyboard.press('ArrowDown');
  ok(
    (await field.getAttribute('aria-activedescendant')) === `${listId}-1` &&
      (await box.getByRole('option').nth(1).getAttribute('aria-selected')) === 'true',
    'les flèches déplacent l’option active',
  );
  // Recette UX e0b016dd (P3) : option active au fond surligné, sans contour
  const look = await box
    .getByRole('option')
    .nth(1)
    .evaluate((el) => {
      const cs = getComputedStyle(el);
      return { shadow: cs.boxShadow, outline: cs.outlineStyle, bg: cs.backgroundColor };
    });
  ok(
    look.shadow === 'none' && look.outline === 'none' && look.bg !== 'rgba(0, 0, 0, 0)',
    `option active : fond surligné, sans contour (${JSON.stringify(look)})`,
  );
  await page.keyboard.press('Enter');
  ok(
    (await field.inputValue()) === '/verifier ' &&
      (await box.count()) === 0 &&
      (state.agentCalls || []).length === 0,
    'Entrée insère « /verifier » au début du champ, sans envoyer',
  );

  // Aucune commande ; Échap ferme sans vider le champ ni fermer le panneau
  await field.fill('');
  await page.keyboard.type('/zz');
  await box.waitFor();
  ok(
    (await page.getByText('Aucune commande ne correspond.').count()) === 1 &&
      (await status.innerText()) === 'Aucune commande',
    '« /zz » : aucune commande ne correspond, annoncé',
  );
  await page.keyboard.press('Escape');
  ok(
    (await box.count()) === 0 && (await field.inputValue()) === '/zz' && (await panel.count()) === 1,
    'Échap ferme la liste sans vider le champ ni fermer le panneau',
  );

  // « / » au milieu d'une phrase : rien ne s'ouvre
  await field.fill('');
  await page.keyboard.type('oui/non');
  ok((await box.count()) === 0, '« / » au milieu d’une phrase n’ouvre pas la liste');

  // « + » › « Commandes » : la même liste en menu
  await field.fill('');
  const plus = panel.getByRole('button', { name: 'Ajouter du contexte' });
  await plus.click();
  await page.getByRole('menuitem', { name: /Commandes/ }).click();
  const menu = page.getByRole('menu', { name: 'Commandes' });
  await menu.waitFor();
  ok(
    (await menu.getByRole('menuitem').count()) === ALL.length &&
      (await page.evaluate(() => document.activeElement?.getAttribute('role'))) === 'menuitem',
    '« + » › « Commandes » : les 6 commandes en menu, le focus y entre',
  );
  const axeMenu = await new AxeBuilder({ page }).include('.ai-ctx-menu').analyze();
  const badMenu = axeMenu.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(badMenu.length === 0, `axe du menu (${badMenu.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/commandes-menu${sfx}.png` });
  await menu.getByRole('menuitem', { name: /\/quiz/ }).click();
  ok(
    (await field.inputValue()) === '/quiz ' && (await field.evaluate((el) => el === document.activeElement)),
    'choisir /quiz l’insère et rend le focus au champ',
  );

  // Ctrl+/ ouvre le menu des commandes ; Échap rend le focus au champ
  await field.fill('');
  await field.press('Control+/');
  await menu.waitFor();
  ok((await menu.getByRole('menuitem').count()) === ALL.length, 'Ctrl+/ ouvre le menu des commandes');
  await page.keyboard.press('Escape');
  ok(
    (await menu.count()) === 0 && (await field.evaluate((el) => el === document.activeElement)),
    'Échap ferme le menu et rend le focus au champ',
  );

  // Envoi : la commande part telle quelle ; une commande inconnue part comme du texte
  await field.fill('/quiz 3 questions');
  await field.press('Enter');
  await page.waitForTimeout(600);
  const sent = JSON.stringify((state.agentCalls || [])[0]?.messages?.[0]?.content ?? []);
  ok(sent.includes('/quiz 3 questions'), `la commande part dans le message (${sent.slice(0, 120)})`);
  await page.waitForTimeout(400);
  await field.fill('/inconnue bonjour');
  ok((await box.count()) === 0, 'après un espace, la liste se ferme');
  await field.press('Enter');
  await page.waitForTimeout(600);
  const calls = state.agentCalls || [];
  const last = JSON.stringify(calls[calls.length - 1]?.messages ?? []);
  ok(calls.length === 2 && last.includes('/inconnue bonjour'), 'une commande inconnue part comme du texte');

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
