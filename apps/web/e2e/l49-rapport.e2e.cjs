/**
 * Recette L49 P2 (docs/ux/specs/l49-securite-html.md §3). Données fictives (example).
 *  - éditeur, outil Étape d'une page HTML : section « Sécurité de la page » (groupe nommé), statut écrit
 *    avec un point de 8 px (pas de badge), phrase, « Détail » qui déplie les compteurs (chiffres à droite) ;
 *  - « Page sûre », « Éléments neutralisés », page plus ancienne sans rapport ;
 *  - D16 : scripts et actions au clic rejoués, plus comptés comme retirés ; page vivante : ligne neutre
 *    « n scripts rejoués » ;
 *  - modale Publier : ligne « n pages analysées : x sûres, y avec éléments retirés » ; axe.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/l49-rapport.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const S = [1, 2, 3, 4].map((i) => `0b5c1f0e-0000-4000-8000-0000000004${i}0`);
const SAFE = { scripts: 0, handlers: 0, frames: 0, forms: 0, externalLinks: 2, piiReplaced: 1, other: 0 };
const REMOVED = { scripts: 2, handlers: 3, frames: 1, forms: 1, externalLinks: 0, piiReplaced: 0, other: 4 };
// Page 3 : page vivante, scripts et actions au clic comptés par le serveur sur la copie fixe (D16 : rejoués)
const SECURITY = [SAFE, REMOVED, { ...SAFE, externalLinks: 0, scripts: 5, handlers: 2 }, null];
const page = (h1) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${h1}</title></head><body><main><h1>${h1}</h1><p>Acme</p></main></body></html>`;

(async () => {
  const b = await chromium.launch();
  const dark = process.env.THEME === 'dark';
  const p = await (
    await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  ).newPage();
  const shot = (name) =>
    process.env.SHOTS_DIR &&
    p.screenshot({ path: `${process.env.SHOTS_DIR}/${name}-${dark ? 'sombre' : 'clair'}.png` });
  const errors = [];
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
  });
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  state.htmlPages = {};
  const titles = ['Tableau de bord', 'Formulaire', 'Rapports', 'Ancienne page'];
  S.forEach((id, i) => {
    const path = `${ws}/${DEMO}/${id}.html`;
    state.htmlPages[path] = page(titles[i]);
    const meta = { title: titles[i], url: `https://app.acme.example/${i}`, viewport: { w: 1280, h: 720 } };
    if (SECURITY[i]) meta.security = { ...SECURITY[i], analyzedAt: '2026-11-21T02:00:00Z' };
    if (i === 2)
      meta.live = { scripts: [1, 2, 3].map((n) => ({ id: `s${n}`, category: 'page', keep: true })) };
    state.tables.steps.unshift({
      ...base,
      id,
      position: -4 + i,
      kind: 'html',
      title: titles[i],
      image_path: null,
      html_path: path,
      html_live_path: i === 2 ? `${ws}/${DEMO}/${id}.json` : null,
      html_ops: [],
      html_meta: meta,
    });
  });
  state.tables.steps.sort((a, b) => a.position - b.position);
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
  const sec = p.getByRole('group', { name: 'Sécurité de la page' });
  const goStep = async (i) => {
    await p.locator('.rail-list .step').nth(i).click();
    await p.frameLocator('.html-stage iframe').locator('h1', { hasText: titles[i] }).waitFor();
    await p.waitForTimeout(150);
  };

  // ===== Page sûre =====
  await sec.waitFor();
  ok((await sec.locator('.hsec-status strong').innerText()) === 'Page sûre', 'page 1 : « Page sûre »');
  const dot = await sec
    .locator('.hsec-dot')
    .evaluate((el) => [
      getComputedStyle(el).width,
      getComputedStyle(el).height,
      el.getAttribute('aria-hidden'),
    ]);
  ok(dot.join() === '8px,8px,true', `statut : point de 8 px masqué aux lecteurs d’écran (${dot.join()})`);
  ok((await sec.locator('.badge, .fd-badge').count()) === 0, 'statut : ni badge ni fond');
  ok(
    (await sec.locator('.help').innerText()) === 'Rien à neutraliser sur cette page.',
    'phrase : « Rien à neutraliser sur cette page. »',
  );
  const detail = sec.getByRole('button', { name: 'Détail' });
  ok((await detail.getAttribute('aria-expanded')) === 'false', '« Détail » replié');
  ok(await sec.getByRole('list').isHidden(), 'compteurs masqués');
  await detail.click();
  ok((await detail.getAttribute('aria-expanded')) === 'true', '« Détail » déplié');
  const rows = await sec
    .locator('.hsec-list li')
    .evaluateAll((li) => li.map((x) => [x.children[0].textContent, x.children[1].textContent]));
  ok(
    rows.length === 4,
    `4 compteurs (« autres » masqué à 0 ; D16 : ni scripts ni actions au clic) : ${rows.length}`,
  );
  ok(
    rows.some(([l, n]) => l === 'Liens externes désactivés' && n === '2') &&
      rows.some(([l, n]) => l === 'Donnée personnelle remplacée' && n === '1') &&
      rows.some(([l, n]) => l === 'Formulaire neutralisé' && n === '0') &&
      !rows.some(([l]) => /Script|Action au clic/.test(l)),
    'libellés accordés au nombre, chiffre à part ; plus de « Script retiré » (D16)',
  );
  const num = await sec
    .locator('.hsec-n')
    .first()
    .evaluate((el) => [getComputedStyle(el).fontVariantNumeric, el.getBoundingClientRect().right]);
  const listRight = await sec.locator('.hsec-list').evaluate((el) => el.getBoundingClientRect().right);
  ok(num[0].includes('tabular-nums') && Math.abs(num[1] - listRight) < 1, 'chiffres à droite, tabular-nums');
  await shot('rapport-sure');
  const axe = await new AxeBuilder({ page: p })
    .include('.hsec')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  ok(axe.violations.length === 0, `axe section : ${axe.violations.map((v) => v.id).join(', ') || '0'}`);

  // ===== Éléments neutralisés =====
  await goStep(1);
  ok(
    (await sec.locator('.hsec-status strong').innerText()) === 'Éléments neutralisés',
    'page 2 : « Éléments neutralisés »',
  );
  ok(
    (await sec.locator('.help').innerText()) ===
      'Ce que la page envoie au site ne part pas\u00a0: elle reçoit un succès fictif. La page est publiable.',
    'phrase : succès fictif, publiable',
  );
  ok((await sec.locator('.hsec-dot.is-removed').count()) === 1, 'point « warning »');
  ok(
    (await sec.getByRole('button', { name: 'Détail' }).getAttribute('aria-expanded')) === 'false',
    'autre étape : « Détail » replié de nouveau',
  );
  await sec.getByRole('button', { name: 'Détail' }).click();
  ok(
    (await sec.locator('.hsec-list li').count()) === 5 &&
      (await sec.locator('.hsec-list li').last().innerText()).replace(/\s+/g, ' ') ===
        'Autres éléments neutralisés 4',
    '« autres éléments neutralisés » affiché quand il est différent de 0',
  );
  await shot('rapport-neutralises');

  // ===== Démo guidée : l'enregistrement vivant n'est pas rejoué (spec html-guidee-copie-fixe, 20/12) =====
  await goStep(2);
  ok(
    (await sec.locator('.hsec-status strong').innerText()) === 'Page sûre' &&
      (await sec.locator('.help').innerText()) === 'Rien à neutraliser sur cette page.',
    'page avec enregistrement vivant : scripts et actions au clic du rapport ne la rendent pas « neutralisée »',
  );
  await sec.getByRole('button', { name: 'Détail' }).click();
  ok(
    !(await sec.locator('.hsec-list').innerText()).includes('rejoué'),
    'démo guidée : pas de ligne « scripts rejoués » (la copie fixe est montrée)',
  );
  ok(
    (await p.locator('main, body').first().innerText()).includes(
      'la page telle qu’elle était à la capture, champs vidés et données personnelles remplacées.',
    ),
    'inspecteur : aide de la démo guidée (copie fixe partout)',
  );

  // ===== Sandbox (D16) : page vivante, scripts rejoués =====
  const kindBefore = state.tables.demos.find((d) => d.id === DEMO).kind;
  state.tables.demos.find((d) => d.id === DEMO).kind = 'sandbox';
  await p.reload();
  await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
  await goStep(2);
  await sec.getByRole('button', { name: 'Détail' }).click();
  const first = sec.locator('.hsec-list li').first();
  ok(
    (await first.innerText()) === '3 scripts rejoués' &&
      (await first.locator('.hsec-n').count()) === 0 &&
      (await first.getAttribute('class')) === 'hsec-neutral',
    'Sandbox, page vivante : ligne neutre « 3 scripts rejoués », sans chiffre en regard ni alerte',
  );
  // Inspecteur (aide de l'étape HTML, D16) et rapport d'une page vivante
  ok(
    (await p.locator('main, body').first().innerText()).includes(
      'Fixe dans l’éditeur\u202f; dans l’aperçu et la démo publiée, elle garde ses scripts',
    ),
    'Sandbox, inspecteur : aide D16 (fixe dans l’éditeur, vivante dans l’aperçu et la démo publiée)',
  );
  await shot('rapport-vivante');
  // Le reste de la recette sur la démo guidée
  state.tables.demos.find((d) => d.id === DEMO).kind = kindBefore;
  await p.reload();
  await p.frameLocator('.html-stage iframe').locator('h1').waitFor();

  // ===== Page plus ancienne : pas de rapport =====
  await goStep(3);
  ok(
    (await sec.innerText()).includes('Page capturée avant l’analyse de sécurité\u00a0: pas de rapport.'),
    'page sans rapport : expliquée, sans statut',
  );

  // ===== Modale Publier =====
  await p.getByRole('button', { name: 'Publier' }).click();
  const dlg = p.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  // PB-01 : le bilan est replié sur une ligne
  await dlg.getByRole('button', { name: 'Voir le détail' }).click();
  const line = (await dlg.locator('.gdpr-summary li').allInnerTexts()).find((x) => /pages analysées/.test(x));
  ok(
    line === '3 pages analysées : 2 sûres, 1 avec éléments neutralisés',
    `liste avant publication : ${line ?? 'absente'}`,
  );
  ok(
    (await dlg
      .getByRole('button', { name: /Publier/ })
      .last()
      .isDisabled()) || (await dlg.locator('input[type=checkbox]').count()) > 0,
    'ligne d’information : la publication suit son cours habituel (pas de blocage ajouté)',
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
