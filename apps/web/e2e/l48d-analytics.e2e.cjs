/**
 * Recette L48-D (spec docs/ux/specs/l48d-analytics.md §7). Données fictives.
 *  - 4 onglets et « Plus » (qui prend le nom de l'onglet ouvert), 4 indicateurs (3 pour un lecteur) ;
 *  - menu Démo avec recherche au-delà de 10 démos ; widgets et leurs états vides ; onglet Démos trié ;
 *  - 390 px sans défilement horizontal ; axe sur la vue d'ensemble et l'onglet Démos ;
 *  - retour à la ligne de la barre de filtres (règle UX du 08/12) : les filtres vont à la ligne dans leur groupe, la
 *    période et « Exporter » restent sur la première ligne ; 8 px dans chaque groupe et entre les lignes.
 * Usage : [SHOTS_DIR=…] node e2e/l48d-analytics.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('fs');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const open = async (data, path = '/analytics', width = 1440) => {
    const ctx = await b.newContext({
      viewport: { width, height: 900 },
      locale: 'fr-FR',
      acceptDownloads: true,
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, data);
    await page.goto(`${APP}/#${path}`);
    return page;
  };
  const axe = async (page, label) => {
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    ok(bad.length === 0, `axe ${label} : ${bad.map((v) => v.id).join(', ') || '0 violation grave'}`);
  };
  // 12 démos publiées (recherche du menu Démo), dont deux « Fiche … »
  const many = () => {
    const s = seed();
    const base = s.tables.demos[1];
    const titles = [
      'Fiche client',
      'Fiche produit',
      'Créer un devis',
      'Exporter',
      'Importer',
      'Facturer',
      'Relancer',
      'Planifier',
      'Valider',
      'Archiver',
    ];
    titles.forEach((title, i) =>
      s.tables.demos.push({
        ...base,
        id: `0b5c1f0e-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`,
        title,
      }),
    );
    // A8 : « Planifier » est un Sandbox avec guide (ligne « Guide : x % terminé · y % ignoré »)
    s.tables.demos.find((d) => d.title === 'Planifier').kind = 'sandbox';
    // L48-G : « Exporter » est une démo HTML (type dans le menu Démo)
    const exp = '0b5c1f0e-0000-4000-8000-000000000103';
    for (const position of [0, 1])
      s.tables.steps.push({
        ...s.tables.steps[0],
        id: `0b5c1f0e-0000-4000-8000-00000000020${position}`,
        demo_id: exp,
        position,
        kind: 'html',
      });
    return s;
  };

  // ===== Propriétaire : onglets, indicateurs, « Plus » =====
  const p = await open(many());
  await p.waitForSelector('.an-w');
  const tabs = p.locator('.an-tabs2 [role=tab]');
  ok(
    JSON.stringify(await tabs.allTextContents()) ===
      JSON.stringify(['Vue d’ensemble', 'Démos', 'Sessions', 'Leads']),
    '4 onglets au premier niveau',
  );
  ok((await p.locator('.an-more').innerText()).trim() === 'Plus', 'entrée « Plus »');
  ok((await p.locator('.kpi-tab').count()) === 4, '4 indicateurs');
  ok((await p.locator('.an-tabs2 .badge').count()) === 0, 'aucun compteur dans les onglets');
  await p.locator('.an-more').click();
  const items = await p.getByRole('menuitem').allTextContents();
  ok(
    ['Temps réel', 'Sondages et tests', 'Segments', 'Alertes', 'Mesure des visites'].every((x) =>
      items.some((i) => i.includes(x)),
    ),
    'menu « Plus » : onglets avancés et « Mesure des visites »',
  );
  ok(
    (await p.getByRole('menuitem', { name: /Dates/ }).count()) === 0,
    '« Dates » absent du menu « Plus » (r113)',
  );
  await p.getByRole('menuitem', { name: 'Segments' }).click();
  await p.waitForURL(/tab=segments/);
  ok(
    (await p.locator('.an-more.is-active').innerText()).trim() === 'Segments',
    '« Plus » prend le nom « Segments »',
  );
  ok((await p.locator('.an-tabs2 [aria-selected=true]').count()) === 0, 'aucun onglet principal actif');
  await p.goto(`${APP}/#/analytics?indicateur=cta`);
  await p.waitForSelector('.kpi-tab');
  ok(
    (await p.locator('.kpi-tab').first().getAttribute('aria-selected')) === 'true',
    '?indicateur=cta : Vues actif',
  );
  ok(
    (await p.getByRole('button', { name: 'Mesure des visites' }).count()) === 0,
    'plus de bouton dans l’en-tête',
  );

  // ===== Menu Démo : recherche =====
  await p.getByRole('button', { name: /^Démo/ }).click();
  const search = p
    .getByRole('searchbox', { name: 'Rechercher une démo' })
    .or(p.getByRole('textbox', { name: 'Rechercher une démo' }));
  await search.waitFor();
  ok(await search.evaluate((el) => el === document.activeElement), 'recherche : focus à l’ouverture');
  const badge = (name) =>
    p.getByRole('menuitem', { name: new RegExp(`^${name}`) }).locator('.ct-badge > span[aria-hidden]');
  ok(
    (await badge('Exporter').innerText()) === 'Page interactive' &&
      (await badge('Importer').innerText()) === 'Captures' &&
      (await p.getByRole('menu').locator('.ct-badge--tone').count()) >= 2,
    'L48-G : type de contenu de chaque démo dans le menu, en pastille colorée (Page interactive, Captures)',
  );
  await search.fill('fiche');
  const shown = await p.getByRole('menuitem').allTextContents();
  ok(
    shown.length === 3 &&
      shown[0].includes('Toutes les démos') &&
      shown.slice(1).every((x) => /Fiche/.test(x)),
    `« fiche » filtre la liste (${shown.join(' | ')})`,
  );
  await search.fill('zzz');
  ok((await p.getByText('Aucune démo ne correspond').count()) === 1, '« zzz » : aucune démo ne correspond');
  await p.keyboard.press('Escape');

  // ===== Widgets =====
  const w = (name) => p.locator('section.an-w', { has: p.getByRole('heading', { name }) });
  ok((await p.locator('section.an-w').count()) === 4, '4 widgets');
  ok((await w('Appareils et navigateurs').innerText()).includes('Ordinateur'), 'appareils : Ordinateur');
  ok(
    (await w('Appareils et navigateurs')
      .getByRole('button', { name: /Plus d’actions|Plus d’actions/ })
      .count()) === 0,
    'pas de menu sur Appareils',
  );
  ok(
    (await w(/Étape par étape/).innerText()).includes('Bouton de fin'),
    'étape par étape : pied « Bouton de fin »',
  );
  await w('Sources').getByRole('button', { name: 'Plus d’actions pour Sources' }).click();
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('menuitem', { name: 'Exporter en CSV' }).click(),
  ]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(
    /Intégration/.test(csv) && !/Lien public|embed/.test(csv) && csv.trim().split('\n').length === 5,
    'Sources › Exporter en CSV : 4 lignes',
  );
  await axe(p, 'vue d’ensemble');

  // ===== Onglet Démos =====
  await tabs.nth(1).click();
  await p.waitForSelector('.an-demos__t tbody tr');
  const head = (n) => p.locator('.an-demos__t thead th', { hasText: n });
  ok((await head('Vues').getAttribute('aria-sort')) === 'descending', 'tri par défaut : Vues décroissant');
  await head('Complétion').getByRole('button').click();
  ok((await head('Complétion').getAttribute('aria-sort')) === 'descending', 'Complétion : décroissant');
  ok(
    (await head('Complétion').evaluate((el) => getComputedStyle(el).fontWeight)) === '600',
    'en-tête trié en gras',
  );
  await head('Complétion').getByRole('button').click();
  ok((await head('Complétion').getAttribute('aria-sort')) === 'ascending', 'second clic\u00a0: croissant');
  ok((await p.locator('.an-demos__t tbody tr').count()) === 12, '12 démos');
  ok(
    (await p
      .locator('.an-demos__t tbody tr', { hasText: 'Planifier' })
      .locator('.an-demos__guide')
      .innerText()) === 'Guide\u00a0: 60\u00a0% terminé · 25\u00a0% ignoré',
    'recette 10 : ligne du guide sous le Sandbox',
  );
  ok((await p.locator('.an-demos__guide').count()) === 1, 'ligne du guide : Sandbox seulement');
  await axe(p, 'onglet Démos');
  await p.locator('.an-demos__t tbody tr').first().locator('td.num').first().click();
  await p.waitForURL(/\/demos\/[^/]+\/analytics/);
  ok(true, 'clic sur une ligne : analytics de la démo');
  await p.context().close();

  // ===== Espace sans visites : états vides =====
  const e = seed();
  e.tables.demos.forEach((d) => (d.status = 'draft'));
  const pe = await open(e);
  await pe.waitForSelector('.an-w__empty');
  const empties = pe.locator('.an-w__empty');
  const heights = await pe
    .locator('section.an-w')
    .evaluateAll((els) => els.map((x) => x.getBoundingClientRect().height));
  ok(
    (await empties.count()) >= 3 && heights.every((h) => h >= 220),
    `états vides à 220 px au moins (${heights.join(', ')})`,
  );
  // Lot F : aucune visite plus ancienne, « Élargir à 90 jours » n'apporterait rien
  await pe.waitForLoadState('networkidle');
  ok(
    (await pe.getByRole('button', { name: 'Élargir à 90 jours' }).count()) === 0,
    'aucune visite depuis 90 jours : pas de « Élargir à 90 jours »',
  );
  await pe.context().close();

  // Des visites entre 60 et 90 jours : l'élargissement est proposé
  const anciennes = async (page) => {
    await page.route('**/rest/v1/rpc/workspace_analytics', async (route) => {
      const a = route.request().postDataJSON();
      const jours = (Date.parse(a.p_to) - Date.parse(a.p_from)) / 86400_000;
      if (jours < 80) return route.fallback();
      await route.fulfill({
        json: {
          segmentVisitors: null,
          views: 12,
          visitors: 9,
          completions: 4,
          ctaClicks: 1,
          leads: 0,
          daily: [],
          sources: { direct: 12, embed: 0, link: 0 },
        },
      });
    });
    await page.reload();
  };
  const po = await open(e);
  await anciennes(po);
  await po.getByRole('button', { name: 'Élargir à 90 jours' }).first().click();
  await po.waitForTimeout(300);
  ok(
    (await po.getByRole('radio', { name: '90 j' }).getAttribute('aria-checked')) === 'true',
    'visites plus anciennes : « Élargir à 90 jours »',
  );
  await po.context().close();

  // ===== Lot F : espace sans aucune démo, un seul état vide =====
  for (const width of [1440, 390]) {
    const z = seed();
    z.tables.demos.length = 0;
    const pz = await open(z, '/analytics', width);
    const panneau = pz.locator('#an-panel-overview');
    await panneau.getByRole('heading', { name: 'Pas encore de statistiques' }).waitFor();
    await pz.waitForLoadState('networkidle');
    ok(
      (await panneau.innerText()).includes('Publiez une démo pour voir ici ses visites et ses clics.') &&
        (await pz.locator('.kpi-tab, .an-w, .an-toolbar').count()) === 0 &&
        (await pz.getByRole('button', { name: 'Élargir à 90 jours' }).count()) === 0,
      `${width} px, aucune démo : un seul état vide, sans zéros, courbe ni « Élargir »`,
    );
    ok(
      (await pz.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0,
      `${width} px, aucune démo : pas de défilement horizontal`,
    );
    await axe(pz, `aucune démo, ${width} px`);
    if (SHOTS) await pz.screenshot({ path: `${SHOTS}/lot-f-analytics-${width}.png` });
    await panneau.getByRole('link', { name: 'Voir mes démos' }).click();
    await pz.waitForURL(/#\/$/);
    ok(true, `${width} px, aucune démo : « Voir mes démos » ouvre les démos`);
    await pz.context().close();
  }

  // ===== Lecteur : 3 onglets, 3 indicateurs =====
  const v = seed();
  v.tables.members[0].role = 'viewer';
  v.role = 'viewer';
  const pv = await open(v);
  await pv.waitForSelector('.kpi-tab');
  ok((await pv.locator('.an-tabs2 [role=tab]').count()) === 3, 'lecteur : 3 onglets');
  ok((await pv.locator('.kpi-tab').count()) === 3, 'lecteur : 3 indicateurs');
  await pv.context().close();

  // ===== 390 px =====
  const pm = await open(many(), '/analytics?tab=demos', 390);
  await pm.waitForSelector('.an-demos__t tbody tr');
  ok(
    await pm.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    '390 px : pas de défilement horizontal de la page',
  );
  ok(await pm.getByRole('button', { name: /Trier par/ }).isVisible(), '390 px : menu « Trier par »');
  // Audit UX du 25/11 : les onglets défilent ; un fondu de 32 px au bord droit tant qu'il en reste
  const row = pm.locator('.an-tabs2');
  const fade = () =>
    row.evaluate((el) => ({
      more: el.hasAttribute('data-more'),
      mask: getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage,
      scrolls: el.scrollWidth > el.clientWidth + 1,
    }));
  const f0 = await fade();
  ok(
    !f0.scrolls || (f0.more && /linear-gradient/.test(f0.mask)),
    `390 px : onglets qui défilent, fondu au bord droit (${JSON.stringify(f0)})`,
  );
  if (f0.scrolls) {
    await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await pm.waitForFunction(() => !document.querySelector('.an-tabs2').hasAttribute('data-more'));
    // r109 A4 : plus de fondu à droite ; à gauche, un fondu tant que l'on a défilé
    const f1 = await fade();
    ok(
      /rgb\(0, 0, 0\)\)$/.test(f1.mask.trim()) &&
        /^linear-gradient\(to right, (transparent|rgba\(0, 0, 0, 0\))/.test(f1.mask),
      `390 px : en bout de défilement, plus de fondu à droite, fondu à gauche (${f1.mask})`,
    );
  }
  ok(
    !(await pm.locator('.an-demos__t thead th', { hasText: 'Visiteurs' }).isVisible()),
    '390 px : colonnes non triées masquées',
  );
  await pm.context().close();

  // ===== Barre de filtres : retour à la ligne (règle UX du 08/12), deux puces et la source actives =====
  const two = encodeURIComponent(
    JSON.stringify({
      c: [
        ['device', 'is', 'mobile'],
        ['country', 'is', 'FR'],
      ],
    }),
  );
  const barLayout = (page) =>
    page.evaluate(() => {
      const bar = document.querySelector('.an-toolbar');
      const [left, end] = [
        bar.querySelector(':scope > .fd-toolbar__group:first-child'),
        bar.querySelector(':scope > .fd-toolbar__group--end'),
      ];
      const items = [...left.querySelectorAll('.fd-btn')].filter(
        // Contrôles de premier niveau seulement (pas le bouton de retrait dans une puce)
        (e) => e.getClientRects().length && !e.parentElement.closest('.fd-btn'),
      );
      const boxes = items.map((e) => e.getBoundingClientRect());
      const tops = [...new Set(boxes.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
      const lr = left.getBoundingClientRect();
      const er = end.getBoundingClientRect();
      const ls = getComputedStyle(left);
      const es = getComputedStyle(end.firstElementChild);
      return {
        lines: tops.length,
        lineGap:
          tops.length > 1
            ? Math.round(
                tops[1] -
                  Math.max(...boxes.filter((r) => Math.round(r.top) === tops[0]).map((r) => r.bottom)),
              )
            : null,
        leftGap: [ls.columnGap, ls.rowGap],
        endGap: es.columnGap,
        endTop: Math.round(er.top) === Math.round(lr.top),
        endOneLine: [...end.querySelectorAll('.fd-btn, .fd-segmented')].every(
          (e) => Math.abs(e.getBoundingClientRect().top - er.top) < 2,
        ),
        apart: Math.max(...boxes.map((r) => r.right)) <= er.left,
        scroll: document.documentElement.scrollWidth > innerWidth,
      };
    });
  for (const w of [1440, 1280]) {
    const pb = await open(seed(), `/analytics?tab=segments&f=${two}`, w);
    await pb.locator('.an-toolbar').waitFor();
    await pb.getByRole('button', { name: /^Source/ }).click();
    await pb.getByRole('menuitem', { name: 'Intégration' }).click();
    await pb.getByRole('heading', { name: 'Nouveau segment' }).waitFor();
    await pb.waitForTimeout(400);
    const m = await barLayout(pb);
    ok(
      m.endTop &&
        m.endOneLine &&
        m.apart &&
        !m.scroll &&
        m.leftGap.join() === '8px,8px' &&
        m.endGap === '8px' &&
        (m.lines === 1 || m.lineGap === 8),
      `${w} px · Segments, deux puces : période et « Exporter » sur la première ligne, filtres à la ligne dans leur groupe, 8 px (${JSON.stringify(m)})`,
    );
    if (SHOTS) {
      await pb.evaluate(() => window.scrollTo(0, 0));
      const bar = await pb.locator('.an-toolbar').boundingBox();
      await pb.screenshot({
        path: `${SHOTS}/barre-filtres-segments-${w}.png`,
        clip: { x: 0, y: 0, width: w, height: Math.ceil(bar.y + bar.height + 120) },
      });
    }
    // Même règle sur un autre onglet
    await pb.goto(`${APP}/#/analytics?tab=overview&f=${two}`);
    await pb.locator('.an-toolbar').waitFor();
    await pb.waitForTimeout(800);
    const o = await barLayout(pb);
    ok(
      o.endTop &&
        o.endOneLine &&
        o.apart &&
        !o.scroll &&
        o.leftGap.join() === '8px,8px' &&
        (o.lines === 1 || o.lineGap === 8),
      `${w} px · Vue d’ensemble, deux puces : même règle (${JSON.stringify(o)})`,
    );
    await pb.context().close();
  }

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' / ')}` : ''}`);
  // ===== r109 B4 (Z1-08, Z1-09) : courbe lisible, valeur du jour ; tuile Leads =====
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({
      viewport: { width, height: 900 },
      locale: 'fr-FR',
      hasTouch: width < 768,
      isMobile: width < 768,
    });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    // Une seule démo publiée : 7 leads contre 6, l'évolution est un écart (« +1 vs 6 ») comme dans le constat Z1-09
    const one = seed();
    let kept = false;
    for (const d of one.tables.demos)
      if (d.status === 'published') {
        if (kept) d.status = 'draft';
        kept = true;
      }
    await install(pg, one);
    await pg.goto(`${APP}/#/analytics`);
    await pg.waitForSelector('.kpi-chart__plot');
    const axis = (await pg.locator('.kpi-chart__axis span').allInnerTexts()).map((x) => x.trim());
    const top = Number((axis[0] ?? '').replace(/\D/g, ''));
    ok(
      axis.length === 2 && axis[1] === '0' && top >= 10 && top % 10 === 0,
      `${width} px : repères 0 et maximum arrondi à la dizaine (${axis.join(' / ')})`,
    );
    const dash = await pg
      .locator('.kpi-chart__grid--max')
      .evaluate((e) => getComputedStyle(e).strokeDasharray);
    ok(dash !== 'none' && dash !== '', `${width} px : filet pointillé sur le maximum (${dash})`);
    const plot = pg.locator('.kpi-chart__plot');
    const tip = pg.locator('.kpi-chart__tip');
    // Le jour montré est l'un des 31 derniers, écrit comme partout (année seulement si elle est passée)
    const jours = Array.from({ length: 31 }, (_, i) => jour(new Date(Date.now() - i * 86400_000)));
    const estUnJour = (texte) => {
      const [j, vues] = texte.split(' · ');
      return jours.includes(j) && /^\d[\d\s]* vues?$/.test(vues ?? '');
    };
    if (width < 768) {
      // Au toucher : la bulle du jour et son point
      await plot.tap({ position: { x: 40, y: 60 } });
    } else {
      await plot.hover({ position: { x: 200, y: 100 } });
    }
    await tip.waitFor({ timeout: 3000 }).catch(() => {});
    const tipText = ((await tip.count()) ? await tip.innerText() : '').replace(/[\u202f\u00a0]/g, ' ');
    ok(
      estUnJour(tipText) && (await pg.locator('.kpi-chart__dot').count()) === 1,
      `${width} px : ${width < 768 ? 'au toucher' : 'au survol'}, bulle « jour · vues » et point (${tipText})`,
    );
    if (width >= 768) {
      // Au clavier : flèches gauche et droite, annonce polie, Échap
      await pg.mouse.move(0, 0);
      await plot.focus();
      await pg.keyboard.press('Home');
      const first = await tip.innerText();
      await pg.keyboard.press('ArrowRight');
      const second = await tip.innerText();
      const live = await pg.locator('.kpi-chart__fig [aria-live="polite"]').innerText();
      ok(first !== second && live === second, `clavier : flèches, valeur annoncée (${first} → ${second})`);
      await pg.keyboard.press('Escape');
      ok((await tip.count()) === 0, 'clavier : Échap masque la bulle');
    }
    // Z1-09 : la tuile Leads dit « vs 30 j préc. » (jamais « vs 6 » seul) à toutes les largeurs
    const leads = pg.locator('.kpi-tab').filter({ hasText: 'Leads' });
    // Texte visible seulement (la phrase des lecteurs d'écran est à part)
    const vis = (
      await leads.locator('.kpi-trend').evaluate((e) =>
        [...e.querySelectorAll('[aria-hidden="true"]')]
          .filter((x) => getComputedStyle(x).display !== 'none')
          .map((x) => x.textContent)
          .join(''),
      )
    )
      .replace(/[\u202f\u00a0]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    ok(/^\+1 vs 30 j préc\.$/.test(vis), `${width} px : tuile Leads « +1 vs 30 j préc. » (${vis})`);
    ok(
      /vs 6/.test((await leads.locator('.kpi-trend').getAttribute('title')) ?? ''),
      `${width} px : tuile Leads, le détail « vs 6 » au survol`,
    );
    await ctx.close();
  }

  await b.close();
})();
