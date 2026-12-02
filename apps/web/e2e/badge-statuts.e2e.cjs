/**
 * BADGE-01 (INVITE-01 §8) : pastilles de statut sur les écrans de l'inventaire, en clair et en sombre.
 * Chaque pastille : famille attendue pour son libellé, rayon de 6 px, 22 px de haut, contraste ≥ 4,5.
 * Zones : Démos (grille et liste, Archivées), Diffuser (en-tête), Alertes, Apprenants, Leads, Tests A/B, import de liens,
 * Paramètres (Webhooks, Intégrations, Utilisation). Faux Supabase, aucun envoi réel.
 * Usage : [SHOTS_DIR=…] node e2e/badge-statuts.e2e.cjs
 */
const { chromium } = require('playwright');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport } = require('./export-data.cjs');
const { measureBadges, checkBadges, measureTags } = require('./badge-check.cjs');
const { learnersFixture } = require('./learners-data.cjs');
const { seedMaquette } = require('./maquette-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

// Table de correspondance de la spec, par zone
const DEMOS = {
  Publiée: 'vert',
  Modifiée: 'orange',
  'Accès à régler': 'orange',
  // Prévus par l'UX, pas encore produits par l'app : la table les fixe dès maintenant
  Planifiée: 'bleu',
  'Lien expiré': 'framboise',
  Brouillon: 'ardoise',
  Archivée: 'ardoise',
};

function demosState() {
  const s = seed();
  const base = s.tables.demos[0];
  const old = '2026-11-01T10:00:00Z';
  s.tables.demos.push(
    {
      ...base,
      id: '0b5c1f0e-0000-4000-8000-000000000003',
      title: 'Facturation',
      status: 'published',
      current_version_id: 'v-3',
      updated_at: new Date().toISOString(),
    },
    { ...base, id: '0b5c1f0e-0000-4000-8000-000000000004', title: 'Ancien parcours', status: 'archived' },
  );
  s.tables.demo_versions.push({
    id: 'v-3',
    demo_id: '0b5c1f0e-0000-4000-8000-000000000003',
    workspace_id: base.workspace_id,
    number: 1,
    manifest: {},
    published_at: old,
    created_at: old,
  });
  // Accès bloqué par les règles de l'espace : « Accès à régler » à côté du statut
  s.tables.demo_access = [
    ...(s.tables.demo_access || []),
    {
      demo_id: '0b5c1f0e-0000-4000-8000-000000000002',
      workspace_id: base.workspace_id,
      mode: 'link',
      locked_by_rules: true,
    },
  ];
  return s;
}

const DIFFUSE = { Publiée: 'vert', Modifiée: 'orange', Brouillon: 'ardoise' };
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

/** Démo publiée (à jour ou modifiée depuis) ou brouillon, pour l'en-tête de « Diffuser ». */
function diffuseState(kind) {
  const s = seed();
  seedExport(s, { steps: 3, published: kind !== 'draft' });
  if (kind === 'draft') return s;
  const d = s.tables.demos[0];
  const v = s.tables.demo_versions.find((x) => x.id === d.current_version_id);
  d.updated_at = kind === 'modified' ? new Date().toISOString() : v.published_at;
  const body = { data: Buffer.from(JSON.stringify(v.manifest)), type: 'application/json' };
  s.storage[`published/${DEMO}/latest.json`] = body;
  return s;
}

const ALERTS = { Active: 'vert', 'En pause': 'ardoise' };

/** Deux alertes de l'espace : une active, une en pause. */
function alertsState() {
  const s = seed();
  const ws = s.tables.workspaces[0].id;
  const now = new Date().toISOString();
  const alert = (id, trigger, active) => ({
    id,
    workspace_id: ws,
    demo_id: null,
    path_id: null,
    segment_id: null,
    trigger,
    threshold: null,
    channels: ['app'],
    frequency: 'immediate',
    active,
    pending: 0,
    last_state: false,
    last_fired_at: null,
    digest_at: null,
    checked_at: now,
    created_by: s.user.id,
    created_at: now,
    updated_at: now,
  });
  s.tables.alerts = [alert('al-1', 'lead', true), alert('al-2', 'cta', false)];
  return s;
}

const LEARNERS = {
  Terminé: 'vert',
  'En cours': 'bleu',
  'À relancer': 'orange',
  'Quiz non validé': 'framboise',
};

/** Deux tests A/B sur la démo : un en cours, un terminé. */
function abState() {
  const s = seed();
  const d = s.tables.demos[0];
  const old = new Date(Date.now() - 5 * 86400000).toISOString();
  const ab = (id, step, status) => ({
    id,
    workspace_id: d.workspace_id,
    demo_id: d.id,
    step_id: step,
    hotspot_id: null,
    status,
    split_b: 50,
    goal: 'completion',
    label_b: 'Variante B',
    variant_b: {},
    history: [],
    kept: null,
    started_at: old,
    ended_at: status === 'running' ? null : new Date().toISOString(),
    created_by: s.user.id,
  });
  s.tables.ab_tests = [ab('ab-1', 's1', 'running'), ab('ab-2', 's2', 'stopped')];
  s.abResults = { completion: { A: { visitors: 40, reached: 20 }, B: { visitors: 40, reached: 22 } } };
  return s;
}

/** Trois webhooks : actif, en pause après des échecs, désactivé. */
function webhooksState() {
  const s = seed();
  const ws = s.tables.workspaces[0].id;
  const now = new Date().toISOString();
  const hook = (id, state, failures) => ({
    id,
    workspace_id: ws,
    url: `https://hooks.acme.example/${id}`,
    name: id,
    events: ['lead.created'],
    secret_hint: 'tcsec_EXEMPLE',
    state,
    failures,
    created_by: s.user.id,
    created_at: now,
    updated_at: now,
  });
  s.tables.webhooks = [hook('wh-1', 'active', 0), hook('wh-2', 'paused_auto', 6), hook('wh-3', 'paused', 0)];
  s.tables.webhook_deliveries = s.tables.webhook_deliveries || [];
  return s;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const page = async (theme, state, view, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    await ctx.addInitScript(
      ([t, v]) => {
        localStorage.setItem('fd.theme', t);
        localStorage.setItem('fd.demos.view', v);
      },
      [theme, view],
    );
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    return { p, ctx };
  };

  // ===== Démos : grille, liste et vue Archivées =====
  for (const theme of ['light', 'dark']) {
    const dark = theme === 'dark';
    for (const view of ['grid', 'list']) {
      const { p, ctx } = await page(theme, demosState(), view);
      const root = view === 'grid' ? '.demo-grid' : '.demo-table';
      await p.goto(`${APP}/#/demos`);
      await p.locator(`${root} .fd-status-badge`).first().waitFor();
      const rows = await p.evaluate(measureBadges, { root, dark });
      const labels = rows.map((r) => r.label).sort();
      ok(
        JSON.stringify(labels) === JSON.stringify(['Accès à régler', 'Brouillon', 'Modifiée', 'Publiée']),
        `Démos ${view} ${theme} : une pastille par démo et l’accès à régler (${labels.join(', ')})`,
      );
      checkBadges(ok, rows, DEMOS, `Démos ${view} ${theme}`);
      const mod = p.locator(`${root} .fd-status-badge`, { hasText: 'Modifiée' });
      ok(
        (await mod.getAttribute('title')) === 'Modifications non publiées' &&
          (await mod.getAttribute('aria-description')) === 'Modifications non publiées',
        `Démos ${view} ${theme} : « Modifiée », phrase complète en infobulle et pour la lecture`,
      );
      ok(
        (await p.locator(`${root} .fd-status`).count()) === 0,
        `Démos ${view} ${theme} : plus de point d’état`,
      );
      if (SHOTS) await p.locator(root).screenshot({ path: path.join(SHOTS, `demos-${view}-${theme}.png`) });
      await p.getByRole('link', { name: /^Archivées/ }).click();
      await p.waitForURL(/vue=archivees/);
      await p.locator(`${root} .fd-status-badge`, { hasText: 'Archivée' }).waitFor();
      const arch = await p.evaluate(measureBadges, { root, dark });
      ok(arch.length === 1 && arch[0].label === 'Archivée', `Démos ${view} ${theme} : Archivées`);
      checkBadges(ok, arch, DEMOS, `Démos ${view} ${theme}`);
      await ctx.close();
    }
  }

  // ===== Diffuser : pastille de l'en-tête =====
  for (const theme of ['light', 'dark']) {
    const dark = theme === 'dark';
    for (const [kind, label] of [
      ['published', 'Publiée'],
      ['modified', 'Modifiée'],
      ['draft', 'Brouillon'],
    ]) {
      const { p, ctx } = await page(theme, diffuseState(kind), 'grid');
      await p.goto(`${APP}/#/demos/${DEMO}/distribute`);
      const sub = p.locator('dialog.dif-dialog[open] .dif-sub');
      await sub.locator('.fd-status-badge').waitFor();
      const rows = await p.evaluate(measureBadges, { root: 'dialog.dif-dialog[open] .dif-sub', dark });
      ok(rows.length === 1 && rows[0].label === label, `Diffuser ${theme} : en-tête « ${label} »`);
      checkBadges(ok, rows, DIFFUSE, `Diffuser ${theme}`);
      ok((await sub.locator('.fd-status').count()) === 0, `Diffuser ${theme} ${kind} : plus de point d’état`);
      if (SHOTS) await sub.screenshot({ path: path.join(SHOTS, `diffuser-${kind}-${theme}.png`) });
      await ctx.close();
    }
  }

  // ===== Alertes : Active, En pause =====
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await page(theme, alertsState(), 'grid');
    await p.goto(`${APP}/#/analytics?tab=alerts`);
    await p.locator('.l19-alerts .fd-status-badge').nth(1).waitFor();
    const rows = await p.evaluate(measureBadges, { root: '.l19-alerts', dark: theme === 'dark' });
    ok(
      rows.map((r) => r.label).join() === 'Active,En pause',
      `Alertes ${theme} : ${rows.map((r) => r.label).join(', ')}`,
    );
    checkBadges(ok, rows, ALERTS, `Alertes ${theme}`);
    ok((await p.locator('.l19-alerts .fd-status').count()) === 0, `Alertes ${theme} : plus de point d’état`);
    if (SHOTS) await p.locator('.l19-alerts').screenshot({ path: path.join(SHOTS, `alertes-${theme}.png`) });
    await ctx.close();
  }

  // ===== Apprenants : Terminé, En cours, À relancer, Quiz non validé =====
  for (const theme of ['light', 'dark']) {
    const s = seed();
    const f = learnersFixture();
    s.learners = f.progress;
    s.learnerDetail = f.detail;
    const { p, ctx } = await page(theme, s, 'grid');
    await p.goto(`${APP}/#/learners`);
    await p.locator('.l13-table .fd-status-badge').first().waitFor();
    const rows = await p.evaluate(measureBadges, { root: '.l13-table', dark: theme === 'dark' });
    const seen = [...new Set(rows.map((r) => r.label))].sort();
    ok(
      JSON.stringify(seen) === JSON.stringify(Object.keys(LEARNERS).sort()),
      `Apprenants ${theme} : quatre statuts (${seen.join(', ')})`,
    );
    // Une mesure par libellé suffit : les lignes d'un même statut sont identiques
    checkBadges(
      ok,
      seen.map((l) => rows.find((r) => r.label === l)),
      LEARNERS,
      `Apprenants ${theme}`,
    );
    ok(
      (await p.locator('.l13-table .fd-status').count()) === 0,
      `Apprenants ${theme} : plus de point d’état`,
    );
    const tags = await p.evaluate(measureTags, { selector: '.l13-table .fm' });
    ok(
      tags.length > 0 && tags.every((x) => x.neutral),
      `Apprenants ${theme} : formations en étiquettes neutres à contour (${tags.length})`,
    );
    // Fenêtre haute : l'en-tête collant ne recouvre pas le tableau sur la capture
    if (SHOTS) {
      await p.setViewportSize({ width: 1440, height: 3000 });
      await p.locator('.l13-table').screenshot({ path: path.join(SHOTS, `apprenants-${theme}.png`) });
    }
    await ctx.close();
  }

  // ===== Leads : progression « Terminée » =====
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await page(theme, seed(), 'grid');
    await p.goto(`${APP}/#/analytics?tab=leads`);
    const root = '#an-panel-leads table';
    await p.locator(`${root} .fd-status-badge`).first().waitFor();
    const rows = await p.evaluate(measureBadges, { root, dark: theme === 'dark' });
    ok(rows.length === 1 && rows[0].label === 'Terminée', `Leads ${theme} : « Terminée »`);
    checkBadges(ok, rows, { Terminée: 'vert' }, `Leads ${theme}`);
    ok((await p.locator(`${root} .fd-status`).count()) === 0, `Leads ${theme} : plus de point d’état`);
    if (SHOTS) await p.locator(root).screenshot({ path: path.join(SHOTS, `leads-${theme}.png`) });
    await ctx.close();
  }

  // ===== Tests A/B (Analytics › Tests) : En cours, Terminé =====
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await page(theme, abState(), 'grid');
    await p.goto(`${APP}/#/analytics?tab=tests&demo=${DEMO}`);
    await p.locator('.chart-card .fd-status-badge').nth(1).waitFor();
    const rows = (await p.evaluate(measureBadges, { root: '.chart-card', dark: theme === 'dark' })).map(
      (r) => ({
        ...r,
        label: r.label.replace(/\s·\sjour\s\d+$/, ''),
      }),
    );
    ok(
      rows.map((r) => r.label).join() === 'En cours,Terminé',
      `Tests A/B ${theme} : ${rows.map((r) => r.label).join(', ')}`,
    );
    checkBadges(ok, rows, { 'En cours': 'bleu', Terminé: 'ardoise' }, `Tests A/B ${theme}`);
    if (SHOTS)
      await p
        .locator('.chart-card', { has: p.locator('.fd-status-badge') })
        .first()
        .screenshot({ path: path.join(SHOTS, `tests-ab-${theme}.png`) });
    await ctx.close();
  }

  // ===== Partager › Liens personnalisés › Importer (CSV) : Prêt, erreurs =====
  const IMPORT = {
    Prêt: 'vert',
    'E-mail invalide': 'framboise',
    'Doublon dans le fichier': 'framboise',
    'Prénom ou nom manquant': 'framboise',
  };
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await page(theme, diffuseState('published'), 'grid');
    await p.goto(`${APP}/#/demos/${DEMO}/share?tab=perso`);
    await p.getByRole('button', { name: 'Importer (CSV)' }).click();
    const dlg = p.getByRole('dialog', { name: 'Importer une liste d’apprenants' });
    const csv = [
      'Prénom;Nom;E-mail;Groupe',
      'Camille;Exemple;camille@structure.example;',
      'Léa;Sans;pas-un-email;',
      'Camille;Bis;camille@structure.example;',
      ';;encore-faux;',
    ].join('\n');
    await dlg
      .locator('input[type=file]')
      .setInputFiles({ name: 'groupe.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await dlg.locator('.sh-import-preview table').waitFor();
    const root = '.sh-import-preview table';
    // Le séparateur lu par les lecteurs d'écran ne fait pas partie du libellé
    const rows = (await p.evaluate(measureBadges, { root, dark: theme === 'dark' })).map((r) => ({
      ...r,
      label: r.label.replace(/^·\s*/, ''),
    }));
    ok(
      rows.map((r) => r.label).join('|') ===
        'Prêt|E-mail invalide|Doublon dans le fichier|Prénom ou nom manquant|E-mail invalide',
      `Import ${theme} : une pastille par erreur (${rows.map((r) => r.label).join(' | ')})`,
    );
    checkBadges(ok, rows, IMPORT, `Import ${theme}`);
    const last = await p
      .locator(`${root} tbody tr`)
      .last()
      .evaluate((tr) => tr.lastElementChild.textContent);
    ok(
      last === 'Prénom ou nom manquant · E-mail invalide',
      `Import ${theme} : erreurs séparées pour la lecture`,
    );
    // Recette : 4 px entre deux pastilles empilées, au moins 8 px à droite de la colonne Contrôle
    const room = await p.evaluate(() => {
      const last = [
        ...document.querySelectorAll(
          '.sh-import-preview tbody tr:last-child .sh-import-ctl .fd-status-badge',
        ),
      ].map((x) => x.getBoundingClientRect());
      const wrap = document.querySelector('.sh-import-preview .table-wrap');
      const badges = [...document.querySelectorAll('.sh-import-preview .sh-import-ctl .fd-status-badge')];
      return {
        gap: Math.round(last[1].top - last[0].bottom),
        right: Math.round(
          wrap.getBoundingClientRect().right -
            Math.max(...badges.map((x) => x.getBoundingClientRect().right)),
        ),
        scroll: wrap.scrollWidth - wrap.clientWidth,
      };
    });
    ok(room.gap === 4, `Import ${theme} : 4 px entre deux pastilles empilées (${room.gap})`);
    ok(room.right >= 8 && room.scroll <= 0, `Import ${theme} : ${room.right} px à droite, sans défilement`);
    if (SHOTS)
      await dlg.locator('.sh-import-preview').screenshot({ path: path.join(SHOTS, `import-${theme}.png`) });
    await ctx.close();
  }

  // ===== Paramètres › Webhooks : Actif, Suspendu (arrêt automatique, orange), Désactivé =====
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await page(theme, webhooksState(), 'grid');
    await p.goto(`${APP}/#/settings/integrations/webhooks`);
    const root = '.l23 table';
    await p.locator(`${root} .fd-status-badge`).nth(2).waitFor();
    const rows = await p.evaluate(measureBadges, { root, dark: theme === 'dark' });
    ok(
      rows.map((r) => r.label).join() === 'Actif,Suspendu,Désactivé',
      `Webhooks ${theme} : ${rows.map((r) => r.label).join(', ')}`,
    );
    checkBadges(ok, rows, { Actif: 'vert', Suspendu: 'orange', Désactivé: 'ardoise' }, `Webhooks ${theme}`);
    const fail = await p
      .locator(`${root} tbody tr`)
      .nth(1)
      .evaluate((tr) => {
        const b = tr.querySelector('.fd-status-badge').getBoundingClientRect();
        const f = tr.querySelector('.wh-fail');
        return f ? { text: f.textContent.trim(), below: f.getBoundingClientRect().top >= b.bottom } : null;
      });
    ok(fail?.text === '6 échecs' && fail.below, `Webhooks ${theme} : « 6 échecs » sous « Suspendu »`);
    if (SHOTS) await p.locator(root).screenshot({ path: path.join(SHOTS, `webhooks-${theme}.png`) });
    await ctx.close();
  }

  // ===== Paramètres › Intégrations : webhooks « n actifs », Slack « Connecté » (ligne et fenêtre) =====
  for (const theme of ['light', 'dark']) {
    const s = webhooksState();
    s.tables.webhooks[1].state = 'active';
    s.slack = { url: 'https://hooks.slack.com/services/T0000000/B0000000/EXEMPLE', alerts: true };
    const { p, ctx } = await page(theme, s, 'grid');
    await p.goto(`${APP}/#/settings/integrations`);
    await p.locator('main .fd-status-badge', { hasText: 'Connecté' }).waitFor();
    const rows = await p.evaluate(measureBadges, { root: 'main', dark: theme === 'dark' });
    ok(
      rows
        .map((r) => r.label)
        .sort()
        .join() === '2 actifs,Connecté',
      `Intégrations ${theme} : ${rows.map((r) => r.label).join(', ')}`,
    );
    checkBadges(ok, rows, { '2 actifs': 'vert', Connecté: 'vert' }, `Intégrations ${theme}`);
    ok((await p.locator('main .int-on > i').count()) === 0, `Intégrations ${theme} : plus de point d’état`);
    if (SHOTS) await p.locator('main').screenshot({ path: path.join(SHOTS, `integrations-${theme}.png`) });
    await p
      .getByRole('button', { name: /Gérer Slack|Slack/ })
      .first()
      .click();
    const dlg = p.getByRole('dialog');
    await dlg.locator('.fd-status-badge').waitFor();
    const inDlg = await p.evaluate(measureBadges, { root: 'dialog[open]', dark: theme === 'dark' });
    checkBadges(ok, inDlg, { Connecté: 'vert' }, `Fenêtre Slack ${theme}`);
    ok(inDlg.length === 1, `Fenêtre Slack ${theme} : une pastille « Connecté »`);
    await ctx.close();
  }

  // ===== Paramètres › Utilisation : Limite atteinte (stockage), Bientôt atteinte (Assistance IA à 82 %) =====
  for (const theme of ['light', 'dark']) {
    const s = seedMaquette();
    s.ai = { used: 410 };
    s.storageUsage = { media: 524288000 };
    const { p, ctx } = await page(theme, s, 'grid');
    await p.goto(`${APP}/#/settings/usage`);
    await p.locator('.us-row .fd-status-badge', { hasText: 'Bientôt atteinte' }).waitFor();
    const rows = await p.evaluate(measureBadges, { root: '.us-row', dark: theme === 'dark' });
    ok(
      rows
        .map((r) => r.label)
        .sort()
        .join() === 'Bientôt atteinte,Limite atteinte',
      `Utilisation ${theme} : ${rows.map((r) => r.label).join(', ')}`,
    );
    checkBadges(
      ok,
      rows,
      { 'Bientôt atteinte': 'orange', 'Limite atteinte': 'framboise' },
      `Utilisation ${theme}`,
    );
    if (SHOTS) await p.locator('main').screenshot({ path: path.join(SHOTS, `utilisation-${theme}.png`) });
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
