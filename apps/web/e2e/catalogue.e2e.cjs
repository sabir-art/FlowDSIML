/**
 * r119 (spec r109 paquet 2) : Paramètres › Page publique fusionnée dans Centre › Catalogue de démos.
 *  1. L'ancienne adresse #/settings/brand/page mène au Centre ; l'entrée « Page publique » n'existe plus.
 *  2. Centre de formation publié + réserve : encart « Compris », une fois.
 *  3. Passer au Catalogue reprend les réglages de l'ancienne page (titre, accroche, démos, contact, mention, logo).
 *  4. « Démos affichées » : toutes, ou choisies et ordonnées ; mention « Créé avec TutoClick » au pied.
 *  5. Ancienne adresse avec un Catalogue : « Démos affichées » en vue.
 *  6. Lecteur : la page à /c/<espace> est la même qu'avant (logo, ordre, mention masquée, contact).
 * Données fictives. Usage : SHOTS_DIR=… [THEME=dark] [WIDTH=390] node e2e/catalogue.e2e.cjs
 */
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const BASE = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
const MOBILE = WIDTH < 768;
const D = (n) => `0b5c1f0e-0000-4000-8000-0000000000a${n}`;
const RESERVE = {
  title: 'Les démos d’Acme',
  tagline: 'Découvrez nos outils pas à pas.',
  demos: [D(3), D(1)],
  contact: 'https://acme.example/contact',
  madeWith: false,
};

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  // Trois démos publiées en accès ouvert, une protégée, un brouillon
  const withDemos = (s) => {
    const base = s.tables.demos[0];
    s.tables.demos = [
      { ...base, id: D(1), title: 'Démo CRM', status: 'published' },
      { ...base, id: D(2), title: 'Saisir une fiche', status: 'published' },
      { ...base, id: D(3), title: 'Facturer un client', status: 'published' },
      { ...base, id: D(4), title: 'Fiches protégées', status: 'published' },
      { ...base, id: D(5), title: 'Brouillon', status: 'draft' },
    ];
    s.tables.demo_access = [{ demo_id: D(4), workspace_id: 'ws-1', mode: 'password' }];
  };
  const centre = (draft, extra = {}) => ({
    workspace_id: 'ws-1',
    slug: 'acme',
    draft,
    published: draft,
    published_at: '2026-12-01T10:00:00Z',
    access_mode: 'link',
    password_changed_at: null,
    updated_at: '2026-12-01T10:00:00Z',
    public_page: RESERVE,
    public_page_enabled: false,
    catalog_notice: false,
    ...extra,
  });
  const open = async (prepare, path = '/center') => {
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: MOBILE ? 844 : 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    withDemos(state);
    prepare(state);
    await install(page, state);
    await page.goto(`${BASE}/#${path}`);
    await page.locator('.cfg14').waitFor();
    return { page, state, ctx };
  };
  const row = (state) => (state.tables.training_centers || []).find((c) => c.workspace_id === 'ws-1');
  const axe = async (page, label) => {
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    ok(bad.length === 0, `axe : ${label} (${bad.map((v) => v.id).join(', ')})`);
  };

  // ===== 1. Ancienne adresse, centre de formation : le Centre, choix « Catalogue de démos » en vue =====
  {
    const { page, state, ctx } = await open(
      (s) => (s.tables.training_centers = [centre({ title: 'Centre Acme', kind: 'training' })]),
      '/settings/brand/page',
    );
    await page.waitForURL(/#\/center$/);
    await page.waitForTimeout(300);
    ok(
      await page.evaluate(
        () => document.activeElement?.matches('input[name="center-kind"][value="demo"]') ?? false,
      ),
      'ancienne adresse : Centre, choix « Catalogue de démos » en vue (le type ne change pas tout seul)',
    );
    ok(row(state).draft.kind === 'training', 'ancienne adresse : le centre de formation reste tel quel');
    await page.goto(`${BASE}/#/settings/brand`);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    ok(
      (await page.getByRole('link', { name: 'Page publique' }).count()) === 0 &&
        (await page.getByText('Page publique', { exact: true }).count()) === 0,
      'Paramètres : plus d’entrée « Page publique »',
    );
    await ctx.close();
  }

  // ===== 2 et 3. Encart « Compris », puis passage au Catalogue prérempli depuis la réserve =====
  {
    const { page, state, ctx } = await open(
      (s) =>
        (s.tables.training_centers = [
          centre({ title: 'Centre Acme', kind: 'training' }, { catalog_notice: true }),
        ]),
    );
    const notice = page.locator('.cat-notice');
    await notice.waitFor();
    ok(
      (await notice.innerText()).includes(
        'Les réglages de votre ancienne page publique sont gardés dans le type «\u202fCatalogue de démos\u202f».',
      ),
      'encart : les réglages de l’ancienne page publique sont gardés',
    );
    await axe(page, 'Centre avec l’encart');
    await notice.getByRole('button', { name: 'Compris' }).click();
    await notice.waitFor({ state: 'detached' });
    ok((state.catalogNoticeDismissed || []).includes('ws-1'), '« Compris » ferme l’encart pour de bon');

    await page.locator('input[name="center-kind"][value="demo"]').check({ force: true });
    await page.waitForTimeout(900);
    const d = row(state).draft;
    ok(
      d.kind === 'demo' &&
        d.heroTitle === RESERVE.title &&
        d.heroSubtitle === RESERVE.tagline &&
        JSON.stringify(d.demos) === JSON.stringify(RESERVE.demos) &&
        d.help === RESERVE.contact &&
        d.cta?.url === RESERVE.contact &&
        d.madeWith === false,
      `passage au Catalogue : réglages de l’ancienne page repris (${JSON.stringify(d)})`,
    );

    // Recette r119 (P3) : l'aperçu montre le titre de la page, l'accroche et les premières démos affichées
    ok(
      (await page.locator('.pvw .m-h').innerText()) === RESERVE.title &&
        (await page.locator('.pvw .m-p').innerText()) === RESERVE.tagline &&
        (await page.locator('.pvw .m-c .tt').allInnerTexts()).join(' | ') === 'Facturer un client | Démo CRM',
      'aperçu du Catalogue : titre de la page, accroche, démos affichées dans l’ordre',
    );
    // r109 C3 : la même aide pour les deux types de centre (comme le lecteur)
    ok(
      (await page.locator('#c-a11y-h').innerText()).replace(/\s+/g, ' ') ===
        '« Non évaluée » s’affiche « Accessibilité : non conforme » au public, comme le demande le RGAA.',
      'pied de page : l’aide dit que « Non évaluée » s’affiche « non conforme »',
    );

    // ===== 4. Démos affichées =====
    const card = page.locator('#catalog-demos');
    await card.waitFor();
    const names = async () => card.locator('.cat-pick li.is-on .cat-pick__name').allInnerTexts();
    ok(
      (await names()).join(' | ') === 'Facturer un client | Démo CRM' &&
        (await card.getByText('Fiches protégées').count()) === 0 &&
        (await card.getByText('Brouillon').count()) === 0,
      'démos choisies dans l’ordre de l’ancienne page ; ni protégée ni brouillon',
    );
    await card.getByRole('button', { name: 'Descendre Facturer un client' }).click();
    await page.waitForTimeout(900);
    ok(
      JSON.stringify(row(state).draft.demos) === JSON.stringify([D(1), D(3)]),
      'flèche : l’ordre change et s’enregistre',
    );
    await card.getByRole('checkbox', { name: 'Afficher Saisir une fiche' }).check();
    await page.waitForTimeout(900);
    ok(row(state).draft.demos[2] === D(2), 'cocher une démo l’ajoute en fin de liste');
    await axe(page, 'Démos affichées');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/r119-catalogue-${WIDTH}${sfx}.png`, fullPage: true });
    await card.getByRole('radio', { name: /Toutes les démos publiées/ }).check();
    await page.waitForTimeout(900);
    ok(
      row(state).draft.demos === 'all' && (await card.locator('.cat-pick').count()) === 0,
      '« Toutes les démos publiées » : plus de liste',
    );
    const made = page.getByRole('checkbox', { name: 'Afficher «\u202fCréé avec TutoClick\u202f»' });
    ok(!(await made.isChecked()), 'pied de page : mention masquée, comme l’ancienne page');
    await made.check();
    await page.waitForTimeout(900);
    ok(row(state).draft.madeWith === true, 'pied de page : la mention se règle');
    await ctx.close();
  }

  // ===== 5. Ancienne adresse avec un Catalogue : « Démos affichées » en vue =====
  {
    const { page, ctx } = await open(
      (s) => (s.tables.training_centers = [centre({ kind: 'demo', demos: [D(1)], heroTitle: 'Catalogue' })]),
      '/settings/brand/page',
    );
    await page.waitForURL(/#\/center$/);
    await page.waitForTimeout(300);
    ok(
      await page.evaluate(() => document.activeElement?.id === 'catalog-demos'),
      'ancienne adresse : « Démos affichées » en vue',
    );
    ok((await page.locator('.cat-notice').count()) === 0, 'sans réserve à signaler : pas d’encart');
    // Recette r119 (P2) : à 390 px, le bloc Logo ne déborde pas ; bouton en pleine largeur sous le texte
    if (MOBILE) {
      const m = await page.locator('.logo-f').evaluate((f) => {
        const r = f.getBoundingClientRect();
        const btn = f.querySelector(':scope > .fd-btn').getBoundingClientRect();
        const tx = f.querySelector('.tx').getBoundingClientRect();
        const pad =
          parseFloat(getComputedStyle(f).paddingLeft) + parseFloat(getComputedStyle(f).paddingRight);
        return {
          over:
            Math.max(...[...f.querySelectorAll('*')].map((e) => e.getBoundingClientRect().right)) - r.right,
          full: Math.round(btn.width) >= Math.round(r.width - pad - 2),
          below: btn.top >= tx.bottom,
        };
      });
      ok(
        m.over <= 0 && m.full && m.below,
        `390 px : bloc Logo sans débordement, bouton plein sous le texte (${JSON.stringify(m)})`,
      );
    }
    await ctx.close();
  }

  // ===== 6. Lecteur : le Catalogue repris de la page publique (même réponse qu'avant r119), puis coupé =====
  {
    // Le lecteur suit la langue du navigateur
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    let reply = {
      status: 'ok',
      title: 'Les démos d’Acme',
      workspace: 'Acme',
      center: {
        title: 'Les démos d’Acme',
        intro: '',
        brand: null,
        accent: null,
        style: 'workspace',
        logoPath: null,
        logoMedia: 'ws-1/logo-fictif.png',
        help: 'formation@acme.example',
        a11y: 'non_evalue',
        a11yUrl: '',
        privacyUrl: '',
        indexable: false,
        workspace: 'Acme',
        kind: 'demo',
        heroTitle: 'Les démos d’Acme',
        heroSubtitle: 'Découvrez nos outils pas à pas, à votre rythme.',
        cta: null,
        madeWith: false,
      },
      demos: [
        {
          demoId: D(2),
          title: 'Saisir une fiche',
          kind: 'guided',
          steps: 4,
          section: null,
          tags: [],
          cover: null,
        },
        {
          demoId: D(3),
          title: 'Facturer un client',
          kind: 'guided',
          steps: 6,
          section: null,
          tags: [],
          cover: null,
        },
      ],
      visitor: null,
      paths: [],
    };
    await p.route('**/functions/v1/open-center', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reply) }),
    );
    await p.route('**/storage/v1/object/public/media/**', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    await p.goto(`${PLAYER}/#/c/acme`);
    await p.getByRole('heading', { level: 1, name: 'Les démos d’Acme' }).waitFor();
    ok(
      (await p.getByText('Découvrez nos outils pas à pas, à votre rythme.').count()) === 1,
      'lecteur : titre et phrase d’accueil de la page publique',
    );
    const cards = await p
      .locator('a[href*="#/d/"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('href').split('/').pop()));
    ok(cards.join(',') === [D(2), D(3)].join(','), 'lecteur : démos dans l’ordre choisi');
    ok(
      /\/storage\/v1\/object\/public\/media\/ws-1\/logo-fictif\.png$/.test(
        await p.locator('.ctr-top img.ctr-logo--img').getAttribute('src'),
      ),
      'lecteur : logo choisi dans la médiathèque',
    );
    const foot = await p.locator('footer.ctr-foot').textContent();
    ok(!/TutoClick/.test(foot), 'lecteur : «\u202fCréé avec TutoClick\u202f» masqué');
    ok(
      (await p.locator('footer.ctr-foot a[href="mailto:formation@acme.example"]').count()) === 1,
      'lecteur : lien de contact par e‑mail dans le pied',
    );
    if (SHOTS)
      await p.screenshot({ path: `${SHOTS}/page-publique-lecteur-${WIDTH}${sfx}.png`, fullPage: true });
    // Sans le champ madeWith (catalogue d'avant) : la mention reste
    reply = { ...reply, center: { ...reply.center, madeWith: undefined } };
    await p.reload();
    await p.locator('footer.ctr-foot').waitFor();
    ok(
      /TutoClick/.test(await p.locator('footer.ctr-foot').textContent()),
      'lecteur : sans réglage, la mention reste (rétrocompatible)',
    );
    // Page coupée ou adresse inconnue
    reply = { status: 'not_found' };
    await p.reload();
    await p.getByRole('heading', { level: 1, name: 'Cette page n’est pas disponible' }).waitFor();
    ok(true, 'lecteur : page coupée, «\u202fCette page n’est pas disponible\u202f»');
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
