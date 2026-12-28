/** L13 : suivi des apprenants (liste, filtres, fiche, vue par formation, export CSV, suppression RGPD). */
const fs = require('fs');
const { chromium } = require('playwright');
const { install } = require('./fake-supabase.cjs');
const { learnersFixture } = require('./learners-data.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    locale: 'fr-FR',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = await install(page);
  const f = learnersFixture();
  state.learners = f.progress;
  state.learnerDetail = f.detail;
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };

  await page.goto(`${APP}/#/`);
  await page.getByRole('link', { name: 'Apprenants' }).click();
  await page.waitForSelector('.l13-table');
  ok(
    (await page.getByRole('heading', { level: 1 }).textContent()) === 'Apprenants',
    'L13-01 : entrée Formation › Apprenants',
  );
  ok(
    (await page.locator('.fd-page-header__after').textContent()).includes('41 apprenants · 3 formations'),
    'L13-01 : sous-titre compté',
  );
  ok(
    (await page.locator('.l13-table tbody tr').count()) === 41,
    'L13-01 : une ligne par apprenant identifié',
  );
  const kpi = await page.locator('.fd-kpi__value').allTextContents();
  ok(
    kpi.length === 4 && kpi[0] === '25' && kpi[2] === '7',
    'L13-01 : KPI Terminé et À relancer calculés (L38-12 : quiz non validé à part)',
  );

  // Filtre Statut par la puce, gardé dans l'URL
  await page.getByRole('button', { name: /^Statut\s*:/ }).click();
  await page.getByRole('menuitem', { name: 'À relancer' }).click();
  await page.waitForTimeout(200);
  ok(page.url().includes('statut=stale'), 'L13-01 : filtre gardé dans l’URL');
  ok((await page.locator('.l13-table tbody tr').count()) === 7, 'L13-01 : filtre À relancer');
  ok(
    (await page.locator('.l13-table .st-badge.relance').count()) === 7,
    'L13-01 : badges À relancer (texte et icône)',
  );
  ok(
    await page.getByRole('button', { name: 'Relancer les 7' }).isVisible(),
    'L13-01 : « Relancer les n » en tête de carte',
  );

  // Recherche
  await page.getByRole('searchbox', { name: /Rechercher un apprenant/ }).fill('dsi-ml');
  await page.waitForTimeout(500);
  ok((await page.locator('.l13-table tbody tr').count()) === 2, 'L13-01 : recherche par e‑mail');
  await page.getByRole('searchbox', { name: /Rechercher un apprenant/ }).fill('');
  await page.waitForTimeout(500);

  // Tri par nom
  await page.getByRole('button', { name: 'Apprenant', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('th[aria-sort]')?.textContent === 'Apprenant');
  const firstName = await page.locator('.l13-table tbody tr:first-child .l13-name').textContent();
  ok(
    firstName === 'Adam Fictif' &&
      (await page.locator('th[aria-sort]').getAttribute('aria-sort')) === 'ascending' &&
      page.url().includes('tri=name'),
    'L13-01 : tri par colonne (aria-sort)',
  );

  // Sélection et relance (72 h)
  await page.getByRole('checkbox', { name: 'Sélectionner Léa Exemple' }).check();
  await page.getByRole('checkbox', { name: 'Sélectionner Hugo Test' }).check();
  ok(
    (await page.locator('.l13-sel').textContent()).includes('2 apprenants sélectionnés'),
    'L13-01 : bandeau de sélection',
  );
  await page.locator('.l13-sel').getByRole('button', { name: 'Relancer' }).click();
  // L46-bis : « Préparer la relance » (variables communes seulement)
  const rm = page.getByRole('dialog', { name: 'Préparer la relance' });
  await rm.waitFor();
  const msg = rm.locator('#rm-body');
  await msg.focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' {');
  const cat = page.getByRole('dialog', { name: 'Variables' });
  await cat.waitFor();
  // L46B-01 : catalogue au-dessus du dialogue, accroché au champ Message
  await page.waitForTimeout(200);
  const place = await page.evaluate(() => {
    const r = document.querySelector('.var-pop').getBoundingClientRect();
    const f = document.querySelector('#rm-body').getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + 20, r.top + 20);
    return {
      onTop: !!hit?.closest('.var-pop'),
      near: r.bottom <= f.bottom + 2 && r.left >= f.left - 2 && r.left <= f.right,
    };
  });
  ok(place.onTop && place.near, 'L46B-01 : catalogue au-dessus du dialogue, accroché au champ');
  const perPerson = cat.getByRole('option', { name: /Prénom de l’apprenant/ });
  ok(
    (await perPerson.getAttribute('aria-disabled')) === 'true',
    'L46-bis : « Prénom de l’apprenant » désactivé (jamais masqué)',
  );
  ok(
    /pas de valeur par personne/.test(await perPerson.innerText()) &&
      !/Bientôt/.test(await perPerson.innerText()),
    'L46-bis : raison donnée, sans « Bientôt » (r113)',
  );
  await page.keyboard.type('espace');
  await page.keyboard.press('Enter');
  ok((await msg.locator('.var-chip').count()) === 1, 'L46-bis : « Nom de l’espace » insère la pastille');
  await rm.getByRole('button', { name: 'Ouvrir dans ma messagerie' }).click();
  await page.waitForTimeout(400);
  const toast = await page.locator('.mk-toasts').textContent();
  ok(
    /pour 1 apprenant\. 1 apprenant n’a pas été relancé\s: relancé/.test(toast),
    'L13-01 : relance préparée, déjà relancé dans les 72 h écarté',
  );
  ok(
    !!state.learners.learners.find((l) => l.id === 'l-1').lastReminder,
    'L13-01 : relance enregistrée (record_reminders)',
  );

  // Fiche (tiroir) : focus, source d'identification, Échap et retour du focus
  await page.getByRole('button', { name: 'Léa Exemple', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Léa Exemple' });
  await drawer.waitFor();
  ok(
    await page.evaluate(() => document.activeElement?.id === 'l13-dr-t'),
    'L13-02 : focus initial sur le titre',
  );
  ok(
    (await drawer.textContent()).includes('identifié par lien personnalisé'),
    'L13-02 : source affichée (lien personnalisé)',
  );
  ok((await drawer.locator('.l13-mods li').count()) === 2, 'L13-02 : une ligne par formation suivie');
  // La frise arrive après l'ouverture du tiroir (lecture à part) : on l'attend avant de la lire
  await drawer
    .getByText('Module « Fiches usagers » ouvert')
    .first()
    .waitFor({ timeout: 5000 })
    .catch(() => undefined);
  ok((await drawer.textContent()).includes('Module « Fiches usagers » ouvert'), 'L13-02 : frise d’activité');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  ok(
    (await drawer.count()) === 0 &&
      (await page.evaluate(() => document.activeElement?.textContent)) === 'Léa Exemple',
    'L13-02 : Échap ferme et rend le focus à la ligne',
  );

  // Accorder une tentative (quiz épuisé) depuis le menu ⋯ ; L38-12 : Camille est « Quiz non validé »
  await page.getByRole('button', { name: /^Statut\s*:/ }).click();
  await page.getByRole('menuitem', { name: 'Quiz non validé' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Actions pour Camille Exemple' }).click();
  await page.getByRole('menuitem', { name: 'Accorder une tentative' }).click();
  await page.waitForTimeout(300);
  ok(
    state.learners.learners.find((l) => l.id === 'l-4').modules.find((m) => m.demoId === 'm-quiz').max === 4,
    'L13-02 : tentative accordée (grant_quiz_attempt)',
  );
  await page.getByRole('button', { name: /^Statut\s*:/ }).click();
  await page.getByRole('menuitem', { name: 'À relancer' }).click();
  await page.waitForTimeout(200);

  // Export CSV : séparateur point-virgule, colonnes, trace
  await page.getByRole('button', { name: 'Exporter CSV' }).click();
  const ex = page.getByRole('dialog', { name: 'Exporter en CSV' });
  await ex.waitFor();
  ok(
    (await ex.getByRole('button', { name: /^Exporter \d+ lignes?$/ }).textContent()).includes('7 lignes'),
    'L13-04 : bouton compté (filtre)',
  );
  await ex.getByRole('checkbox', { name: /Détail par module/ }).check();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    ex.getByRole('button', { name: /^Exporter 7 lignes$/ }).click(),
  ]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  const head = csv.replace(/^﻿/, '').split('\r\n')[0];
  ok(
    head.startsWith('Nom;E-mail;Structure;Groupe;Identifié par;Formations;') &&
      head.includes('Logiciel métier · Quiz final'),
    'L13-04 : CSV UTF-8, point-virgule, détail par module',
  );
  ok(csv.split('\r\n').length === 8, 'L13-04 : une ligne par apprenant filtré');
  ok(
    state.audit?.some((a) => a.action === 'learners.export' && a.rows === 7),
    'L13-04 : export tracé (log_learners_export)',
  );

  // Suppression RGPD : confirmation par l'e-mail
  await page.getByRole('button', { name: 'Léa Exemple', exact: true }).click();
  await page.getByRole('button', { name: 'Supprimer ses données' }).click();
  const rg = page.getByRole('alertdialog', { name: /Supprimer les données de Léa Exemple/ });
  await rg.waitFor();
  const del = rg.getByRole('button', { name: 'Supprimer définitivement' });
  ok(await del.isDisabled(), 'L13-05 : désactivé tant que la saisie ne correspond pas');
  await rg.getByRole('textbox').fill('lea.exemple@mission-locale.example');
  ok(await del.isEnabled(), 'L13-05 : activé avec l’e‑mail exact');
  await del.click();
  await page.waitForTimeout(500);
  ok(
    !state.learners.learners.some((l) => l.id === 'l-1') &&
      state.audit.some((a) => a.action === 'learner.erase'),
    'L13-05 : données supprimées et tracées',
  );
  ok((await page.locator('.l13-table tbody tr').count()) === 6, 'L13-05 : apprenant retiré de la liste');

  // Vue par formation
  await page.getByRole('tab', { name: 'Par formation' }).click();
  await page.waitForSelector('.fo-grid');
  ok((await page.locator('.fo-card').count()) === 3, 'L13-03 : une carte par formation');
  ok(
    (await page.locator('.fo-card[aria-current="true"] h3').textContent()) === 'Logiciel métier',
    'L13-03 : carte choisie',
  );
  ok((await page.locator('.funnel .row').count()) === 4, 'L13-03 : avancement par module');
  ok(
    (await page.locator('.l13 .fd-help').first().textContent()).includes('plus gros décrochage'),
    'L13-03 : décrochage signalé',
  );
  await page
    .getByRole('button', { name: /Voir les apprenants qui n’ont pas validé le module Agenda/ })
    .click();
  await page.waitForSelector('.l13-table');
  ok(
    page.url().includes('module=m-agenda') && page.url().includes('formation=p-logiciel'),
    'L13-03 : clic sur un module ouvre la liste filtrée',
  );

  // r109 C3 : sans apprenant, « Exporter CSV » est grisé et dit pourquoi au survol et au clavier
  {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const s = await install(p);
    s.learners = { ...f.progress, learners: [] };
    let files = 0;
    p.on('download', () => (files += 1));
    await p.goto(`${APP}/#/learners`);
    const csv = p.getByRole('button', { name: 'Exporter CSV' });
    await csv.waitFor();
    ok(
      (await csv.getAttribute('aria-disabled')) === 'true' &&
        (await csv.getAttribute('aria-description')) === 'Aucun apprenant à exporter',
      'r109 C3 : 0 apprenant, « Exporter CSV » grisé, raison donnée au lecteur d’écran',
    );
    await csv.hover();
    await p.locator('.fd-tooltip', { hasText: 'Aucun apprenant à exporter' }).waitFor();
    await p.mouse.move(0, 0);
    await csv.focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(400);
    ok(files === 0, 'r109 C3 : info-bulle au survol, aucun fichier téléchargé');
    await p.close();
  }

  // Passage UX du 26/12 : la fiche en 390 px (FA-01), les textes et les icônes de l'activité (FA-02)
  for (const scheme of ['light', 'dark']) {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((th) => localStorage.setItem('fd.theme', th), scheme);
    const s = await install(p);
    const fx = learnersFixture();
    s.learners = fx.progress;
    s.learnerDetail = fx.detail;
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${APP}/#/learners?filtre=all`);
    const row = p.getByRole('button', { name: 'Camille Exemple', exact: true });
    await row.click();
    const d = p.getByRole('dialog', { name: 'Camille Exemple' });
    await d.getByText('« Quiz final » non réussi').first().waitFor();
    /** Le centre du titre et de « Fermer » appartient bien à la fiche : rien ne les recouvre. */
    const uncovered = () =>
      d.evaluate((el) =>
        ['#l13-dr-t', 'header button'].every((sel) => {
          const n = el.querySelector(sel);
          const r = n.getBoundingClientRect();
          return n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }),
      );
    ok(
      (await p.evaluate(() => document.documentElement.getAttribute('data-theme'))) === scheme,
      `FA-01 : thème ${scheme} appliqué`,
    );
    ok(await uncovered(), `FA-01 (${scheme}) : 390 px, le nom et « Fermer » sont visibles à l’ouverture`);
    ok(
      await p.evaluate(() => document.activeElement?.id === 'l13-dr-t'),
      `FA-01 (${scheme}) : le focus va au titre`,
    );
    const scrolled = await d.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    ok(scrolled > 0 && (await uncovered()), `FA-01 (${scheme}) : l’en-tête reste en place au défilement`);
    const text = (await d.textContent()).replace(/\s/g, ' ');
    ok(
      text.includes('3 tentatives sur 3') && !text.includes('(s)') && !text.includes('Quiz « Quiz final »'),
      `FA-02 (${scheme}) : pluriel des tentatives, « Quiz » sans doublon`,
    );
    ok(
      (await d.locator('.l13-ev--failed > svg.lucide-circle-x').count()) === 3 &&
        (await d.locator('.l13-ev--done > svg.lucide-circle-check').count()) === 1 &&
        (await d.locator('.l13-ev--identified > svg.lucide-user-check').count()) === 1,
      `FA-02 (${scheme}) : une icône par type dans l’activité`,
    );
    await p.keyboard.press('Escape');
    await d.waitFor({ state: 'detached' });
    const back = () => p.evaluate(() => document.activeElement?.textContent?.trim());
    ok((await back()) === 'Camille Exemple', `FA-01 (${scheme}) : Échap rend le focus à la ligne`);
    await row.click();
    await d.getByRole('button', { name: 'Fermer la fiche' }).click();
    await d.waitFor({ state: 'detached' });
    ok((await back()) === 'Camille Exemple', `FA-01 (${scheme}) : « Fermer » rend le focus à la ligne`);
    await p.close();
  }

  // Aucune formation : l'onglet désigne un panneau qui existe
  {
    const p = await ctx.newPage();
    const vide = await install(p);
    vide.learners = { ...learnersFixture().progress, paths: [], learners: [] };
    await p.goto(`${APP}/#/learners`);
    await p.locator('.fd-es').waitFor();
    const onglet = await p.getByRole('tab', { selected: true }).evaluate((t) => {
      const panneau = document.getElementById(t.getAttribute('aria-controls'));
      return { role: panneau?.getAttribute('role'), nom: panneau?.getAttribute('aria-labelledby') === t.id };
    });
    ok(
      onglet.role === 'tabpanel' && onglet.nom,
      `aucune formation : l’onglet choisi et son panneau sont reliés (${JSON.stringify(onglet)})`,
    );
    await p.close();
  }

  // Lecteur : pas de données nominatives
  state.tables.members[0].role = 'viewer';
  await page.goto(`${APP}/#/learners`);
  await page.reload();
  await page.waitForSelector('.fd-alert');
  ok((await page.locator('.l13-table').count()) === 0, 'L13 : lecteur sans accès aux données nominatives');

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
