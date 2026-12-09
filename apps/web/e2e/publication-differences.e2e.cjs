/**
 * Publication · résumé des différences avec la version en ligne (docs/ux/specs/publication-differences.md) : premier
 * bloc du dialogue de publication.
 *  - jamais publiée : « Première publication », « 3 étapes seront mises en ligne. », sans détail ;
 *  - version en ligne différente : « Depuis la version en ligne », « 2 modifications · publiée aujourd’hui à … »,
 *    « Voir le détail » replié (aria-expanded, aria-controls), puis les lignes ;
 *  - rien de changé : « Aucune modification » et sa phrase ; le bouton de publication reste ;
 *  - version illisible : « La comparaison n’a pas pu être faite. Vous pouvez publier quand même. ».
 * Faux Supabase. Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = seed();
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  const dialog = page.getByRole('dialog', { name: /Publier en accès public/ });
  const box = dialog.locator('.publish-diff');
  const open = async () => {
    await page.getByRole('button', { name: 'Publier', exact: true }).click();
    await dialog.waitFor();
    await page.waitForFunction(() => {
      const p = document.querySelector('dialog[open] .publish-diff p');
      return p && !/Comparaison avec/.test(p.textContent || '');
    });
    await sleep(200);
  };
  const close = async () => {
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  };
  const publish = async () => {
    for (const c of await dialog.getByRole('checkbox').all()) await c.check();
    await dialog.getByRole('button', { name: 'Publier en public' }).click();
    const share = page.getByRole('dialog', { name: /^Partager/ });
    await share.waitFor();
    await page.keyboard.press('Escape');
    await share.waitFor({ state: 'detached' });
  };

  // ===== 1. Première publication =====
  await open();
  const first = plain(await box.innerText());
  const order = await dialog.locator('.dialog-body > *').first().getAttribute('class');
  ok(
    first === 'Première publication 3 étapes seront mises en ligne.' &&
      (await box.getByRole('button').count()) === 0 &&
      order === 'publish-diff',
    `première publication : premier bloc, sans détail (« ${first} »)`,
  );
  ok(
    (await box.getAttribute('aria-labelledby')) &&
      (await page.locator(`[id="${await box.getAttribute('aria-labelledby')}"]`).innerText()).includes(
        'Première publication',
      ),
    'encart nommé par son titre',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/differences-premiere${sfx}.png` });
  await publish();

  // ===== 2. Version en ligne différente : titre d'étape et couleur principale =====
  const v = state.tables.demo_versions.at(-1);
  v.manifest.steps[0].title = 'Ancien titre';
  v.manifest.theme = { ...(v.manifest.theme || {}), primary: '#123456' };
  await open();
  const summary = plain(await box.innerText());
  const toggle = box.getByRole('button', { name: 'Voir le détail' });
  const rows = box.locator('.publish-diff__rows');
  ok(
    /^Depuis la version en ligne 2 modifications · publiée aujourd’hui à \d{1,2} h \d{2} Voir le détail$/.test(
      summary,
    ) &&
      (await toggle.getAttribute('aria-expanded')) === 'false' &&
      (await toggle.getAttribute('aria-controls')) === (await rows.getAttribute('id')) &&
      !(await rows.isVisible()),
    `modifications : total, date du jour, détail replié (« ${summary} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/differences-replie${sfx}.png` });
  await toggle.click();
  const lines = (await rows.locator('li').allInnerTexts()).map(plain);
  ok(
    (await box.getByRole('button', { name: 'Masquer le détail' }).getAttribute('aria-expanded')) === 'true' &&
      JSON.stringify(lines) ===
        JSON.stringify(['1 titre d’étape modifié · Étape 1', 'Thème : couleur principale']),
    `détail ouvert : une ligne par catégorie, avec sa cible (${JSON.stringify(lines)})`,
  );
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe.violations.length === 0,
    `axe, dialogue avec le détail (${axe.violations.map((x) => x.id).join(', ')})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/differences-detail${sfx}.png` });
  await publish();

  // ===== 3. Rien de changé : le bouton de publication reste =====
  await open();
  const same = plain(await box.innerText());
  ok(
    /^Aucune modification Rien n’a changé depuis la publication d’aujourd’hui à \d{1,2} h \d{2}\. Publier de nouveau ne change rien pour les personnes qui ont le lien\.$/.test(
      same,
    ) && (await dialog.getByRole('button', { name: 'Publier en public' }).count()) === 1,
    `aucune modification : phrase, bouton gardé (« ${same} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/differences-aucune${sfx}.png` });
  await close();

  // ===== 4. Version en ligne illisible : on peut publier quand même =====
  state.tables.demo_versions = [];
  await open();
  const err = plain(await box.innerText());
  ok(
    err ===
      'Depuis la version en ligne La comparaison n’a pas pu être faite. Vous pouvez publier quand même.',
    `comparaison impossible (« ${err} »)`,
  );
  await close();

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
