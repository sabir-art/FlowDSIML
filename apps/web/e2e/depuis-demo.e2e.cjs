/**
 * Éditeur P1-2 « Depuis une autre démo… » (docs/ux/specs/editeur-densite-p1.md §2.4, maquette
 * lot3-editeur/depuis-demo-*-1440, 720 px) :
 *  - menu « Ajouter une étape » › « Depuis une autre démo… » ; fenêtre de 720 px, démos de l'espace à gauche (sans la
 *    démo ouverte), démo archivée sélectionnable avec « Archivée », démo sans étape grisée (« Aucune étape »),
 *    étapes à cocher en grille de 3 ;
 *  - copie : étapes insérées après l'étape courante, fichiers copiés dans la démo (jamais partagés), hotspots repris,
 *    liens vers une étape copiée suivis, vers une étape non copiée repassés à « Étape suivante », page vivante copiée
 *    en image fixe ; un seul toast, en succès, qui dit les deux ;
 *  - échec d'une copie de fichier : rien n'est ajouté, les fichiers déjà copiés sont retirés, toast d'erreur.
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/depuis-demo.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SRC = '0b5c1f0e-0000-4000-8000-0000000000d2';
const OLD = '0b5c1f0e-0000-4000-8000-0000000000d3';
const EMPTY = '0b5c1f0e-0000-4000-8000-0000000000d4';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Démo source fictive (3 étapes image, liens entre elles) et démo archivée. */
function stateOf() {
  const state = seed();
  const ws = 'ws-1';
  const t = state.tables;
  const base = t.demos.find((d) => d.id === DEMO);
  t.demos.push(
    { ...base, id: SRC, title: 'Facturation', status: 'draft', current_version_id: null },
    { ...base, id: OLD, title: 'Ancienne démo RH', status: 'archived', current_version_id: null },
    { ...base, id: EMPTY, title: 'Démo vide', status: 'draft', current_version_id: null },
  );
  const stepBase = t.steps.find((s) => s.demo_id === DEMO && s.kind === 'image');
  ['a', 'b', 'c'].forEach((k, i) =>
    t.steps.push({
      ...stepBase,
      id: `${SRC.slice(0, -2)}s${k}`,
      demo_id: SRC,
      position: i,
      title: `Facture ${i + 1}`,
      body: '',
      image_path: `${ws}/${SRC}/${k}.png`,
      chapter_id: null,
      blurs: i === 0 ? [{ id: 'f1', x: 0.1, y: 0.1, w: 0.2, h: 0.1 }] : [],
      options: {},
    }),
  );
  t.steps.push({
    ...stepBase,
    id: `${OLD.slice(0, -2)}s1`,
    demo_id: OLD,
    position: 0,
    title: 'Congés',
    options: {},
  });
  const id = (k) => `${SRC.slice(0, -2)}s${k}`;
  // « Facture 2 » porte un enregistrement vivant (Sandbox v2) : copié en image fixe, et le toast le dit
  t.steps.find((s) => s.id === id('b')).html_live_path = `${ws}/${SRC}/b-vivant.html`;
  const hsBase = t.hotspots.find((h) => h.demo_id === DEMO);
  t.hotspots.push(
    {
      ...hsBase,
      id: `${SRC.slice(0, -2)}h1`,
      demo_id: SRC,
      step_id: id('a'),
      action: { type: 'goto', stepId: id('b') },
    },
    {
      ...hsBase,
      id: `${SRC.slice(0, -2)}h2`,
      demo_id: SRC,
      step_id: id('b'),
      action: { type: 'goto', stepId: id('c') },
    },
  );
  return { state, id };
}

