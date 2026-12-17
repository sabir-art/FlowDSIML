/**
 * r087 (retours éditeur du 16/12) : Flou dans un panneau d'outil, plus de fenêtre plein écran. L'étape reste au
 * canevas (mode tracé, pastille « Tracez un rectangle… »), chaque zone est enregistrée tout de suite, Ctrl + Z
 * annule, Échap sort du tracé puis ferme le panneau. Données fictives.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/flou-panneau.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const s1 = () => state.tables.steps.find((s) => s.demo_id === DEMO && s.position === 0);
  const zones = () => (Array.isArray(s1().blurs) ? s1().blurs : []).length;
  const until = async (fn, ms = 5000) => {
    for (let i = 0; i < ms / 100 && !fn(); i++) await p.waitForTimeout(100);
    return fn();
  };
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.locator('.stage .canvas-frame img').waitFor();
  const rail = p.locator('.ed-rail');
  await rail.locator('[data-tool="blur"]').click();
  const panel = p.locator('[data-tool-panel="blur"]');
  await panel.waitFor();
  ok(
    (await panel.locator('#ed-tool-title').innerText()) === 'Flou ou masque' &&
      (await rail.locator('[data-tool="blur"]').getAttribute('aria-pressed')) === 'true' &&
      (await p.locator('dialog[open]').count()) === 0,
    'panneau « Flou ou masque » à droite, outil actif au rail, pas de fenêtre',
  );
  const pill = p.locator('.flo-pill');
  ok(
    (await pill.innerText()).replace(/\s+/g, ' ').trim() ===
      'Tracez un rectangle pour ajouter une zone Échap pour terminer' &&
      (await panel.locator('.flo-help').innerText()) ===
        'Tracez un rectangle sur la capture pour flouter ou masquer une zone.',
    'mode tracé : pastille sous la capture et aide du panneau',
  );
  // Styles de la planche malgré les règles communes .mk h3 / .mk p : titre en 13 px, pied en bas du panneau,
  // 14 px au-dessus de la pastille
  const look = await p.evaluate(() => {
    const cs = (s) => getComputedStyle(document.querySelector(s));
    const foot = document.querySelector('.flo-foot').getBoundingClientRect();
    const body = document.querySelector('.flo').getBoundingClientRect();
    return {
      h: cs('.flo-h').fontSize,
      pill: cs('.flo-pill').marginTop,
      gap: Math.round(body.bottom - foot.bottom),
    };
  });
  ok(
    look.h === '13px' && look.pill === '14px' && look.gap <= 1,
    `titre 13 px, pied en bas, pastille à 14 px (${JSON.stringify(look)})`,
  );
  const draw = async (x, y) => {
    const box = await p.locator('.stage .canvas-frame').boundingBox();
    await p.mouse.move(box.x + box.width * x, box.y + box.height * y);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * (x + 0.15), box.y + box.height * (y + 0.08), { steps: 5 });
    await p.mouse.up();
  };
  const before = zones();
  await draw(0.1, 0.12);
  ok(await until(() => zones() === before + 1), 'zone enregistrée tout de suite (sans « Appliquer »)');
  await draw(0.55, 0.5);
  await until(() => zones() === before + 2);
  const rows = panel.locator('.flo-row');
  const n = before + 2;
  ok(
    (await rows.count()) === n &&
      (await panel.locator('#flo-zones').innerText()).replace(/\s+/g, ' ') === `Zones de cette étape ${n}` &&
      (await rows.nth(n - 1).innerText()).trim() === `Zone ${n} · Flou`,
    `liste « Zones de cette étape » ${n}, « Zone ${n} · Flou » (${await rows.nth(n - 1).innerText()})`,
  );
  ok(
    (await rows.nth(n - 1).getAttribute('class')).includes('is-sel') &&
      (await panel.locator('.flo-zone').count()) === 1 &&
      (await panel.locator('.flo-foot').innerText()) ===
        'Chaque zone est enregistrée tout de suite. Ctrl + Z annule.',
    'la zone tracée est choisie, ses réglages dessous, pied « Ctrl + Z annule »',
  );
  // Ligne ↔ canevas
  await rows.nth(0).locator('.flo-pick').click();
  ok(
    (await rows.nth(0).getAttribute('class')).includes('is-sel') &&
      (await p.locator('.stage .canvas-blur.selected').count()) === 1,
    'un clic sur une ligne choisit la zone au canevas',
  );
  // Recette r087 (a), P3 : contenu aligné sur le titre ; étiquette « Zone 1 · Flou » sous la zone ; résumé de la
  // rubrique repliée qui annonce la copie sur toutes les étapes
  const align = await panel.evaluate((P) => {
    const title = P.querySelector('#ed-tool-title').getBoundingClientRect().left;
    const help = P.querySelector('.flo-help svg').getBoundingClientRect().left;
    return Math.round(help - title);
  });
  ok(Math.abs(align) <= 1, `contenu du panneau aligné sur son titre (écart ${align} px)`);
  const tag = await p.locator('.stage .canvas-blur.selected').evaluate((z) => {
    const t = z.querySelector('.canvas-blur-tag');
    const zr = z.getBoundingClientRect();
    const tr = t.getBoundingClientRect();
    return { text: t.textContent.trim(), below: tr.top >= zr.bottom, right: Math.round(zr.right - tr.right) };
  });
  ok(
    /^Zone \d+ · Flou$/.test(tag.text) && tag.below && Math.abs(tag.right) <= 3,
    `étiquette « Zone n · Flou » sous le coin droit de la zone (${JSON.stringify(tag)})`,
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/r087-flou-panneau${sfx}.png` });
  const axe = await new AxeBuilder({ page: p }).include('[data-tool-panel="blur"]').analyze();
  const bad = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(bad.length === 0, `axe du panneau (${bad.map((v) => v.id).join(', ')})`);
  // Ctrl + Z annule la dernière zone
  await p
    .locator('.stage')
    .click({ position: { x: 5, y: 5 } })
    .catch(() => undefined);
  await p.keyboard.press('Control+z');
  await until(() => zones() < n);
  ok(zones() === n - 1, `Ctrl + Z retire la dernière zone (${n} → ${zones()})`);
  // Corbeille
  await panel.getByRole('button', { name: 'Supprimer la zone 1' }).click();
  ok(await until(() => zones() === n - 2), '« Supprimer la zone 1 »');
  // Échap : d'abord le mode tracé, puis le panneau
  await p.keyboard.press('Escape');
  ok(
    (await pill.count()) === 0 && (await panel.count()) === 1,
    'Échap : sort du mode tracé, le panneau reste',
  );
  await p.keyboard.press('Escape');
  ok(
    await panel.waitFor({ state: 'detached', timeout: 3000 }).then(
      () => true,
      () => false,
    ),
    'Échap : ferme le panneau',
  );
  // Touche B
  await p.locator('body').press('b');
  ok(
    await panel.waitFor({ timeout: 3000 }).then(
      () => true,
      () => false,
    ),
    'B ouvre le panneau du Flou',
  );
  // Hors de l'outil, un clic sur une zone du canevas ouvre le panneau sur elle
  await draw(0.04, 0.82);
  await until(() => zones() >= 1);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await panel.waitFor({ state: 'detached', timeout: 3000 }).catch(() => undefined);
  // La scène suit la fermeture du panneau (MOTION-01) : on attend qu'elle soit posée
  await p.waitForTimeout(700);
  await p.locator('.stage .canvas-blur').first().click();
  ok(
    (await panel.waitFor({ timeout: 3000 }).then(
      () => true,
      () => false,
    )) &&
      (await panel.locator('.flo-row.is-sel').count()) === 1 &&
      (await p.locator('.flo-pill').count()) === 0,
    'hors de l’outil, un clic sur une zone ouvre le panneau sur elle (sans mode tracé)',
  );
  const fold = panel.locator('.insp-fold').filter({ hasText: 'Forme' });
  const all = panel.getByRole('switch', { name: 'Appliquer à toutes les étapes' });
  if (!(await fold.getAttribute('aria-expanded')).includes('true')) await fold.click();
  await all.check({ force: true });
  await fold.click();
  await p.waitForTimeout(200);
  const sum = await fold.locator('.insp-fold__sum').innerText();
  ok(/· Toutes les étapes$/.test(sum), `résumé : « … · Toutes les étapes » (« ${sum} »)`);
  await fold.click();
  await all.uncheck({ force: true });
  await fold.click();
  ok(errors.length === 0, `aucune erreur (${errors.join(' ; ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
