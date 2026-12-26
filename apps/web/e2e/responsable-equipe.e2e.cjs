/**
 * Passage « responsable d'équipe » (docs/ux/audit/passage-responsable-equipe-2026-12-26). Données fictives.
 *  RE-01 : Apprenants à 390 px, une carte par apprenant : statut visible, rien ne défile de côté, tri par menu.
 *  RE-02 : commentaires ouverts sur la carte et la ligne de la démo, filtre, clic vers le premier dans l'éditeur.
 *  RE-04 : rechercher un e-mail dans les Leads de l'espace ; RE-05 : « Exporter » dit combien de lignes.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/responsable-equipe.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { learnersFixture } = require('./learners-data.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const { demosPretes } = require('./_demos.cjs');
const fs = require('node:fs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const plat = (x) =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (width) => {
    const s = seed();
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    return { p, s };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/equipe-${nom}${sfx}.png` });
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)})`,
    );
  };

  // ───────────────────────── RE-01 ─────────────────────────
  {
    const { p, s } = await ouvre(390);
    const f = learnersFixture();
    s.learners = f.progress;
    s.learnerDetail = f.detail;
    await p.goto(`${APP}/#/learners`);
    const cartes = p.locator('.l13-table tbody tr');
    await cartes.first().waitFor();
    const mesure = await p.evaluate(() => {
      const zone = document.querySelector('.l13-table').closest('[data-scroll-x]');
      const cache = [
        ...document.querySelectorAll('.l13-table tbody :is(.st-badge, .l13-name, .menu button, input)'),
      ]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width === 0 || r.left < 0 || r.right > innerWidth).length;
      return {
        page: document.documentElement.scrollWidth,
        defile: zone.scrollWidth - zone.clientWidth,
        cache,
      };
    });
    ok(
      mesure.page === 390 && mesure.defile === 0,
      `RE-01 : rien ne défile de côté (${JSON.stringify(mesure)})`,
    );
    ok(mesure.cache === 0, 'RE-01 : nom, statut, menu et case visibles sur chaque carte');
    await p.locator('.l13-sort').scrollIntoViewIfNeeded();
    await axe(p, 'RE-01, cartes');
    await p.locator('.l13-sort').getByRole('button').click();
    await p.getByRole('menuitem', { name: 'Apprenant' }).click();
    let noms = [];
    const triees = await jusqua(async () => {
      noms = await p.locator('.l13-name').allTextContents();
      return noms.join() === [...noms].sort((x, y) => x.localeCompare(y, 'fr')).join();
    });
    ok(triees, `RE-01 : « Trier par » remplace les en-têtes du tableau (${noms})`);
    await cartes.first().getByRole('checkbox').check();
    ok(await p.locator('.l13-sel').isVisible(), 'RE-01 : la case garde les actions groupées');
    await p.locator('.l13-sort').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await photo(p, 'apprenants-390');
    await p.context().close();
  }

  // ───────────────────────── RE-02 ─────────────────────────
  for (const width of [1440, 390]) {
    const { p, s } = await ouvre(width);
    const t = s.tables;
    const demo = t.demos[0];
    const etapes = t.steps.filter((x) => x.demo_id === demo.id).sort((x, y) => x.position - y.position);
    const com = (n, step, extra = {}) => ({
      id: `0b5c1f0e-0000-4000-8000-0000000000c${n}`,
      step_id: step.id,
      demo_id: demo.id,
      workspace_id: demo.workspace_id,
      author_id: 'u-bob',
      body: `Commentaire fictif ${n}`,
      created_at: `2026-12-2${n}T09:00:00Z`,
      updated_at: `2026-12-2${n}T09:00:00Z`,
      resolved_at: null,
      resolved_by: null,
      ...extra,
    });
    // Le plus ancien est sur l'étape 2 : le premier est celui de la première étape
    t.step_comments = [
      com(1, etapes[1]),
      com(2, etapes[0]),
      com(3, etapes[1]),
      com(4, etapes[0], { resolved_at: '2026-12-25T09:00:00Z' }),
    ];
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    const pastille = p.locator('.demo-com');
    await pastille.waitFor();
    ok(
      (await pastille.count()) === 1 &&
        plat(await pastille.innerText()) === '3' &&
        plat(await pastille.getAttribute('aria-label')) === `3 commentaires ouverts sur ${demo.title}`,
      `RE-02, ${width} px : « 3 » sur la seule démo commentée (résolu non compté)`,
    );
    const z = await pastille.boundingBox();
    ok(z.height >= 24 && z.width >= 24, `RE-02, ${width} px : cible de 24 px au moins`);
    await axe(p, `RE-02, page Démos ${width} px`);
    await photo(p, `commentaires-${width}`);
    if (width === 1440) {
      const cartes = await p.locator('.demo-card').count();
      const barre = await p.locator('.list-toolbar').evaluate((e) => e.getBoundingClientRect().height);
      ok(barre <= 44, `RE-02 : la barre de filtres reste sur une ligne (${barre} px)`);
      await p.getByRole('button', { name: /^Commentaires/ }).click();
      await p.getByRole('menuitemradio', { name: 'Avec commentaires ouverts' }).click();
      await jusqua(async () => (await p.locator('.demo-card').count()) === 1);
      ok(
        cartes > 1 && (await p.locator('.demo-card').count()) === 1 && (await pastille.count()) === 1,
        'RE-02 : le filtre « Avec commentaires ouverts » ne garde que cette démo',
      );
      await photo(p, 'commentaires-filtre');
      await p.getByRole('radio', { name: 'Liste' }).click();
      await p.locator('.demo-table .demo-com').waitFor();
      ok(true, 'RE-02 : la pastille est aussi sur la ligne de la liste');
      await photo(p, 'commentaires-liste');
      await p.getByRole('radio', { name: 'Grille' }).click();
      await p.locator('.demo-card .demo-com').waitFor();
    }
    await pastille.click();
    await p.waitForURL(/\/demos\/[^/]+\/edit/);
    const premier = p.locator('[data-comment="0b5c1f0e-0000-4000-8000-0000000000c2"]');
    await premier.waitFor();
    ok(
      /Commentaire fictif 2/.test(await premier.innerText()),
      `RE-02, ${width} px : le clic ouvre l’éditeur sur le premier commentaire ouvert`,
    );
    // L'auteur fictif n'est pas membre de l'espace : personne retirée, dont le compte existe toujours
    ok(
      (await jusqua(
        async () => (await premier.locator('.cm-meta strong').innerText()) === 'Ancien membre',
      )) && (await premier.locator('.cm-avatar--former').innerText()) === 'AM',
      `RE-02, ${width} px : auteur parti de l’espace, « Ancien membre » et initiales grises`,
    );
    await photo(p, `commentaires-editeur-${width}`);
    if (width === 390) await axe(p, 'commentaires à 390 px, ancien membre');
    // Tous résolus : plus de pastille ni de filtre
    for (const c of t.step_comments) c.resolved_at = '2026-12-26T09:00:00Z';
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    await p.waitForTimeout(400);
    ok(
      (await pastille.count()) === 0 &&
        (await p.getByRole('button', { name: /^Commentaires/ }).count()) === 0,
      `RE-02, ${width} px : aucun commentaire ouvert, rien`,
    );
    await p.context().close();
  }

  // ───────────────────────── RE-04 et RE-05 ─────────────────────────
  {
    const { p, s } = await ouvre(1440);
    const base = s.tables.leads[0];
    s.tables.leads = ['lea.exemple@mission.example', 'sam.essai@autre.example', 'lea.test@autre.example'].map(
      (email, i) => ({ ...base, id: `lead-${i}`, email }),
    );
    await p.goto(`${APP}/#/analytics?tab=leads`);
    const lignes = p.locator('#an-panel-leads tbody tr');
    await lignes.first().waitFor();
    const champ = p.getByPlaceholder('Rechercher un e');
    const [c, f] = [
      await champ.boundingBox(),
      await p.getByRole('button', { name: /^Démo\s*:/ }).boundingBox(),
    ];
    ok(c.x + c.width <= f.x, 'RE-04 : le champ est à gauche des filtres');
    await champ.fill('LEA');
    ok(
      await jusqua(async () => (await lignes.count()) === 2),
      'RE-04 : deux adresses trouvées, majuscules ignorées',
    );
    await axe(p, 'RE-04, onglet Leads');
    await photo(p, 'leads-recherche');
    const attente = p.waitForEvent('download');
    await p.getByRole('button', { name: /^Exporter/ }).click();
    const csv = fs.readFileSync(await (await attente).path(), 'utf8');
    await p.locator('.toast', { hasText: 'leads exportés' }).waitFor();
    ok(
      plat(await p.locator('.toast').innerText()).includes('2 leads exportés') &&
        csv.includes('lea.exemple@') &&
        !csv.includes('sam.essai@'),
      'RE-05 : « 2 leads exportés », le fichier suit la recherche',
    );
    await champ.fill('personne');
    await p
      .getByText(/personne/)
      .first()
      .waitFor();
    ok(
      await jusqua(async () => (await lignes.count()) === 0),
      'RE-04 : recherche sans résultat, le champ reste',
    );
    ok(await champ.isVisible(), 'RE-04 : le champ reste visible');
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
