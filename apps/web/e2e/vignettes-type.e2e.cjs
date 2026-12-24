/**
 * r108 + r125 (spec mes-demos-selection-vignettes §vignettes) : illustration par type quand une démo n'a pas
 * d'image. Mes démos (captures vide, HTML, vidéo), page Sandbox, catalogue public du lecteur ; « 0 étape · à
 * compléter » pour une démo vide ; une démo avec image garde sa vraie vignette. Données fictives.
 * THEME=dark, WIDTH=390, SHOTS_DIR.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const WIDTH = Number(process.env.WIDTH || 1440);
const norm = (x) => (x || '').replace(/[\u202f\u00a0]/g, ' ').trim();
const D = (n) => `0b5c1f0e-0000-4000-8000-0000000002a${n}`;

/** Démo CRM (captures avec image), Onboarding (vide), une démo HTML, une démo vidéo, une Sandbox. */
function data() {
  const s = seed();
  const base = s.tables.demos[1];
  const ws = s.tables.workspaces[0].id;
  const mk = (n, title, kind) => ({ ...base, id: D(n), title, kind, status: 'draft' });
  s.tables.demos.push(
    mk(1, 'Fiche usager HTML', 'guided'),
    mk(2, 'Visite filmée', 'guided'),
    mk(3, 'Portail à explorer', 'sandbox'),
  );
  const st = (id, demo, i, kind) => ({
    id,
    demo_id: demo,
    workspace_id: ws,
    position: i,
    kind,
    title: `Page ${i + 1}`,
    image_path: null,
  });
  s.tables.steps.push(
    st('va-h1', D(1), 0, 'html'),
    st('va-h2', D(1), 1, 'html'),
    st('va-v1', D(2), 0, 'video'),
    st('va-s1', D(3), 0, 'html'),
  );
  return s;
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
/** Catalogue public : une démo de chaque type, sans image, et une avec image. */
const catalogue = {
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
    cta: null,
  },
  visitor: null,
  paths: [],
  demos: [
    ['captures', 'guided', 'Créer une fiche'],
    ['html', 'guided', 'Fiche HTML'],
    ['video', 'guided', 'Visite filmée'],
    ['sandbox', 'sandbox', 'Explorer librement'],
    [undefined, 'guided', 'Ancienne publication'],
  ].map(([type, kind, title], i) => ({
    demoId: D(5 + i),
    title,
    kind,
    type,
    steps: 3,
    section: null,
    tags: [],
    cover: null,
  })),
};

/** r108 : Centre de formation. Parcours (1er module vidéo sans image, 2e avec vignette) et Collection (module HTML
 *  sans image, module expiré) : la même image partout, sinon l'illustration du type. */
const COVER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="10"><rect width="16" height="10" fill="#95C11F"/></svg>',
  );
