/**
 * r104 (retours du 19/12) : encart « Une règle d'Auto vise un modèle qui n'est pas proposé » de Console › Modèles IA.
 * Il nomme le modèle visé et le repli réel, se règle sur place (« Remplacer par… », « Remplacer », toast) et
 * « Voir la règle » met la ligne en évidence 2 s. Deux règles orphelines : titre au pluriel, une ligne par règle.
 * L'encart disparaît quand aucune règle n'est orpheline. Données fictives, faux Supabase.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/console-regle-auto.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const T = '\u202f';

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const state = () => {
    const s = seed();
    s.platformRole = 'admin';
    s.aiKeys = { anthropic: 'sk-fictive-bonne-000555' };
    s.aiEnvKeys = ['elevenlabs'];
    s.ai = { enabled: true };
    return s;
  };
  const open = async (s, width = 1440) => {
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    await p.goto(`${APP}/#/console/modeles`);
    await p.getByRole('heading', { name: 'Assistant IA : modèles proposés' }).waitFor();
    return { ctx, p };
  };
  const text = (p) => p.locator('.console-ai-rw').evaluate((e) => e.textContent.replace(/\s+/g, ' ').trim());

  // ===== Départ réel : Haiku non proposé, « Rapide » le vise =====
  const { ctx, p } = await open(state());
  const box = p.locator('.console-ai-rw');
  await box.waitFor();
  ok(
    (await box.getByRole('heading').innerText()) === 'Une règle d’Auto vise un modèle qui n’est pas proposé.',
    'titre : « Une règle d’Auto vise un modèle qui n’est pas proposé. »',
  );
  ok(
    (await box.locator('p').innerText()) ===
      `La règle «${T}Rapide${T}» vise Claude Haiku, qui n’est pas dans les modèles proposés. En attendant, Auto utilise Claude Sonnet.`,
    `corps : modèle visé et repli réel nommés (${await box.locator('p').innerText()})`,
  );
  ok(
    (await box.locator('svg.lucide-triangle-alert').count()) === 1 &&
      (await box.getByLabel('Remplacer par…').count()) === 1 &&
      (await box.getByRole('button', { name: 'Remplacer', exact: true }).count()) === 1 &&
      (await box.getByRole('button', { name: 'Voir la règle' }).count()) === 1,
    'encart attention : icône, « Remplacer par… », « Remplacer », « Voir la règle »',
  );
  // « Remplacer par… » : les modèles proposés seulement
  await box.getByLabel('Remplacer par…').click();
  const opts = (await p.getByRole('option').allInnerTexts()).map((x) => x.trim());
  await p.keyboard.press('Escape');
  ok(
    opts.join('|') === 'Claude Sonnet|Claude Opus',
    `« Remplacer par… » : modèles proposés (${opts.join(', ')})`,
  );
  if (SHOTS)
    await p.screenshot({
      path: `${SHOTS}/r104-encart${sfx}.png`,
      clip: { x: 0, y: 0, width: 1440, height: 420 },
    });
  const axe = await new AxeBuilder({ page: p }).include('.console-ai-rw').analyze();
  ok(
    axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).length === 0,
    `axe : encart (${axe.violations.map((v) => v.id).join(', ')})`,
  );

  // ===== « Voir la règle » : défilement et mise en évidence 2 s =====
  await box.getByRole('button', { name: 'Voir la règle' }).click();
  const row = p.locator('.console-ai-rule').filter({ has: p.locator('#ai-rule-fast') });
  await p.waitForTimeout(300);
  const lit = await row.evaluate((r) => r.classList.contains('is-flash'));
  const seen = await row.evaluate((r) => {
    const b = r.getBoundingClientRect();
    return b.top >= 0 && b.bottom <= window.innerHeight;
  });
  ok(lit && seen, 'Voir la règle : la ligne « Rapide » est à l’écran et mise en évidence');
  await p.waitForTimeout(2100);
  ok(!(await row.evaluate((r) => r.classList.contains('is-flash'))), 'mise en évidence retirée après 2 s');

  // ===== Deux règles orphelines : Opus n'est plus proposé, « Approfondi » le vise =====
  await p.locator('#ai-as-p-claude-opus-5-5').uncheck();
  await p.waitForFunction(() => document.querySelectorAll('.console-ai-rw__line').length === 2);
  ok(
    (await box.getByRole('heading').innerText()) === '2 règles d’Auto visent un modèle qui n’est pas proposé',
    'deux règles : « 2 règles d’Auto visent un modèle qui n’est pas proposé »',
  );
  const lines = await box.locator('.console-ai-rw__line p').allInnerTexts();
  ok(
    lines.length === 2 &&
      lines[0].startsWith(`La règle «${T}Rapide${T}» vise Claude Haiku`) &&
      lines[1].startsWith(`La règle «${T}Approfondi${T}» vise Claude Opus`) &&
      (await box.getByLabel('Remplacer par…').count()) === 2,
    `une ligne et un menu par règle (${lines.join(' / ')})`,
  );

  // ===== Remplacer : appliqué tout de suite, toast, la ligne s'en va ; plus rien : l'encart disparaît =====
  await box
    .locator('.console-ai-rw__line')
    .first()
    .getByRole('button', { name: 'Remplacer', exact: true })
    .click();
  await p.getByText(`Règle «${T}Rapide${T}» mise à jour`).waitFor();
  await p.waitForFunction(() => document.querySelectorAll('.console-ai-rw__line').length === 1);
  ok(
    (await p.locator('#ai-rule-fast').innerText()).includes('Claude Sonnet'),
    'Remplacer : la règle « Rapide » vise maintenant Claude Sonnet (toast « Règle « Rapide » mise à jour »)',
  );
  ok(
    (await box.getByRole('heading').innerText()) === 'Une règle d’Auto vise un modèle qui n’est pas proposé.',
    'une seule règle restante : titre au singulier',
  );
  await box.getByRole('button', { name: 'Remplacer', exact: true }).click();
  await box.waitFor({ state: 'detached' });
  ok((await p.locator('.console-ai-rw').count()) === 0, 'plus aucune règle orpheline : l’encart disparaît');
  await ctx.close();

  // ===== 390 px : encart lisible, actions sous la phrase =====
  {
    const { ctx: c2, p: p2 } = await open(state(), 390);
    const box2 = p2.locator('.console-ai-rw');
    await box2.waitFor();
    const fit = await box2.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1;
    });
    ok(fit, '390 px : encart dans la largeur, sans débordement');
    if (SHOTS) await box2.screenshot({ path: `${SHOTS}/r104-encart-390${sfx}.png` });
    await c2.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(`NOT OK - exception : ${e && e.stack ? e.stack : e}`);
  process.exit(1);
});
