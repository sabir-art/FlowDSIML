/**
 * Test e2e A8 (L20-02) : plan du Sandbox dans l'éditeur (cartes, liens, « Départ », « À relier »,
 * alerte, plan décrit et liste équivalente, réglages, pages clés). Données fictives (faux Supabase).
 * Usage : SHOTS_DIR=… [THEME=dark] node e2e/html-sandbox.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ID = (n) => `0b5c1f0e-0000-4000-8000-0000000000f${n}`;
const U = 'https://logiciel.acme.example';
const pages = [
  {
    n: 1,
    title: 'Tableau de bord',
    url: `${U}/`,
    links: [
      ['#menu > a:nth-of-type(2)', `${U}/usagers`],
      ['#menu > a:nth-of-type(3)', `${U}/agenda`],
    ],
  },
  {
    n: 2,
    title: 'Liste des usagers',
    url: `${U}/usagers`,
    links: [['#menu > a:nth-of-type(1)', `${U}/`]],
    ops: [{ id: 'l1', sel: 'tr:nth-of-type(1) > td > a', op: 'link', value: ID(4), scope: 'step' }],
  },
  { n: 3, title: 'Agenda', url: `${U}/agenda`, links: [['#menu > a:nth-of-type(1)', `${U}/`]] },
  {
    n: 4,
    title: 'Fiche usager',
    url: `${U}/usagers/42`,
    links: [['#menu > a:nth-of-type(2)', `${U}/usagers`]],
  },
  { n: 5, title: 'Paramètres', url: `${U}/parametres`, links: [] },
];

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
  });
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  const demo = state.tables.demos.find((d) => d.id === DEMO);
  demo.title = 'Logiciel métier';
  demo.kind = 'sandbox';
  demo.sandbox = { start: ID(1), autoLink: true, unlinked: 'toast', guide: false, keyPages: [] };
  state.htmlPages = {};
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO);
  for (const pg of pages) {
    const path = `${ws}/${DEMO}/${ID(pg.n)}.html`;
    state.htmlPages[path] =
      `<!doctype html><html><body><nav id="menu"><a href="${U}/">Accueil</a><a href="${U}/usagers">Usagers</a><a href="${U}/agenda">Agenda</a></nav><h1>${pg.title}</h1></body></html>`;
    state.tables.steps.push({
      ...base,
      id: ID(pg.n),
      position: pg.n - 1,
      kind: 'html',
      title: pg.title,
      image_path: null,
      html_path: path,
      html_ops: pg.ops ?? [],
      html_meta: {
        title: pg.title,
        url: pg.url,
        viewport: { w: 1280, h: 720 },
        links: pg.links.map(([sel, href]) => ({ sel, href })),
      },
    });
  }
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
  const view = p.getByRole('radiogroup', { name: 'Affichage du canevas' });
  ok((await view.count()) === 1, 'bascule Page / Plan (démo Sandbox)');
  await view.getByRole('radio', { name: 'Plan' }).click();
  const map = p.getByRole('img', { name: /^Plan du sandbox/ });
  await map.waitFor();
  const label = (await map.getAttribute('aria-label')) ?? '';
  ok(
    /Tableau de bord mène à Liste des usagers et Agenda/.test(label),
    'plan décrit : liens de la page de départ',
  );
  ok(/Liste des usagers mène à .*Fiche usager/.test(label), 'plan décrit : lien « Lier à une étape »');
  ok(/Paramètres n’est reliée à aucune page/.test(label), 'plan décrit : page orpheline');
  ok((await p.locator('.sbnode').count()) === 5, 'une carte par page');
  ok((await p.locator('.sbnode.start').innerText()).includes('Départ'), 'badge « Départ »');
  ok((await p.locator('.sbnode.warn').innerText()).includes('À relier'), 'badge « À relier »');
  ok((await p.locator('.sbmap svg g path').count()) === 3, 'un seul tracé par paire de pages (3 paires)');
  ok(
    (await p.locator('.sbmap svg g path[marker-start]').count()) === 3,
    'liens dans les deux sens : flèche à chaque bout',
  );
  // Aucun tracé ne passe sous une carte (échantillonnage des segments)
  ok(
    await p.evaluate(() => {
      const cards = [...document.querySelectorAll('.sbnode')].map((c) => c.getBoundingClientRect());
      return [...document.querySelectorAll('.sbmap svg g path')].every((path) => {
        const len = path.getTotalLength();
        const m = path.getScreenCTM();
        for (let i = 3; i < len - 3; i += 4) {
          const pt = path.getPointAtLength(i).matrixTransform(m);
          if (
            cards.some(
              (r) => pt.x > r.left + 1 && pt.x < r.right - 1 && pt.y > r.top + 1 && pt.y < r.bottom - 1,
            )
          )
            return false;
        }
        return true;
      });
    }),
    'aucun tracé sous une carte',
  );
  ok(
    await p.evaluate(() => {
      // Le plan défile dans sa zone quand il dépasse (RGAA 7.3) : la marge se mesure au bord du plan
      const map = document.querySelector('.sbmap').getBoundingClientRect();
      const scroll = document.querySelector('.sb-scroll');
      const fits =
        scroll.scrollWidth <= scroll.clientWidth || getComputedStyle(scroll).overflowX !== 'visible';
      return (
        fits &&
        [...document.querySelectorAll('.sbnode')].every(
          (c) => c.getBoundingClientRect().right <= map.right - 4,
        )
      );
    }),
    'aucune carte ne touche le bord du plan (zone défilante si le plan dépasse)',
  );
  // A8 : le guide optionnel n'est plus « Bientôt » : interrupteur actif, désactivé par défaut
  ok(
    !(await p.locator('#sb-guide').isDisabled()) && !(await p.locator('#sb-guide').isChecked()),
    'guide optionnel : interrupteur actif, désactivé par défaut',
  );
  ok(
    (await p.getByRole('alert').filter({ hasText: 'n’est reliée à aucune page' }).innerText()).includes(
      'Paramètres',
    ),
    'alerte : page orpheline',
  );
  ok((await p.getByText('5 pages HTML liées').count()) === 1, 'sous-titre : nombre de pages');
  // Pages clés par défaut : toutes les pages reliées
  ok(
    (await p.getByRole('checkbox', { name: 'Paramètres', exact: true }).isChecked()) === false,
    'pages clés : orpheline exclue par défaut',
  );
  ok((await p.getByText('Complétion : a vu les 4 pages clés').count()) === 1, 'complétion : 4 pages clés');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/l20-02-sandbox${sfx}.png`, fullPage: true });
  // Seconde capture : réglages, pages clés et liste équivalente du plan
  if (SHOTS) {
    await p.locator('#sb-list-h').evaluate((el) => {
      let q = el.parentElement;
      while (q && q.scrollHeight <= q.clientHeight) q = q.parentElement;
      if (q) q.scrollTop += el.getBoundingClientRect().top - q.getBoundingClientRect().top - 420;
    });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${SHOTS}/l20-02-reglages${sfx}.png` });
  }

  // Réglages enregistrés
  await pick(p.getByLabel('Clic sur un élément non relié'), 'highlight');
  await p.getByRole('checkbox', { name: 'Agenda', exact: true }).uncheck();
  await pick(p.getByLabel('Page de départ'), ID(2));
  await p.waitForTimeout(1400);
  ok(demo.sandbox.unlinked === 'highlight', 'clic non relié : mise en évidence');
  ok(demo.sandbox.keyPages.length === 3 && !demo.sandbox.keyPages.includes(ID(3)), 'pages clés choisies');
  ok(demo.sandbox.start === ID(2), 'page de départ changée');
  await p.getByLabel('Lier automatiquement les liens identiques').uncheck();
  await p.waitForTimeout(1400);
  ok(demo.sandbox.autoLink === false, 'liaison automatique désactivée');
  ok((await p.locator('.sbnode.warn').count()) >= 3, 'sans liaison automatique : plus de pages à relier');
  ok(
    (await p.getByLabel('Guide optionnel', { exact: true }).isEnabled()) &&
      !(await p.locator('.sb-settings').innerText()).includes('Ajouter un guide optionnel'),
    'guide optionnel : « Guide optionnel », sans « Bientôt »',
  );
  ok(
    (await p.getByRole('button', { name: /Ajouter une page/ }).count()) === 0,
    'ajouter une page : absent (r113)',
  );
  // Liste équivalente : ouvrir une page au clavier
  await p.getByRole('button', { name: 'Ouvrir la page Fiche usager' }).focus();
  await p.keyboard.press('Enter');
  await p.frameLocator('.html-stage iframe').locator('h1', { hasText: 'Fiche usager' }).waitFor();
  ok(true, 'liste équivalente : page ouverte au clavier');
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
