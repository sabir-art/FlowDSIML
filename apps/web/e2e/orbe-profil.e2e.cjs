/**
 * Orbe v4, lot 3 : Paramètres › Profil › Préférences, « Assistant sur fond clair » (spec d'intégration §3, §7.7).
 * Juste sous « Apparence », avec l'aide « Assistant et voix off, quand l'interface est claire. » ; même
 * segmenté que le thème (groupe radio, flèches), vignettes à la place des icônes, Aura par défaut ;
 * appliqué tout de suite (sans Enregistrer), mémorisé sur le compte, et repris par l'assistant sans
 * recharger la page. En sombre, la ligne reste et l'orbe affiché est celui d'origine.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/orbe-profil.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { vignettes, vignettesOk } = require('./_vignette.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DARK = process.env.THEME === 'dark';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    colorScheme: DARK ? 'dark' : 'light',
  });
  await ctx.addInitScript(
    (d) => localStorage.getItem('fd.theme') || localStorage.setItem('fd.theme', d ? 'dark' : 'light'),
    DARK,
  );
  const page = await ctx.newPage();
  const errors = [];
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
    workspaceQuotaReached: false,
    userQuotaReached: false,
    renewsOn: '2026-12-01',
    canEdit: true,
    canManage: true,
  };
  await install(page, state);
  await page.goto(`${APP}/#/settings/profile`);
  const group = page.getByRole('radiogroup', { name: 'Assistant sur fond clair' });
  await group.waitFor();
  const row = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.stg-row')];
    const i = rows.findIndex((r) => r.querySelector('.orb-switch'));
    const r = rows[i];
    return {
      prev: rows[i - 1]?.querySelector('.stg-lab')?.textContent,
      lab: r.querySelector('.stg-lab').textContent,
      help: r.querySelector('.stg-help').textContent,
      seg: r.querySelector('.orb-switch').className,
    };
  });
  ok(
    row.prev === 'Apparence' &&
      row.lab === 'Assistant sur fond clair' &&
      row.help === 'Apparence de l’assistant et de la voix off quand l’interface est claire.' &&
      /segmented theme-switch/.test(row.seg),
    `ligne « Assistant sur fond clair » juste sous « Apparence », avec son aide (${JSON.stringify(row)})`,
  );
  const radios = group.getByRole('radio');
  const opts = await radios.evaluateAll((rs) =>
    rs.map((r) => ({
      name: r.textContent.trim(),
      on: r.getAttribute('aria-checked'),
      img: (() => {
        const i = r.querySelector('img');
        return i ? `${i.offsetWidth}:${i.naturalWidth}:${i.alt}` : null;
      })(),
    })),
  );
  ok(
    opts.map((o) => o.name).join('|') === 'Médaillon|Aura|Nacre' &&
      opts.every((o) => o.img === '32:96:') &&
      opts.find((o) => o.on === 'true')?.name === 'Aura',
    `Médaillon, Aura, Nacre avec vignettes (globe 18 px, image 32 px en @3x) ; Aura par défaut (${JSON.stringify(opts)})`,
  );
  const vg = await vignettes(group.locator('img'));
  ok(vignettesOk(vg), `vignettes du Profil : bord transparent, halo jamais coupé (${JSON.stringify(vg)})`);
  // Le libellé ne bouge pas : même hauteur de bouton que le segmenté du thème
  const hh = await page.evaluate(() =>
    [...document.querySelectorAll('.theme-switch')].map((g) =>
      Math.round(g.querySelector('button').getBoundingClientRect().height),
    ),
  );
  ok(hh.length === 2 && hh[0] === hh[1], `même hauteur que le segmenté du thème (${hh.join(' / ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-profil${DARK ? '-sombre' : ''}.png` });
  // Clavier : flèche droite depuis Aura → Nacre, appliqué et mémorisé sans « Enregistrer »
  await group.getByRole('radio', { name: 'Aura' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  ok(
    (await group.getByRole('radio', { name: 'Nacre' }).getAttribute('aria-checked')) === 'true' &&
      (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Nacre' &&
      (await page.evaluate(() => localStorage.getItem('fd.orbLook'))) === 'pearl' &&
      state.user.user_metadata?.orbLook === 'pearl',
    `flèche : Nacre choisie, focus suivi, enregistrée localement et sur le compte (${JSON.stringify(state.user.user_metadata)})`,
  );
  // Sans recharger : l'assistant (état vide) prend l'affichage choisi
  await page.evaluate((id) => (location.hash = `#/demos/${id}/edit`), DEMO);
  await page.waitForSelector('.canvas-frame img');
  await openTool(page, 'assistant');
  const orb = page.locator('.ai-as-empty .fd-orb');
  await orb.waitFor();
  ok(
    (await orb.getAttribute('data-look')) === (DARK ? 'dark' : 'D'),
    `assistant sans recharger : ${DARK ? 'orbe d’origine en sombre' : 'Nacre'} (${await orb.getAttribute('data-look')})`,
  );
  // Clic sur Médaillon depuis le profil, puis retour à l'assistant
  await page.evaluate(() => (location.hash = '#/settings/profile'));
  await page
    .getByRole('radiogroup', { name: 'Assistant sur fond clair' })
    .getByRole('radio', { name: 'Médaillon' })
    .click();
  await page.evaluate((id) => (location.hash = `#/demos/${id}/edit`), DEMO);
  await page.waitForSelector('.canvas-frame img');
  await openTool(page, 'assistant');
  await page.locator('.ai-as-empty .fd-orb').waitFor();
  ok(
    (await page.locator('.ai-as-empty .fd-orb').getAttribute('data-look')) === (DARK ? 'dark' : 'B') &&
      state.user.user_metadata?.orbLook === 'medallion',
    'clic sur Médaillon : appliqué à l’assistant et mémorisé',
  );
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