const modu = (n, title, o) => ({
  demoId: D(n),
  title,
  required: true,
  steps: 3,
  hasQuiz: false,
  access: 'open',
  cover: null,
  status: null,
  seen: null,
  total: null,
  tags: [],
  ...o,
});
const formation = {
  ...catalogue,
  center: { ...catalogue.center, kind: 'training', title: 'Centre Acme' },
  demos: null,
  paths: [
    {
      id: D('f'),
      title: 'Prise en main',
      description: '',
      ordered: false,
      isNew: false,
      tags: [],
      modules: [
        modu('a', 'Visite filmée', { type: 'video' }),
        modu('b', 'Vignette choisie', { cover: COVER, type: 'captures' }),
      ],
    },
  ],
  sections: [
    { id: D('s'), type: 'path', pathId: D('f') },
    {
      id: D('t'),
      type: 'collection',
      title: 'Sélection',
      modules: [
        modu('c', 'Fiche HTML', { type: 'html' }),
        modu('d', 'Ancien module', { type: 'html', access: 'expired', expiredAt: '2026-11-01T00:00:00Z' }),
      ],
    },
  ],
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (url, s) => {
    const ctx = await b.newContext({
      viewport: { width: WIDTH, height: 900 },
      locale: 'fr-FR',
      colorScheme: THEME,
    });
    await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    if (s) await install(page, s);
    await page.goto(url);
    return page;
  };
  const shot = async (page, n) => {
    if (!SHOTS) return;
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}/vignettes-${n}-${THEME}-${WIDTH}.png`, fullPage: true });
  };
  /** Illustration d'une carte : type dessiné, taille de la vignette, couleurs résolues (aucune vide). */
  const art = (card) =>
    card.evaluate((c) => {
      const svg = c.querySelector('svg[data-art]');
      if (!svg) return null;
      const box = svg.getBoundingClientRect();
      const host = svg.parentElement.getBoundingClientRect();
      const fills = [...svg.querySelectorAll('[fill]')]
        .map((x) => getComputedStyle(x).fill)
        .filter((f) => f !== 'none');
      return {
        type: svg.dataset.art,
        hidden: svg.getAttribute('aria-hidden'),
        fills: box.width === host.width && box.height === host.height,
        colors: fills.length > 0 && fills.every((f) => /^(rgb|color\(srgb)/.test(f)),
        distinct: new Set(fills).size,
      };
    });

  // ===== Mes démos =====
  const s = data();
  const page = await open(`${APP}/#/`, s);
  await demosPretes(page);
  const card = (title) => page.locator('.demo-card').filter({ has: page.getByRole('link', { name: title }) });

  const crm = card('Démo CRM');
  ok((await crm.locator('.demo-cover img').count()) === 1, 'Démo CRM : vraie capture gardée');
  ok((await crm.locator('svg[data-art]').count()) === 0, 'Démo CRM : pas d’illustration');

  for (const [title, type] of [
    ['Onboarding', 'captures'],
    ['Fiche usager HTML', 'html'],
    ['Visite filmée', 'video'],
  ]) {
    const a = await art(card(title));
    ok(
      a && a.type === type && a.hidden === 'true' && a.fills && a.colors && a.distinct >= 3,
      `${title} : illustration ${type} qui remplit la vignette (${JSON.stringify(a)})`,
    );
  }
  const meta = norm(await card('Onboarding').locator('.demo-meta').textContent());
  ok(/0 étape · à compléter/.test(meta), `Onboarding vide : « 0 étape · à compléter » (${meta})`);
  const metaHtml = norm(await card('Fiche usager HTML').locator('.demo-meta').textContent());
  ok(!/à compléter/.test(metaHtml), `démo HTML remplie : pas de « à compléter » (${metaHtml})`);
  await shot(page, 'mes-demos');

  // ===== Sandbox =====
  await page.goto(`${APP}/#/sandbox`);
  await demosPretes(page);
  const sb = await art(card('Portail à explorer'));
  ok(
    sb && sb.type === 'sandbox' && sb.fills && sb.colors,
    `Sandbox : illustration sandbox (${JSON.stringify(sb)})`,
  );
  await shot(page, 'sandbox');

  // ===== Catalogue public =====
  const pub = await b
    .newContext({ viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR', colorScheme: THEME })
    .then((c) => c.newPage());
  pub.on('pageerror', (e) => errors.push(e.message));
  await pub.route('**/functions/v1/open-center', (r) =>
    r.request().method() === 'OPTIONS'
      ? r.fulfill({ status: 204, headers: cors })
      : r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(catalogue) }),
  );
  await pub.goto(`${PLAYER}/#/c/demos-acme`);
  await pub.waitForSelector('.fc-art svg[data-art]');
  const types = await pub.locator('.fc-art svg[data-art]').evaluateAll((l) => l.map((x) => x.dataset.art));
  ok(
    JSON.stringify(types) === JSON.stringify(['captures', 'html', 'video', 'sandbox', 'captures']),
    `catalogue : une illustration par type, ancienne publication → captures (${types})`,
  );
  const cat = await art(pub.locator('.fc-art').nth(1).locator('..'));
  ok(
    cat && cat.fills && cat.colors && cat.distinct >= 3,
    `catalogue : couleurs résolues (${JSON.stringify(cat)})`,
  );
  // Bandeau bien plus large que 16:10 : le dessin entier reste visible (rien de coupé), fond prolongé
  const fit = await pub
    .locator('.fc-art')
    .first()
    .evaluate((h) => {
      const svg = h.querySelector('svg');
      const r = h.getBoundingClientRect();
      return {
        mode: svg.getAttribute('preserveAspectRatio'),
        bg: getComputedStyle(h).backgroundColor,
        wide: r.width / r.height > 1.6,
      };
    });
  ok(
    fit.mode === 'xMidYMid meet' && fit.bg !== 'rgba(0, 0, 0, 0)',
    `catalogue : dessin entier sur fond prolongé (${JSON.stringify(fit)})`,
  );
  ok((await pub.locator('.fc-shot').count()) === 0, 'catalogue : plus de vignette grise vide pour les démos');
  await shot(pub, 'catalogue');

  // ===== Centre de formation (r108, réponse UX 5ec43699) =====
  await pub.unroute('**/functions/v1/open-center');
  await pub.route('**/functions/v1/open-center', (r) =>
    r.request().method() === 'OPTIONS'
      ? r.fulfill({ status: 204, headers: cors })
      : r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(formation) }),
  );
  await pub.goto(`${PLAYER}/#/c/formation-acme`);
  await pub.waitForSelector('.fc--path');
  const pathArt = await pub.locator('.fc--path .cov .fc-art svg[data-art]').getAttribute('data-art');
  ok(pathArt === 'video', `formation : 1er module sans image → illustration de son type (${pathArt})`);
  const fiche = pub.locator('a.fc', { hasText: 'Fiche HTML' });
  const ficheArt = await fiche.locator('.cov .fc-art svg[data-art]').getAttribute('data-art');
  ok(ficheArt === 'html', `module de Collection sans image → illustration HTML (${ficheArt})`);
  const fa = await art(fiche);
  ok(fa && fa.fills && fa.colors, `module : illustration qui remplit la vignette (${JSON.stringify(fa)})`);
  ok(
    (await pub.locator('div.fc', { hasText: 'Ancien module' }).locator('.cov .fc-shot').count()) === 1,
    'module expiré : cadre éteint, sans illustration',
  );
  await shot(pub, 'formation');
  await pub.locator('.fc--path').click();
  await pub.waitForSelector('.fp-list li');
  if (WIDTH > 900) {
    const row = (t) => pub.locator('.fp-list li', { hasText: t }).locator('.mini');
    ok(
      (await row('Visite filmée').locator('.fc-art svg[data-art="video"]').count()) === 1,
      'page de la formation : module sans image → illustration de son type',
    );
    ok(
      (await row('Vignette choisie').locator(`img[src="${COVER}"]`).count()) === 1,
      'page de la formation : vignette choisie',
    );
  }
  await shot(pub, 'formation-page');

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
