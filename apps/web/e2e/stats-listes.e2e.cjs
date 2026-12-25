/**
 * Listes d'Analytics et de la démo (parcours d'un auteur régulier, points 3, 5 et 6, et AU-01). Données fictives.
 *  - « Exporter » seulement là où il exporte ce qu'on voit, avec un nom qui le dit ; Alertes sans barre de filtres ;
 *  - Sessions : le fichier contient toutes les pages, pas les vues par jour ;
 *  - Leads : même tableau dans l'espace et dans la démo (cases, corbeille grise), rien à supprimer sans le droit ;
 *  - trois fenêtres au gabarit commun, focus sur le premier champ, puis rendu au bouton ;
 *  - Visiteurs : état vide illustré, « Élargir à 90 jours » s'il y a plus ancien ; 390 px : liste déroulante et cartes.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/stats-listes.e2e.cjs
 */
const fs = require('node:fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { pick } = require('./_select.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000002';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (s, width, route) => {
    const page = await (
      await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR', acceptDownloads: true })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    return page;
  };
  const shot = async (p, name) =>
    SHOTS && (await p.screenshot({ path: `${SHOTS}/listes-${name}${sfx}.png` }));
  const axe = async (p, what, zone) => {
    const r = await new AxeBuilder({ page: p })
      .include(zone)
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    ok(!r.violations.length, `axe, ${what} : ${r.violations.map((v) => v.id).join(', ') || '0 violation'}`);
  };
  const noScroll = (p) =>
    p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  /** 130 leads fictifs sur la démo publiée. */
  const many = () => {
    const s = seed();
    const l = s.tables.leads[0];
    s.sessionsMax = 130;
    s.tables.leads = Array.from({ length: 130 }, (_, i) => ({
      ...l,
      id: `l${i}`,
      email: `personne${i}@globex.example`,
      fields: { company: i % 4 ? 'Globex' : '', job_title: 'Acheteur' },
      created_at: new Date(Date.now() - i * 3600000).toISOString(),
    }));
    return s;
  };

  // ===== Exporter : nom et contenu, onglet par onglet =====
  const page = await open(many(), 1440, '/analytics');
  const names = {
    overview: 'Exporter les vues par jour (CSV)',
    demos: 'Exporter les démos (CSV)',
    sessions: 'Exporter les sessions (CSV)',
    leads: 'Exporter les leads (CSV)',
  };
  for (const [tab, name] of Object.entries(names)) {
    await page.goto(`${APP}/#/analytics?tab=${tab}`);
    await page.locator(`#an-panel-${tab}`).waitFor();
    const exp = page.locator('.an-toolbar').getByRole('button', { name: /^Exporter/ });
    await jusqua(async () => (await exp.getAttribute('aria-label')) === name);
    ok((await exp.getAttribute('aria-label')) === name, `${tab} : « ${name} »`);
    if (tab !== 'sessions' && tab !== 'leads') continue;
    const [dl] = await Promise.all([page.waitForEvent('download'), exp.click()]);
    const csv = fs
      .readFileSync(await dl.path(), 'utf8')
      .trim()
      .split('\n');
    ok(
      dl.suggestedFilename() === `${tab}-30j.csv` && csv.length === 131 && /^\W*"?email/.test(csv[0]),
      `${tab} : le fichier contient les 130 lignes, toutes pages comprises (${csv.length - 1})`,
    );
  }
  // Gros export : l'écran reste utilisable, le bouton dit ce qui se passe et ne lance pas deux fichiers
  {
    await page.goto(`${APP}/#/analytics?tab=leads`);
    const exp = page.locator('.an-toolbar').getByRole('button', { name: 'Exporter les leads (CSV)' });
    await exp.waitFor();
    await page.route('**/rpc/workspace_leads', async (r) => {
      await new Promise((res) => setTimeout(res, 3000));
      await r.fallback();
    });
    let files = 0;
    page.on('download', () => files++);
    const dl = page.waitForEvent('download');
    await exp.click();
    const busy = page.getByRole('button', { name: 'Export en cours…' });
    await busy.attendreBrut();
    // aria-disabled : le clic est envoyé quand même, il ne doit rien lancer
    await busy.click({ force: true });
    await page.getByRole('radio', { name: /^90/ }).click();
    ok(
      await page.getByRole('radio', { name: /^90/ }).isChecked(),
      'export en cours : bouton « Export en cours… », la page répond encore',
    );
    await dl;
    await exp.waitFor();
    ok(files === 1, `un second clic ne lance pas un second fichier (${files})`);
    await page.unroute('**/rpc/workspace_leads');
    await page.getByRole('radio', { name: /^30/ }).click();
  }
  for (const tab of ['tests', 'segments']) {
    await page.goto(`${APP}/#/analytics?tab=${tab}`);
    await page.locator(`#an-panel-${tab}`).waitFor();
    ok(
      (await page.locator('.an-toolbar').count()) === 1 &&
        (await page.getByRole('button', { name: /^Exporter/ }).count()) === 0,
      `${tab} : filtres présents, pas d’« Exporter » qui donnerait autre chose`,
    );
  }
  await page.goto(`${APP}/#/analytics?tab=alerts`);
  const nouvelle = page.getByRole('button', { name: 'Nouvelle alerte' });
  await nouvelle.waitFor();
  ok((await page.locator('.an-toolbar').count()) === 0, 'Alertes : aucune barre de filtres');

  // ===== Fenêtres au gabarit commun =====
  /** Ouvre, contrôle le gabarit et le focus, ferme par « Annuler » : le focus revient au bouton. */
  const fenetre = async (opener, name, first) => {
    await opener.click();
    const d = page.getByRole('dialog', { name });
    await d.waitFor();
    await page.calme?.();
    ok(
      (await d.evaluate(
        (el) => el.matches('dialog.fd-modal[open]') && !!el.querySelector('.fd-modal__tile'),
      )) &&
        (await d.locator('.modal-head, .modal-foot').count()) === 0 &&
        (await d.evaluate((el) => /^rgb\(/.test(getComputedStyle(el).backgroundColor))),
      `« ${name} » : gabarit commun, fond opaque`,
    );
    ok(
      await first(d).evaluate((el) => el === document.activeElement),
      `« ${name} » : focus sur le premier champ`,
    );
    await shot(page, name.split(' ').pop());
    await axe(page, `« ${name} »`, 'dialog[open]');
    await d.getByRole('button', { name: 'Annuler' }).click();
    await d.waitFor({ state: 'detached' });
  };
  await fenetre(nouvelle, 'Nouvelle alerte', (d) => d.getByLabel('Quand'));
  ok(
    await nouvelle.evaluate((el) => el === document.activeElement),
    'fermée : le focus revient à « Nouvelle alerte »',
  );
  await page.goto(`${APP}/#/analytics?tab=sessions`);
  await page.locator('#an-panel-sessions table').waitFor();
  const filtre = page.getByRole('button', { name: 'Ajouter un filtre' });
  await fenetre(filtre, 'Ajouter un filtre', (d) => d.getByLabel('Critère de la condition 1'));
  ok(
    await filtre.evaluate((el) => el === document.activeElement),
    'fermée : le focus revient à « Ajouter un filtre »',
  );
  await page.goto(`${APP}/#/settings/privacy`);
  await fenetre(page.getByRole('button', { name: 'Modifier' }).first(), 'Mesure des visites', (d) =>
    d.getByRole('switch'),
  );

  // ===== Leads : un seul tableau =====
  const allure = (p) =>
    p.locator('table.an-cartes').evaluate((t) => {
      const cs = (el) => getComputedStyle(el);
      const card = cs(t.closest('.card'));
      const bin = t.querySelector('tbody button');
      return JSON.stringify([
        card.borderTopWidth,
        card.borderTopLeftRadius,
        t.querySelectorAll('tbody tr:first-child input[type=checkbox]').length,
        cs(bin).color,
        cs(t.querySelector('th')).fontSize,
        cs(t.querySelector('tbody td')).height,
      ]);
    });
  await page.goto(`${APP}/#/analytics?tab=leads`);
  await page.locator('#an-panel-leads table').waitFor();
  const espace = await allure(page);
  await page.goto(`${APP}/#/demos/${DEMO}/leads`);
  await page.locator('.dv-main table').waitFor();
  const demo = await allure(page);
  ok(espace === demo, `leads de la démo : même tableau que l’espace (${demo})`);
  ok(
    (await page.getByRole('columnheader', { name: 'Entreprise' }).count()) === 1 &&
      (await page.getByRole('button', { name: 'Exporter les leads (CSV)' }).count()) === 1,
    'leads de la démo : les champs du formulaire en colonnes, et « Exporter les leads (CSV) »',
  );
  await shot(page, 'leads-demo');
  // Plus de 1 000 leads : l'écran en montre 1 000, le fichier les a tous
  {
    const s = many();
    const [l] = s.tables.leads;
    s.tables.leads = Array.from({ length: 1250 }, (_, i) => ({
      ...l,
      id: `g${i}`,
      email: `gros${i}@globex.example`,
    }));
    const p = await open(s, 1440, `/demos/${DEMO}/leads`);
    await p.locator('.dv-main table').waitFor();
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('button', { name: 'Exporter les leads (CSV)' }).click(),
    ]);
    const n =
      fs
        .readFileSync(await dl.path(), 'utf8')
        .trim()
        .split('\n').length - 1;
    ok(n === 1250, `leads de la démo : le fichier contient les 1 250 lignes (${n})`);
    await p.context().close();
  }
  await page.getByRole('checkbox', { name: 'Sélectionner personne0@globex.example' }).check();
  await page.getByRole('checkbox', { name: 'Sélectionner personne1@globex.example' }).check();
  await page.getByRole('button', { name: 'Supprimer la sélection' }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Supprimer' }).click();
  await page.getByText('personne0@globex.example').waitFor({ state: 'detached' });
  ok((await page.getByText('128 leads').count()) === 1, 'deux leads choisis et supprimés ensemble');
  {
    const s = many();
    s.tables.members[0].role = 'editor';
    s.role = 'editor';
    const p = await open(s, 1440, '/analytics?tab=leads');
    await p.locator('#an-panel-leads table').waitFor();
    ok(
      (await p.locator('#an-panel-leads').getByRole('checkbox').count()) === 0 &&
        (await p.getByRole('button', { name: /^Supprimer/ }).count()) === 0,
      'éditeur : ni case ni corbeille, la base réserve la suppression aux administrateurs',
    );
    await p.context().close();
  }

  // ===== Visiteurs : état vide =====
  {
    const s = many();
    s.sessionsAnciennes = true;
    const p = await open(s, 1440, `/demos/${DEMO}/visitors`);
    await p.getByRole('heading', { name: 'Aucune visite sur cette période' }).waitFor();
    ok(
      (await p.locator('.fd-es__ill').count()) === 1 &&
        (await p.locator('table').count()) === 0 &&
        (await p.getByRole('button', { name: 'Suivant' }).count()) === 0,
      'Visiteurs, rien sur la période : illustration, ni tableau ni pagination',
    );
    await shot(p, 'visiteurs-vide');
    await p.getByRole('button', { name: 'Élargir à 90 jours' }).click();
    await p.locator('table').waitFor();
    ok(
      (await p.locator('.dv-tools button[aria-pressed="true"]').textContent()).includes('90'),
      '« Élargir à 90 jours » : la période change et les visites s’affichent',
    );
    await p.context().close();
    const v = seed();
    v.tables.leads = [];
    const q = await open(v, 1440, `/demos/${DEMO}/visitors`);
    await q.getByRole('heading', { name: 'Aucune visite sur cette période' }).waitFor();
    ok(
      (await q.getByRole('button', { name: /Élargir/ }).count()) === 0,
      'aucune visite plus ancienne : pas d’« Élargir »',
    );
    await q.context().close();
  }

  // ===== 390 px : liste déroulante et cartes =====
  {
    const p = await open(many(), 390, `/demos/${DEMO}/visitors`);
    const moyen = p.getByRole('combobox', { name: 'Moyen de partage' });
    await p.locator('table').waitFor();
    ok(
      (await moyen.count()) === 1 && (await p.getByRole('radiogroup').count()) === 0,
      '390 px : moyen de partage en liste',
    );
    const carte = async (what) => {
      const r = await p.locator('table.an-cartes').evaluate((t) => {
        const tr = t.querySelector('tbody tr');
        const box = tr.getBoundingClientRect();
        const cells = [...tr.cells].filter((c) => getComputedStyle(c).display !== 'none');
        return {
          out: cells.filter((c) => c.getBoundingClientRect().right > box.right + 1).length,
          wide: t.parentElement.scrollWidth - t.parentElement.clientWidth,
          rows: new Set(cells.map((c) => Math.round(c.getBoundingClientRect().top / 20))).size,
        };
      });
      ok(
        r.out === 0 && r.wide <= 1 && r.rows > 1 && (await noScroll(p)),
        `390 px, ${what} : une carte par ligne, rien de coupé (${JSON.stringify(r)})`,
      );
      await axe(p, `390 px, ${what}`, 'table');
    };
    await carte('visiteurs');
    await shot(p, 'visiteurs-390');
    await pick(moyen, 'embed');
    await jusqua(async () => /Intégr/.test(await p.locator('tbody tr').first().textContent()));
    ok(true, '390 px : la liste filtre les visites');
    await p.goto(`${APP}/#/analytics?tab=leads`);
    await p.locator('#an-panel-leads table').waitFor();
    await carte('leads de l’espace');
    await shot(p, 'leads-390');
    await p.context().close();
  }

  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
