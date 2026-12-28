/**
 * Test e2e A8 (L20-03) : Demo Center. Page publique (lecteur) : bouton « Nous contacter », héros,
 * recherche, filtres par étiquette, sections, cartes sans durée, aucune progression, mention
 * d'accessibilité « non conforme ». Réglages (app) : type de centre, héros, bouton.
 * Données fictives. Usage : SHOTS_DIR=… [THEME=dark] node e2e/demo-center.e2e.cjs
 */
const { jusqua } = require('./_calme.cjs');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const D = (n) => `0b5c1f0e-0000-4000-8000-0000000001d${n}`;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const fixture = (center = {}) => ({
  status: 'ok',
  title: '',
  workspace: 'Acme',
  center: {
    title: '',
    intro: '',
    brand: '#A3195B',
    accent: '#95C11F',
    style: 'workspace',
    logoPath: null,
    help: '',
    a11y: 'non_evalue',
    a11yUrl: '',
    privacyUrl: 'https://www.acme.example/confidentialite',
    indexable: false,
    workspace: 'Acme',
    kind: 'demo',
    heroTitle: '',
    heroSubtitle: '',
    cta: { label: 'Nous contacter', url: 'https://www.acme.example/contact' },
    ...center,
  },
  visitor: null,
  paths: [],
  demos: [
    {
      demoId: D(1),
      title: 'Créer une fiche usager',
      kind: 'guided',
      steps: 6,
      section: 'Logiciel métier',
      tags: [{ name: 'Usagers', color: 'blue' }],
      cover: null,
    },
    {
      demoId: D(2),
      title: 'Planifier un rendez-vous',
      kind: 'guided',
      steps: 1,
      section: 'Logiciel métier',
      tags: [{ name: 'Agenda', color: 'orange' }],
      cover: null,
    },
    {
      demoId: D(3),
      title: 'Explorer librement',
      kind: 'sandbox',
      steps: 5,
      section: 'Logiciel métier',
      tags: [{ name: 'Sandbox', color: 'plum' }],
      cover: null,
    },
    {
      demoId: D(4),
      title: 'Statistiques mensuelles',
      kind: 'guided',
      steps: 4,
      section: null,
      tags: [
        { name: 'Nouveautés', color: 'green' },
        { name: 'Pilotage et statistiques', color: 'orange' },
        { name: 'Direction', color: 'plum' },
        { name: 'Régional', color: 'blue' },
      ],
      cover: null,
    },
  ],
});

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  async function hub(viewport, center) {
    const p = await (await themedContext(b, { viewport, locale: 'fr-FR' })).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-center', (r) =>
      r.request().method() === 'OPTIONS'
        ? r.fulfill({ status: 204, headers: cors })
        : r.fulfill({
            contentType: 'application/json',
            headers: cors,
            body: JSON.stringify(fixture(center)),
          }),
    );
    await p.goto(`${PLAYER}/#/c/demos-acme`);
    await p.locator('h1').waitFor();
    return p;
  }

  // ===== Page publique =====
  const p = await hub({ width: 1440, height: 900 });
  ok((await p.locator('h1').innerText()) === 'Découvrez nos outils', 'héros : titre par défaut');
  ok(
    (await p.getByText('Des démos interactives, sans inscription.').count()) === 1,
    'héros : sous-titre par défaut',
  );
  const cta = p.getByRole('link', { name: 'Nous contacter' });
  ok(
    (await cta.getAttribute('href')) === 'https://www.acme.example/contact',
    'bouton « Nous contacter » (lien)',
  );
  ok((await p.locator('header').innerText()).includes('Acme'), 'nom du centre : celui du workspace');
  ok((await p.getByText('Démo guidée · 6 étapes').count()) === 1, 'carte : « Démo guidée · n étapes »');
  ok((await p.getByText('Démo guidée · 1 étape').count()) === 1, 'carte : singulier');
  ok((await p.getByText('Sandbox · 5 pages').count()) === 1, 'carte : « Sandbox · n pages »');
  ok(!/\d\s?min\b|minute/.test(await p.locator('main').innerText()), 'aucune durée affichée');
  ok(
    (await p.getByRole('complementary', { name: 'Ma progression' }).count()) === 0 &&
      (await p.getByText('Retrouvez votre progression').count()) === 0,
    'pas de progression ni de compte',
  );
  ok((await p.getByRole('heading', { name: /Logiciel métier/ }).count()) === 1, 'section par dossier');
  ok(
    (await p.getByRole('heading', { name: /Autres démos/ }).count()) === 1,
    'démos sans dossier : « Autres démos »',
  );
  ok(
    (await p.locator('.ctr-foot').innerText())
      .replace(/[\u00a0\u202f]/g, ' ')
      .includes('Accessibilité : non conforme'),
    'accessibilité « non conforme » par défaut',
  );
  ok((await p.locator('a.fc').first().getAttribute('href')) === `#/d/${D(1)}`, 'carte : lien vers la démo');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/l20-03-demo-center${sfx}.png`, fullPage: true });
  // Filtres par étiquette et recherche
  await p
    .getByRole('group', { name: 'Filtrer par catégorie' })
    .getByRole('button', { name: /Sandbox/ })
    .click();
  await p.waitForTimeout(200);
  ok((await p.locator('a.fc').count()) === 1, 'filtre par étiquette');
  await p
    .getByRole('group', { name: 'Filtrer par catégorie' })
    .getByRole('button', { name: /Toutes/ })
    .click();
  await p.getByRole('searchbox', { name: 'Rechercher une démo' }).fill('rendez');
  await p.waitForTimeout(500);
  ok((await p.locator('a.fc').count()) === 1 && (await p.getByText('1 démo').count()) >= 1, 'recherche');
  // Héros personnalisé, mobile
  const m = await hub(
    { width: 390, height: 844 },
    { heroTitle: 'Démos d’Acme', heroSubtitle: 'Choisissez un outil.' },
  );
  ok((await m.locator('h1').innerText()) === 'Démos d’Acme', 'héros : titre réglé');
  ok(
    await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    '390 px : sans défilement horizontal',
  );
  // AP-02 : étiquettes sur une ligne, sous le titre : celles qui tiennent en entier puis « +n »
  const etiquettes = (p) =>
    p.locator('a.fc', { hasText: 'Statistiques mensuelles' }).evaluate((f) => {
      const vues = [...f.querySelectorAll('.tgs > *')].filter((x) => x.getClientRects().length);
      const r = (s) => f.querySelector(s).getBoundingClientRect();
      return {
        textes: vues.map((x) => (x.matches('.fc-plus') ? x.firstElementChild : x).textContent),
        cachees: f.querySelector('.fc-plus .sr-only')?.textContent ?? '',
        infobulle: f.querySelector('.fc-plus')?.title ?? '',
        points: vues.every((x) => x.scrollWidth <= x.clientWidth),
        lignes: new Set(vues.map((x) => Math.round(x.getBoundingClientRect().top))).size,
        place: r('h3').bottom <= r('.tgs').top && r('.tgs').bottom <= r('.meta').top,
        dedans: r('.tgs').right <= f.getBoundingClientRect().right,
      };
    });
  const tel = await etiquettes(m);
  ok(
    tel.textes.join('|') === 'Nouveautés|+3' && tel.lignes === 1 && tel.points && tel.place && tel.dedans,
    `AP-02 : 390 px, les étiquettes entières qui tiennent puis « +3 », sur une ligne sous le titre (${JSON.stringify(tel)})`,
  );
  await m.setViewportSize({ width: 640, height: 844 });
  await jusqua(async () => !(await etiquettes(m)).textes.some((x) => x.startsWith('+')));
  ok((await etiquettes(m)).textes.length === 4, 'AP-02 : 640 px, toutes les étiquettes, sans « +n »');
  // 560 px : 2 étiquettes tiennent avec 50 px de reste, la 3e manque de près de 40 px (à 599 px, 1 px décidait)
  await m.setViewportSize({ width: 560, height: 844 });
  await jusqua(async () => (await etiquettes(m)).textes.some((x) => x.startsWith('+')));
  const large = await etiquettes(m);
  ok(
    large.textes.join('|') === 'Nouveautés|Pilotage et statistiques|+2' && large.lignes === 1 && large.points,
    `AP-02 : 560 px, plus de place, plus d’étiquettes entières (${JSON.stringify(large.textes)})`,
  );
  // 599 px, juste sous le seuil : le nombre dépend de la police à 1 px près, la règle non
  const TOUTES = ['Nouveautés', 'Pilotage et statistiques', 'Direction', 'Régional'];
  await m.setViewportSize({ width: 599, height: 844 });
  await m.waitForFunction(() => innerWidth === 599);
  await jusqua(async () => (await etiquettes(m)).textes.length >= 3);
  const seuil = await etiquettes(m);
  const vues = seuil.textes.filter((x) => !x.startsWith('+'));
  const plus = Number(seuil.textes.find((x) => x.startsWith('+')) ?? 0);
  const reste = TOUTES.slice(vues.length).join(', ');
  ok(
    vues.length >= 2 &&
      vues.join() === TOUTES.slice(0, vues.length).join() &&
      vues.length + plus === TOUTES.length &&
      seuil.lignes === 1 &&
      seuil.points &&
      seuil.dedans,
    `AP-02 : 599 px, étiquettes entières et « +n » font le total, rien de coupé ni qui déborde (${JSON.stringify(seuil)})`,
  );
  ok(
    seuil.cachees === reste && seuil.infobulle === reste && tel.cachees === TOUTES.slice(1).join(', '),
    `AP-02 : les étiquettes cachées se lisent au survol et au lecteur d’écran (${seuil.cachees} ; à 390 px : ${tel.cachees})`,
  );
  await m.setViewportSize({ width: 390, height: 844 });
  await jusqua(async () => (await etiquettes(m)).textes.length === 2);
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/l20-03-demo-center-mobile${sfx}.png`, fullPage: true });

  // ===== Réglages =====
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const a = await ctx.newPage();
  a.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  seedCenterTables(s);
  await install(a, s);
  await a.goto(`${APP}/#/center`);
  const kinds = a.getByRole('radiogroup', { name: 'Type de centre' });
  await kinds.waitFor();
  // CHOIX-01 (règle « texte seul ») : carte choisie en fond teinté, coche de fin de 16 px, sans contour principal
  const choix = () =>
    a.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const rgb = (v) => {
        probe.style.color = v;
        return getComputedStyle(probe).color;
      };
      const out = [...document.querySelectorAll('.kind14')].map((c) => {
        const cs = getComputedStyle(c);
        const input = c.querySelector('input');
        const check = c.querySelector('.kind14__check');
        const cb = check?.getBoundingClientRect();
        const tb = c.querySelector('b').getBoundingClientRect();
        return {
          on: input.checked,
          bg: cs.backgroundColor,
          primaryLine: cs.boxShadow.includes(rgb('var(--fd-color-primary)')),
          // r121 (T5) : contour de 2 px couleur du texte sur la carte choisie
          textLine:
            /inset/.test(cs.boxShadow) &&
            cs.boxShadow.includes(rgb('var(--fd-color-text)')) &&
            /2px/.test(cs.boxShadow),
          check: cb
            ? { w: Math.round(cb.width), h: Math.round(cb.height), right: cb.left >= tb.right }
            : null,
          checkColor: check ? getComputedStyle(check).color : null,
          left: Math.round(tb.left - c.getBoundingClientRect().left),
          radio:
            getComputedStyle(input).opacity === '0' &&
            input.getBoundingClientRect().width >= c.getBoundingClientRect().width - 1,
        };
      });
      const want = rgb('var(--fd-color-surface)');
      const primary = rgb('var(--fd-color-primary)');
      probe.remove();
      return { cards: out, want, primary };
    });
  const choixOk = (m, i) =>
    m.cards.length === 2 &&
    m.cards.every((c, k) => c.on === (k === i) && c.radio && !c.primaryLine) &&
    m.cards[i].bg === m.want &&
    m.cards[i].textLine &&
    !m.cards[1 - i].textLine &&
    m.cards[i].check?.w === 16 &&
    m.cards[i].check?.h === 16 &&
    m.cards[i].check.right &&
    m.cards[i].checkColor === m.primary &&
    m.cards[1 - i].check === null &&
    m.cards[0].left === m.cards[1].left;
  let m0 = await choix();
  ok(
    choixOk(m0, 0),
    `CHOIX-01 et r121 (T5) : « Centre de formation » choisi, contour de 2 px couleur du texte, fond surface, coche de fin de 16 px, sans contour principal, titres alignés (${JSON.stringify(m0)})`,
  );
  // Clavier : le bouton radio garde les flèches
  await kinds.getByRole('radio', { name: /Centre de formation/ }).focus();
  await a.keyboard.press('ArrowRight');
  await a.waitForTimeout(300);
  // Focus au clavier : anneau de 2 px sur la carte (c'est le focus, pas un contour de sélection)
  const ring = await a.evaluate(() => {
    const c = document.activeElement?.closest('.kind14');
    return !!c && /inset/.test(getComputedStyle(c).boxShadow) && c.querySelector('input').checked;
  });
  ok(ring, 'CHOIX-01 : focus au clavier visible sur la carte choisie (anneau de 2 px)');
  await a.evaluate(() => document.activeElement?.blur());
  m0 = await choix();
  ok(
    choixOk(m0, 1),
    `CHOIX-01 : flèche droite, « Catalogue de démos » choisi, coche et fond suivent (${JSON.stringify(m0)})`,
  );
  if (SHOTS) {
    await a
      .locator('section[aria-labelledby="c-kind"]')
      .screenshot({ path: `${SHOTS}/centre-type${sfx}.png` });
    await a.setViewportSize({ width: 390, height: 900 });
    await a.waitForTimeout(300);
    await a
      .locator('section[aria-labelledby="c-kind"]')
      .screenshot({ path: `${SHOTS}/centre-type-390${sfx}.png` });
    await a.setViewportSize({ width: 1440, height: 900 });
  }
  await kinds.getByRole('radio', { name: /Centre de formation/ }).check();
  await a.waitForTimeout(1300);
  ok(
    (await a.getByRole('heading', { name: 'Sections', exact: true }).count()) === 1,
    'centre de formation : carte « Sections » (lot 2, F4 §3)',
  );
  await kinds.getByRole('radio', { name: /Catalogue de démos/ }).check();
  await a.waitForTimeout(1300);
  const row = () => s.tables.training_centers[0];
  ok(row().draft.kind === 'demo', 'type de centre enregistré');
  ok((await a.locator('#c-vis').count()) === 0, 'Catalogue de démos : formations masquées');
  ok(
    (await a.getByLabel('Titre de la page', { exact: true }).getAttribute('placeholder')) ===
      'Découvrez nos outils',
    'héros : valeur par défaut proposée',
  );
  // r120 : libellés sans jargon, groupe « Bouton de contact », aide du titre du centre.
  ok(
    (await a.getByLabel('Phrase d’accroche', { exact: true }).getAttribute('maxlength')) === '160' &&
      (await a
        .getByRole('group', { name: 'Bouton de contact', exact: true })
        .getByLabel('Texte du bouton')
        .count()) === 1 &&
      (await a.getByText(/héros|Libellé/).count()) === 0,
    'r120 : « Titre de la page », « Phrase d’accroche » (160), « Bouton de contact » › « Texte du bouton »',
  );
  ok(
    (await a.locator('#c-title').getAttribute('aria-describedby')) === 'c-title-h' &&
      (await a.locator('#c-title-h').innerText()) ===
        'Nom affiché dans l’onglet du navigateur et dans l’en-tête.',
    'r120 : aide du champ « Titre » du centre',
  );
  await a.getByLabel('Lien', { exact: true }).fill('http://acme.example');
  await a.getByLabel('Lien', { exact: true }).blur();
  ok((await a.getByRole('alert').filter({ hasText: 'lien https' }).count()) === 1, 'lien non https refusé');
  await a.getByLabel('Lien', { exact: true }).fill('https://www.acme.example/contact');
  await a.getByLabel('Lien', { exact: true }).blur();
  await a.waitForTimeout(1300);
  ok(
    row().draft.cta?.url === 'https://www.acme.example/contact' && row().draft.cta.label === 'Nous contacter',
    'bouton enregistré',
  );
  ok(
    (await a.getByText('Formulaire de lead à la place du lien').count()) === 0 &&
      (await a.getByText('Bientôt').count()) === 0,
    'formulaire de lead : caché (r113)',
  );
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/l20-03-reglages${sfx}.png`, fullPage: true });
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
