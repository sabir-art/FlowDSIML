/** Test e2e des overlays (§15.7) : menus rendus dans #fd-portal, entièrement visibles, à 8 px des bords. */
const { chromium } = require('playwright');
const { install } = require('./fake-supabase.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };

  /** Vérifie que le menu ouvert est dans le portail et que chaque élément est entièrement visible. */
  async function checkMenu(page, name) {
    const menu = page.locator('[role=menu]');
    await menu.waitFor();
    ok(await menu.evaluate((el) => el.parentElement?.id === 'fd-portal'), `${name} : rendu dans #fd-portal`);
    const vp = page.viewportSize();
    const box = await menu.boundingBox();
    // §15.7 : au-delà de 7 éléments, sous 480 px, le menu devient une feuille du bas
    const sheet = await menu.evaluate((el) => el.classList.contains('menu-list--sheet'));
    ok(
      sheet
        ? Math.abs(box.y + box.height - vp.height) < 1 && box.width >= vp.width - 1
        : box.x >= 8 &&
            box.y >= 8 &&
            box.x + box.width <= vp.width - 8 + 0.5 &&
            box.y + box.height <= vp.height - 8 + 0.5,
      `${name} : menu à 8 px au moins des bords (${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}×${Math.round(box.height)})`,
    );
    const items = page.locator('[role=menu] [role^=menuitem]');
    const n = await items.count();
    let all = n > 0;
    for (let i = 0; i < n; i++) {
      const r = await items.nth(i).boundingBox();
      const visible = await items.nth(i).evaluate((el) => {
        const rr = el.getBoundingClientRect();
        const hit = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
        return !!hit && (hit === el || el.contains(hit));
      });
      if (!r || r.x < 0 || r.y < 0 || r.x + r.width > vp.width || r.y + r.height > vp.height || !visible)
        all = false;
    }
    ok(all, `${name} : les ${n} éléments sont entièrement visibles et cliquables`);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('[role=menu] .menu-item')].some(
        (el) => el.scrollWidth > el.clientWidth + 1,
      ),
    );
    ok(!clipped, `${name} : aucun libellé coupé`);
  }

  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
  ]) {
    const page = await b.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page);
    await page.goto(`${APP}/#/`);
    await demosPretes(page);
    if (w < 1024) {
      // DB1 : Échap ferme le tiroir de navigation et rend le focus au bouton menu
      const burger = page.getByRole('button', { name: 'Ouvrir le menu' });
      await burger.click();
      await page.waitForTimeout(300);
      ok(
        await page.evaluate(() => document.getElementById('sidebar').contains(document.activeElement)),
        `${w}px : focus placé dans le tiroir`,
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      ok(
        !(await page.locator('.shell').evaluate((el) => el.classList.contains('nav-open'))),
        `${w}px : Échap ferme le tiroir`,
      );
      ok(
        await page
          .getByRole('button', { name: 'Ouvrir le menu' })
          .evaluate((el) => el === document.activeElement),
        `${w}px : focus rendu au bouton menu`,
      );
      for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
      ok(
        await page.evaluate(() => !document.getElementById('sidebar').contains(document.activeElement)),
        `${w}px : tiroir fermé hors de l'ordre de tabulation`,
      );
      // Après 30 Tab, le focus a pu revenir au lien d'évitement, affiché par-dessus le bouton menu
      await page.evaluate(() => document.activeElement?.blur());
      await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
      await page.waitForTimeout(300);
      for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
      ok(
        await page.evaluate(() => document.getElementById('sidebar').contains(document.activeElement)),
        `${w}px : focus piégé dans le tiroir ouvert`,
      );
    }
    const account = page.getByRole('button', { name: /^Menu du compte\s:\s/ });
    await account.click();
    await checkMenu(page, `${w}px menu du compte`);
    ok(
      (await page.getByRole('menuitemradio').count()) === 3,
      `${w}px : sélecteur de thème dans le menu du compte`,
    );
    await page.keyboard.press('Escape');
    ok(
      await account.evaluate((el) => el === document.activeElement),
      `${w}px : Échap ferme et rend le focus`,
    );
    if (w < 1024) {
      await page.mouse.click(w - 6, h / 2); // voile à droite du tiroir
      await page.waitForTimeout(300);
    }

    // Menu ⋯ de la dernière carte (la plus à droite)
    await page.locator('.demo-card .menu-trigger').last().click();
    await checkMenu(page, `${w}px menu ⋯ d'une carte`);
    const sheetOpen = await page.locator('.menu-list--sheet').count();
    await page.mouse.click(sheetOpen ? w / 2 : 5, sheetOpen ? 80 : h - 5);
    ok((await page.locator('[role=menu]').count()) === 0, `${w}px : clic extérieur ferme le menu`);
    // r114 : une entrée grisée dit pourquoi sous son libellé (carte en brouillon : « Copier le lien »)
    await page
      .locator('.demo-card')
      .filter({ hasText: 'Brouillon' })
      .first()
      .locator('.menu-trigger')
      .click();
    const copy = page.getByRole('menuitem', { name: 'Copier le lien', exact: true });
    const why = await copy.evaluate((el) => {
      const h = el.querySelector('.menu-item__hint');
      const d = document.getElementById(el.getAttribute('aria-describedby') || '');
      return {
        disabled: el.getAttribute('aria-disabled'),
        text: h?.textContent,
        size: h ? getComputedStyle(h).fontSize : null,
        below: h
          ? h.getBoundingClientRect().top > el.querySelector('.menu-item__txt').getBoundingClientRect().top
          : false,
        described: d?.textContent,
      };
    });
    ok(
      why.disabled === 'true' &&
        why.text === 'Publiez la démo d’abord' &&
        why.size === '12px' &&
        why.below &&
        why.described === why.text,
      `${w}px r114 : « Copier le lien » grisé, « Publiez la démo d’abord » sous le libellé (${JSON.stringify(why)})`,
    );
    await page.keyboard.press('Escape');
    await page.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
