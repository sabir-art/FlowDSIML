/**
 * ERR-01 lot 1 (docs/ux/specs/err-01-erreurs-chargement.md) : une lecture en échec ne s'affiche jamais comme un
 * état vide ni comme des valeurs par défaut modifiables.
 *  - Sécurité (§1.2) : par carte, squelette pendant la lecture puis LoadError en échec (role="alert", focus sur
 *    son titre, « Réessayer » qui ne relance que la carte) ; aucun contrôle ni « Enregistrer » sur des valeurs
 *    non lues ; Enregistrer et Annuler absents tant qu'aucune carte n'est chargée.
 *  - Général (§1.1) : chiffres de la zone de danger non lus : « Réessayer » à leur place, jamais « 0 ».
 *  - Notifications (§1.3) : LoadError à la place des interrupteurs et des démos coupées.
 *  - Assistance IA (§1.4) : statut non lu, message d'échec en alerte, jamais d'interrupteur « désactivé ».
 *  - Centre (§1.5) : vérification de l'adresse impossible, information neutre, jamais « déjà prise ».
 *  - Listes (§1.6) : LoadError à la place de l'état vide, création inactive jusqu'au chargement.
 *  - Jamais le texte brut du serveur à l'écran.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/erreurs-chargement.e2e.cjs ; WIDTH=390, THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const WIDTH = Number(process.env.WIDTH || 1440);
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const RAW = 'internal server error';
let failed = 0;
const ok = (c, l) => {
  if (!c) failed++;
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${WIDTH} px, ${THEME})`);
};

/** Lectures visées : règles de partage, réglage des captures HTML, chiffres de la zone de danger. */
const READS = {
  rules: /\/rest\/v1\/share_rules\?/,
  capture: /\/rest\/v1\/workspaces\?select=settings&/,
  // PLAN-01 : les chiffres de la zone de danger viennent de workspace_delete_summary (plus de comptage direct)
  counts: /\/rest\/v1\/rpc\/workspace_delete_summary/,
  notif: /\/rest\/v1\/notification_(settings|mutes)\?/,
  ai: /\/rest\/v1\/rpc\/ai_status/,
  slug: /\/rest\/v1\/rpc\/center_slug_available/,
  glossary: /\/rest\/v1\/glossary_terms\?/,
  vars: /\/rest\/v1\/variables\?/,
  tags: /\/rest\/v1\/tags\?/,
  keys: /\/rest\/v1\/api_keys\?/,
  members: /\/rest\/v1\/rpc\/list_members/,
  analytics: /\/rest\/v1\/rpc\/workspace_analytics/,
  leads: /\/rest\/v1\/rpc\/workspace_leads/,
  media: /\/rest\/v1\/media_files\?/,
  center: /\/rest\/v1\/training_centers\?/,
  paths: /\/rest\/v1\/paths\?/,
  series: /\/rest\/v1\/rpc\/analytics_series/,
  invitations: /\/rest\/v1\/invitations\?/,
};

/**
 * §1.6, listes des réglages : en échec, LoadError à la place de l'état vide ; création inactive
 * (aria-disabled) jusqu'au chargement, sauf « Inviter » qui reste actif.
 */
const LISTS = [
  {
    name: 'Glossaire',
    zone: 'section.gl-page',
    route: '/settings/glossary',
    read: 'glossary',
    empty: 'Ajoutez votre premier terme',
    create: ['Ajouter un terme', 'Importer un CSV'],
  },
  {
    name: 'Variables',
    zone: 'section.st-vars',
    route: '/settings/variables',
    read: 'vars',
    empty: 'Créez votre première variable',
    create: ['Nouvelle variable'],
  },
  {
    name: 'Étiquettes',
    zone: 'section.tgs-page',
    route: '/settings/tags',
    read: 'tags',
    empty: 'Créez votre première étiquette',
    create: ['Nouvelle étiquette'],
  },
  {
    name: 'Clés d’accès',
    zone: 'section.ak',
    route: '/settings/keys',
    read: 'keys',
    empty: 'Aucune clé pour l’instant',
    create: ['Créer une clé'],
  },
  {
    name: 'Équipe',
    zone: 'section.st-team',
    route: '/settings/members',
    read: 'members',
    empty: 'Invitez votre équipe',
    active: ['Inviter'],
    noText: /\b0 membre/,
  },
  {
    name: 'Équipe (invitations)',
    zone: 'section.st-team',
    route: '/settings/members',
    read: 'invitations',
    empty: 'Invitez votre équipe',
    active: ['Inviter'],
    noText: /\b0 membre/,
  },
];

