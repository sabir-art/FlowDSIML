/**
 * Lot 2c (F4 §3) : sections du centre de formation, côté administration (#/center). Données inventées.
 *  - carte « Sections » : Parcours avec badge, « Ajouter une section » (Collection, Automatique) ;
 *  - Collection : titre obligatoire, démos publiées cochées ; Automatique : récente puis par étiquette ;
 *  - Alt + flèches, menu ⋯ (Renommer, Masquer, Supprimer avec confirmation) ; `paths` reste aligné ;
 *  - aperçu en direct, publication ; 390 px sans défilement horizontal ; axe.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  seedCenterTables(s);
  await install(p, s);
  const tc = () => s.tables.training_centers[0];
  const wait = () => p.waitForTimeout(800);
  await p.goto(`${APP}/#/center`);
  await p.waitForSelector('.cfg14');
  const card = p.locator('section.fd-card:has(#c-vis)');
  const row = (title) => card.locator('ul.vis > li', { hasText: title });

  // ===== Carte « Sections » =====
  ok(
    (await card.getByRole('heading', { name: 'Sections' }).count()) === 1 &&
      (await card.locator('ul.vis > li[data-type="path"] .vis-type', { hasText: 'Parcours' }).count()) ===
        (await card.locator('ul.vis > li').count()),
    'carte « Sections » : chaque formation est un Parcours avec son badge',
  );

  // ===== Collection =====
  await card.getByRole('button', { name: 'Ajouter une section' }).click();
  await p.getByRole('menuitem', { name: /Collection/ }).click();
  const dlg = p.getByRole('dialog', { name: 'Nouvelle collection' });
  await dlg.waitFor();
  await dlg.getByRole('button', { name: 'Enregistrer' }).click();
  ok(
    (await dlg.getByText('Donnez un titre à la section.').count()) === 1 && !tc().draft.sections,
    'Collection : titre obligatoire, rien n’est enregistré sans lui',
  );
  await dlg.getByLabel('Titre de la section').fill('Pour bien démarrer');
  await dlg.getByRole('checkbox', { name: 'Prise en main' }).check();
  await dlg.getByRole('checkbox', { name: 'Saisir un rendez-vous' }).check();
  ok((await dlg.getByText('2 modules choisis').count()) === 1, 'Collection : nombre de modules choisis');
  if (SHOTS) await dlg.screenshot({ path: `${SHOTS}/centre-sections-collection${sfx}.png` });
  await dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await wait();
  const col = () => tc().draft.sections.find((x) => x.type === 'collection');
  ok(
    col()?.title === 'Pour bien démarrer' &&
      JSON.stringify(col().demoIds) === JSON.stringify(['m-prise', 'x-rdv']) &&
      (await row('Pour bien démarrer').locator('.vis-type').innerText()).includes('Collection') &&
      (await row('Pour bien démarrer').locator('small').innerText()).startsWith('Collection · 2 modules'),
    'Collection enregistrée dans le brouillon, badge et « Collection · 2 modules »',
  );
  ok(
    tc().draft.paths.length === tc().draft.sections.filter((x) => x.type === 'path').length,
    '`paths` reste aligné sur les Parcours des sections',
  );

  // ===== Automatique =====
  await card.getByRole('button', { name: 'Ajouter une section' }).click();
  await p.getByRole('menuitem', { name: /Automatique/ }).click();
  const auto = p.getByRole('dialog', { name: 'Nouvelle section automatique' });
  await auto.getByLabel('Titre de la section').fill('Nouveautés');
  ok(
    (await auto.getByLabel('Publiés depuis moins de (jours)').inputValue()) === '30',
    'Automatique : 30 jours par défaut',
  );
  if (SHOTS) await auto.screenshot({ path: `${SHOTS}/centre-sections-automatique${sfx}.png` });
  await auto.getByRole('button', { name: 'Enregistrer' }).click();
  await wait();
  const aut = () => tc().draft.sections.find((x) => x.type === 'auto');
  ok(
    aut()?.rule.by === 'recent' &&
      aut().rule.days === 30 &&
      aut().limit === 12 &&
      (await row('Nouveautés').locator('small').innerText())
        .replace(/\u00a0/g, ' ')
        .includes('12 modules au plus') &&
      (await row('Nouveautés').locator('small').innerText())
        .replace(/\u00a0/g, ' ')
        .includes('publiés depuis moins de 30 jours'),
    'Automatique récente enregistrée (30 jours, 12 modules)',
  );

  // ===== Ordre au clavier =====
  const before = tc().draft.sections.map((x) => x.id);
  await row('Nouveautés').getByRole('checkbox').focus();
  await p.keyboard.press('Alt+ArrowUp');
  await wait();
  const after = tc().draft.sections.map((x) => x.id);
  ok(
    after[after.length - 2] === before[before.length - 1] &&
      (await row('Nouveautés')
        .getByRole('checkbox')
        .evaluate((el) => el === document.activeElement)),
    'Alt + flèche haut : la section monte, le focus reste sur sa case',
  );
  // Tout en haut : l'aperçu (4 cartes au plus) la montre en premier
  for (let k = 0; k < after.length; k++) await p.keyboard.press('Alt+ArrowUp');
  await wait();
  ok(
    tc().draft.sections[0].type === 'auto' &&
      (await p.locator('.pvw .m-c .tt').first().innerText()) === 'Nouveautés',
    'aperçu mis à jour en direct, dans l’ordre des sections',
  );

  // ===== Menu ⋯ : modifier (étiquette), renommer, masquer, supprimer =====
  await card.getByRole('button', { name: 'Options de la section Nouveautés' }).click();
  await p.getByRole('menuitem', { name: 'Modifier' }).click();
  const ed = p.getByRole('dialog', { name: /Modifier/ });
  await ed.getByRole('radio', { name: 'Par étiquettes' }).check();
  await ed.getByRole('checkbox', { name: 'Bureautique' }).check();
  await ed.getByRole('button', { name: 'Enregistrer' }).click();
  await wait();
  ok(
    aut().rule.by === 'tag' &&
      JSON.stringify(aut().rule.tagIds) === JSON.stringify(['tg-2']) &&
      (await row('Nouveautés').locator('small').innerText()).includes('étiquettes'),
    'Automatique passée à une règle d’étiquette (Bureautique)',
  );
  await card.getByRole('button', { name: 'Options de la section Pour bien démarrer' }).click();
  await p.getByRole('menuitem', { name: 'Renommer' }).click();
  const rn = p.getByRole('dialog', { name: /Renommer/ });
  ok((await rn.getByRole('checkbox').count()) === 0, 'Renommer : seul le titre est proposé');
  await rn.getByLabel('Titre de la section').fill('Bien démarrer');
  await rn.getByRole('button', { name: 'Enregistrer' }).click();
  await wait();
  ok(col().title === 'Bien démarrer', 'Renommer : titre enregistré');
  await card.getByRole('button', { name: 'Options de la section Bien démarrer' }).click();
  await p.getByRole('menuitem', { name: 'Masquer' }).click();
  await wait();
  ok(
    col().visible === false && (await row('Bien démarrer').getAttribute('class')) === 'off',
    'Masquer : section masquée',
  );
  await card.getByRole('button', { name: 'Options de la section Bien démarrer' }).click();
  await p.getByRole('menuitem', { name: 'Supprimer' }).click();
  const del = p.getByRole('alertdialog').or(p.getByRole('dialog', { name: /Supprimer la section/ }));
  await del.getByRole('button', { name: 'Supprimer la section' }).click();
  await wait();
  ok(
    !col() && (await row('Bien démarrer').count()) === 0,
    'Supprimer (après confirmation) : section retirée',
  );

  const axe = await new AxeBuilder({ page: p }).include('section.fd-card:has(#c-vis)').analyze();
  ok(axe.violations.length === 0, `axe, carte « Sections » (${axe.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/centre-sections-admin${sfx}.png` });

  // ===== Publication =====
  await p.getByRole('button', { name: 'Publier les modifications' }).click();
  await wait();
  ok(
    Array.isArray(tc().published.sections) && tc().published.sections.some((x) => x.title === 'Nouveautés'),
    'publication : les sections partent avec le centre',
  );

  // ===== 390 px =====
  await p.setViewportSize({ width: 390, height: 844 });
  await wait();
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 0, `390 px : pas de défilement horizontal (${over} px)`);
  // Recette UX 837d3a6d (P3) : ligne 2 = badge à gauche, flèches et ⋯ à droite, sur la même ligne
  const lay = await row('Nouveautés').evaluate((li) => {
    const r = (sel) => li.querySelector(sel).getBoundingClientRect();
    const title = li.querySelector('b').getBoundingClientRect();
    const badge = r('.vis-type');
    const up = r('.vis-move button');
    const more = r('.vis-acts > :last-child button, .vis-acts > button:last-child');
    return {
      row2: badge.top > title.bottom,
      same:
        Math.abs(badge.top + badge.height / 2 - (more.top + more.height / 2)) < 6 &&
        Math.abs(up.top - more.top) < 6,
      order: badge.right <= up.left && up.right <= more.left,
    };
  });
  ok(
    lay.row2 && lay.same && lay.order,
    `390 px : badge, flèches et ⋯ sur la 2e ligne (${JSON.stringify(lay)})`,
  );
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/centre-sections-admin-390${sfx}.png` });

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
