/**
 * EXT-CARD-01 : carte « Installez l'extension », variante compacte du 13/12 (docs/ux/specs/ext-card-01-barre-laterale.md §0) :
 * une ligne de 48 px à la place de l'entrée « Extension ».
 * Faux Supabase, données fictives. Le serveur de l'app tourne avec VITE_EXTENSION_ID (e2e/README.md) ; sans extension
 * installée, le test de présence ne répond pas. Vérifie :
 *  - ligne affichée à 1 440 × 900 (Chrome, extension absente, propriétaire), entrée « Extension » masquée, lien vers
 *    /extension avec la phrase en infobulle, « Masquer » frère du lien, axe ;
 *  - pas de carte : sans lien d'installation, sur /extension, pour un lecteur, sur Firefox, extension présente (jamais d'apparition fugace),
 *    fenêtre trop basse (et la barre ne défile pas) ;
 *  - rail : l'entrée « Extension » mise en avant, infobulle « Installer l'extension » ;
 *  - tiroir à 390 px : la carte est là ;
 *  - Masquer : toast, focus sur « Extension », préférence enregistrée dans le profil, pas de retour au rechargement.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/carte-extension.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { avecLien } = require('./_lien-extension.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const { sleep } = require('./_calme.cjs');

async function open(
  b,
  { width = 1440, height = 900, path = '/', init, setup, rail = false, lien = true } = {},
) {
  const ctx = await themedContext(b, { viewport: { width, height } });
  if (rail) await ctx.addInitScript(() => localStorage.setItem('fd.sidebar', 'rail'));
  if (lien) await avecLien(ctx);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  const state = seed();
  if (setup) setup(state);
  await install(page, state);
  await page.goto(`${APP}/#${path}`);
  await page.locator('.sidebar').waitFor();
  return { page, state, ctx };
}

(async () => {
  const b = await chromium.launch();

  // ===== 1. Chrome, extension absente, propriétaire : la carte =====
  {
    const { page, ctx } = await open(b);
    const card = page.locator('.ext-card');
    await card.waitFor();
    const link = card.getByRole('link', { name: 'Installer l’extension' });
    const geo = await card.evaluate((el) => ({
      h: Math.round(el.getBoundingClientRect().height),
      inNav: !!el.closest('.fd-nav--utils'),
      nested: !!el.querySelector('a button, a [role="button"]'),
    }));
    ok(
      geo.h === 48 && geo.inNav && !geo.nested,
      `ligne de 48 px dans la navigation utilitaire, Fermer frère du lien (${JSON.stringify(geo)})`,
    );
    ok((await link.getAttribute('href'))?.endsWith('/extension'), 'lien vers /extension');
    ok(
      (await link.getAttribute('data-tip')) === 'Chaque clic dans votre logiciel devient une étape de démo.',
      'phrase en infobulle du lien',
    );
    ok(
      (await page.locator('.fd-nav--utils .fd-nav__item', { hasText: /^Extension$/ }).count()) === 0,
      'entrée « Extension » remplacée tant que la ligne est là',
    );
    ok(
      (await card.getByRole('button', { name: 'Masquer cette suggestion' }).count()) === 1,
      'bouton « Masquer cette suggestion »',
    );
    ok(
      !(await page.locator('.sidebar').evaluate((e) => e.scrollHeight > e.clientHeight)),
      'la barre ne défile pas pour la carte',
    );
    const axe = await new AxeBuilder({ page }).include('.sidebar').analyze();
    ok(
      axe.violations.length === 0,
      `axe, barre avec la carte (${axe.violations.map((v) => v.id).join(', ')})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/carte-extension${sfx}.png` });
    // Sur la page /extension, la carte s'efface
    await link.click();
    await page.waitForURL(/#\/extension/);
    await sleep(300);
    ok((await page.locator('.ext-card').count()) === 0, 'page /extension : pas de carte');
    ok(page.errors.length === 0, `aucune erreur JS (${page.errors.join(' | ')})`);
    await ctx.close();
  }

  // ===== 2. Pas de carte : lecteur, Firefox, extension présente, fenêtre basse =====
  {
    const { page, ctx } = await open(b, {
      setup: (s) => {
        s.tables.members[0].role = 'viewer';
      },
    });
    await sleep(2000);
    ok((await page.locator('.ext-card').count()) === 0, 'lecteur : pas de carte');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(b, {
      init: () => {
        Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined });
        Object.defineProperty(Navigator.prototype, 'userAgent', {
          get: () => 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0',
        });
      },
    });
    await sleep(2000);
    ok((await page.locator('.ext-card').count()) === 0, 'Firefox : pas de carte');
    await ctx.close();
  }
  {
    // Extension présente : le test répond tout de suite ; la carte n'apparaît jamais, même brièvement
    const { page, ctx } = await open(b, {
      init: () => {
        window.__seen = 0;
        window.chrome = window.chrome || {};
        window.chrome.runtime = {
          sendMessage: (_id, msg, cb) => setTimeout(() => cb({ ok: true, version: '0.3.7' }), 50),
        };
        new MutationObserver(() => {
          if (document.querySelector('.ext-card')) window.__seen++;
        }).observe(document, { childList: true, subtree: true });
      },
    });
    await sleep(2500);
    ok(
      (await page.evaluate(() => window.__seen)) === 0,
      'extension présente : pas de carte, pas d’apparition fugace',
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open(b, { height: 740 });
    await sleep(2000);
    ok(
      (await page.locator('.ext-card').count()) === 0 &&
        !(await page.locator('.sidebar').evaluate((e) => e.scrollHeight > e.clientHeight)),
      '1 440 × 740 : pas de carte, la barre ne défile pas',
    );
    await ctx.close();
  }

  {
    // Lot B (25/12) : sans lien d'installation, rien à installer ; la carte ne s'affiche pas, l'entrée reste
    const { page, ctx } = await open(b, { lien: false });
    await sleep(2000);
    ok(
      (await page.locator('.ext-card, .nav-ext--invite').count()) === 0 &&
        (await page.locator('.fd-nav--utils .fd-nav__item', { hasText: /^Extension$/ }).count()) === 1,
      'sans lien d’installation : pas de carte, l’entrée « Extension » reste',
    );
    await ctx.close();
  }

  // ===== 3. Rail : l'entrée « Extension » mise en avant =====
  {
    const { page, ctx } = await open(b, { rail: true });
    const invite = page.locator('.nav-ext--invite');
    await invite.waitFor();
    ok(
      (await page.locator('.ext-card').count()) === 0 &&
        (await invite.getAttribute('data-tip')) === 'Installer l’extension',
      'rail : pas de carte, entrée « Extension » mise en avant avec l’infobulle « Installer l’extension »',
    );
    if (SHOTS)
      await page.screenshot({
        path: `${SHOTS}/carte-extension-rail${sfx}.png`,
        clip: { x: 0, y: 600, width: 300, height: 480 },
      });
    await ctx.close();
  }

  // ===== 4. Tiroir à 390 px =====
  {
    const { page, ctx } = await open(b, { width: 390, height: 844 });
    await page.locator('.topbar button').first().click();
    await page.locator('.ext-card').waitFor();
    const axe = await new AxeBuilder({ page }).include('.ext-card').analyze();
    ok(
      axe.violations.length === 0,
      `390 px : carte dans le tiroir, axe (${axe.violations.map((v) => v.id).join(', ')})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/carte-extension-390${sfx}.png` });
    await ctx.close();
  }

  // ===== 5. Masquer : toast, focus, profil, pas de retour =====
  {
    const { page, state, ctx } = await open(b);
    await page.locator('.ext-card').waitFor();
    await page.getByRole('button', { name: 'Masquer cette suggestion' }).click();
    await page.getByText('Suggestion masquée. L’extension reste dans « Extension ».').waitFor();
    await sleep(200);
    const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
    ok(
      (await page.locator('.ext-card').count()) === 0 && focus === 'Extension',
      `Masquer : carte retirée, focus sur « Extension » (${focus})`,
    );
    const saved = state.tables.profiles[0]?.prefs?.extensionCardDismissedAt;
    ok(
      typeof saved === 'string' && !Number.isNaN(Date.parse(saved)),
      `choix enregistré dans le profil (${saved})`,
    );
    await page.evaluate(() => localStorage.removeItem('fd.extCard'));
    await page.reload();
    await page.locator('.sidebar').waitFor();
    await sleep(2000);
    ok(
      (await page.locator('.ext-card').count()) === 0,
      'rechargement (autre navigateur simulé) : la carte ne revient pas',
    );
    await ctx.close();
  }

  await b.close();
})();