/**
 * Page neuve avec des lectures en échec (`fail`) ou retenues (`hold`) ; `ctl.fail` et `ctl.release()` les
 * changent en cours de test.
 */
async function open(b, route, { fail = [], hold = [], prepare } = {}) {
  const ctx = await b.newContext({
    viewport: { width: WIDTH, height: 900 },
    locale: 'fr-FR',
    colorScheme: THEME,
  });
  const p = await ctx.newPage();
  const s = seed();
  prepare?.(s);
  await install(p, s);
  const ctl = { fail: new Set(fail), hold: new Set(hold), release: () => {} };
  const gate = new Promise((r) => (ctl.release = r));
  for (const [key, re] of Object.entries(READS))
    await p.route(re, async (r) => {
      if (ctl.hold.has(key)) await gate;
      if (ctl.fail.has(key))
        return r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: RAW }),
        });
      return r.fallback();
    });
  await p.goto(`${APP}/#${route}`);
  return { ctx, p, ctl };
}
/**
 * Après « Réessayer » (ERR-01, recette UX) : le focus est dans la zone rechargée, jamais sur la page, la
 * navigation ou l'en-tête. Attend le contenu rechargé (le focus y est posé à son arrivée).
 */
async function focusInZone(p, zone) {
  return p
    .waitForFunction(
      (sel) => {
        const a = document.activeElement;
        const z = document.querySelector(sel);
        return (
          !!a &&
          a !== document.body &&
          !!z &&
          z.contains(a) &&
          !a.closest('nav, [role=navigation], header, [role=banner]')
        );
      },
      zone,
      { timeout: 6000 },
    )
    .then(
      () => true,
      () => false,
    );
}

const section = (p, title) =>
  p.locator('section.stg-sec').filter({ has: p.getByRole('heading', { name: title, level: 2 }) });
const controls = (loc) => loc.locator('input:not([type=hidden]), select, textarea').count();
const pageButton = (p, name) => p.locator('main').getByRole('button', { name, exact: true }).count();

