/** Test e2e du tableau de bord des démos (faux Supabase). */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const { pick } = require('./_select.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => errors.push(`dialog natif inattendu : ${d.message()}`) && d.dismiss());
  const state = await install(page);
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };

  await page.goto(`${APP}/#/`);
  await demosPretes(page);
  ok((await page.locator('.demo-card').count()) === 2, 'deux démos affichées');
  // Les vignettes arrivent après les URL signées : on les attend avant de compter
  await page.waitForSelector('.demo-cover img', { timeout: 5000 }).catch(() => undefined);
  ok((await page.locator('.demo-cover img').count()) >= 1, 'vignette de la première étape');
  ok(
    !(await page.textContent('main')).includes('1 / 25'),
    'pas de quota dans le sous-titre (il est dans Plans)',
  );
  // L47 §8 : 4 raccourcis identiques vers Analytics, chacun avec son indicateur
  ok(
    JSON.stringify(
      await page.locator('.kpi-short a.kpi-sc').evaluateAll((l) => l.map((a) => a.getAttribute('href'))),
    ) ===
      JSON.stringify([
        '#/analytics?indicateur=views',
        '#/analytics?indicateur=visitors',
        '#/analytics?indicateur=completion',
        '#/analytics?indicateur=leads',
      ]),
    'raccourcis vers Analytics (Vues, Visiteurs, Complétion, Leads)',
  );
  ok(
    /, voir dans Analytics$/.test(
      (await page.locator('.kpi-sc').nth(3).innerText()).replace(/\s+/g, ' ').trim(),
    ) ||
      (await page.locator('.kpi-sc').nth(3).locator('.sr-only').last().textContent()) ===
        ', voir dans Analytics',
    'nom accessible : « …, voir dans Analytics »',
  );
  ok(!/Invalid Date/.test(await page.textContent('main')), 'dates formatées (pas de « Invalid Date »)');

  await page.fill('input[type=search]', 'onboard');
  ok((await page.locator('.demo-card').count()) === 1, 'recherche par titre');
  await page.fill('input[type=search]', '');
  ok((await page.locator('.kpi-sc').count()) === 4, 'KPI du workspace (4 raccourcis)');
  ok(
    (await page.locator('.kpi-short .fd-card--hero, .kpi-action').count()) === 0,
    'aucune carte héro ni bouton rond',
  );
  await page.getByRole('button', { name: /^Brouillons · 1/ }).click();
  ok((await page.locator('.demo-card').count()) === 1, 'filtre par statut (segmenté)');
  await page.getByRole('button', { name: /^Toutes · 2/ }).click();
  ok(
    (await page.locator('.demo-new__btn').count()) === 0,
    'lot 2 : pas de carte « Nouvelle démo » en fin de grille (bouton du PageHeader)',
  );

  // L48-A : colonne Dossiers (au-dessus de 1 024 px)
  ok((await page.locator('.folder-pills').count()) === 0, 'pas de rangée de dossiers');
  const col = page.getByRole('navigation', { name: 'Dossiers' });
  await col.getByRole('button', { name: 'Nouveau dossier' }).first().click();
  ok((await page.locator('dialog[open] form form').count()) === 0, 'REV-11 : pas de formulaire imbriqué');
  ok(
    (await page.locator('dialog[open]').getByRole('textbox', { name: 'Nom du dossier' }).count()) === 1,
    'REV-11 : champ nommé',
  );
  await page.fill('dialog[open] input', 'Ventes');
  await page.keyboard.press('Enter');
  // État réel, pas un délai : la modale se ferme une fois le dossier créé
  const closed = await page
    .waitForFunction(() => !document.querySelector('dialog[open]'))
    .then(() => true)
    .catch(() => false);
  ok(state.tables.folders.length === 1, 'dossier créé avec Entrée (modale, sans prompt natif)');
  ok(closed, 'REV-11 : la modale se ferme');

  // Menu ⋯ d'une carte → Déplacer
  await page.getByRole('button', { name: 'Actions pour Démo CRM' }).click();
  ok((await page.locator('[role=menuitem]').count()) >= 5, 'menu d’actions de la carte');
  await page.getByRole('menuitem', { name: 'Déplacer vers…' }).click();
  await pick(page.locator('dialog[open] [role="combobox"]'), { label: 'Ventes' });
  // Rien ne bouge avant « Déplacer » : « Annuler » annule vraiment
  ok(
    state.tables.demos.every((d) => !d.folder_id),
    'dossier choisi : rien n’est déplacé avant « Déplacer »',
  );
  await page
    .locator('dialog[open] .fd-modal__foot')
    .getByRole('button', { name: 'Déplacer', exact: true })
    .click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await col.getByRole('link', { name: /^Ventes/ }).click();
  await page.waitForTimeout(300);
  ok((await page.locator('.demo-card').count()) === 1, 'démo rangée dans le dossier');
  await col.getByRole('link', { name: /^Toutes les démos/ }).click();

  await page.getByRole('button', { name: 'Actions pour Onboarding' }).click();
  await page.getByRole('menuitem', { name: 'Dupliquer' }).click();
  await page.waitForTimeout(400);
  ok((await page.locator('.demo-card').count()) === 3, 'démo dupliquée');

  await page.getByRole('button', { name: 'Actions pour Onboarding (copie)' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await page.waitForSelector('dialog[open]');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard-confirm.png` });
  await page.locator('dialog[open]').getByRole('button', { name: 'Supprimer' }).click();
  await page.waitForTimeout(400);
  ok((await page.locator('.demo-card').count()) === 2, 'suppression confirmée par modale');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard.png` });

  await page
    .locator('.demo-card')
    .first()
    .click({ position: { x: 40, y: 40 } });
  await page.waitForURL(/\/edit$/);
  ok(true, 'la carte entière ouvre l’éditeur');

  const m = await b.newPage({ viewport: { width: 390, height: 800 } });
  await install(m, state);
  await m.goto(`${APP}/#/`);
  await demosPretes(m);
  ok(
    await m.locator('.sidebar').evaluate((el) => el.getBoundingClientRect().right <= 0),
    'mobile : barre latérale repliée',
  );
  await m.getByRole('button', { name: 'Ouvrir le menu' }).click();
  // MOTION-01 : le tiroir glisse en 320 ms ; on mesure une fois l'animation finie
  await m.waitForTimeout(50);
  await m
    .locator('.sidebar')
    .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  ok(
    await m.locator('.sidebar').evaluate((el) => el.getBoundingClientRect().left >= 0),
    'mobile : menu ouvert au tap',
  );
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/dashboard-mobile-menu.png` });

  // Revue du 31/12, L2-05 : un titre sur deux lignes ne décale plus la pastille d'une rangée de cartes
  for (const th of ['light', 'dark']) {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' }, th);
    const c = await ctx.newPage();
    const s = seed();
    const modele = s.tables.demos[0];
    s.tables.demos = [
      'Fiche usager',
      'Créer un rapport en deux minutes puis le partager à l’équipe',
      'Agenda',
    ].map((title, i) => ({ ...modele, id: `${modele.id.slice(0, -1)}${i + 1}`, title }));
    await install(c, s);
    await c.goto(`${APP}/#/`);
    await demosPretes(c);
    const cartes = await c.locator('.demo-card').evaluateAll((l) =>
      l.map((el) => ({
        pastille: Math.round(el.querySelector('.demo-meta').firstElementChild.getBoundingClientRect().top),
        menu: el.querySelector('.demo-head .menu-trigger').getBoundingClientRect().top,
        lignes: Math.round(el.querySelector('.demo-link').getBoundingClientRect().height / 19),
      })),
    );
    ok(
      cartes.length === 3 &&
        cartes.some((x) => x.lignes === 2) &&
        cartes.some((x) => x.lignes === 1) &&
        Math.max(...cartes.map((x) => x.pastille)) - Math.min(...cartes.map((x) => x.pastille)) <= 1,
      `${th} : pastilles alignées, titres d’une et de deux lignes (${JSON.stringify(cartes)})`,
    );
    const hauts = cartes.map((x) => x.menu);
    ok(
      Math.max(...hauts) - Math.min(...hauts) <= 1,
      `${th} : « ⋯ » à la même hauteur, sur la première ligne du titre (${hauts.join(', ')})`,
    );
    if (SHOTS) await c.screenshot({ path: `${SHOTS}/l2-05-${th}.png` });
    await ctx.close();
  }

  // DSH-02 / DSH-04 / DSH-06 : vue liste, tri « Créées récemment », modale « Nouvelle démo »
  const d2 = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await install(d2, state);
  await d2.goto(`${APP}/#/`);
  await demosPretes(d2);
  await d2.getByRole('radio', { name: 'Liste' }).click();
  ok((await d2.locator('.demo-table tbody tr').count()) > 0, 'DSH-02 : vue liste en tableau');
  await d2.getByRole('radio', { name: 'Grille' }).click();
  await d2.getByRole('button', { name: /^Tri\s*: Modifiées récemment/ }).click();
  ok(
    (await d2.getByRole('menuitemradio', { name: 'Date de création' }).count()) === 1,
    'DSH-04 : tri « Date de création »',
  );
  await d2.keyboard.press('Escape');
  await d2.getByRole('button', { name: 'Nouvelle démo' }).first().click();
  // L48-G : étape 1 (type de contenu), puis la source
  await d2.getByRole('button', { name: 'Continuer', exact: true }).click();
  await d2.waitForSelector('dialog.new-demo-dialog[open]');
  ok(
    // L48-C : seule l'extension peut être « Bientôt » (non installable en e2e local), jamais l'import
    (await d2.locator('.nd-src.is-soon', { hasText: 'Importer des images' }).count()) === 0 &&
      (await d2
        .getByRole('group', { name: 'Importer des images' })
        .getByRole('button', { name: 'Choisir des images…' })
        .isEnabled()),
    'DSH-06 / DSH-07 (REV-06) : import d’images actif',
  );
  // Retours client du 24/11 §7 : « Partir d'une démo vide » est la dernière ligne des sources (plus dans
  // le pied), et la tuile de l'en-tête est décorative (sans bordure, non cliquable)
  {
    const row = d2.locator('.nd-sources > li').last().locator('button.nd-src');
    ok(
      (await row.innerText()).replace(/\s+/g, ' ').trim() ===
        'Partir d’une démo vide Une démo sans étape, à remplir dans l’éditeur.' &&
        (await row.locator('svg.lucide-file-plus-2, svg.lucide-file-plus-corner').count()) >= 1 &&
        (await row.locator('.nd-src__go').count()) === 1,
      'Nouvelle démo : « Partir d’une démo vide » en dernière ligne des sources (icône, phrase, chevron)',
    );
    ok(
      (await d2.locator('.fd-modal__foot button').allInnerTexts()).map((x) => x.trim()).join('|') ===
        'Retour|Annuler',
      'Nouvelle démo : le pied ne garde que « Retour » et « Annuler »',
    );
    const tile = await d2.locator('.fd-modal__tile').evaluate((el) => {
      const cs = getComputedStyle(el);
      const probe = document.createElement('span');
      probe.style.color = 'var(--fd-prune-50)';
      document.body.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return {
        hidden: el.getAttribute('aria-hidden'),
        border: cs.borderTopWidth,
        bg: cs.backgroundColor === want,
        events: cs.pointerEvents,
        cursor: cs.cursor,
        tag: el.tagName,
      };
    });
    ok(
      tile.hidden === 'true' &&
        tile.border === '0px' &&
        tile.bg &&
        tile.events === 'none' &&
        tile.tag === 'SPAN',
      `Nouvelle démo : tuile de l’en-tête décorative, sans bordure, fond prune-50 (${JSON.stringify(tile)})`,
    );
  }
  await d2.getByRole('button', { name: 'Partir d’une démo vide' }).click();
  await d2.waitForURL(/\/edit$/);
  ok(true, 'DSH-06 : « Partir d’une démo vide » ouvre l’éditeur');

  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
