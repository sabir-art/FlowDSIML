/**
 * r109 A1 (spec recette-r109/ameliorations.md, planche r109-lot-a) : l'action d'un état vide ouvre la même
 * fenêtre que le bouton de l'en-tête (Mes démos, Sandbox, Équipe, Clés d'accès) ; « Créer une formation »
 * (Apprenants, Centre › Sections) ouvre la fenêtre des formations sur le champ de la nouvelle formation.
 * Disposition des actions : centrées, 8 px entre elles ; à 390 px, sur une ligne si elles tiennent.
 * Faux Supabase (données fictives). THEME=dark, WIDTH=390, SHOTS_DIR.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const WIDTH = Number(process.env.WIDTH || 1440);
const EMPTY = ['demos', 'steps', 'hotspots', 'api_keys', 'invitations', 'learning_paths', 'paths'];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await b.newContext({
    viewport: { width: WIDTH, height: 900 },
    locale: 'fr-FR',
    colorScheme: THEME,
  });
  await ctx.addInitScript((th) => {
    localStorage.setItem('fd.theme', th);
    // Panneau « Prise en main » fermé (il s'ouvre seul à la première visite d'un espace neuf, dès 1 024 px)
    localStorage.setItem('fd.onb.open.ws-1', '0');
  }, THEME);
  const open = async (route, prepare) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    for (const k of EMPTY) if (s.tables[k]) s.tables[k] = [];
    if (prepare) prepare(s);
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    await page.locator('.fd-es').first().waitFor();
    return page;
  };
  const settle = (page) =>
    page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  /** Nom de la fenêtre ouverte par un clic, puis fermeture (Échap). */
  const dialogOf = async (page, button) => {
    await button.click();
    const d = page.locator('dialog[open]').last();
    await d.waitFor();
    const name = ((await d.getByRole('heading').first().textContent()) ?? '').trim();
    await page.keyboard.press('Escape');
    await d.waitFor({ state: 'hidden' });
    return name;
  };

  // ===== Même fenêtre que l'en-tête =====
  for (const [route, label, head] of [
    ['/', 'Nouvelle démo', 'Nouvelle démo'],
    ['/sandbox', 'Nouveau Sandbox', 'Nouveau Sandbox'],
    ['/settings/members', 'Inviter', 'Inviter'],
    ['/settings/keys', 'Créer une clé', 'Créer une clé'],
  ]) {
    const page = await open(route);
    const es = page.locator('.fd-es');
    const fromEmpty = await dialogOf(page, es.getByRole('button', { name: label }));
    // ON-03 : liste vide, « Nouvelle démo » de l'en-tête est secondaire ; barre compacte, elle est dans « ⋯ »
    const replie = route === '/' && WIDTH < 768;
    if (replie) await page.getByRole('button', { name: 'Actions de la page' }).click();
    const fromHead = await dialogOf(
      page,
      replie
        ? page.locator('.fd-page-header__menu').getByRole('menuitem', { name: head })
        : page.locator('.fd-page-header, .stg-page__acts').getByRole('button', { name: head }).first(),
    );
    ok(
      !!fromEmpty && fromEmpty === fromHead,
      `${route} : « ${label} » ouvre la fenêtre de l’en-tête (« ${fromEmpty} »)`,
    );
    if (route === '/') {
      // Disposition : centrées, 8 px entre elles, sur une ligne (elles tiennent à 390 px)
      await settle(page);
      // Le lien « Prise en main » (ON-01, sous 768 px) vient dessous : les deux boutons seuls
      const box = await es.locator('.fd-es__action > :not(.onb-link)').evaluateAll((l) =>
        l.map((x) => {
          const r = x.getBoundingClientRect();
          return { l: r.left, r: r.right, t: Math.round(r.top) };
        }),
      );
      const zone = await es.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (r.left + r.right) / 2;
      });
      const mid = (box[0].l + box[box.length - 1].r) / 2;
      ok(
        box.length === 2 &&
          box[0].t === box[1].t &&
          Math.round(box[1].l - box[0].r) === 8 &&
          Math.abs(mid - zone) < 2,
        `Mes démos : « Nouvelle démo » puis « Voir un exemple », centrées, sur une ligne, 8 px (${JSON.stringify(box)})`,
      );
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/etat-vide-demos-${THEME}-${WIDTH}.png` });
    }
    await page.close();
  }

  // ===== Créer une formation : fenêtre des formations, sur le champ de la nouvelle =====
  for (const [route, prepare] of [
    ['/learners', null],
    ['/center', (s) => seedCenterTables(s, { empty: true })],
  ]) {
    const page = await open(route, prepare);
    await page.locator('.fd-es').getByRole('button', { name: 'Créer une formation' }).click();
    // Fenêtre des formations : calque propre (role="dialog"), pas la modale commune
    const d = page.locator('dialog[open], [role="dialog"]:not(#sidebar)').last();
    await d.waitFor();
    await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
    const focus = await d.evaluate((e) => {
      const a = document.activeElement;
      return { inDialog: e.contains(a), label: a?.getAttribute('aria-label') || a?.id || '' };
    });
    ok(
      focus.inDialog,
      `${route} : « Créer une formation » ouvre la fenêtre des formations, champ actif (${focus.label})`,
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