(async () => {
  const b = await chromium.launch();

  // ===== Sécurité : Règles de partage en échec, Captures HTML chargées =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/security', { fail: ['rules'] });
    const rules = section(p, 'Règles de partage');
    const capture = section(p, 'Captures HTML');
    await rules.getByRole('alert').waitFor();
    const alert = rules.getByRole('alert');
    ok(
      (await alert.getByRole('heading', { name: 'Impossible de charger cette page' }).count()) === 1 &&
        (await alert.getByRole('button', { name: 'Réessayer' }).count()) === 1 &&
        (await controls(rules)) === 0,
      'Sécurité : Règles de partage en échec, LoadError à sa place, aucun contrôle',
    );
    ok(
      await p.evaluate(() => document.activeElement?.classList.contains('load-error__title')),
      'Sécurité : focus sur le titre de LoadError',
    );
    ok(
      (await controls(capture)) > 0 &&
        (await pageButton(p, 'Enregistrer')) === 1 &&
        (await pageButton(p, 'Annuler')) === 1,
      'Sécurité : Captures HTML chargées restent utilisables, Enregistrer et Annuler présents',
    );
    ok(
      !(await p.locator('body').innerText()).toLowerCase().includes(RAW),
      'Sécurité : aucun texte brut du serveur',
    );
    // Réessayer : seule la carte en échec est relue, puis son formulaire s'affiche
    ctl.fail.delete('rules');
    await alert.getByRole('button', { name: 'Réessayer' }).click();
    await rules.locator('input, select').first().waitFor();
    ok(
      (await rules.getByRole('alert').count()) === 0 && (await focusInZone(p, 'section.sr-card')),
      'Sécurité : « Réessayer » affiche les vraies règles, focus dans la carte rechargée',
    );
    await ctx.close();
  }

  // ===== Sécurité : les deux cartes en échec =====
  {
    const { ctx, p } = await open(b, '/settings/security', { fail: ['rules', 'capture'] });
    await section(p, 'Règles de partage').getByRole('alert').waitFor();
    await section(p, 'Captures HTML').getByRole('alert').waitFor();
    ok(
      (await controls(section(p, 'Règles de partage'))) === 0 &&
        (await controls(section(p, 'Captures HTML'))) === 0 &&
        (await pageButton(p, 'Enregistrer')) === 0 &&
        (await pageButton(p, 'Annuler')) === 0,
      'Sécurité : les deux cartes en échec, aucun contrôle, ni Enregistrer ni Annuler dans le DOM',
    );
    await ctx.close();
  }

  // ===== Sécurité : pendant la lecture, squelette sans contrôle =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/security', { hold: ['rules', 'capture'] });
    const rules = section(p, 'Règles de partage');
    await rules.waitFor();
    await p.waitForTimeout(300);
    ok(
      (await rules.locator('[data-skeleton]').count()) === 1 &&
        (await controls(rules)) === 0 &&
        (await controls(section(p, 'Captures HTML'))) === 0 &&
        (await pageButton(p, 'Enregistrer')) === 0,
      'Sécurité : pendant la lecture, squelette, aucun contrôle ni Enregistrer',
    );
    ctl.release();
    await rules.locator('input, select').first().waitFor();
    ok(
      (await pageButton(p, 'Enregistrer')) === 1,
      'Sécurité : valeurs lues, formulaire et Enregistrer affichés',
    );
    await ctx.close();
  }

  // ===== Général : chiffres de la zone de danger en échec =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/workspace', { fail: ['counts'] });
    const danger = p.locator('section.stg-danger');
    const retry = danger.getByRole('button', { name: 'Réessayer' });
    await retry.waitFor();
    const text = await danger.innerText();
    ok(
      !/\b0\b/.test(text) &&
        text.includes('Supprimer l’espace efface ses démos') &&
        !text.toLowerCase().includes(RAW),
      'Général : chiffres non lus, « Réessayer » à leur place, jamais « 0 »',
    );
    ok(
      (await danger.getByRole('button', { name: 'Supprimer l’espace' }).isEnabled()) === true,
      'Général : « Supprimer l’espace » reste possible',
    );
    ctl.fail.delete('counts');
    await retry.click();
    await danger
      .getByText(/efface ses \d+ démos?/)
      .waitFor({ timeout: 5000 })
      .then(
        () => ok(true, 'Général : « Réessayer » relit les chiffres'),
        async () => ok(false, `Général : « Réessayer » relit les chiffres (${await danger.innerText()})`),
      );
    await ctx.close();
  }

  // ===== Notifications : réglages en échec =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/notifications', { fail: ['notif'] });
    const main = p.locator('main');
    await main.getByRole('alert').filter({ hasText: 'Impossible de charger cette page' }).waitFor();
    ok(
      (await main.getByRole('switch').count()) === 0 &&
        (await main.getByText('Aucune démo coupée').count()) === 0 &&
        !(await main.innerText()).toLowerCase().includes(RAW),
      'Notifications : LoadError, ni interrupteurs par défaut ni « Aucune démo coupée »',
    );
    ctl.fail.delete('notif');
    await main.getByRole('button', { name: 'Réessayer' }).click();
    await main.getByRole('switch').first().waitFor();
    ok(
      (await main.getByRole('alert').count()) === 0,
      'Notifications : « Réessayer » affiche les vrais réglages',
    );
    await ctx.close();
  }

  // ===== Assistance IA : statut en échec, puis pendant la lecture =====
  {
    const { ctx, p } = await open(b, '/settings/ai', { fail: ['ai'] });
    const main = p.locator('main');
    await main.getByRole('alert').filter({ hasText: 'Le réglage n’a pas pu être chargé.' }).waitFor();
    ok(
      (await main.getByRole('switch', { name: 'Activer l’Assistance IA' }).count()) === 0,
      'Assistance IA : statut en échec, message en alerte et aucun interrupteur',
    );
    await ctx.close();
  }
  {
    const { ctx, p, ctl } = await open(b, '/settings/ai', { hold: ['ai'] });
    const main = p.locator('main');
    await main.locator('[data-skeleton]').first().waitFor();
    ok(
      (await main.getByRole('switch', { name: 'Activer l’Assistance IA' }).count()) === 0,
      'Assistance IA : pendant la lecture, squelette et aucun interrupteur',
    );
    ctl.release();
    await main.getByRole('switch', { name: 'Activer l’Assistance IA' }).waitFor();
    ok(true, 'Assistance IA : statut lu, interrupteur affiché');
    await ctx.close();
  }

  // ===== Centre : vérification de l'adresse en échec =====
  {
    const { ctx, p } = await open(b, '/center', { fail: ['slug'], prepare: seedCenterTables });

    await p.waitForSelector('.cfg14');
    await p.getByLabel('Adresse de la page').fill('nouvelle-adresse');
    const line = p.locator('#c-slug-h');
    await line
      .filter({ hasText: 'La disponibilité n’a pas pu être vérifiée. Réessayez.' })
      .waitFor({ timeout: 5000 });
    ok(
      !(await line.textContent()).includes('déjà prise') &&
        (await line.getAttribute('class')) === 'info-line' &&
        (await line.getAttribute('role')) === 'status' &&
        (await p.getByLabel('Adresse de la page').getAttribute('aria-invalid')) === null,
      'Centre : vérification impossible, information neutre (role="status"), jamais « déjà prise », champ non invalide',
    );
    await ctx.close();
  }

  // ===== Listes des réglages en échec =====
  for (const l of LISTS) {
    const { ctx, p, ctl } = await open(b, l.route, { fail: [l.read] });
    const main = p.locator('main');
    const alert = main.getByRole('alert').filter({ hasText: 'Impossible de charger cette page' });
    const shown = await alert.waitFor({ timeout: 8000 }).then(
      () => true,
      () => false,
    );
    const text = await main.innerText();
    const states = await Promise.all(
      (l.create ?? []).map((n) =>
        p
          .getByRole('button', { name: n, exact: true })
          .and(p.locator(':not(.fd-es *)'))
          .getAttribute('aria-disabled'),
      ),
    );
    const actives = await Promise.all(
      (l.active ?? []).map((n) => p.getByRole('button', { name: n, exact: true }).isEnabled()),
    );
    ok(
      shown &&
        !text.includes(l.empty) &&
        !(l.noText && l.noText.test(text)) &&
        !text.toLowerCase().includes(RAW) &&
        states.every((s) => s === 'true') &&
        actives.every(Boolean),
      `${l.name} : en échec, LoadError à la place de l’état vide${l.create ? ', création inactive' : ''}${
        l.active ? ', « Inviter » actif' : ''
      } (${JSON.stringify({ shown, states, actives })})`,
    );
    ctl.fail.delete(l.read);
    if (shown) await alert.getByRole('button', { name: 'Réessayer' }).click();
    const back = await alert.waitFor({ state: 'detached', timeout: 5000 }).then(
      () => true,
      () => false,
    );
    const after = await Promise.all(
      (l.create ?? []).map((n) =>
        p
          .getByRole('button', { name: n, exact: true })
          .and(p.locator(':not(.fd-es *)'))
          .getAttribute('aria-disabled'),
      ),
    );
    const focusOk = await focusInZone(p, l.zone);
    ok(
      back && after.every((s) => s !== 'true') && focusOk,
      `${l.name} : « Réessayer » relit la liste, création de nouveau possible, focus dans la zone rechargée`,
    );
    await ctx.close();
  }

  // ===== Analytics, Leads, Médiathèque, Centre en échec =====
  const PAGES = [
    {
      name: 'Analytics (vue d’ensemble)',
      zone: '#an-panel-overview',
      route: '/analytics',
      read: 'analytics',
      empty: 'Pas encore de données sur la période',
      keep: 'Période',
    },
    {
      name: 'Analytics (graphiques)',
      zone: '#an-panel-overview',
      route: '/analytics',
      read: 'series',
      empty: 'Pas encore de données sur la période',
      keep: 'Période',
    },
    {
      name: 'Analytics › Leads',
      zone: '#an-panel-leads',
      route: '/analytics?tab=leads',
      read: 'leads',
      empty: 'Aucun lead pour l’instant',
    },
    {
      name: 'Médiathèque',
      zone: 'main',
      route: '/media',
      read: 'media',
      // r109 Z1-10 : la médiathèque vide n'a plus que la carte d'import, au titre propre au premier fichier
      empty: 'Importer votre premier fichier',
      active: 'Importer…',
    },
    {
      name: 'Centre (centre non lu)',
      zone: 'main',
      route: '/center',
      read: 'center',
      // Lot 2 (F4 §3) : la carte « Formations visibles » s'appelle « Sections » (maquette f4-centre)
      empty: 'Ajouter une section',
      prepare: seedCenterTables,
      noControls: true,
    },
    {
      name: 'Centre › Sections',
      zone: 'section.fd-card:has(#c-vis)',
      route: '/center',
      read: 'paths',
      empty: 'Aucune formation à afficher',
      prepare: seedCenterTables,
      card: 'Sections',
    },
  ];
  for (const c of PAGES) {
    const { ctx, p, ctl } = await open(b, c.route, { fail: [c.read], prepare: c.prepare });
    const zone = c.card
      ? p.locator('section.fd-card').filter({ has: p.getByRole('heading', { name: c.card }) })
      : p.locator('main');
    const alert = zone.getByRole('alert').filter({ hasText: 'Impossible de charger cette page' });
    const shown = await alert.waitFor({ timeout: 8000 }).then(
      () => true,
      () => false,
    );
    const text = await p.locator('main').innerText();
    const extra = {
      // Sous 480 px, le choix gardé est une liste déroulante
      keep: c.keep
        ? (await p.getByRole(WIDTH < 480 ? 'combobox' : 'radiogroup', { name: c.keep }).count()) > 0
        : true,
      active: c.active ? await p.getByRole('button', { name: c.active }).first().isEnabled() : true,
      controls: c.noControls ? await p.locator('main input, main textarea, main select').count() : 0,
    };
    ok(
      shown &&
        !text.includes(c.empty) &&
        !text.toLowerCase().includes(RAW) &&
        extra.keep &&
        extra.active &&
        extra.controls === 0,
      `${c.name} : en échec, LoadError à la place de l’état vide (${JSON.stringify({ shown, ...extra })})`,
    );
    ctl.fail.delete(c.read);
    if (shown) await alert.getByRole('button', { name: 'Réessayer' }).click();
    const gone = await alert.waitFor({ state: 'detached', timeout: 8000 }).then(
      () => true,
      () => false,
    );
    const focusOk = await focusInZone(p, c.zone);
    ok(
      gone && focusOk,
      `${c.name} : « Réessayer » relit et affiche le contenu, focus dans la zone rechargée`,
    );
    await ctx.close();
  }

  await b.close();
  if (failed) process.exit(1);
})();
