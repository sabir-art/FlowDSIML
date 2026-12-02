/**
 * BADGE-01 (INVITE-01 §8) : pastilles de statut sur les écrans de l'inventaire, en clair et en sombre.
 * Chaque pastille : famille attendue pour son libellé, rayon de 6 px, 22 px de haut, contraste ≥ 4,5.
 * Zones : Démos (grille et liste, Archivées). Faux Supabase, aucun envoi réel.
 * Usage : [SHOTS_DIR=…] node e2e/badge-statuts.e2e.cjs
 */
const { chromium } = require('playwright');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const { measureBadges, checkBadges } = require('./badge-check.cjs');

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

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
