/**
 * L27 (c) : Paramètres › Téléchargements (spec docs/ux/specs/l27-journal-telechargements.md §9, commit UX 47f2afbd).
 *  1. un éditeur ne voit pas l'entrée ; /settings/downloads le renvoie vers Paramètres ;
 *  2. journal vide : premier usage, aucun bouton dans l'état vide, « Exporter en CSV » en aria-disabled ;
 *  3. un export PDF depuis l'éditeur écrit une ligne « Téléchargé » (membre, démo, format) ;
 *  4. règle 4 désactivée puis appel direct de l'export par le serveur : ligne « Refusé », raison en nom accessible ;
 *  5. filtres Format, Membre et Résultat, puis période 7 j : adresse et résumé ;
 *  6. filtre sans résultat : EMPTY-01 sorte 2, « Effacer les filtres » rend toutes les lignes ;
 *  7. export CSV : lignes filtrées, et sa propre ligne « CSV » ;
 *  8. démo supprimée : « Démo supprimée » sans lien ; clé d'accès ; ancien membre ;
 *  9. axe sans violation, aucun débordement horizontal à 390 px ; lien depuis Sécurité.
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/journal-telechargements.e2e.cjs
 */
const fs = require('node:fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport, openExportFromShare } = require('./export-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const API = 'https://api.tutoclick.example';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const flat = (s) => s.replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== 1. Éditeur : ni entrée, ni page =====
  {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    const s = seed();
    s.tables.members[0].role = 'editor';
    await install(p, s);
    await p.goto(`${APP}/#/settings/downloads`);
    await p
      .waitForFunction(() => !location.hash.includes('downloads'), null, { timeout: 15000 })
      .catch(() => {});
    await p
      .locator('.st-nav')
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    ok(
      !p.url().includes('/settings/downloads') &&
        (await p.locator('.st-nav__item', { hasText: 'Téléchargements' }).count()) === 0,
      `éditeur : renvoyé vers Paramètres (${new URL(p.url()).hash}), pas d'entrée « Téléchargements »`,
    );
    await ctx.close();
  }

  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  seedExport(s);
  const t = s.tables;
  const ws = t.workspaces[0];
  const demo = t.demos[0];
  await install(p, s);
  const journal = async (query = '') => {
    const url = `${APP}/#/settings/downloads${query}`;
    // Même adresse : goto ne recharge pas (ancre seule) ; on recharge pour relire le journal
    if (p.url() === url) await p.reload();
    else await p.goto(url);
    await p.locator('.jt, .fd-es').first().waitFor();
    await p.waitForFunction(() => !document.querySelector('.jt-skel'));
  };

  // ===== 2. Journal vide : premier usage =====
  await journal();
  await p.locator('.fd-es__title', { hasText: 'Aucun téléchargement pour l’instant' }).waitFor();
  const csvBtn = p.getByRole('button', { name: 'Exporter en CSV' });
  ok(
    (await p.locator('.fd-es .fd-es__action').count()) === 0 &&
      (await p.locator('.jt-tools').count()) === 0 &&
      (await csvBtn.getAttribute('aria-disabled')) === 'true',
    'journal vide : premier usage, ni bouton ni filtres, « Exporter en CSV » en aria-disabled',
  );
  ok(
    (await p.locator('.st-nav__item[aria-current="page"]').innerText()).includes('Téléchargements') &&
      flat(await p.locator('h1').first().innerText()) === 'Téléchargements',
    'entrée « Téléchargements » active, titre de la page',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/journal-vide${sfx}.png` });

  // ===== 3. Export PDF depuis l'éditeur : ligne « Téléchargé » =====
  await openExportFromShare(p);
  await p.waitForFunction(() =>
    /\d+ pages/.test(document.querySelector('.x15-foot .fd-help')?.textContent || ''),
  );
  await Promise.all([
    p.waitForEvent('download'),
    p.locator('dialog.x15-dialog').getByRole('button', { name: 'Exporter en PDF' }).click(),
  ]);
  await journal();
  const first = p.locator('.jt-table tbody tr').first();
  ok(
    /Alice/.test(await first.locator('.jt-c-who').innerText()) &&
      /Vous/.test(await first.locator('.jt-c-who').innerText()) &&
      flat(await first.locator('.jt-c-demo a').innerText()) === demo.title &&
      flat(await first.locator('.stg-pill').innerText()) === 'PDF' &&
      flat(await first.locator('.fd-status-badge').innerText()) === 'Téléchargé',
    'export PDF : ligne « Téléchargé », membre « Alice · Vous », démo, format',
  );

  // ===== 4. Règle désactivée, appel direct du serveur : « Refusé » =====
  t.share_rules = [{ workspace_id: ws.id, exports_allowed: false }];
  const status = await p.evaluate(async (api) => {
    const r = await fetch(`${api}/functions/v1/exports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        demo: document.location.hash && '0b5c1f0e-0000-4000-8000-000000000001',
        format: 'scorm',
        options: { version: '1.2', pass: { kind: 'steps' }, stats: false },
      }),
    });
    return r.status;
  }, API);
  t.share_rules = [];
  // Lignes fictives en plus : démo supprimée, clé d'accès, ancien membre, ligne de 40 jours
  t.profiles.push({ id: 'u-parti', full_name: 'Sami Leroy', email: 'sami@acme.example' });
  (t.api_keys ||= []).push({
    id: '00000000-0000-4000-8000-0000000000k1',
    workspace_id: ws.id,
    name: 'LMS Acme',
  });
  const base = { workspace_id: ws.id, origin: 'client', reason: null, result: 'ok' };
  s.exportLog.push(
    {
      ...base,
      id: 'l-gone',
      demo_id: null,
      demo_title: 'Ancienne démo',
      format: 'pdf',
      actor_id: 'u-alice',
      created_at: ago(2),
    },
    {
      ...base,
      id: 'l-key',
      demo_id: demo.id,
      demo_title: demo.title,
      format: 'scorm',
      origin: 'server',
      size_bytes: 2400000,
      actor_id: null,
      api_key_id: '00000000-0000-4000-8000-0000000000k1',
      created_at: ago(3),
    },
    {
      ...base,
      id: 'l-parti',
      demo_id: demo.id,
      demo_title: demo.title,
      format: 'html',
      actor_id: 'u-parti',
      result: 'failed',
      reason: 'failed',
      created_at: ago(4),
    },
    {
      ...base,
      id: 'l-old',
      demo_id: demo.id,
      demo_title: demo.title,
      format: 'gif',
      actor_id: 'u-alice',
      created_at: ago(40),
    },
  );
  await journal();
  const refusedRow = p.locator('.jt-table tbody tr', {
    has: p.locator('.fd-status-badge', { hasText: 'Refusé' }),
  });
  const why = await refusedRow.first().locator('.jt-res__info').getAttribute('aria-label');
  ok(
    status === 403 &&
      (await refusedRow.count()) === 1 &&
      why === 'Les exports sont désactivés dans Sécurité › Règles de partage. Aucun fichier n’a été créé.',
    `règle désactivée, appel direct : HTTP ${status}, ligne « Refusé », raison « ${why} »`,
  );
  const summary = flat(await p.locator('.stg-sec__head p').innerText());
  ok(
    flat(await p.locator('#jt-title').innerText()) === '30 derniers jours' &&
      summary === '5 téléchargements, dont 1 refusé. Le journal garde 12 mois.',
    `résumé 30 jours : « ${summary} »`,
  );

  // ===== 8. Démo supprimée, clé d'accès, ancien membre =====
  const gone = p.locator('.jt-table tbody tr', { hasText: 'Démo supprimée' });
  const keyRow = p.locator('.jt-table tbody tr', { hasText: /Clé d’accès «\s?LMS Acme\s?»/ });
  const parti = p.locator('.jt-table tbody tr', { hasText: 'Sami Leroy' });
  ok(
    (await gone.count()) === 1 && (await gone.locator('.jt-c-demo a').count()) === 0,
    'démo supprimée : « Démo supprimée », sans lien',
  );
  ok(
    (await keyRow.count()) === 1 && /2,4\sMo/.test(flat(await keyRow.locator('.jt-c-fmt').innerText())),
    `clé d'accès : nom de la clé, taille du fichier du serveur (${flat(await keyRow.locator('.jt-c-fmt').innerText())})`,
  );
  ok(
    /Ancien membre/.test(await parti.locator('.jt-c-who').innerText()) &&
      flat(await parti.locator('.fd-status-badge').innerText()) === 'Échec',
    'ancien membre : nom gardé, « Ancien membre » ; résultat « Échec »',
  );
  // Recette UX (P2, 1440) : démo d'au moins 240 px sur une ligne, date sans retour, « Ancien membre » sous le nom
  const geo = await p.evaluate(() => {
    const row = [...document.querySelectorAll('.jt-table tbody tr')].find((r) =>
      /Sami Leroy/.test(r.textContent),
    );
    const demo = document.querySelector('.jt-table tbody .jt-c-demo');
    const link = demo?.querySelector('.jt-demo');
    const lh = link ? parseFloat(getComputedStyle(link).lineHeight) || 20 : 20;
    const name = row?.querySelector('.jt-who__name');
    const sub = row?.querySelector('.jt-who .jt-ver');
    const date = document.querySelector('.jt-table tbody .jt-date');
    return {
      demoW: Math.round(demo?.getBoundingClientRect().width ?? 0),
      oneLine: !!link && link.getBoundingClientRect().height <= lh * 1.5,
      below: !!name && !!sub && sub.getBoundingClientRect().top >= name.getBoundingClientRect().bottom - 1,
      nameCut: !!name && name.scrollWidth > name.clientWidth,
      dateOne:
        !!date && date.getBoundingClientRect().height <= parseFloat(getComputedStyle(date).lineHeight) * 1.5,
      // Le tableau tient dans sa section, sans déborder à droite
      fits:
        document.querySelector('.jt-table').getBoundingClientRect().right <=
        document.querySelector('.jt').getBoundingClientRect().right + 1,
    };
  });
  ok(
    geo.demoW >= 240 && geo.oneLine && geo.below && !geo.nameCut && geo.dateOne && geo.fits,
    `1440 : colonne Démo ${geo.demoW} px, nom sur une ligne, « Ancien membre » sous le nom, date d'un bloc, sans débordement (${JSON.stringify(geo)})`,
  );
  const dateTip = await first.locator('time').getAttribute('data-tip');
  ok(
    /\(UTC[+-]\d+\) · Fabriqué dans le navigateur$/.test(dateTip ?? '') &&
      !!(await first.locator('time').getAttribute('datetime')),
    `date : <time datetime>, infobulle avec fuseau et origine (« ${dateTip} »)`,
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/journal-plein${sfx}.png` });
  const axe = await new AxeBuilder({ page: p }).include('main').analyze();
  ok(axe.violations.length === 0, `axe, journal rempli (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== 5. Filtres et période : adresse et résumé =====
  const filter = (name) => p.locator('.jt-filters .fd-filter', { hasText: name });
  /** Attend la fin du rechargement qui suit un changement d'adresse (squelettes apparus puis partis). */
  const settled = async (before) => {
    await p.waitForFunction((u) => location.href !== u, before);
    await p.waitForFunction(() => !document.querySelector('.jt-skel'));
    await p.waitForTimeout(150);
  };
  const choose = async (name, item) => {
    const before = p.url();
    await filter(name).click();
    await p.getByRole('menuitem', { name: item, exact: true }).click();
    await settled(before);
  };
  await choose('Format', 'SCORM');
  await choose('Résultat', 'Refusé');
  await choose('Membre', 'Alice');
  const hash = decodeURIComponent(new URL(p.url()).hash);
  const sum = flat(await p.locator('.stg-sec__head p').innerText());
  ok(
    /format=scorm/.test(hash) &&
      /resultat=refused/.test(hash) &&
      /membre=u:u-alice/.test(hash) &&
      sum === '1 téléchargement correspond aux filtres.' &&
      (await p.locator('.jt-filters .fd-filter--active').count()) === 3,
    `filtres Format, Résultat, Membre : adresse (${hash}) et résumé « ${sum} »`,
  );
  await p.goto(`${APP}/#/settings/downloads`);
  await journal();
  let before = p.url();
  await p.getByRole('radio', { name: '90 j' }).click();
  await settled(before);
  const n90 = await p.locator('.jt-table tbody tr').count();
  before = p.url();
  await p.getByRole('radio', { name: '7 j' }).click();
  await settled(before);
  ok(
    /periode=7/.test(p.url()) &&
      flat(await p.locator('#jt-title').innerText()) === '7 derniers jours' &&
      n90 === 6 &&
      (await p.locator('.jt-table tbody tr').count()) === 5,
    `période : 90 j (${n90} lignes, dont celle de 40 jours), puis 7 j dans l'adresse et le titre`,
  );

  // ===== 6. Aucun résultat, puis « Effacer les filtres » =====
  await choose('Format', 'GIF');
  await p.locator('.fd-es__title', { hasText: 'Aucun téléchargement ne correspond à ces filtres' }).waitFor();
  await p.getByRole('button', { name: 'Effacer les filtres' }).click();
  await p.waitForFunction(() => !document.querySelector('.jt-skel') && document.querySelector('.jt-table'));
  ok(
    !/format=|periode=/.test(p.url()) && (await p.locator('.jt-table tbody tr').count()) === 5,
    'aucun résultat : EMPTY-01, « Effacer les filtres » rend les lignes et remet 30 j',
  );

  // ===== 7. Export CSV : lignes filtrées, et sa propre ligne « CSV » =====
  await choose('Format', 'PDF');
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: 'Exporter en CSV' }).click(),
  ]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  const lines = csv.trim().split('\r\n');
  ok(
    /^telechargements-.+-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()) &&
      csv.startsWith('﻿date_iso;membre;email;cle_acces;demo;') &&
      lines.length === 3 &&
      lines.slice(1).every((l) => l.split(';')[7] === 'pdf') &&
      s.exportLog.at(-1).format === 'csv',
    `export CSV : ${dl.suggestedFilename()}, ${lines.length - 1} lignes PDF, ligne « csv » au journal`,
  );

  // ===== 9. 390 px : cartes, pas de débordement ; lien depuis Sécurité =====
  // Clé d'accès au nom long : le nom se tronque, la date et l'heure restent d'un bloc (dette du 16/12)
  t.api_keys[0].name = 'Plateforme de formation régionale des Missions Locales';
  await p.setViewportSize({ width: 390, height: 844 });
  await journal();
  const subs = await p.locator('td.jt-sub').evaluateAll((els) =>
    els.map((el) => {
      const who = el.querySelector('.jt-sub__who').getBoundingClientRect();
      const date = el.querySelector('.jt-sub__date');
      const r = date.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(date).lineHeight);
      return {
        text: el.textContent,
        oneLine: r.height <= line + 1 && Math.abs(r.top - who.top) < 1,
        inside: r.right <= el.getBoundingClientRect().right + 0.5,
      };
    }),
  );
  const long = subs.find((x) => /Plateforme/.test(x.text));
  ok(
    !!long && subs.every((x) => x.oneLine && x.inside),
    `390 px : date et heure d’un bloc sur la ligne du nom, nom long tronqué (${subs.length} cartes)`,
  );
  const sizes = await p.locator('.jt-size').evaluateAll((els) =>
    els.map((el) => {
      const pill = el.closest('.jt-fmt').querySelector('.stg-pill').getBoundingClientRect();
      return Math.abs(el.getBoundingClientRect().right - pill.right);
    }),
  );
  ok(
    sizes.length > 0 && sizes.every((d) => d < 1),
    `390 px : taille du fichier alignée à droite sous la pastille (écarts ${sizes.join(', ')})`,
  );
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const thead = await p.locator('.jt-table thead').evaluate((el) => getComputedStyle(el).display);
  ok(
    overflow <= 0 && thead !== 'none',
    `390 px : aucun débordement (${overflow}), en-tête du tableau lisible`,
  );
  const axe390 = await new AxeBuilder({ page: p }).include('main').analyze();
  ok(axe390.violations.length === 0, `axe à 390 px (${axe390.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/journal-390${sfx}.png`, fullPage: true });
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`${APP}/#/settings/security`);
  await p.getByRole('link', { name: 'Voir le journal des téléchargements' }).click();
  await p.waitForFunction(() => location.hash.includes('/settings/downloads'));
  ok(true, 'Sécurité : lien « Voir le journal des téléchargements »');

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