async function openDialog(page) {
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Ajouter une étape' }).first().click();
  await page.getByRole('menuitem', { name: 'Depuis une autre démo…' }).click();
  const dlg = page.getByRole('dialog', { name: 'Ajouter des étapes depuis une démo' });
  await dlg.waitFor();
  await dlg.locator('.si-demo').first().waitFor();
  return dlg;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== 1. Fenêtre, liste, sélection, copie réussie =====
  {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { state, id } = stateOf();
    await install(page, state);
    const before = state.tables.steps.filter((s) => s.demo_id === DEMO).length;
    const dlg = await openDialog(page);
    const box = await dlg.boundingBox();
    const items = (await dlg.locator('.si-demo').allInnerTexts()).map(plain);
    const empty = dlg.locator('.si-demo.is-empty').filter({ hasText: 'Démo vide' });
    ok(Math.round(box.width) === 720, `fenêtre de 720 px (${Math.round(box.width)})`);
    ok(
      items.some((x) => x.startsWith('Facturation')) &&
        items.includes('Ancienne démo RH Archivée') &&
        items.includes('Démo vide Aucune étape') &&
        !items.some((x) => x.startsWith('Démo CRM')),
      `démos de l’espace, sans la démo ouverte, archivée avec « Archivée », vide avec « Aucune étape » (${JSON.stringify(items)})`,
    );
    ok((await empty.getAttribute('aria-disabled')) === 'true', 'démo sans étape : non sélectionnable');
    await dlg.getByRole('button', { name: /Ancienne démo RH/ }).click();
    await dlg.getByText('1. Congés').waitFor();
    ok(
      (await dlg.getByRole('button', { name: /Ancienne démo RH/ }).getAttribute('aria-pressed')) === 'true',
      'démo archivée : sélectionnable, ses étapes s’affichent',
    );
    await dlg.getByRole('button', { name: /Facturation/ }).click();
    await dlg.getByText('1. Facture 1').waitFor();
    const cols = await dlg
      .locator('.si-grid')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    ok(cols === 3, `étapes en grille de 3 (${cols})`);
    await dlg.getByText('1. Facture 1').click();
    await dlg.getByText('2. Facture 2').click();
    const lead = plain(await dlg.locator('.fd-modal__foot').innerText());
    ok(lead.startsWith('2 étapes sélectionnées'), `pied : « 2 étapes sélectionnées » (« ${lead} »)`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/depuis-demo${sfx}.png` });
    const axe = await new AxeBuilder({ page }).include('.fd-modal__box').analyze();
    ok(axe.violations.length === 0, `axe, fenêtre (${axe.violations.map((v) => v.id).join(', ')})`);
    await dlg.getByRole('button', { name: 'Ajouter les étapes' }).click();
    await dlg.waitFor({ state: 'hidden' });
    await sleep(800);
    const mine = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
    const added = mine.filter((s) => s.title === 'Facture 1' || s.title === 'Facture 2');
    ok(
      mine.length === before + 2 && added.length === 2 && added[0].position === 1 && added[1].position === 2,
      `2 étapes insérées après l’étape courante (${mine.map((s) => s.title).join(' | ')})`,
    );
    ok(
      added.every((s) => s.image_path.startsWith(`ws-1/${DEMO}/`)) &&
        state.copies?.length === 2 &&
        state.copies.every((c) => c.from.startsWith(`ws-1/${SRC}/`) && c.to.startsWith(`ws-1/${DEMO}/`)),
      `captures copiées dans la démo, jamais partagées (${JSON.stringify(state.copies)})`,
    );
    ok(added[0].blurs?.length === 1, 'flou de l’étape repris');
    const spots = state.tables.hotspots.filter(
      (h) => h.demo_id === DEMO && added.some((s) => s.id === h.step_id),
    );
    const s1 = spots.find((h) => h.step_id === added[0].id);
    const s2 = spots.find((h) => h.step_id === added[1].id);
    ok(
      spots.length === 2 &&
        s1.action.stepId === added[1].id &&
        s2.action.type === 'next' &&
        !spots.some((h) => h.action?.stepId === id('b')),
      `liens : vers l’étape copiée suivi, vers « Facture 3 » (non copiée) repassé à « Étape suivante »`,
    );
    const toasts = plain(await page.locator('.toasts').innerText());
    ok(
      toasts ===
        '2 étapes ajoutées. 1 lien de la suite du parcours va maintenant à l’étape suivante. 1 page vivante est copiée en image fixe.' &&
        added[1].html_live_path === null &&
        (await page.locator('.toasts .toast--warning').count()) === 0,
      `un seul toast, en succès (« ${toasts} »)`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/depuis-demo-fait${sfx}.png` });
    await ctx.close();
  }

  // ===== 2. Échec d'une copie de fichier : rien n'est ajouté, aucun fichier orphelin =====
  {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const { state } = stateOf();
    await install(page, state);
    let n = 0;
    const copied = [];
    const removed = [];
    await page.route('**/storage/v1/object/copy', async (route) => {
      const body = route.request().postDataJSON();
      if (++n === 2)
        return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' });
      copied.push(body.destinationKey);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ Key: body.destinationKey }),
      });
    });
    page.on('request', (r) => {
      if (r.method() === 'DELETE' && r.url().includes('/storage/v1/object/captures'))
        removed.push(...(r.postDataJSON()?.prefixes ?? []));
    });
    const before = state.tables.steps.filter((s) => s.demo_id === DEMO).length;
    const dlg = await openDialog(page);
    await dlg.getByRole('button', { name: /Facturation/ }).click();
    await dlg.getByText('1. Facture 1').click();
    await dlg.getByText('2. Facture 2').click();
    await dlg.getByRole('button', { name: 'Ajouter les étapes' }).click();
    await page
      .locator('.toasts')
      .getByText('Les étapes n’ont pas pu être ajoutées. Rien n’a été modifié.')
      .waitFor();
    await sleep(400);
    ok(
      state.tables.steps.filter((s) => s.demo_id === DEMO).length === before &&
        copied.length === 1 &&
        JSON.stringify(removed) === JSON.stringify(copied),
      `échec : aucune étape ajoutée, fichier déjà copié retiré (${JSON.stringify({ copied, removed })})`,
    );
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
