/**
 * r109 A4 (spec recette-r109/ameliorations.md, planche r109-lot-a) : barres d'onglets qui défilent à 390 px.
 * - Fondu de 32 px (classe fd-scroll-x de packages/ui, revue L4-02) au bord droit tant qu'il reste des onglets cachés à droite ; à gauche si l'on a défilé.
 * - L'onglet actif est ramené dans la vue à l'ouverture et à chaque changement : « Leads » d'Analytics, le
 *   dernier onglet d'Apprenants et de la Console sont visibles en entier.
 * - Analytics : « Plus » ne défile pas, il reste à l'écran.
 * Faux Supabase (données fictives). THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedPathTables } = require('./learners-data.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await b.newContext({
    viewport: { width: 390, height: 900 },
    locale: 'fr-FR',
    colorScheme: THEME,
  });
  await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);
  const open = async (route, prepare) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    if (prepare) prepare(s);
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    return page;
  };
  /** État de la rangée : fondus posés, masque, et l'onglet actif entièrement dans la rangée. */
  const state = (row) =>
    row.evaluate(async (el) => {
      // Fin du défilement doux éventuel
      for (let i = 0, last = -1; i < 20 && el.scrollLeft !== last; i++) {
        last = el.scrollLeft;
        await new Promise((r) => setTimeout(r, 60));
      }
      const active = el.querySelector('[aria-selected="true"], [aria-current="page"]');
      const r = el.getBoundingClientRect();
      const a = active?.getBoundingClientRect();
      return {
        end: el.dataset.more !== undefined,
        start: el.dataset.moreStart !== undefined,
        mask: getComputedStyle(el).maskImage,
        visible: !!a && a.left >= r.left - 0.5 && a.right <= r.right + 0.5,
        name: active?.textContent?.trim() ?? '',
      };
    });

  /** Revue L4-02 : fondu tant que la rangée n'est pas au bout ; au bout, le dernier élément est entier. */
  const jusquAuBout = async (row, nom) => {
    const avant = await state(row);
    await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
    const fin = await state(row);
    const entier = await row.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const d = el.lastElementChild.getBoundingClientRect();
      return d.left >= r.left && d.right <= r.right + 0.5 && d.right <= innerWidth;
    });
    ok(
      avant.end && avant.mask !== 'none' && !fin.end && entier,
      `${nom} : fondu à droite (${avant.mask}), puis dernier onglet entier au bout`,
    );
  };

  // ===== Analytics : à l'ouverture, « Plus » à l'écran =====
  {
    const page = await open('/analytics');
    const row = page.locator('.an-tabs2');
    await row.locator('[aria-selected="true"]').waitFor();
    const plus = await page.locator('.an-more').boundingBox();
    ok(
      plus.x + plus.width <= 390,
      `Analytics : « Plus » reste à l’écran (bord droit à ${Math.round(plus.x + plus.width)} px)`,
    );
    await jusquAuBout(row, 'Analytics');
    await page.close();
  }
  // ===== Analytics : « Leads » choisi (dernier onglet) =====
  {
    const page = await open('/analytics?tab=leads');
    const row = page.locator('.an-tabs2');
    await row.locator('[aria-selected="true"]').waitFor();
    const m = await state(row);
    ok(m.visible && /Leads/.test(m.name), `Analytics : « ${m.name} » visible en entier`);
    ok(m.start && /linear-gradient/.test(m.mask), `Analytics : fondu à gauche après défilement (${m.mask})`);
    await page.close();
  }
  // ===== Apprenants : fondu à droite à l'ouverture, puis le dernier onglet choisi =====
  {
    const page = await open('/learners', (s) => seedPathTables(s.tables, s.tables.workspaces[0].id));
    const row = page.locator('.l13-tabs');
    await row.waitFor();
    const first = await state(row);
    ok(
      first.end && !first.start && /rgba\(0, 0, 0, 0\)\)$/.test(first.mask),
      `Apprenants : fondu à droite seulement (${first.mask})`,
    );
    await jusquAuBout(row, 'Apprenants');
    const last = row.getByRole('tab').last();
    await last.click();
    const m = await state(row);
    ok(m.visible, `Apprenants : dernier onglet « ${m.name} » visible en entier`);
    await page.close();
  }
  // ===== Console : dernier onglet =====
  {
    const page = await open('/console/modeles', (s) => (s.platformRole = 'admin'));
    const row = page.locator('.console-tabrow');
    await row.waitFor();
    // Ouverte sur le dernier onglet (« Modèles IA ») : il est ramené dans la vue, fondu à gauche seulement
    const m = await state(row);
    ok(
      m.visible && m.start && !m.end,
      `Console : onglet actif « ${m.name} » visible à l’ouverture, fondu à gauche seulement`,
    );
    // Le fondu ne capte pas les clics : le premier onglet, sous le fondu de gauche, reste cliquable ; il est
    // ramené dans la vue et le fondu passe à droite
    await row.getByRole('link').first().click();
    await page.waitForFunction(
      () => document.querySelector('.console-tabrow a')?.getAttribute('aria-current') === 'page',
    );
    const f = await state(row);
    ok(
      f.visible && f.end && !f.start,
      `Console : premier onglet « ${f.name} » visible, fondu à droite seulement`,
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
