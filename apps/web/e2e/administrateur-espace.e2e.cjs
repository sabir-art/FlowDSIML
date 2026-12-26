/**
 * Passage administrateur d'espace (docs/ux/audit/passage-administrateur-2026-12-26). Données fictives.
 *  AD-01 : « Supprimer l'espace » propose d'exporter les leads, démos en corbeille comprises ; sans lead, rien ;
 *  AD-02 : une phrase qui compte aussi les membres ;
 *  AD-03 : « Retirer un membre » : le nombre de ses démos (0, 1, plusieurs), et la phrase générale s'il n'est pas lu ;
 *  AD-04 : Équipe à 390 px, rôle dans chaque ligne, invitations comprises ; à 1440 px, dans sa colonne seulement.
 * AD-05 : plan-01.e2e.cjs. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/administrateur-espace.e2e.cjs
 */
const fs = require('node:fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (route, prepare, width = 1440) => {
    const ctx = await themedContext(b, {
      viewport: { width, height: 900 },
      locale: 'fr-FR',
      acceptDownloads: true,
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    const bob = { workspace_id: 'ws-1', user_id: 'u-bob', role: 'editor', created_at: '' };
    s.tables.members = s.tables.members.filter((m) => m.user_id !== 'u-bob').concat(bob);
    s.memberDirectory = {
      ...s.memberDirectory,
      'u-bob': { email: 'bob@acme.example', full_name: 'Bob Martin' },
    };
    prepare?.(s);
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    return { ctx, page, s };
  };
  const shot = async (page, nom) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/admin-${nom}${sfx}.png` });
  };
  const pose = (dlg) =>
    dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));

  // ───────────────────────── AD-01 et AD-02 : supprimer l'espace ─────────────────────────
  const suppression = async (leads, width) => {
    const o = await ouvre(
      '/settings/workspace',
      (s) => {
        s.tables.demos.push({
          ...s.tables.demos[0],
          id: '0b5c1f0e-0000-4000-8000-0000000000dd',
          title: 'Démo en corbeille',
          deleted_at: new Date().toISOString(),
        });
        s.tables.leads = leads;
      },
      width,
    );
    await o.page.calme();
    await o.page.getByRole('button', { name: /Supprimer l’espace/ }).click();
    const dlg = o.page.locator('dialog[open]');
    await dlg.waitFor();
    await pose(dlg);
    return { ...o, dlg };
  };
  const lead = (n, demo_id, fields) => ({
    id: `l${n}`,
    workspace_id: 'ws-1',
    demo_id,
    email: `prospect${n}@globex.example`,
    fields,
    consent: true,
    created_at: `2026-0${n}-01T10:00:00Z`,
  });
  {
    const demo = seed().tables.demos[0].id;
    const { ctx, page, dlg } = await suppression([
      lead(1, demo, { company: 'Globex; SA', poste: 'Chef de projet' }),
      lead(2, '0b5c1f0e-0000-4000-8000-0000000000dd', { company: 'Initech' }),
    ]);
    const texte = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      /^Cette action est définitive : 2 démos, leurs statistiques et 2 leads seront supprimés\. Les 2 membres perdent l’accès\./.test(
        texte,
      ) && /Gardez une copie : Exporter les leads \(CSV\)$/.test(texte),
      `une phrase, puis « Exporter les leads » (${texte})`,
    );
    const bouton = dlg.getByRole('button', { name: 'Exporter les leads (CSV)' });
    const [fichier] = await Promise.all([page.waitForEvent('download'), bouton.click()]);
    const csv = fs.readFileSync(await fichier.path(), 'utf8');
    ok(
      fichier.suggestedFilename() === 'leads.csv' &&
        csv.includes('prospect1@globex.example') &&
        csv.includes('prospect2@globex.example') &&
        csv.includes('Chef de projet') &&
        /company/.test(csv.split('\r\n')[0]),
      `CSV : tous les leads, corbeille comprise, avec leurs champs (${csv.split('\r\n')[0]})`,
    );
    ok(
      (await dlg.count()) === 1 &&
        plain(await dlg.getByRole('status').first().innerText()) === 'Leads exportés.',
      'la fenêtre reste ouverte et le dit',
    );
    ok(
      await dlg.getByRole('button', { name: 'Supprimer définitivement' }).isDisabled(),
      'la suppression attend toujours le nom de l’espace',
    );
    await shot(page, 'suppression');
    const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);
    await ctx.close();
  }
  {
    const { ctx, dlg } = await suppression([]);
    const texte = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      texte ===
        'Cette action est définitive : 2 démos et leurs statistiques seront supprimés. Les 2 membres perdent l’accès.',
      `sans lead : pas d’export (${texte})`,
    );
    await ctx.close();
  }

  // ───────────────────────── AD-03 : retirer un membre ─────────────────────────
  for (const [n, attendu] of [
    [0, 'Bob perdra l’accès à l’espace.'],
    [1, 'Bob perdra l’accès à l’espace. Sa démo reste dans l’espace, sans changement.'],
    [3, 'Bob perdra l’accès à l’espace. Ses 3 démos restent dans l’espace, sans changement.'],
    [
      'échec',
      'Bob perdra l’accès à l’espace. Les démos créées par Bob restent dans l’espace, sans changement.',
    ],
  ]) {
    const { ctx, page } = await ouvre('/settings/members', (s) => {
      for (let i = 0; i < Number(n) || 0; i++)
        s.tables.demos.push({
          ...s.tables.demos[0],
          id: `0b5c1f0e-0000-4000-8000-0000000000e${i}`,
          created_by: 'u-bob',
        });
    });
    if (n === 'échec')
      await page.route(/\/rest\/v1\/demos\?.*created_by=eq\.u-bob/, (r) =>
        r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 500, body: '' }),
      );
    await page.getByRole('button', { name: 'Actions pour Bob Martin' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de l’espace' }).click();
    const corps = page.locator('dialog[open] .dialog-body');
    await corps.waitFor();
    ok(
      plain(await corps.innerText()) === attendu,
      `retirer un membre, ${n} démo(s) : ${plain(await corps.innerText())}`,
    );
    await ctx.close();
  }

  // ───────────────────────── AD-04 : le rôle à 390 px ─────────────────────────
  for (const width of [390, 1440]) {
    const { ctx, page } = await ouvre(
      '/settings/members',
      (s) => {
        s.tables.invitations.push({
          id: 'inv-1',
          workspace_id: 'ws-1',
          email: 'nina.une-adresse-assez-longue@globex.example',
          role: 'viewer',
          token: '00000000-0000-4000-8000-000000000011',
          invited_by: 'u-alice',
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 10 * 86400_000).toISOString(),
          accepted_at: null,
          sent_at: new Date().toISOString(),
        });
      },
      width,
    );
    const bob = page.locator('tr', { hasText: 'Bob Martin' });
    const inv = page.locator('tr[data-invite="inv-1"]');
    await inv.waitFor();
    const [tb, ti] = [plain(await bob.innerText()), plain(await inv.innerText())];
    if (width === 390) {
      ok(/Bob Martin Éditeur/.test(tb), `390 px, membre : le rôle sous le nom (${tb})`);
      ok(/Lecteur · expire le \d/.test(ti), `390 px, invitation : rôle et expiration (${ti})`);
      ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        '390 px : pas de défilement horizontal',
      );
      await shot(page, 'equipe-390');
      const axe = await new AxeBuilder({ page }).include('.st-team').analyze();
      ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);
    } else
      ok(
        (tb.match(/Éditeur/g) || []).length === 1 &&
          (ti.match(/Lecteur/g) || []).length === 1 &&
          /Expire le \d/.test(ti),
        `1440 px : le rôle dans sa colonne seulement (${tb} | ${ti})`,
      );
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
