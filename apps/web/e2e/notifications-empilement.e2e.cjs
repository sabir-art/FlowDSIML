/**
 * r094 : le panneau Notifications passe au-dessus de tout le contenu de la page. Avant le correctif, il restait
 * enfermé dans le contexte d'empilement de l'en-tête collant (z-index 5) et les boutons « ⋯ » des cartes de
 * démo (z-index 10) s'affichaient par-dessus, sur « Notifications des 30 derniers jours » et « Préférences ».
 * Vérifié avec elementFromPoint au centre de chaque « ⋯ » couvert par le panneau. Le panneau étant rendu dans
 * le portail, l'ordre de tabulation d'avant est aussi vérifié (cloche ↔ panneau ↔ élément suivant).
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const BASE = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

function withCards() {
  const s = seed();
  const base = s.tables.demos[0];
  for (let i = 0; i < 10; i++)
    s.tables.demos.push({
      ...base,
      id: `0b5c1f0e-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`,
      title: `Démo ${i + 1}`,
    });
  return s;
}

(async () => {
  const b = await chromium.launch();
  const page = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (cond, label) => {
    console.log(`${cond ? 'ok' : 'NOT OK'} - ${label}`);
    if (!cond) process.exitCode = 1;
  };
  await install(page, withCards());
  await page.goto(`${BASE}/#/`);
  await page.locator('.demo-head .menu-trigger').nth(11).waitFor();
  // La grille défile sous l'en-tête : les cartes de la première rangée passent sous le panneau
  await page.mouse.move(900, 600);
  await page.mouse.wheel(0, 250);
  await page.waitForTimeout(300);

  const bell = page.locator('.nb-bell');
  await bell.click();
  const dlg = page.getByRole('dialog', { name: 'Notifications' });
  await dlg.waitFor();

  const probe = await page.evaluate(() => {
    const pop = document.querySelector('.nb-pop');
    const pr = pop.getBoundingClientRect();
    const inside = (x, y) => x >= pr.left && x <= pr.right && y >= pr.top && y <= pr.bottom;
    const covered = [];
    for (const t of document.querySelectorAll('.demo-head .menu-trigger')) {
      const r = t.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (!inside(x, y)) continue;
      covered.push(pop.contains(document.elementFromPoint(x, y)));
    }
    // Les deux lignes du pied du panneau, où le propriétaire voyait les « ⋯ »
    const foot = [...pop.querySelectorAll('.nb-foot .fd-help, .nb-foot a')].map((el) => {
      const r = el.getBoundingClientRect();
      const hits = [];
      for (let x = r.left + 2; x < r.right; x += 8)
        hits.push(pop.contains(document.elementFromPoint(x, r.top + r.height / 2)));
      return hits.every(Boolean);
    });
    return { covered, foot };
  });
  ok(probe.covered.length >= 2, `au moins 2 « ⋯ » de cartes sous le panneau (${probe.covered.length})`);
  ok(
    probe.covered.length > 0 && probe.covered.every(Boolean),
    'r094 : aucun « ⋯ » de carte au-dessus du panneau (elementFromPoint)',
  );
  ok(
    probe.foot.length === 2 && probe.foot.every(Boolean),
    'r094 : « Notifications des 30 derniers jours » et « Préférences » entièrement visibles',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/r094-notifications-cartes${sfx}.png` });

  // Le panneau reste ancré sous la cloche
  const [bb, pb] = await Promise.all([bell.boundingBox(), dlg.boundingBox()]);
  ok(
    Math.abs(pb.y - (bb.y + bb.height + 8)) <= 1 && Math.abs(pb.x + pb.width - (bb.x + bb.width)) <= 1,
    'panneau ancré sous la cloche, aligné à droite',
  );

  // Ordre de tabulation : Maj+Tab depuis le premier élément revient à la cloche, Tab depuis « Préférences »
  // passe à l'élément qui suit la cloche dans la page (le panneau est dans le portail)
  await dlg.getByRole('button', { name: 'Fermer' }).focus();
  const first = await dlg.evaluate((d) => {
    const f = d.querySelector('button, a[href]');
    f.focus();
    return f.getAttribute('aria-label') || f.textContent;
  });
  await page.keyboard.press('Shift+Tab');
  ok(
    await page.evaluate(() => document.activeElement?.classList.contains('nb-bell')),
    `Maj+Tab depuis le premier élément (« ${first.trim()} ») : retour à la cloche`,
  );
  await dlg.getByRole('link', { name: 'Préférences' }).focus();
  const expected = await page.evaluate(() => {
    const sel =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const pop = document.querySelector('.nb-pop');
    const all = [...document.querySelectorAll(sel)].filter(
      (el) => el.offsetParent !== null && !pop.contains(el),
    );
    return all.indexOf(document.querySelector('.nb-bell')) + 1;
  });
  await page.keyboard.press('Tab');
  const landed = await page.evaluate(() => {
    const sel =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const pop = document.querySelector('.nb-pop');
    const all = [...document.querySelectorAll(sel)].filter(
      (el) => el.offsetParent !== null && !pop.contains(el),
    );
    return all.indexOf(document.activeElement);
  });
  ok(expected > 0 && landed === expected, 'Tab depuis « Préférences » : élément qui suit la cloche');

  // Échap ferme et rend le focus à la cloche
  await dlg.getByRole('tab', { name: 'Toutes' }).focus();
  await page.keyboard.press('Escape');
  ok((await dlg.count()) === 0, 'Échap ferme le panneau');
  ok(
    await page.evaluate(() => document.activeElement?.classList.contains('nb-bell')),
    'Échap : focus rendu à la cloche',
  );

  // Clic sur une carte (hors du panneau) : il se ferme
  await bell.click();
  await dlg.waitFor();
  await page.mouse.click(600, 700);
  ok((await dlg.count()) === 0, 'clic hors du panneau : fermé');

  // 390 px : panneau pleine largeur (16 px de marge) au-dessus de la grille, aucun « ⋯ » par-dessus
  const mob = await (await themedContext(b, { viewport: { width: 390, height: 844 } })).newPage();
  mob.on('pageerror', (e) => errors.push(e.message));
  await install(mob, withCards());
  await mob.goto(`${BASE}/#/`);
  await mob.locator('.demo-head .menu-trigger').nth(2).waitFor();
  await mob.mouse.move(200, 600);
  await mob.mouse.wheel(0, 700);
  await mob.waitForTimeout(300);
  await mob.locator('.nb-bell').first().click();
  await mob.getByRole('dialog', { name: 'Notifications' }).waitFor();
  const small = await mob.evaluate(() => {
    const pop = document.querySelector('.nb-pop');
    const pr = pop.getBoundingClientRect();
    // Grille de points sur toute la surface du panneau : chacun appartient au panneau
    const res = [];
    for (let x = pr.left + 4; x < pr.right - 4; x += 20)
      for (let y = pr.top + 4; y < pr.bottom - 4; y += 20)
        res.push(pop.contains(document.elementFromPoint(x, y)));
    const under = [...document.querySelectorAll('.demo-head .menu-trigger')].some((t) => {
      const r = t.getBoundingClientRect();
      return r.top < pr.bottom && r.bottom > pr.top;
    });
    return { res, under, left: Math.round(pr.left), right: Math.round(window.innerWidth - pr.right) };
  });
  ok(small.under, '390 px : des « ⋯ » de cartes passent sous le panneau');
  ok(
    small.left === 16 && small.right === 16,
    `390 px : panneau à 16 px des bords (${small.left}/${small.right})`,
  );
  ok(
    small.res.length > 0 && small.res.every(Boolean),
    `390 px : rien de la page au-dessus du panneau (${small.res.length} points)`,
  );
  if (SHOTS) await mob.screenshot({ path: `${SHOTS}/r094-notifications-390${sfx}.png` });

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
