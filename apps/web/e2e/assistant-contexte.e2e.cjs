/**
 * Test e2e AGENT-01 §4.1, partie (a) (planche agent-01-hd, « + Ajouter du contexte ») : bouton « + » du composeur
 * (32 px, avant le bouclier), menu « Mentionner une étape » et « Mode Plan » (case à cocher), liste des étapes ouverte
 * aussi par « @ » dans le champ, puces au-dessus du champ avec leur croix, note sous le message envoyé. L'agent reçoit
 * plan: true et les seuls numéros des étapes mentionnées (jamais leurs titres, données de la démo).
 * Faux Supabase et fausse tâche agent (SSE scripté), aucun fournisseur. Usage : [THEME=dark] node e2e/assistant-contexte.e2e.cjs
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
  const steps = state.tables.steps
    .filter((s) => s.demo_id === DEMO && !s.deleted_at)
    .sort((a, b) => a.position - b.position);

  // Bouton « + » : 32 px, nommé, avant le bouclier
  const plus = panel.getByRole('button', { name: 'Ajouter du contexte' });
  const geo = await plus.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const shield = el.parentElement.querySelector('.ai-ag-shield');
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      before: !!shield && !!(el.compareDocumentPosition(shield) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  ok(
    geo.w === 32 && geo.h === 32 && geo.before,
    `« + » de 32 px, avant le bouclier (${JSON.stringify(geo)})`,
  );

  // Menu : « Mentionner une étape », « Mode Plan » (case à cocher)
  await plus.click();
  const menu = page.getByRole('menu', { name: 'Ajouter du contexte' });
  await menu.waitFor();
  ok(
    (await menu.getByRole('menuitem', { name: /Mentionner une étape/ }).count()) === 1 &&
      (await menu.getByRole('menuitemcheckbox', { name: /Mode Plan/ }).getAttribute('aria-checked')) ===
        'false',
    'menu : « Mentionner une étape » et « Mode Plan » (non coché)',
  );
  ok(
    (await page.evaluate(() => document.activeElement?.getAttribute('role'))) === 'menuitem',
    'le focus entre dans le menu',
  );
  const a11y = await new AxeBuilder({ page }).include('.ai-ctx-menu').analyze();
  const bad = a11y.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(bad.length === 0, `axe du menu (${bad.map((v) => v.id).join(', ')})`);
  await page.keyboard.press('Escape');
  ok(
    (await menu.count()) === 0 && (await plus.evaluate((el) => el === document.activeElement)),
    'Échap ferme le menu et rend le focus à « + »',
  );

  // Mode Plan : puce « Mode Plan »
  await plus.click();
  await page.getByRole('menuitemcheckbox', { name: /Mode Plan/ }).click();
  const chips = panel.locator('.ai-ctx-chips');
  ok((await chips.getByText('Mode Plan').count()) === 1, 'Mode Plan : puce « Mode Plan » au-dessus du champ');
  ok(await field.evaluate((el) => el === document.activeElement), 'le focus revient au champ');

  // Mentionner une étape par le menu
  await plus.click();
  await page.getByRole('menuitem', { name: /Mentionner une étape/ }).click();
  const list = page.getByRole('menu', { name: 'Mentionner une étape' });
  await list.waitFor();
  ok(
    (await list.getByRole('menuitem').count()) === steps.length &&
      (await list.getByRole('menuitem').first().innerText()).includes(`Étape 1 · ${steps[0].title}`),
    `liste des étapes de la démo (${steps.length}), numérotées`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/contexte-etapes${sfx}.png` });
  await list.getByRole('menuitem').nth(1).click();
  const label2 = `@Étape 2 · ${steps[1].title}`;
  ok((await chips.getByText(label2).count()) === 1, `puce « ${label2} »`);

  // « @ » dans le champ : combobox filtrée par la saisie, le focus reste dans le champ (précision UX fcde7bc3)
  await field.fill('Raccourcis ces textes ');
  await field.press('End');
  await page.keyboard.type('@');
  const box = page.getByRole('listbox', { name: 'Étapes de la démo' });
  await box.waitFor();
  ok(
    (await field.evaluate((el) => el === document.activeElement)) &&
      (await page.getByRole('menu').count()) === 0 &&
      (await box.getByRole('option').count()) === steps.length,
    '« @ » ouvre la liste en combobox, le focus reste dans le champ (pas de menu)',
  );
  const listId = await box.getAttribute('id');
  ok(
    (await field.getAttribute('aria-controls')) === listId &&
      (await field.getAttribute('aria-activedescendant')) === `${listId}-0` &&
      (await field.getAttribute('aria-autocomplete')) === 'list',
    'champ relié à la liste : aria-controls, aria-activedescendant, aria-autocomplete',
  );
  const axeBox = await new AxeBuilder({ page })
    .include('[data-tool-panel="assistant"]')
    .include('.ai-ctx-menu')
    .analyze();
  const badBox = axeBox.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(badBox.length === 0, `axe : champ et liste ouverte (${badBox.map((v) => v.id).join(', ')})`);
  const want = steps[2].title.slice(0, 3);
  await page.keyboard.type(want);
  ok(
    (await box.getByRole('option').count()) === 1 &&
      (await page.locator('.ai-ctx-menu [role="status"]').innerText()) === '1 étape',
    `« @${want} » filtre la liste ; « 1 étape » est annoncé`,
  );
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  ok(
    (await field.getAttribute('aria-activedescendant')) === `${listId}-2` &&
      (await box.getByRole('option').nth(2).getAttribute('aria-selected')) === 'true',
    'les flèches déplacent l’option active',
  );
  await page.keyboard.press('Enter');
  ok(
    (await field.inputValue()) === 'Raccourcis ces textes ' &&
      (await chips.getByText(`@Étape 3 · ${steps[2].title}`).count()) === 1 &&
      (await box.count()) === 0 &&
      (state.agentCalls || []).length === 0,
    'Entrée insère la puce de l’étape 3 (sans envoyer), le « @ » tapé est retiré',
  );
  await page.keyboard.type('@x');
  await box.waitFor();
  ok(
    (await page.getByText('Aucune étape ne correspond.').count()) === 1,
    '« @x » : aucune étape ne correspond',
  );
  await page.keyboard.press('Escape');
  ok(
    (await box.count()) === 0 &&
      (await field.inputValue()) === 'Raccourcis ces textes @x' &&
      (await panel.count()) === 1,
    'Échap ferme la liste sans vider le champ ni fermer le panneau',
  );
  // Croix d'une puce
  await chips.getByRole('button', { name: `Retirer @Étape 3 · ${steps[2].title}` }).click();
  ok((await chips.getByText(/@Étape 3/).count()) === 0, 'la croix retire la puce');

  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/contexte-puces${sfx}.png` });
  // Envoi : plan et numéros seulement ; note sous le message ; puces des étapes vidées, Mode Plan gardé
  await field.fill('Raccourcis ce texte');
  await field.press('Enter');
  await page.waitForTimeout(600);
  const call = (state.agentCalls || [])[0] || {};
  const sent = JSON.stringify(call.messages?.[0]?.content ?? []);
  ok(call.plan === true, 'la demande part avec plan: true');
  ok(
    /Étapes mentionnées\u00a0: 2\./.test(sent) && !sent.includes(steps[1].title),
    `l’agent reçoit le numéro de l’étape, pas son titre (${sent.slice(0, 160)})`,
  );
  const note = panel.locator('.ai-as-msg.is-user .ai-ctx-note').first();
  ok(
    (await note.innerText()) === `Mode Plan · ${label2}`,
    `note sous le message (« ${await note.innerText()} »)`,
  );
  ok(
    (await chips.getByText(/@Étape/).count()) === 0 && (await chips.getByText('Mode Plan').count()) === 1,
    'après l’envoi : les étapes mentionnées sont retirées, le Mode Plan reste',
  );
  await chips.getByRole('button', { name: 'Retirer Mode Plan' }).click();
  ok((await panel.locator('.ai-ctx-chips').count()) === 0, 'Mode Plan retiré par sa croix');

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
